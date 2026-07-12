-- ============================================================
-- SCHEMA — Controle de Ponto (Supabase / PostgreSQL)
-- ============================================================
-- Rode este arquivo UMA VEZ no SQL Editor do Supabase (ou psql) para criar
-- as tabelas, índices, políticas de segurança (RLS) e funções auxiliares.
-- Depois rode `seed_master_inicial.sql` para criar o primeiro master.
--
-- Modelo (fechado com o cliente):
--  - O funcionário NÃO bate ponto no app. Ele declara hora extra / falta
--    (tabela `solicitacoes`), que entram PROVISÓRIAS no banco de horas.
--  - O relógio de ponto físico (PDF Betha/Pontual) é a fonte OFICIAL. O master
--    importa as batidas (`relogio_ponto_dias`) e, ao gerar o relatório, o valor
--    do relógio prevalece sobre a declaração (o master pode manter o app item a
--    item). O resultado oficial é gravado em `banco_horas_lancamentos`.
--
-- AUTENTICAÇÃO (decisão pendente de implementação — ver nota no fim):
--  - `funcionarios.id` = `auth.users.id`. Login é por MATRÍCULA + PIN, não por
--    e-mail. Duas abordagens possíveis (recomendada: (A)):
--      (A) E-mail sintético: cada auth.user tem e-mail `matricula@ponto.interno`
--          e senha = PIN. `signInWithPassword` dá sessão real + RLS via
--          auth.uid(). O Supabase gerencia o hash da senha; `pin_hash` abaixo
--          fica redundante (pode remover) e o lockout customizado vira uma
--          Edge Function que envolve o login.
--      (B) PIN próprio: verifica `pin_hash` (pgcrypto) e emite sessão via Edge
--          Function (admin API). Mantém `pin_hash` + lockout no banco.
--  - Este schema mantém `pin_hash` e os campos de lockout para suportar (B) e o
--    seed existente; se optar por (A), eles podem ser descartados.

create extension if not exists pgcrypto;   -- gen_random_uuid(), crypt()/gen_salt()

-- Trigger genérico de updated_at.
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ============================================================
-- FUNCIONÁRIOS
-- ============================================================
create table if not exists public.funcionarios (
  id                             uuid primary key references auth.users(id) on delete cascade,
  nome                           text not null,
  matricula                      text not null unique,     -- igual ao identificador do relógio de ponto
  login                          text unique,              -- nome de usuário p/ entrar (ex.: maria.silva); matrícula também loga
  is_master                      boolean not null default false,
  ativo                          boolean not null default true,   -- soft-delete (mantém histórico)
  pin_hash                       text,                     -- bcrypt via pgcrypto; NUNCA texto plano (ver nota auth)
  precisa_trocar_pin             boolean not null default true,   -- força troca no 1º acesso
  reset_pin_solicitado           boolean not null default false,  -- funcionário pediu redefinição ao master
  carga_horaria_semanal_minutos  integer,                  -- cache derivado da jornada (opcional)
  -- Tipo de jornada:
  --   'fixa'    -> horários por dia na tabela `jornadas`;
  --   'semanal' -> meta de horas na semana (flexível), campos abaixo.
  tipo_jornada                   text not null default 'fixa' check (tipo_jornada in ('fixa','semanal')),
  meta_semanal_minutos           integer,                  -- só tipo_jornada='semanal'
  dias_meta                      smallint[],               -- dias (0..6) em que a meta pode ser cumprida
  -- Lockout de login — DEVE viver no servidor (nunca só no cliente):
  tentativas_falhas              integer not null default 0,
  bloqueado_ate                  timestamptz,
  created_at                     timestamptz not null default now(),
  updated_at                     timestamptz not null default now()
);

create index if not exists idx_funcionarios_matricula on public.funcionarios(matricula);

drop trigger if exists trg_funcionarios_updated on public.funcionarios;
create trigger trg_funcionarios_updated before update on public.funcionarios
  for each row execute function public.set_updated_at();

-- ============================================================
-- JORNADA SEMANAL (uma linha por dia da semana configurado)
-- ============================================================
create table if not exists public.jornadas (
  id             uuid primary key default gen_random_uuid(),
  funcionario_id uuid not null references public.funcionarios(id) on delete cascade,
  dia_semana     smallint not null check (dia_semana between 0 and 6),  -- 0=domingo..6=sábado
  folga          boolean not null default false,
  entrada        time,
  saida_almoco   time,
  volta_almoco   time,
  saida          time,
  unique (funcionario_id, dia_semana),
  -- Um dia é folga OU tem os 4 horários (evita o "dia útil vazio = carga 0"):
  constraint jornada_completa_ou_folga check (
    folga or (entrada is not null and saida_almoco is not null
              and volta_almoco is not null and saida is not null)
  )
);

create index if not exists idx_jornadas_funcionario on public.jornadas(funcionario_id);

-- ============================================================
-- SOLICITAÇÕES (declarações do funcionário no app)
-- ============================================================
create table if not exists public.solicitacoes (
  id               uuid primary key default gen_random_uuid(),
  funcionario_id   uuid not null references public.funcionarios(id) on delete cascade,
  tipo             text not null check (tipo in ('hora_extra','falta')),
  data             date not null,
  duracao_min      integer,          -- hora_extra: qtd declarada; falta parcial: horas de falta
  escopo           text check (escopo in ('dia_todo','parcial')),  -- só falta
  justificativa    text,
  status           text not null default 'provisorio'
                     check (status in ('provisorio','oficial','recusada')),
  valor_aprovado_min integer,        -- preenchido na oficialização (sinal: + extra / − falta)
  origem_aprovacao text check (origem_aprovacao in ('relogio','app','manual')),
  criado_em        timestamptz not null default now(),   -- SEMPRE now() do servidor
  decidido_por     uuid references public.funcionarios(id),
  decidido_em      timestamptz,
  check (tipo <> 'falta' or escopo is not null)          -- falta precisa de escopo
);

create index if not exists idx_solicitacoes_funcionario on public.solicitacoes(funcionario_id);
create index if not exists idx_solicitacoes_status on public.solicitacoes(status);

-- ============================================================
-- RELÓGIO DE PONTO (batidas importadas do PDF, por dia)
-- ============================================================
create table if not exists public.relogio_ponto_dias (
  id             uuid primary key default gen_random_uuid(),
  funcionario_id uuid not null references public.funcionarios(id) on delete cascade,
  data           date not null,
  horarios       time[] not null default '{}',   -- batidas do dia, em ordem
  importado_em   timestamptz not null default now(),
  importado_por  uuid references public.funcionarios(id),
  unique (funcionario_id, data)
);

create index if not exists idx_relogio_funcionario_data on public.relogio_ponto_dias(funcionario_id, data);

-- ============================================================
-- BANCO DE HORAS (ledger oficial, gerado na emissão do relatório)
-- ============================================================
-- Cada linha é o valor OFICIAL (em minutos, com sinal) de um dia/lançamento,
-- já conciliado com o relógio. Gerado atomicamente ao oficializar o relatório.
create table if not exists public.banco_horas_lancamentos (
  id             uuid primary key default gen_random_uuid(),
  funcionario_id uuid not null references public.funcionarios(id) on delete cascade,
  data           date not null,
  minutos        integer not null,     -- + crédito / − débito
  origem         text not null check (origem in ('relogio','app','manual')),
  solicitacao_id uuid references public.solicitacoes(id) on delete set null,
  criado_em      timestamptz not null default now(),
  criado_por     uuid references public.funcionarios(id)
);

create index if not exists idx_banco_horas_funcionario on public.banco_horas_lancamentos(funcionario_id);

-- ============================================================
-- CONFIGURAÇÕES (chave-valor; ex.: dia do lembrete de revisão)
-- ============================================================
create table if not exists public.configuracoes (
  chave      text primary key,
  valor      text not null,
  updated_at timestamptz not null default now()
);

insert into public.configuracoes (chave, valor)
values ('dia_lembrete_revisao', 'sexta')
on conflict (chave) do nothing;

-- ============================================================
-- Função auxiliar: o usuário logado é master? (depois das tabelas, pois lê
-- `funcionarios`.) SECURITY DEFINER evita recursão de RLS nas políticas.
-- ============================================================
create or replace function public.is_master()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select is_master from public.funcionarios where id = auth.uid()),
    false
  );
$$;

-- O usuário logado está ativo? (mesmo padrão do is_master; usado nas políticas
-- de escrita para que funcionário DESATIVADO não continue inserindo dados.)
create or replace function public.is_ativo()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select ativo from public.funcionarios where id = auth.uid()),
    false
  );
$$;

-- ============================================================
-- ROW LEVEL SECURITY
-- ============================================================
alter table public.funcionarios            enable row level security;
alter table public.jornadas                enable row level security;
alter table public.solicitacoes            enable row level security;
alter table public.relogio_ponto_dias      enable row level security;
alter table public.banco_horas_lancamentos enable row level security;
alter table public.configuracoes           enable row level security;

-- (drop antes de create para o schema poder ser re-executado sem erro.)

-- funcionarios: cada um lê o próprio cadastro; master lê e escreve tudo.
drop policy if exists funcionarios_self_select on public.funcionarios;
create policy funcionarios_self_select on public.funcionarios
  for select using (id = auth.uid() or public.is_master());
drop policy if exists funcionarios_master_all on public.funcionarios;
create policy funcionarios_master_all on public.funcionarios
  for all using (public.is_master()) with check (public.is_master());

-- jornadas: funcionário lê a própria; master gerencia.
drop policy if exists jornadas_self_select on public.jornadas;
create policy jornadas_self_select on public.jornadas
  for select using (funcionario_id = auth.uid() or public.is_master());
drop policy if exists jornadas_master_write on public.jornadas;
create policy jornadas_master_write on public.jornadas
  for all using (public.is_master()) with check (public.is_master());

-- solicitacoes: funcionário insere/lê as próprias; master lê todas e decide.
drop policy if exists solicitacoes_self_select on public.solicitacoes;
create policy solicitacoes_self_select on public.solicitacoes
  for select using (funcionario_id = auth.uid() or public.is_master());
-- Insert restrito: só declaração PROVISÓRIA, sem campos de decisão, e só se o
-- funcionário estiver ativo. (`criado_em = now()` deixa passar o DEFAULT do
-- servidor e recusa timestamp forjado pelo cliente.)
drop policy if exists solicitacoes_self_insert on public.solicitacoes;
create policy solicitacoes_self_insert on public.solicitacoes
  for insert with check (
    funcionario_id = auth.uid()
    and public.is_ativo()
    and status = 'provisorio'
    and valor_aprovado_min is null
    and origem_aprovacao is null
    and decidido_por is null
    and decidido_em is null
    and criado_em = now()
  );
drop policy if exists solicitacoes_master_update on public.solicitacoes;
create policy solicitacoes_master_update on public.solicitacoes
  for update using (public.is_master()) with check (public.is_master());

-- relógio e banco de horas: master gerencia; funcionário lê o próprio banco.
drop policy if exists relogio_master_all on public.relogio_ponto_dias;
create policy relogio_master_all on public.relogio_ponto_dias
  for all using (public.is_master()) with check (public.is_master());
drop policy if exists banco_self_select on public.banco_horas_lancamentos;
create policy banco_self_select on public.banco_horas_lancamentos
  for select using (funcionario_id = auth.uid() or public.is_master());
drop policy if exists banco_master_write on public.banco_horas_lancamentos;
create policy banco_master_write on public.banco_horas_lancamentos
  for all using (public.is_master()) with check (public.is_master());

-- configuracoes: todos leem; só master grava.
drop policy if exists config_select on public.configuracoes;
create policy config_select on public.configuracoes
  for select using (auth.uid() is not null);
drop policy if exists config_master_write on public.configuracoes;
create policy config_master_write on public.configuracoes
  for all using (public.is_master()) with check (public.is_master());

-- ============================================================
-- OFICIALIZAR RELATÓRIO — RPC transacional (regrava o ledger + oficializa as
-- declarações em UMA transação; qualquer erro -> rollback de tudo). SECURITY
-- INVOKER: a RLS continua valendo; o guard de master dá mensagem clara.
--   p_lancamentos: [{ "data":"YYYY-MM-DD", "minutos":int,
--                     "origem":"relogio|app|manual", "solicitacao_id":uuid|null }]
--   p_decisoes:    [{ "id":uuid, "valor_aprovado_min":int, "origem":"..." }]
-- ============================================================
create or replace function public.oficializar_relatorio(
  p_funcionario_id uuid,
  p_lancamentos    jsonb,
  p_decisoes       jsonb
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  if not public.is_master() then
    raise exception 'Apenas um master pode oficializar o relatório.';
  end if;

  delete from public.banco_horas_lancamentos
   where funcionario_id = p_funcionario_id;

  insert into public.banco_horas_lancamentos
         (funcionario_id, data, minutos, origem, solicitacao_id, criado_por)
  select p_funcionario_id,
         (l->>'data')::date,
         (l->>'minutos')::integer,
         l->>'origem',
         nullif(l->>'solicitacao_id', '')::uuid,
         auth.uid()
    from jsonb_array_elements(coalesce(p_lancamentos, '[]'::jsonb)) as l;

  update public.solicitacoes s
     set status             = 'oficial',
         valor_aprovado_min = (d->>'valor_aprovado_min')::integer,
         origem_aprovacao   = d->>'origem',
         decidido_por       = auth.uid(),
         decidido_em        = now()
    from jsonb_array_elements(coalesce(p_decisoes, '[]'::jsonb)) as d
   where s.id = (d->>'id')::uuid;
end;
$$;

-- ============================================================
-- IMPLEMENTADO FORA DO SQL (Edge Functions em supabase/functions/):
-- ============================================================
--  1. LOGIN com lockout (`login`): signInWithPassword no servidor, incrementa
--     `tentativas_falhas`; após 5 erros grava `bloqueado_ate` (15 min) E aplica
--     ban no auth user (ban_duration) — o ban vale até para quem tentar chamar
--     o GoTrue direto com a anon key, fechando o bypass da Edge Function.
--  2. TROCA / RESET de PIN (`trocar-pin`, `solicitar-reset-pin`, `resetar-pin`):
--     no modelo (A) o PIN é a senha do Supabase Auth; `pin_hash` ficou sem uso.
--  3. OFICIALIZAR RELATÓRIO: RPC `oficializar_relatorio` acima.
--  4. CADASTRO / EXCLUSÃO de funcionário (`criar-funcionario`,
--     `excluir-funcionario`): admin API + rollback do auth user se qualquer
--     gravação (funcionarios OU jornadas) falhar.
