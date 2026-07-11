// Edge Function: login
// ---------------------------------------------------------------------------
// Login por matrícula + PIN com LOCKOUT NO SERVIDOR (o PIN tem só 6 dígitos —
// sem isso, força-bruta é viável). Fluxo:
//   1. valida a entrada (sem sessão — deployar com verify_jwt = false);
//   2. se a matrícula existir e estiver em `bloqueado_ate`, recusa já;
//   3. tenta signInWithPassword (e-mail sintético matricula@ponto.interno);
//   4. errou: incrementa `tentativas_falhas`; na 5ª falha grava `bloqueado_ate`
//      (15 min) E aplica ban no auth user (ban_duration) — o ban é checado pelo
//      próprio GoTrue, então bloqueia até quem tentar chamar signInWithPassword
//      DIRETO com a anon key, driblando esta função;
//   5. acertou: zera os contadores, confere `ativo` e devolve a sessão
//      (access_token + refresh_token) para o app usar em setSession.
//
// A mensagem de erro de credencial é sempre a mesma (não revela se a matrícula
// existe). A mensagem de bloqueio só aparece depois de 5 falhas na PRÓPRIA
// matrícula — nesse ponto quem tenta já sabe que ela existe, não há vazamento.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.110.0";

const MAX_TENTATIVAS = 5;
const BLOQUEIO_MINUTOS = 15;
const ERRO_CREDENCIAL = "Matrícula ou PIN incorretos.";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });
}

function msgBloqueio(ate: Date) {
  const min = Math.max(1, Math.ceil((ate.getTime() - Date.now()) / 60000));
  return `Muitas tentativas incorretas. Tente novamente em ${min} minuto${min > 1 ? "s" : ""}.`;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json(405, { error: "Método não permitido" });

  const url = Deno.env.get("SUPABASE_URL")!;
  const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

  let body: any;
  try { body = await req.json(); } catch { return json(400, { error: "JSON inválido." }); }
  const matricula = String(body?.matricula ?? "").trim();
  const pin = String(body?.pin ?? "");
  if (!matricula || !pin) return json(400, { error: ERRO_CREDENCIAL });

  const admin = createClient(url, service);
  const { data: func } = await admin
    .from("funcionarios")
    .select("id, ativo, tentativas_falhas, bloqueado_ate")
    .eq("matricula", matricula)
    .maybeSingle();

  // 2. Já bloqueado? Recusa sem nem tentar (não alimenta o contador).
  if (func?.bloqueado_ate) {
    const ate = new Date(func.bloqueado_ate);
    if (ate.getTime() > Date.now()) return json(429, { error: msgBloqueio(ate) });
  }

  // 3. Tenta autenticar (cliente anônimo próprio — não persiste sessão aqui).
  const verificador = createClient(url, anon);
  const { data: sessao, error: loginErr } = await verificador.auth.signInWithPassword({
    email: `${matricula}@ponto.interno`,
    password: pin,
  });

  if (loginErr || !sessao?.session) {
    // 4. Falhou. Se a matrícula existe, conta a tentativa; na 5ª, trava.
    if (func) {
      const falhas = (func.tentativas_falhas ?? 0) + 1;
      if (falhas >= MAX_TENTATIVAS) {
        const ate = new Date(Date.now() + BLOQUEIO_MINUTOS * 60000);
        await admin.from("funcionarios")
          .update({ tentativas_falhas: 0, bloqueado_ate: ate.toISOString() })
          .eq("id", func.id);
        // Ban no GoTrue: bloqueia signInWithPassword na fonte, inclusive
        // chamadas diretas com a anon key que não passem por esta função.
        await admin.auth.admin.updateUserById(func.id, { ban_duration: `${BLOQUEIO_MINUTOS}m` });
        return json(429, { error: msgBloqueio(ate) });
      }
      await admin.from("funcionarios")
        .update({ tentativas_falhas: falhas })
        .eq("id", func.id);
    }
    return json(401, { error: ERRO_CREDENCIAL });
  }

  // 5. Autenticou. Inativo não entra (mesma mensagem — não revela o estado).
  if (!func || !func.ativo) return json(401, { error: ERRO_CREDENCIAL });

  if ((func.tentativas_falhas ?? 0) > 0 || func.bloqueado_ate) {
    await admin.from("funcionarios")
      .update({ tentativas_falhas: 0, bloqueado_ate: null })
      .eq("id", func.id);
  }

  return json(200, {
    ok: true,
    access_token: sessao.session.access_token,
    refresh_token: sessao.session.refresh_token,
  });
});
