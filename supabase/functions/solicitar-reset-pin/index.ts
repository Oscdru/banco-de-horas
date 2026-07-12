// Edge Function: solicitar-reset-pin
// ---------------------------------------------------------------------------
// Fluxo "esqueci meu PIN": o usuário NÃO está logado, então não há sessão. Ele
// informa a matrícula e um master é notificado (flag `reset_pin_solicitado`)
// para redefinir o PIN. Como não há e-mail/telefone no sistema, o reset é
// sempre mediado pelo master.
//
// Segurança: a resposta é SEMPRE a mesma (ok), exista ou não a matrícula, para
// não revelar quais matrículas são válidas (evita enumeração).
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

// Mesma normalização da Edge Function `login` — o campo aceita matrícula OU login.
function normalizarLogin(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/[^a-z0-9\s._-]/g, "").replace(/[\s\-_]+/g, ".")
    .replace(/\.+/g, ".").replace(/^\.|\.$/g, "");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json(405, { error: "Método não permitido" });

  const url = Deno.env.get("SUPABASE_URL")!;
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

  let body: any;
  try { body = await req.json(); } catch { return json(400, { error: "JSON inválido." }); }
  // Aceita matrícula (dígitos) ou nome — igual ao login.
  const identificador = String(body?.matricula ?? "").trim();

  // Marca a solicitação só se o funcionário existir e estiver ativo; a
  // resposta não muda de qualquer forma (anti-enumeração).
  if (identificador) {
    const admin = createClient(url, service);
    if (/^\d+$/.test(identificador)) {
      await admin.from("funcionarios")
        .update({ reset_pin_solicitado: true })
        .eq("matricula", identificador)
        .eq("ativo", true);
    } else {
      // Resolve pelo LOGIN cadastrado (único); tolera o nome completo via
      // forma curta "primeiro.último". Só marca se for inequívoco.
      const alvo = normalizarLogin(identificador);
      const partes = alvo.split(".");
      const curto = partes.length > 1 ? `${partes[0]}.${partes[partes.length - 1]}` : alvo;
      const { data: candidatos } = await admin.from("funcionarios")
        .select("id, ativo").in("login", [...new Set([alvo, curto])]);
      const ativos = (candidatos ?? []).filter((f: any) => f.ativo);
      if (ativos.length === 1) {
        await admin.from("funcionarios")
          .update({ reset_pin_solicitado: true })
          .eq("id", ativos[0].id);
      }
    }
  }

  return json(200, { ok: true });
});
