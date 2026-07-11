-- ============================================================
-- PATCH — correções da auditoria de segurança (10/07/2026)
-- ============================================================
-- Rode este arquivo UMA VEZ no SQL Editor do Supabase (o banco já tem o
-- schema.sql aplicado). O schema.sql canônico também foi atualizado com o
-- mesmo conteúdo, para bancos criados do zero.
--
-- O que este patch faz:
--  1. `oficializar_relatorio(...)` — RPC transacional: regravar o ledger
--     (`banco_horas_lancamentos`) + oficializar as declarações vira UMA
--     transação. Antes era feito no cliente em chamadas separadas: se a rede
--     caísse entre o DELETE e o INSERT, o banco de horas do funcionário
--     ficava ZERADO.
--  2. `is_ativo()` — helper para as políticas RLS considerarem `ativo`.
--  3. `solicitacoes_self_insert` endurecida — o funcionário só insere
--     declaração PROVISÓRIA, sem campos de decisão preenchidos, e apenas se
--     estiver ativo. Antes dava para inserir com status='oficial' (fugia da
--     fila de revisão do master) ou forjar decidido_por/valor_aprovado_min.

-- ------------------------------------------------------------
-- 2. O usuário logado está ativo? (mesmo padrão do is_master: SECURITY
--    DEFINER + search_path fixo para evitar recursão de RLS.)
-- ------------------------------------------------------------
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

-- ------------------------------------------------------------
-- 3. Insert de solicitação: só provisória, sem decisão, só funcionário ativo.
--    (`criado_em = now()` também impede forjar o timestamp: o DEFAULT now()
--    do servidor passa; um valor vindo do cliente não bate com o now() da
--    transação e é recusado.)
-- ------------------------------------------------------------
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

-- ------------------------------------------------------------
-- 1. Oficialização do relatório em UMA transação.
--    SECURITY INVOKER: roda com as permissões do chamador (RLS continua
--    valendo); o guard de master dá uma mensagem clara em vez de falha
--    silenciosa de RLS. Qualquer erro no meio -> rollback de tudo.
--
--    p_lancamentos: [{ "data":"YYYY-MM-DD", "minutos":int,
--                      "origem":"relogio|app|manual", "solicitacao_id":uuid|null }]
--    p_decisoes:    [{ "id":uuid, "valor_aprovado_min":int,
--                      "origem":"relogio|app|manual" }]
-- ------------------------------------------------------------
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

  -- Regrava o ledger do funcionário (idempotente, como antes — mas atômico).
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

  -- Oficializa as declarações decididas (timestamps sempre do servidor).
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
