-- ============================================================
-- PATCH — coluna `login` em funcionarios (11/07/2026)
-- ============================================================
-- O login de entrada no app deixa de ser derivado do nome e passa a ser
-- ESCOLHIDO no cadastro (ex.: maria.silva). Regras: minúsculo, sem acento,
-- pontos no lugar de espaços, ÚNICO. A matrícula continua funcionando
-- sempre como alternativa de login.
-- Rode UMA VEZ no SQL Editor. O schema.sql canônico também foi atualizado.

-- 1. Coluna.
alter table public.funcionarios add column if not exists login text;

-- 2. Preenche os existentes com primeiro.último do nome
--    (Master Inicial -> master.inicial; Lorraine ... Oliveira -> lorraine.oliveira).
update public.funcionarios
   set login = lower(split_part(trim(nome), ' ', 1)) || '.' ||
               lower(reverse(split_part(reverse(trim(nome)), ' ', 1)))
 where login is null and nome is not null and trim(nome) <> '';

-- 3. Unicidade (a Edge Function criar-funcionario também valida, com
--    mensagem amigável; o índice é a garantia final).
create unique index if not exists funcionarios_login_unico
  on public.funcionarios (login);

-- Conferência: deve listar cada funcionário com seu login preenchido e único.
select matricula, nome, login from public.funcionarios order by matricula;
