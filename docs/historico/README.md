# Histórico da conversa (migração para o Supabase)

Este diretório guarda o registro das sessões de trabalho com o Claude Code para
poder retomar de qualquer máquina.

- **`conversa-migracao-supabase.jsonl`** — transcrição bruta da conversa (formato
  JSONL do Claude Code, uma mensagem por linha). É para **leitura/consulta**; não
  é um arquivo que o Claude Code reabra automaticamente como sessão em outra
  máquina (o app indexa as sessões por um hash do caminho do projeto, que muda
  por usuário/máquina).

## Como retomar o trabalho

O **handoff prático** é o [`RESUMO_PROJETO.md`](../../RESUMO_PROJETO.md) na raiz:
ele descreve, em ordem (mais recente no topo), tudo o que foi feito em cada etapa,
o que está verificado e o que falta.

### Estado no fim desta sessão
- **Etapas 1–6 concluídas no código** (login, cadastro, gestão de funcionários,
  solicitações, relógio/relatório oficial e gestão de PIN — tudo no Supabase). Não
  há mais nenhum mock no projeto.
- **Pendente:** deployar pelo painel do Supabase as **3 Edge Functions de PIN** da
  Etapa 6 (`trocar-pin`, `solicitar-reset-pin`, `resetar-pin`, em
  `supabase/functions/`) para os fluxos de trocar/esqueci/reset baterem no servidor.
  As demais Edge Functions (`criar-funcionario`, `excluir-funcionario`) já estão no ar.
- Depois disso: revisão de código focada em desempenho e redução de consumo de créditos.

### Para rodar o projeto
Ver a seção "Como rodar" do `RESUMO_PROJETO.md`. Em resumo:

```
npm install
npm run dev     # Vite, porta 5173
npm test        # vitest
npm run lint    # oxlint
npm run build
```

> **Importante:** o `.env` (URL + publishable key do Supabase) **não** vai para o
> repositório (está no `.gitignore`). Para rodar em outra máquina é preciso
> recriar o `.env` com as variáveis `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`
> (a *publishable/anon key*, que é pública). A chave **service_role/secret** nunca
> fica em arquivo — ela só é injetada no painel do Supabase nas Edge Functions.
