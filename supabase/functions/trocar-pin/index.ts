// Edge Function: trocar-pin
// ---------------------------------------------------------------------------
// Troca de PIN feita pelo PRÓPRIO usuário logado (voluntária ou obrigatória no
// 1º acesso). No modelo de e-mail sintético o PIN é a senha do Supabase Auth.
//   1. confere que quem chamou está logado;
//   2. confere o PIN atual (re-login com a matrícula do chamador);
//   3. valida o novo PIN (6 dígitos, diferente do PIN padrão da matrícula);
//   4. grava a nova senha (admin) e limpa `precisa_trocar_pin`.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.110.0";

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

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json(405, { error: "Método não permitido" });

  const url = Deno.env.get("SUPABASE_URL")!;
  const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

  // 1. Quem chamou precisa estar logado.
  const authHeader = req.headers.get("Authorization") ?? "";
  const asCaller = createClient(url, anon, { global: { headers: { Authorization: authHeader } } });
  const { data: { user }, error: userErr } = await asCaller.auth.getUser();
  if (userErr || !user) return json(401, { error: "Não autenticado." });

  const admin = createClient(url, service);
  const { data: eu } = await admin
    .from("funcionarios").select("matricula, ativo").eq("id", user.id).maybeSingle();
  if (!eu || !eu.ativo) return json(403, { error: "Cadastro não encontrado ou inativo." });

  // 2. Valida a entrada.
  let body: any;
  try { body = await req.json(); } catch { return json(400, { error: "JSON inválido." }); }
  const pinAtual = String(body?.pinAtual ?? "");
  const novoPin = String(body?.novoPin ?? "");

  const pinPadrao = eu.matricula.length >= 6 ? eu.matricula : eu.matricula.padStart(6, "0");
  if (!/^\d{6}$/.test(novoPin)) return json(400, { error: "O novo PIN deve ter 6 dígitos numéricos." });
  if (novoPin === pinPadrao) return json(400, { error: "Escolha um PIN diferente do PIN padrão da matrícula." });

  // 3. Confere o PIN atual re-autenticando (não afeta a sessão do app).
  const verificador = createClient(url, anon);
  const { error: loginErr } = await verificador.auth.signInWithPassword({
    email: `${eu.matricula}@ponto.interno`,
    password: pinAtual,
  });
  if (loginErr) return json(400, { error: "PIN atual incorreto." });

  // 4. Grava a nova senha e limpa a flag de troca obrigatória.
  const { error: updErr } = await admin.auth.admin.updateUserById(user.id, { password: novoPin });
  if (updErr) return json(400, { error: "Falha ao atualizar o PIN: " + updErr.message });
  await admin.from("funcionarios").update({ precisa_trocar_pin: false }).eq("id", user.id);

  return json(200, { ok: true });
});
