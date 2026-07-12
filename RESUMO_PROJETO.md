# Controle de Ponto — Resumo do Projeto

App web (React + Vite) para controle de ponto de uma prefeitura. O horário real
de trabalho vem do relógio de ponto físico (PDF, Sistema Pontual/Betha); pelo
app o **funcionário apenas declara hora extra realizada e comunica faltas**. O
master importa o relatório do relógio, compara "no grosso" as declarações contra
ele e lança as horas. O sistema também reconcilia app × relógio e envia
divergências para aprovação do master. **Backend em Supabase** (Postgres + Auth +
RLS + Edge Functions); a migração dos mocks está **completa** — não há mais mocks no
projeto. (Falta só deployar as Edge Functions de PIN da Etapa 6; ver abaixo.)

## Como rodar

O `node`/`npm` estão em `C:\Program Files\nodejs` (podem não estar no PATH do
terminal — adicione se necessário).

```
npm install        # reinstala node_modules (não vai junto no OneDrive)
npm run dev        # servidor de desenvolvimento (Vite, porta 5173)
npm test           # vitest — 24 testes
npm run lint       # oxlint — deve ficar limpo (0 warnings)
npm run build      # build de produção
```

## Stack
- React 19 + React Router 7, Vite 8, Tailwind 4, lucide-react (ícones)
- pdfjs-dist 6.1.200 (extração do PDF 100% no navegador)
- @supabase/supabase-js (cliente pronto em `src/lib/supabaseClient.js`, **ainda não usado**)
- Testes: vitest. Lint: oxlint.

## Estrutura
- `src/pages/` — telas (login, comunicar hora extra/falta, cadastro, gestão, histórico/saldo do funcionário, aprovações, configurações, importar relógio, trocar PIN)
- `src/lib/` — lógica pura + mocks
  - Importação do relógio: `extrairTextoPdf` → `parseRelogioPdf` → grava as batidas por dia em `relogio_ponto_dias` (Supabase, via `relogioApi.js`)
  - `horario.js` — helpers de horário compartilhados (`minutosDoDia`, `diffMinutos`, `duracaoMinutos`)
  - `auth.js` (contexto + hook `useAuth`) / `AuthContext.jsx` (provider)
  - APIs do Supabase: `funcionariosApi`, `solicitacoesApi`, `relogioApi` (substituíram todos os mocks — não há mais mocks)
  - **Órfãos** (sem uso na UI após a virada de modelo): `mockDivergencias`, `matchMarcacoes`, `reconciliarMarcacao`, `mockMarcacoesApp` — libs de reconciliação app×relógio; só os testes ainda exercitam `matchMarcacoes`/`reconciliarMarcacao`. Dá pra apagar quando quiser.
- `sql/schema.sql` — **DDL completo** (tabelas, RLS, `is_master()`, triggers) do backend Supabase
- `sql/seed_master_inicial.sql` — bootstrap manual do primeiro master

## Estado atual (funciona)
- Todas as telas de UI e a importação do PDF do relógio (grava as batidas por dia).
- Login com matrícula/PIN, troca obrigatória de PIN no 1º acesso, "esqueci meu PIN" (via master), lockout no servidor (Edge Function `login` — pendente de deploy; até lá o app usa o fallback sem lockout).
- Testes 24/24, lint limpo, build OK.

## Mudanças da última sessão
**Login EXPLÍCITO escolhido no cadastro (11/07/2026, noite).** Evolução do
login por nome: em vez de derivar do nome, o master ESCOLHE o login no
cadastro (campo novo com sugestão automática primeiro.último, editável).
- **Banco**: coluna `login text unique` em `funcionarios`
  (`sql/patch_login_funcionarios.sql` rodado; backfill: master.inicial,
  lorraine.oliveira; schema.sql atualizado).
- **Functions (v3/v4 no ar)**: `login` e `solicitar-reset-pin` resolvem pela
  coluna `login` (tolerância: nome completo tenta a forma curta
  primeiro.último); `criar-funcionario` valida login obrigatório,
  não-numérico (números são das matrículas) e único — homônimos agora PODEM
  existir, com logins diferentes (maria.silva / maria.silva2).
- **Telas**: login com label "Login" e placeholder "Matrícula ou nome" (sem
  exemplo); cadastro com campo Login + sugestão automática.
- **Verificado em produção**: POST no `solicitar-reset-pin` com o NOME
  COMPLETO da Lorraine resolveu para o login `lorraine.oliveira` e marcou a
  flag (revertida em seguida). Normalização: sem acento, minúsculo, espaços
  viram pontos — a MESMA regra vive em CadastroFuncionario, `login` e
  `criar-funcionario` (mudar numa exige mudar nas três).

### Sessão anterior — login por matrícula OU nome + correções pós-uso real (11/07/2026, tarde).
- **Login aceita nome**: a Edge Function `login` resolve nome → matrícula
  (normalização: sem acento, minúsculo, "."/"-"/"_" viram espaço; casa com o
  nome completo OU a forma curta "primeiro último" — "maria.silva" loga
  "Maria da Silva"). `criar-funcionario` **bloqueia cadastro com nome
  equivalente** a um existente (o nome virou login — não pode ser ambíguo);
  `solicitar-reset-pin` também aceita nome (só se inequívoco). Tela: campo
  "Matrícula ou nome". Fallback sem a function continua só por matrícula.
  **Redeploy das 3 functions feito pelo painel (usuário colou/deployou; editor
  web instável — plano B: usuário rodar `npx supabase login` habilita deploy
  via CLI no futuro). Verificado em produção**: "esqueci meu PIN" com
  `lorraine.oliveira` marcou a flag da Lorraine no banco (resolução viva);
  flag revertida após o teste.
- **Fix painel de conflitos**: escolher a fonte gravava `origem_aprovacao` mas
  o card voltava (listagem filtrava só por status) — parecia botão quebrado.
  `listarPendentes` agora exige `origem_aprovacao` nula; contadores de
  conflito pendente (histórico/relatório) idem. Fluxo verificado pelo usuário:
  card aparece → escolhe → some → valor certo no relatório.
- **Falta parcial re-semantizada** (pedido do cliente): o campo é a QUANTIDADE
  de horas fora (ex.: 03:00 = 3h) e desconta direto — não é mais a "hora da
  saída" calculada pela jornada. Toggle renomeado para "Algumas horas".
  `descontoSaidaAntecipada`/`minutosTrabalhadosAte` ficaram órfãs (só testes).
- **Mobile**: header do histórico empilha título/botões em telas estreitas.
- Dados: usuário excluiu a Maria 0042 nos testes; restam master 0001 e
  Lorraine 1076 (com relógio real importado).

**Ajustes pós-lançamento com uso real (11/07/2026, tarde).**
- **FIX painel de conflitos**: escolher a fonte gravava `origem_aprovacao` mas o
  card voltava (o filtro era só por status) — parecia botão quebrado. Agora
  `listarPendentes` exige `origem_aprovacao is null` e os contadores de
  conflito idem. Card decidido some do painel; a escolha vale no relatório.
- **Falta parcial re-semantizada** (pedido do cliente): o campo é a QUANTIDADE
  de horas fora (03:00 = 3h de ausência), descontada direto — em qualquer
  jornada. Toggle "Saída antecipada" → "Algumas horas".
  `descontoSaidaAntecipada`/`minutosTrabalhadosAte` viraram órfãos (só testes).
- **Login por matrícula OU nome**: a Edge Function `login` resolve nome →
  matrícula (normalizado: sem acento/minúsculo/"." vira espaço; aceita nome
  completo ou "primeiro.último"); ambíguo → pede matrícula. `criar-funcionario`
  BLOQUEIA cadastro com nome equivalente (completo ou primeiro+último) — o nome
  é login, não pode duplicar. `solicitar-reset-pin` aceita nome (só se
  inequívoco). Tela: campo "Matrícula ou nome". Fallback sem function continua
  só por matrícula. **3 functions re-deployadas** (painel instável — o usuário
  colou/deployou com código preparado no clipboard; verificado na lista e por
  smoke test: nome inexistente → 401 genérico, reset por nome → ok).
- **Mobile**: header do histórico empilha título/botões em telas estreitas.

**Revisão completa pós-produção (11/07/2026).** Releitura de TODOS os módulos
(libs, páginas, Edge Functions, SQL) procurando defeitos:
- 🔴 **CORRIGIDO — 404 em rota profunda na Vercel**: F5/link direto em qualquer
  tela interna quebrava (o teste anterior só validara o redirect do cliente).
  Novo `vercel.json` com rewrite SPA → `index.html`; verificado em produção.
- 🟡 **CORRIGIDO — sem rota catch-all**: com o rewrite, URL desconhecida virava
  tela em branco; agora `path="*"` redireciona ao login (App.jsx).
- 🟢 **CORRIGIDO — `<title>software</title>` / `lang="en"`** → "Controle de
  Ponto" / pt-BR.
- **Verificados SEM defeito**: datas/timezone (`new Date(ano, mes-1, dia)` é
  local — sem bug de UTC), matemática da conciliação (bancoHoras/jornada/
  relatorio), APIs+RLS, fluxo de auth, Edge Functions, pipeline do PDF.
- **Anotados para o futuro (não urgentes)**: `resetar-pin` permite um master
  resetar o PIN de OUTRO master (hoje há 1 master; revisitar se criar mais);
  `decidido_em` de recusar/escolherOrigem vem do relógio do cliente (cosmético;
  a RPC de oficializar já usa now() do servidor); CORS `*` nas functions
  (aceito); plano Pro do Supabase quando os dados virarem oficiais (backup
  diário + sem pausa por inatividade).
- **Confirmado**: o PDF do relógio NÃO é armazenado — é lido no navegador e
  descartado; só as batidas extraídas vão para `relogio_ponto_dias` (KBs).

**APP EM PRODUÇÃO (11/07/2026):** frontend no ar em
**https://banco-de-horas-lyart.vercel.app** (Vercel, projeto `banco-de-horas`
do time Oscdru, plano Hobby). Deploy automático a cada push na `main`; preset
Vite auto-detectado; env vars `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`
configuradas no painel (Production+Preview). Verificado no domínio público:
tela de login renderiza, deep-link `/login` funciona (fallback SPA da Vercel)
e a Edge Function `login` responde com CORS OK (matrícula falsa → "Matrícula
ou PIN incorretos."). Antes de publicar: **PIN do master foi trocado** (não é
mais o documentado neste arquivo) e o **repo GitHub virou privado**. Pendências
operacionais: limpar dados de teste, cadastrar funcionários reais, testar
lockout em conta descartável. Lembrete: free tier do Supabase pausa após ~1
semana sem uso.

**Auditoria de segurança + correções (RLS, Edge Functions, atomicidade).**
Auditoria completa de `schema.sql`, das 5 Edge Functions e do fluxo de auth;
achados corrigidos em ordem de severidade. **ATENÇÃO — para valer em produção
precisa de 2 passos manuais no painel do Supabase (ver "Pendente do usuário").**

- **Oficialização do relatório virou transação** (era o risco mais grave): o
  cliente fazia `DELETE` de todo o ledger e depois `INSERT` em chamadas
  separadas — rede caindo no meio = banco de horas do funcionário ZERADO. Nova
  RPC **`oficializar_relatorio`** (SQL em `sql/patch_seguranca_auditoria.sql` e
  no `schema.sql`): delete + insert + oficialização das declarações em UMA
  transação, guard de master, `decidido_por`/`decidido_em` sempre do servidor.
  `relogioApi.oficializarRelatorio` agora é uma única chamada `supabase.rpc()`.
- **Lockout de login no servidor** (PIN de 6 dígitos era força-bruta viável; o
  bloqueio era só UX no cliente): nova **Edge Function `login`**
  (`supabase/functions/login/`) — 5 erros → `bloqueado_ate` 15 min **+ ban no
  auth user (`ban_duration`)**. O ban é checado pelo próprio GoTrue, então
  bloqueia até quem chamar `signInWithPassword` direto com a anon key (o bypass
  óbvio da função). `AuthContext.entrar` chama a função e instala a sessão via
  `setSession`; se a função ainda não estiver deployada, faz **fallback** para o
  login direto (app não quebra, só fica sem lockout — avisa no console).
  `LoginMatriculaPin` perdeu a contagem client-side e mostra a mensagem do
  servidor (banner vermelho no 429).
- **RLS de `solicitacoes` endurecida**: o INSERT do funcionário agora exige
  `status='provisorio'`, campos de decisão nulos, `criado_em = now()` (recusa
  timestamp forjado) e funcionário **ativo** (novo helper `is_ativo()`, mesmo
  padrão do `is_master()`). Antes dava para inserir direto como 'oficial' e
  fugir da fila de revisão do master, ou forjar `decidido_por`.
- **`criar-funcionario` com rollback completo**: se a gravação da jornada
  falhar, apaga o auth user (cascata limpa `funcionarios`) em vez de deixar
  funcionário sem jornada no sistema.
- **Achados aceitos sem correção (registrados):** CORS `*` nas functions (ok
  para app interno, auth é por token); `solicitar-reset-pin` sem rate-limit
  (só polui a fila do master — nuisance); funcionário desativado ainda LÊ os
  próprios dados via API direta (escrita já foi bloqueada pelo `is_ativo()`;
  bloquear leitura exigiria banir o auth user ao desativar — decidir depois).
- **Deploy CONCLUÍDO (na mesma sessão, via painel do Supabase):**
  1. ✅ `sql/patch_seguranca_auditoria.sql` rodado no SQL Editor — verificado por
     query em `pg_proc`/`pg_policy` (RPC, `is_ativo()` e a política nova no ar).
  2. ✅ **Todas as 6 Edge Functions no ar**: `login` e `solicitar-reset-pin` com
     **verify JWT desligado** (são chamadas sem sessão); `trocar-pin` e
     `resetar-pin` com o JWT ligado (padrão); `criar-funcionario` **re-deployada**
     com o rollback da jornada; `excluir-funcionario` inalterada.
  3. ✅ `.env` recriado na cópia local (URL + `sb_publishable_...` do painel).
  - **A migração para o Supabase está 100% concluída e deployada.**
- **Verificado:** lint limpo, 34/34 testes, build OK (Node 24.18.0 LTS instalado
  via winget nesta sessão). **Smoke test das functions sem credenciais:** `login`
  com matrícula inexistente → 401 "Matrícula ou PIN incorretos." (JWT off e
  acentos OK); `solicitar-reset-pin` → `{ok:true}` (anti-enumeração);
  `trocar-pin` sem token → 401 do gateway (JWT on).
- **Smoke test LOGADO na UI (mesma sessão, master real):** login do master pela
  Edge Function `login` (confirmado na rede: POST em `/functions/v1/login`, sem
  fallback) → painel com as provisórias da Maria; gestão lista 0001/0042/1076;
  histórico da Maria +02:50 (recusada fora da soma); relatório sem relógio →
  gate "importe primeiro". **Teste de ponta a ponta da RPC:** usuário importou o
  PDF real da Lorraine (1076) → relatório saldo oficial **−92:56** → "Oficializar
  e emitir" → "Lançamentos oficializados" sem erro no console → **verificado no
  banco: 89 linhas em `banco_horas_lancamentos`, soma −5.576 min = −92:56 exato,
  período 02/02→03/07** — a transação nova grava certo e a matemática fecha
  PDF→parser→UI→RPC→banco. Console limpo em todas as telas.
- **Não testado (fica para o uso real ou próxima sessão):** lockout com 5 erros
  em conta real (testar numa conta descartável — o ban trava 15 min de verdade)
  e o fluxo trocar/esqueci/resetar PIN pela UI.

### Sessão anterior — revisão de código: desempenho e redução de consumo.
Foco em cortar idas à
rede/requisições ao Supabase e o peso do bundle; onde a lógica pura mudou
(`bancoHoras`), os testes foram atualizados junto.
- **`getUser()` → `getSession()`** onde só precisamos do id (novo helper `idUsuarioAtual`
  em `supabaseClient.js`): `getUser()` faz uma chamada ao servidor Auth a cada uso;
  `getSession()` lê a sessão local. Aplicado em `criarSolicitacao`, `recusarSolicitacao`,
  `escolherOrigem`, `importarDiasRelogio`, `oficializarRelatorio`, `meuFuncionario`. A
  segurança continua na RLS de cada tabela.
- **1 query em vez de 2 ao carregar funcionário**: `meuFuncionario`/`buscarFuncionarioReal`
  agora trazem a jornada embutida (`jornadas(...)` no select do PostgREST) — some o 2º
  round-trip por funcionário.
- **`oficializarRelatorio`**: os N updates de declarações viraram `Promise.all` (eram
  sequenciais, uma ida à rede por decisão).
- **Code-split da importação de PDF**: `ImportarRelogio` virou rota `lazy()`; a `pdfjs-dist`
  (a maior dependência) saiu do bundle inicial. Bundle principal caiu de **952 kB (273 kB
  gzip) para 525 kB (145 kB gzip)**; os ~430 kB da pdfjs só carregam ao abrir a importação.
- Comentários desatualizados corrigidos (HistoricoFuncionario/BaterPonto).
- **`bancoHoras.montarRelatorioHoras`** deixou de recalcular o valor da declaração pela jornada
  e passou a usar o `duracao_min` gravado (com sinal pelo tipo) — mais barato, consistente com a
  convenção e sem divergir se a jornada mudar. Removeu a dependência de `funcionario`/jornada da
  função (assinatura mais enxuta; testes atualizados p/ passar `duracaoMin`).
- **`AuthContext`**: init virou fonte única (`onAuthStateChange` já emite `INITIAL_SESSION`) —
  removeu o `getSession()` separado (era duplo-fetch do funcionário no load) e ignora
  `TOKEN_REFRESHED` (identidade não muda → não re-busca). O trabalho é adiado com `setTimeout(0)`
  para não travar dentro do lock do callback de auth (recomendação do supabase-js).
  `recarregarUsuario` também passou a `getSession`.
- **Verificado:** lint, 34/34, build OK; no navegador (master) painel, histórico (embed de
  jornadas), relatório (montarRelatorioHoras com a nova assinatura) e importação (chunk lazy)
  carregam sem erro; rede confirma 1 query com jornada embutida, pdfjs só na tela de importar, e
  a busca de funcionário no init caiu (2 em dev pelo StrictMode; 1 em produção, contra 2 antes).
- **Nota:** as duplicatas de request em desenvolvimento são só do React StrictMode (não ocorrem
  no build de produção).

### Etapa 6 da migração — gestão de PIN (última etapa da migração). No modelo de
e-mail sintético o PIN é a senha do Supabase Auth.
- **3 Edge Functions novas** (código em `supabase/functions/`, **deployar pelo painel**):
  - `trocar-pin` — usuário logado troca o próprio PIN: confere o PIN atual (re-login),
    valida o novo (6 dígitos, ≠ padrão) e grava via admin; limpa `precisa_trocar_pin`.
  - `solicitar-reset-pin` — **pública** (sem sessão): marca `reset_pin_solicitado` pela
    matrícula; resposta sempre igual (não revela matrículas válidas).
  - `resetar-pin` — só master: volta a senha ao PIN padrão (matrícula 6 díg.), marca
    `precisa_trocar_pin` e limpa `reset_pin_solicitado`; devolve o PIN inicial p/ informar.
- `funcionariosApi.js`: `trocarPin`, `solicitarResetPin`, `resetarPin`, `listarResetsPendentes`.
- `AuthContext.jsx`: novo `recarregarUsuario` (limpa `precisaTrocarPin` após a troca).
- `TrocarPin.jsx` reescrita (real, via Edge Function) com **modo obrigatório no 1º acesso**
  (usuario.precisaTrocarPin → só "Sair" ou trocar; regra de 6 dígitos).
- `LoginMatriculaPin.jsx`: "esqueci meu PIN" chama `solicitarResetPin`; após login com
  `precisaTrocarPin` redireciona para `/perfil/senha` (troca forçada).
- `AprovacaoDivergencias.jsx`: seção "Solicitações de redefinição de PIN" **vinda do banco**
  (`listarResetsPendentes`); botão redefine via `resetarPin` e mostra o PIN inicial.
- **Último mock apagado:** `mockFuncionarios.js` — **não há mais nenhum mock no projeto**.
- **Verificado na UI (sem as functions deployadas ainda):** app carrega sem imports quebrados,
  painel e `/perfil/senha` renderizam, `listarResetsPendentes` consulta o banco sem erro, e as
  **3 validações client-side** da troca ("6 dígitos", "≠ padrão", "não coincidem") barram antes
  de chamar o servidor. Lint, 34/34, build OK.
- **Pendente do usuário:** deployar as 3 Edge Functions pelo painel para os fluxos que batem no
  servidor (trocar/esqueci/reset) funcionarem de ponta a ponta.
- **Migração concluída** após o deploy. Próximo bloco: **revisão de código** focada em desempenho
  e redução de consumo de créditos.

### Etapa 5 da migração — relógio importado + conflitos + relatório oficial no banco.
- Novo `relogioApi.js` (tabela `relogio_ponto_dias` + ledger `banco_horas_lancamentos`):
  `importarDiasRelogio` (upsert por `funcionario_id,data` — reimportar substitui o dia),
  `listarDiasRelogio`, `diasComRelogio(ids)` (busca em lote → `Set` de `"funcionarioId|DD/MM/AAAA"`
  para o painel detectar conflito sem carregar a jornada de cada um), `oficializarRelatorio`
  (regrava o ledger + marca as declarações como `oficial`), `brParaIso`/`isoParaBr`.
- `jornada.js`: novo `calcularSaldoRelogio(funcionario, dias)` **puro** (dias no formato do banco);
  cobre jornada fixa (saldo por dia) e semanal (saldo por semana vs. meta).
- `relatorio.js` reescrito **async**: `relatorioFuncionario(matricula)` junta funcionário +
  declarações + dias do relógio do Supabase e reconcilia via `bancoHoras.montarRelatorioHoras`.
- Telas migradas para o banco: `ImportarRelogio` (grava em `relogio_ponto_dias`),
  `HistoricoFuncionario` (relógio via `listarDiasRelogio`), `RelatorioHoras`
  (`oficializar` grava `banco_horas_lancamentos` e oficializa as declarações), e
  `AprovacaoDivergencias` (conflito = `diasComRelogio` do banco, não mais mock).
- **Mocks apagados:** `mockRelogioPonto.js` e `mockSolicitacoes.js` (órfãos). Sobrou só
  `mockFuncionarios.js` (usado pelo "esqueci/trocar PIN" — cai na Etapa 6).
- **Verificado na UI (logado como master real):** painel carrega os pendentes do Supabase e
  classifica certo (declaração da Maria 0042 10/07 +01:30 como **notificação**, pois não há
  relógio no dia); relatório da Maria roda toda a cadeia async → gate "importe o relógio";
  histórico mostra saldo **+01:30** (recusada de 09/07 fora da soma) e "sem relógio importado".
  Sem erros no console. Lint, 34/34, build OK. (O caminho populado conflito→oficializar grava
  em `banco_horas_lancamentos`; ver de ponta a ponta importando um PDF real do relógio.)
- **Transitório:** gestão de PIN (trocar/esqueci/reset) ainda no fluxo antigo — **Etapa 6**
  (nova Edge Function).

### Etapa 4 da migração — solicitações no banco.
- Novo `solicitacoesApi.js`: `criarSolicitacao` (insert como o próprio funcionário),
  `listarPendentes` (join `funcionarios!funcionario_id(...)` — o hint da FK é OBRIGATÓRIO
  porque `decidido_por` também aponta p/ funcionarios e o PostgREST fica ambíguo),
  `recusarSolicitacao`, `escolherOrigem`, `listarDoFuncionario`. **Convenção:** `duracao_min`
  é SEMPRE calculado no envio (app conhece a jornada) e gravado positivo; telas só exibem.
- `funcionariosApi.js`: `meuFuncionario()` e `buscarFuncionarioReal(matricula)` — carregam
  funcionário + jornadas do banco no formato do app (jornadaSemanal/cargaSemanal).
- Telas migradas: `BaterPonto` (envia p/ banco; calcula minutos no envio, incl. saída
  antecipada e dia inteiro), `AprovacaoDivergencias` (pendentes do banco; recusar real;
  "Limpar notificação" ainda só local; conflitos só na etapa 5, relógio mock vazio),
  `HistoricoFuncionario` (funcionário + lançamentos do banco; somas de `duracaoMin`).
- **Verificado:** RLS via script (Maria insere/só vê as dela; update dela bloqueado; master
  vê join e recusa) e UI smoke (Maria envia 01:30 → painel do master mostra → histórico
  saldo +01:30 com a recusada de teste fora da soma). Lint, 34/34, build OK.
- **Transitório:** relógio importado/relatório oficial ainda mock (etapa 5); seção de reset
  de PIN do painel ainda mock (etapa 6). Sobrou 1 registro recusado de teste (2h, 09/07) no
  histórico da Maria — sem política de DELETE em solicitacoes (proposital).

### Etapa 3 da migração — Gestão de funcionários real.
- `funcionariosApi.js` ganhou `listarFuncionarios`, `definirAtivoFuncionario` (updates diretos,
  RLS de master) e `excluirFuncionario` (via Edge Function).
- **Edge Function `excluir-funcionario`** (deployada; código em `supabase/functions/...`):
  só master; recusa excluir a si próprio e masters; apaga o auth user → cascata leva
  funcionarios/jornadas/solicitações.
- `GestaoFuncionarios.jsx` reescrita: lista do banco (0001/0042/1076 reais, mocks sumiram),
  desativar/reativar com update real, exclusão pela função.
- **Verificado:** listagem real na tela; desativar → INATIVO na tela+banco e login barrado
  (AuthContext recusa `ativo=false`); reativar OK; exclusão do descartável 9999 — proteção de
  master recusada ✅, linha apagada por cascata ✅, login do excluído recusado ✅.
- **Processo (pedido do cliente):** NÃO sincronizar mais com OneDrive (só local); revisão de
  código/otimização fica para DEPOIS de todas as etapas.
- **Transitório:** Histórico/solicitações/relógio ainda em mocks. Próximas etapas: (4) solicitações
  no banco; (5) relógio importado + histórico/relatório; (6) gestão de PIN (Edge Function).

### Etapa 2 da migração — cadastro real de funcionário (Edge Function).
- **Edge Function `criar-funcionario`** (código em `supabase/functions/criar-funcionario/index.ts`,
  deployada pelo painel): valida que o chamador é master (token + `is_master`), cria o auth user
  (`matricula@ponto.interno`, senha = matrícula com 6 dígitos via padStart), insere em
  `funcionarios` (com rollback do auth user se falhar) e grava as linhas de `jornadas` (fixa) ou
  `meta_semanal_minutos`/`dias_meta` (semanal).
- **App ligado nela:** novo `src/lib/funcionariosApi.js` (`criarFuncionario` via
  `supabase.functions.invoke`); `CadastroFuncionario.jsx` agora salva de verdade — banner de
  sucesso mostra o **PIN inicial** para o master informar ao funcionário.
- **Verificado ponta a ponta:** via script (Maria 0042 criada, jornada 7 linhas, login 000042 OK)
  e via TELA (Lorraine **1076** criada com jornada 8h seg–sex → banner "PIN inicial: 001076" →
  login da Lorraine OK; matrícula duplicada → erro amigável). Lint, 34/34, build OK.
- **Funcionários REAIS no banco:** 0001 master (PIN 000000), 0042 Maria (PIN inicial 000042),
  1076 Lorraine (PIN inicial 001076) — todos `precisa_trocar_pin=true` exceto o master.
- **Transitório:** a *listagem* (Gestão de funcionários) e o resto dos dados ainda leem os MOCKS —
  os recém-criados não aparecem lá ainda. Próximas etapas: migrar leitura de funcionários/gestão,
  depois solicitações + relógio + histórico, depois gestão de PIN.

### Supabase — infraestrutura + Etapa 1 da migração (login real).
- **Infra pronta (no painel Supabase):** projeto criado, `.env` preenchido (URL + publishable key
  `sb_publishable_...`), `schema.sql` rodado (6 tabelas + RLS), Auth configurado (Email ligado,
  Confirm email desligado, minimum password length = 6, travado pelo Supabase). **Primeiro master:**
  auth user `0001@ponto.interno` (PIN **`000000`**) + linha em `funcionarios` (is_master, ativo).
  UID `3aca6c3f-cbc2-40aa-a84a-05b1127abaa8`.
- **Modelo de auth: (A) e-mail sintético** — matrícula+PIN vira
  `signInWithPassword({ email: 'matricula@ponto.interno', password: pin })`.
- **Código migrado (Etapa 1):** `AuthContext.jsx` usa `supabase.auth` (getSession/onAuthStateChange,
  `entrar`, `logout`) e lê `funcionarios` (nome/is_master); `RotasProtegidas.jsx` respeita
  `carregando`; `LoginMatriculaPin.jsx` faz login real. **Verificado:** login 0001/000000 → painel;
  **F5 mantém a sessão** (resolve o problema antigo); logout e senha-errada OK. Lint, 34/34, build OK.
- **Ainda em mocks (transitório):** todo o resto dos dados (funcionários, solicitações, relógio,
  banco de horas). Próximas etapas: **cadastro de funcionário** (precisa de Edge Function),
  migrar os dados módulo a módulo, e **gestão de PIN** (o "trocar/esqueci PIN" e o forçar-troca
  foram removidos da tela de login por ora — voltam com a Edge Function de PIN).

### Reconciliação relógio + app com conflitos no painel (itens 2, 5, 7 + relatório-extrato).
- **Saldo reconciliado** (`relatorio.js` `relatorioFuncionario`, usa `bancoHoras.montarRelatorioHoras`):
  saldo = **saldo do relógio (todos os dias) + declarações do app dos dias que o relógio NÃO tem**.
  Declaração num dia que o relógio JÁ tem = **conflito** (não conta em dobro; vale o relógio por
  padrão). O histórico mostra esse saldo e quantos conflitos faltam decidir.
- **Painel** (`AprovacaoDivergencias.jsx`) virou notificação (item 5): **Conflitos** (com escolha
  Banco de Horas × APP + Recusar) e **Notificações** (com "Limpar notificação"). `analisarDeclaracao`
  detecta conflito = mesmo dia consta no relógio. Helpers em `mockSolicitacoes`: `resolverConflito`,
  `recusarSolicitacao`, `limparNotificacao`.
- **Relatório** (`RelatorioHoras.jsx`) virou **extrato limpo** (item 6): saldo oficial + extrato do
  relógio por dia (data · entrada · saída · previsão · total) — sem o comparativo item-a-item.
- **Item 2**: dia sem nada declarado no app não desconta pelo app; o desconto de ausência vem do
  relógio (PDF).
Verificado na UI: painel com conflito (07/07: relógio +01:00 × app +10:00) + notificação (20/03
falta −08:00); escolher APP resolve o conflito; histórico e relatório mostram **+02:00** conciliado.
34/34 testes, lint, build OK.

### Ajustes de refino (itens 1, 3, 4, 6 do feedback do cliente).
1. **Carga semanal só conta os dias permitidos** (`saldoRelogioSemanal`): trabalho fora da faixa
   (ex.: fora de seg–sex) não entra na meta.
3. **`BaterPonto.jsx`**: removido o subtítulo "Comunicar ao master".
4. **Falta parcial vira "Hora da saída"** (jornada fixa): o funcionário informa a hora em que saiu
   e a falta é calculada pela jornada do dia (`descontoSaidaAntecipada` em `jornada.js`). Ex.: jornada
   08–17, saiu 16:00 → falta 01:00. Jornada flexível mantém "Horas de falta".
6. **Detalhe do relógio no histórico** (`LinhaRelogio`): agora mostra data · entrada · saída · prev. · total.
Verificado no navegador (subtítulo removido; saída 16:00 → falta 01:00). 34/34 testes, lint, build OK.
> **Pendente de alinhamento (itens 2, 5, 7 + reformatar o relatório):** redefinir o **saldo
> provisório = relógio + app** com **notificação de conflito** ao master (escolher Banco de Horas ×
> APP, aceitar/recusar) e o painel virar só notificação ("Limpar notificação"). Precisa fechar a
> regra de "coincidência" antes de implementar.

### Jornada de carga horária semanal (flexível). Novo tipo de jornada, além da fixa por dia:
- **Cadastro** (`CadastroFuncionario.jsx`): toggle "Jornada fixa por dia" × "Carga horária semanal".
  No modo semanal informa-se a **meta de horas na semana** + os **dias em que pode cumpri-la**
  (padrão seg–sex). Salva `cargaSemanal: { metaMinutos, diasPermitidos }` (e `jornadaSemanal: null`).
- **Banco de horas por semana** (`mockRelogioPonto.saldoRelogioFuncionario`): agrupa o relógio por
  semana (seg–dom); saldo = **trabalhado − meta**. Retorna `modo: "semanal"` (detalhe por semana);
  o histórico e o relatório oficial renderizam a versão semanal.
- **Faltas na flexível** (`jornada.js` `descontoFaltaFuncionario`, novo `semanaDe`): dia inteiro =
  **meta ÷ nº de dias**; parcial = horas informadas. Callers (`saldoFuncionario`, `bancoHoras`,
  histórico, aprovações) passaram a receber o `funcionario` (não só `jornadaSemanal`).
- **`RelatorioHoras.jsx`** ajustada à nova assinatura + modo semanal (saldo oficial = meta da
  semana; declarações informativas). Schema: `funcionarios.tipo_jornada`/`meta_semanal_minutos`/`dias_meta`.
Verificado no navegador ponta a ponta: cadastro flexível (meta 20h) → relógio 18h → histórico e
relatório oficial mostram semana 06/07–12/07 = **−02:00**. 31/31 testes, lint, build OK.
> Suposições (ajustáveis): todos os dias trabalhados na semana somam para a meta; falta de dia
> inteiro = meta ÷ dias permitidos. Conciliação item-a-item de declarações na flexível ficou
> simplificada (a meta semanal já é a fonte).

### Etapa 2 — "Gerar relatório de horas" (conciliação oficial). Nova tela
`RelatorioHoras.jsx` (rota `/master/funcionarios/:matricula/relatorio`), acessível pelo botão
no histórico:
- **Exige o PDF do relógio** (se `relogio.dias === 0`, mostra o gate "importe primeiro").
- Para cada declaração, mostra o **comparativo declarado × relógio** (com divergência quando
  passa de ±10 min) e o master **escolhe a origem** por item (padrão = Relógio, o oficial).
- **Saldo oficial** = saldo geral do relógio (todos os dias) + faltas de dias que o relógio
  não lista (pela jornada) + ajustes onde o master escolheu o APP. Sem contar em dobro.
- **Oficializar e emitir** grava o valor aprovado, marca os lançamentos como `oficial` e imprime.

Lógica em `bancoHoras.js` → `montarRelatorioHoras` (5 testes: 5h declaradas viram o que o
relógio mostra; falta coberta não conta em dobro; falta sem relógio pela jornada; hora extra
sem batida = 0; soma dias não declarados). Verificado no navegador: gate, rota e botão. O
relatório POPULADO só dá para ver importando um PDF real (o parser já lê o oficial da 1076).
27/27 testes, lint, build OK.

### Modelo provisório × oficial (Etapa 1 do novo fluxo de aprovação). Redefinição de como
a declaração vira banco de horas:
- A declaração do funcionário (hora extra / falta) **entra PROVISÓRIA no histórico na hora**
  (status `provisorio`) — só notifica o master, sem exigir aprovação.
- O **painel do master** (`AprovacaoDivergencias.jsx`) virou notificação: lista as declarações
  provisórias, com **Recusar** apenas (sumiu o "Confirmar"). A oficialização será na geração
  do relatório.
- O **histórico** (`HistoricoFuncionario.jsx`) mostra **saldo provisório** com aviso de que o
  valor oficial sai na conciliação com o relógio. Status dos lançamentos: `provisorio` /
  `oficial` / `recusada`.
- `mockSolicitacoes.js`: status inicial `provisorio`; novo `valorDeclaracaoMin`; `saldoFuncionario`
  conta tudo que não foi recusado + flag `temProvisorio`.
- **Regra confirmada (a oficializar na Etapa 2):** o **relógio de ponto é sempre o valor
  oficial**; a declaração do app é provisória e o PDF sobrescreve (ex.: 5h declaradas viram 1h
  se o relógio só mostra 1h). Margem de ±10 min; falta em dia sem relógio usa a jornada
  cadastrada; aviso quando app diverge do relógio.
Verificado no navegador (painel provisório + Recusar + histórico provisório), 27/27 testes,
lint, build OK.
> **Próximo (Etapa 2):** fluxo "Gerar relatório de horas" — exige o PDF, mostra o comparativo
> APP × relógio por lançamento, master escolhe APP/Relógio (padrão relógio), oficializa e emite.
> A lógica pura já está pronta em `bancoHoras.js` (+ testes).

### Fixes de coerência (Task 1).
- **Órfãos removidos:** `mockDivergencias`, `mockMarcacoesApp`, `matchMarcacoes`,
  `reconciliarMarcacao` (+ testes) — restos da reconciliação app×relógio antiga.
- **Configurações** (`ConfiguracoesMaster.jsx`) reescrita: era sobre "divergências" e um
  "auto-apply/última chance" que não existe mais; virou um lembrete simples para revisar
  solicitações (sem auto-aprovação — hora extra/falta são sempre confirmadas à mão).
- **Cadastro de jornada** (`CadastroFuncionario.jsx`): agora exige que cada dia seja **folga
  OU tenha os 4 horários**. Antes, um dia útil deixado em branco passava com carga 0 e a
  falta de dia inteiro descontava 0 silenciosamente.
- **Dias incompletos no relógio:** o histórico agora marca em âmbar os dias com **batida
  ímpar** (esquecimento — o trabalhado sai subestimado), para o master conferir.
Verificado no navegador (Configurações e validação do Cadastro), 22/22 testes, lint, build OK.
> Pendente de decisão: **falta em dobro** (declaração no app debita E o relógio também reflete
> a ausência). Ainda em aberto.

### Sessão anterior — correção crítica do parser do relógio (testado com PDF oficial): Testando com o
relatório real (Betha/Pontual, Prefeitura de Floraí, matrícula 1076), descobrimos que o
`pdfjs` extrai as colunas na ordem do CONTEÚDO, não visual — cada batida sai como
`"11 - CMEI... ENTRADA/SAÍDA 08:02"` (hora no FIM), o rótulo `"Funcionário:"` vem por
último e o período usa `"até"`. O parser antigo esperava a hora no início → dava
**matrícula null e 0 batidas** (o app NÃO importaria o relatório oficial). `parseRelogioPdf.js`
foi reescrito para ser **tolerante à ordem das colunas** (extrai a hora onde estiver, tira
tipo e hora e o resto é o relógio; acha matrícula/nome mesmo com o rótulo no fim; período
aceita "a" ou "até"). Resultado no PDF real: matrícula 1076, 89 dias, 176 batidas, período
02/02→06/07 — tudo correto. O `__fixtures__/relatorio-marcacoes-exemplo.txt` foi convertido
para o formato REAL (antes estava num formato que nunca ocorre) e o teste agora trava a
correção de verdade. 35/35 testes, lint limpo, build OK.
> Como testar de novo: `node scratchpad/testar_ponto.mjs` extrai via pdfjs e roda o parser
> real sobre um PDF (não dá pra automatizar o upload na tela; o parser foi validado direto).

**Saldo final conciliado (relógio do PDF + app).** O relatório individual agora fecha o
banco de horas somando dois lados:
- **Saldo do relógio (PDF):** para cada dia importado, `trabalhado − carga horária prevista`
  (novo `minutosTrabalhados`/`saldoRelogioDiaMinutos` em `jornada.js`; `saldoRelogioFuncionario`
  em `mockRelogioPonto.js`, com `detalhe` por dia). Trabalhado = pares entrada/saída das batidas.
- **Saldo aprovado no app:** extras − descontos de falta (já existente).
- **Saldo final = relógio + app.** Ex. do cliente: relógio −10h + app +5h = **−5h**.

`HistoricoFuncionario.jsx` mostra o saldo final em destaque, os dois lados, o detalhe das
batidas do relógio por dia (batidas, trabalhado/previsto, saldo do dia) e os lançamentos do
app — tudo no relatório impresso, para apresentar ao funcionário. Se o relógio ainda não foi
importado, o final considera só o app e avisa. Verificado: cálculo combinado na instância viva
reproduz o exemplo do cliente (−10 +5 = −5); lado do app e ramo "sem relógio" verificados no
navegador. Lint limpo, 35/35 testes, build OK.
> Nota: o combinado relógio+app na PÁGINA só dá para ver importando um PDF real (dados do
> relógio não são injetáveis por script). A matemática está coberta por testes + módulo vivo.

### Sessão anterior — falta vira débito no banco de horas (considera a jornada):
A falta tem
**escopo** na tela do funcionário (`BaterPonto.jsx`):
- **Dia inteiro** → debita a carga horária cadastrada daquele dia da semana (ex.: 8h).
- **Saída antecipada (parcial)** → campo "Horas de falta" (HH:MM); debita só essas horas.

Novo `src/lib/jornada.js` (+ `jornada.test.js`): `cargaHorariaDiaMinutos`, `diaSemanaDeData`,
`descontoFaltaMinutos`. O `saldoFuncionario` (`mockSolicitacoes.js`) passou a devolver
**saldo líquido** = horas extras aprovadas − descontos de falta (pode ser negativo). O
histórico (`HistoricoFuncionario.jsx`) mostra o **saldo de banco de horas** em destaque +
quadros de extras/descontos/nº de faltas, e o impacto (+/−HH:MM) por lançamento; o card de
aprovação (`AprovacaoDivergencias.jsx`) mostra "Impacto no banco de horas" antes de confirmar.
Verificado ponta a ponta: extra 03:00 + falta parcial 02:00 + falta dia inteiro (8h) →
saldo **−07:00**. Lint limpo, 32/32 testes, build OK.

**Pendente combinado:** o saldo declarado deve ser **comparado com o saldo impresso do
relógio de ponto** e conciliado na somatória final — falta definir de onde vem esse número
(parsear do PDF do relógio ou o master digitar). Ver abaixo.

### Sessão anterior — histórico e saldo de horas por funcionário:
Antes, ao confirmar/recusar, a
solicitação só sumia — não havia como consultar o passado. Agora:
- Nova tela `HistoricoFuncionario.jsx` (rota `/master/funcionarios/:matricula`): **saldo
  de horas extras aprovadas** (soma), **nº de faltas aprovadas**, e a **lista de
  lançamentos** (todos os status, mais recentes primeiro). Botão **"Emitir relatório"** =
  impressão do navegador (`window.print()`), com nav/botões escondidos via `print:hidden`.
- Acesso: botão **"Histórico"** em cada card da **Gestão de funcionários** (inclusive
  master e inativos, p/ emitir relatório de quem saiu) + link **"Histórico do funcionário"**
  em cada card de aprovação.
- Helpers novos: `mockSolicitacoes.js` ganhou `listarSolicitacoesFuncionario` e
  `saldoFuncionario`; `horario.js` ganhou `formatarDuracao(minutos)` (aceita >24h).
- **Regra do saldo:** naquela sessão a falta só contava; na sessão seguinte virou débito
  real considerando a jornada (ver acima).
Verificado no navegador pelo fluxo real. Lint limpo, testes e build OK.

### Sessão anterior — fim da reconciliação app×relógio + comparativo no painel:
Como o funcionário não
bate mais ponto no app, a conciliação marcação-a-marcação (cards "Usar relógio / Usar
app / Definir") foi **removida** do painel do master. No lugar:
- A importação (`ImportarRelogio.jsx`) parou de gerar divergências; agora **guarda as
  batidas do relógio por matrícula+data** em `mockRelogioPonto.js`.
- Cada solicitação no painel (`AprovacaoDivergencias.jsx`, agora intitulado
  **"Aprovações"**) mostra um **comparativo com o relógio**: hora extra com presença no
  dia = OK (verde, lista as batidas); hora extra sem batidas = conflito; falta com
  batidas no dia = conflito (esteve presente); falta sem batidas = coerente; sem
  relatório importado = neutro.
- Painel **compactado** para caber tudo numa tela (header numa linha, cards menores).
Verificado no navegador (3 estados do comparativo + confirmar), lint limpo, 24/24 testes, build OK.

### Sessão anterior — nova lógica do funcionário (tela de bater ponto):
As 4 batidas saíram. A tela
(`BaterPonto.jsx`) virou um formulário de comunicação ao master com duas abas:
- **Hora extra:** data (DD/MM/AAAA), duração (HH:MM) e justificativa opcional.
- **Falta:** data e justificativa opcional.

Cada envio empilha em `mockSolicitacoes.js` (`SOLICITACOES_MOCK`, tipo
`hora_extra`/`falta`, status `pendente`). No painel do master
(`AprovacaoDivergencias.jsx`) há a seção **"Solicitações de funcionários"**: mostra
o valor declarado e a justificativa, com **Confirmar e lançar** / **Recusar** (a
comparação contra o relógio é feita a olho pelo master — "comparativo grotesco").
O relógio de ponto físico passou a ser a fonte real das horas; sem batidas no app,
a reconciliação trata como "app vazio → usa relógio". Verificado no navegador
(envio de hora extra + falta pelo 0042, confirmação pelo master), lint limpo,
24/24 testes, build OK.

### Sessão anterior — correções da revisão de código:
1. **Dados de demo coerentes** (`mockFuncionarios.js`): funcionárias 0042 e 1076 agora existem com jornada — a importação funciona para elas.
2. **Batidas extras não somem** (`ImportarRelogio.jsx`): marcações do relógio além das 4 esperadas viram divergência (`marcacao_relogio_nao_classificada`).
3. **Batida em dia de folga vira pendência** (`ImportarRelogio.jsx`): motivo `marcacao_em_dia_sem_jornada`.
4. `versao` não usado → `useReducer` (`GestaoFuncionarios.jsx`).
5. Fast Refresh: `useAuth`+contexto movidos para `src/lib/auth.js`; `AuthContext.jsx` só provider.
6. Helpers de horário duplicados → `src/lib/horario.js` (+ `horario.test.js`).
7. Também corrigido no pipeline anterior: `extrairTextoPdf.js` usava `documento.destroy()` (não existe no pdfjs 6.1.200) → agora `loadingTask.destroy()`.

## Pendências da revisão — TODAS RESOLVIDAS em 11/07/2026
- ✅ **Item 7 — Design tokens:** paleta única em `@theme` no `index.css` (17 tokens
  semânticos: tinta, grafite, dourado, erro, sucesso, ...); as 464 cores hex inline
  viraram `var(--color-*)`. Ícones lucide: prop `color=` virou `style` (o
  `stroke=currentColor` herda a var — atributo SVG não aceita `var()`). Zero hex
  fora do index.css; visual idêntico (verificado no navegador). Lint, 34/34, build OK.
- ✅ **Acessibilidade:** todos os pares label+campo com `htmlFor`/`id` (login, trocar
  PIN, bater ponto, cadastro, configurações; verificado programaticamente — clicar
  no label foca o campo); `aria-label` nos inputs de hora da jornada (TimeField) e
  no campo de minutos da meta; `aria-pressed` nos toggles (tipo de falta, dias da
  meta); anel de foco global `:focus-visible` dourado no index.css (o `outline-none`
  das classes continua valendo para clique de mouse). Não havia botão só-ícone sem
  texto no app.
- ✅ **`vite.config.js` sem `base`:** resolvido por documentação — o código já usa
  `import.meta.env.BASE_URL` nos assets do pdfjs; quando o deploy tiver subpath,
  buildar com `vite build --base=/subpath/` E adicionar `basename` no BrowserRouter.
  Não fixamos `base` relativo no config porque quebraria os assets em rotas
  aninhadas do router.
- **Etapa 2 do relatório (UI):** `bancoHoras.js` já tem `montarRelatorioHoras` (comparativo por
  lançamento, escolha APP/Relógio, saldo oficial) testado; falta a TELA "Gerar relatório de horas"
  que usa isso, exige o PDF e oficializa. Foi interrompida a meio no build; retomar.

## Próximo grande bloco: migração para o Supabase
**Feito:** `sql/schema.sql` — DDL completo (funcionarios, jornadas, solicitacoes,
relogio_ponto_dias, banco_horas_lancamentos, configuracoes) + RLS + `is_master()` + triggers,
consistente com o seed do master. Resolve o F5-apaga-tudo quando o app for ligado nele.

**Decisão pendente (trava a próxima etapa) — modelo de autenticação** (login é matrícula+PIN,
não e-mail):
- **(A) recomendada:** e-mail sintético `matricula@ponto.interno` + PIN como senha no Supabase
  Auth → `signInWithPassword` dá sessão real + RLS via `auth.uid()`; lockout customizado vira
  Edge Function. Mais simples, menos código de segurança próprio.
- **(B):** `pin_hash` (pgcrypto) + Edge Function que emite a sessão. Mantém lockout no banco.

**Depois da decisão + projeto Supabase criado (URL/anon key no `.env`):** trocar os mocks por
queries; Edge Functions de login (com lockout `tentativas_falhas`/`bloqueado_ate`), troca/reset
de PIN, e **oficialização do relatório** (grava `solicitacoes.status='oficial'` + `valor_aprovado_min`
e insere em `banco_horas_lancamentos` de forma atômica). Sessão via `supabase.auth`
(getSession/onAuthStateChange). `criado_em` sempre `now()` do servidor.
> ATENÇÃO ao ligar: `supabaseClient.js` lança erro se `VITE_SUPABASE_URL`/`ANON_KEY` faltarem —
> não importar esse módulo em nenhuma tela até o `.env` estar preenchido, senão o app quebra.
