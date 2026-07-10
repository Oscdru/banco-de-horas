// Edge Function: resetar-pin
// ---------------------------------------------------------------------------
// Redefinição de PIN feita pelo MASTER (atende o "esqueci meu PIN"):
//   1. confere que quem chamou está logado e é MASTER;
//   2. redefine a senha do funcionário para o PIN padrão (matrícula com 6
//      dígitos) via admin;
//   3. marca `precisa_trocar_pin` (força nova troca no próximo acesso) e limpa
//      `reset_pin_solicitado`.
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

  // 1. Quem chamou precisa estar logado e ser master.
  const authHeader = req.headers.get("Authorization") ?? "";
  const asCaller = createClient(url, anon, { global: { headers: { Authorization: authHeader } } });
  const { data: { user }, error: userErr } = await asCaller.auth.getUser();
  if (userErr || !user) return json(401, { error: "Não autenticado." });

  const admin = createClient(url, service);
  const { data: caller } = await admin
    .from("funcionarios").select("is_master").eq("id", user.id).single();
  if (!caller?.is_master) return json(403, { error: "Apenas um master pode redefinir PINs." });

  let body: any;
  try { body = await req.json(); } catch { return json(400, { error: "JSON inválido." }); }
  const id = String(body?.id ?? "").trim();
  if (!id) return json(400, { error: "Informe o id do funcionário." });

  const { data: alvo } = await admin
    .from("funcionarios").select("matricula").eq("id", id).maybeSingle();
  if (!alvo) return json(404, { error: "Funcionário não encontrado." });

  // 2. Redefine para o PIN padrão (matrícula com no mínimo 6 dígitos).
  const pinInicial = alvo.matricula.length >= 6 ? alvo.matricula : alvo.matricula.padStart(6, "0");
  const { error: updErr } = await admin.auth.admin.updateUserById(id, { password: pinInicial });
  if (updErr) return json(400, { error: "Falha ao redefinir o PIN: " + updErr.message });

  // 3. Força nova troca e limpa a solicitação.
  await admin.from("funcionarios")
    .update({ precisa_trocar_pin: true, reset_pin_solicitado: false })
    .eq("id", id);

  return json(200, { ok: true, matricula: alvo.matricula, pinInicial });
});
