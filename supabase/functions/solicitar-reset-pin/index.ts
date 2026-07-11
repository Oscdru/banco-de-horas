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

// Mesma normalização da Edge Function `login` — o campo aceita matrícula OU nome.
function normalizarNome(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "")
    .toLowerCase().replace(/[.\-_]/g, " ").replace(/\s+/g, " ").trim();
}
function chaveCurta(nomeNorm: string): string {
  const p = nomeNorm.split(" ");
  return p.length > 1 ? `${p[0]} ${p[p.length - 1]}` : p[0];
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
      const alvo = normalizarNome(identificador);
      const { data: todos } = await admin.from("funcionarios").select("id, nome, ativo");
      const candidatos = (todos ?? []).filter((f: any) => {
        if (!f.ativo) return false;
        const n = normalizarNome(f.nome ?? "");
        return n === alvo || chaveCurta(n) === alvo;
      });
      // Só marca se o nome for inequívoco (o cadastro garante isso).
      if (candidatos.length === 1) {
        await admin.from("funcionarios")
          .update({ reset_pin_solicitado: true })
          .eq("id", candidatos[0].id);
      }
    }
  }

  return json(200, { ok: true });
});
