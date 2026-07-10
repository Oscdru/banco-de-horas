-- ============================================================
-- BOOTSTRAP DO PRIMEIRO MASTER
-- ============================================================
-- Regra do sistema: só um master já logado pode cadastrar outros
-- funcionários (e outros masters) pela tela /funcionarios/novo. Isso cria
-- um problema de "ovo e a galinha" para o PRIMEIRO master — ele não pode
-- ser criado pela própria interface, porque nenhum master existe ainda
-- para autorizar o cadastro.
--
-- Por isso, o primeiro master é criado UMA ÚNICA VEZ, manualmente, direto
-- no Supabase (SQL editor do painel, ou psql), por quem administra o
-- projeto. Depois desse passo, todo o resto passa a acontecer pela
-- interface normalmente.
--
-- Passo a passo:
--   1. Criar o usuário de autenticação primeiro (Supabase Auth > Users >
--      Add user, ou supabase.auth.admin.createUser via service role key).
--      Anote o UUID gerado — é o que entra em `id` abaixo.
--   2. Gerar o hash do PIN inicial com bcrypt/argon2 (NUNCA gravar o PIN
--      em texto plano). Exemplo em Node: `await bcrypt.hash('0001', 12)`.
--   3. Rodar o INSERT abaixo substituindo os placeholders.

INSERT INTO funcionarios (
  id,
  nome,
  matricula,
  is_master,
  ativo,
  carga_horaria_semanal_minutos,
  pin_hash,
  precisa_trocar_pin
) VALUES (
  '00000000-0000-0000-0000-000000000000', -- substituir pelo UUID do auth.users criado no passo 1
  'Master Inicial',                        -- substituir pelo nome real
  '0001',                                  -- matrícula do primeiro master
  TRUE,
  TRUE,
  2400,                                    -- 40h semanais — ajustar se necessário
  '$2b$12$SUBSTITUA_PELO_HASH_GERADO_NO_PASSO_2', -- NUNCA o PIN em texto plano
  TRUE                                      -- força troca do PIN padrão no primeiro login
);
