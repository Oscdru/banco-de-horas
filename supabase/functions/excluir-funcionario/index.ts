// Edge Function: excluir-funcionario
// ---------------------------------------------------------------------------
// Exclusão DEFINITIVA de um funcionário (só para cadastro feito por engano):
//   1. confere que quem chamou está logado e é MASTER;
//   2. recusa excluir masters (proteção) e o próprio chamador;
//   3. apaga a conta de login (auth user) — a linha em `funcionarios`, a
//      jornada, solicitações etc. caem por cascata (FK on delete cascade).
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

  const authHeader = req.headers.get("Authorization") ?? "";
  const asCaller = createClient(url, anon, { global: { headers: { Authorization: authHeader } } });
  const { data: { user }, error: userErr } = await asCaller.auth.getUser();
  if (userErr || !user) return json(401, { error: "Não autenticado." });

  const admin = createClient(url, service);
  const { data: caller } = await admin
    .from("funcionarios").select("is_master").eq("id", user.id).single();
  if (!caller?.is_master) return json(403, { error: "Apenas um master pode excluir funcionários." });

  let body: any;
  try { body = await req.json(); } catch { return json(400, { error: "JSON inválido." }); }
  const id = (body?.id ?? "").trim();
  if (!id) return json(400, { error: "Informe o id do funcionário." });
  if (id === user.id) return json(400, { error: "Você não pode excluir o seu próprio usuário." });

  const { data: alvo } = await admin
    .from("funcionarios").select("is_master, matricula").eq("id", id).maybeSingle();
  if (!alvo) return json(404, { error: "Funcionário não encontrado." });
  if (alvo.is_master) return json(400, { error: "Contas de master não podem ser excluídas." });

  const { error: delErr } = await admin.auth.admin.deleteUser(id);
  if (delErr) return json(400, { error: "Falha ao excluir: " + delErr.message });

  return json(200, { ok: true, matricula: alvo.matricula });
});
