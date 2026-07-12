// Edge Function: criar-funcionario
// ---------------------------------------------------------------------------
// Cria um funcionário no Supabase de forma atômica e segura:
//   1. confere que quem chamou está logado e é MASTER;
//   2. cria a conta de login (auth user) com e-mail sintético matricula@ponto.interno
//      e senha inicial = matrícula (com no mínimo 6 dígitos, exigência do Auth);
//   3. grava a linha em `funcionarios`;
//   4. grava a jornada (fixa) por dia, se houver.
// Usa a service_role key (injetada automaticamente pelo Supabase) — por isso
// roda no servidor, nunca no navegador.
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

// Normaliza o login escolhido: sem acentos, minúsculo, espaços viram pontos.
// MESMA regra da Edge Function `login` e do CadastroFuncionario.
function normalizarLogin(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/[^a-z0-9\s._-]/g, "").replace(/[\s\-_]+/g, ".")
    .replace(/\.+/g, ".").replace(/^\.|\.$/g, "");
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
  if (!caller?.is_master) return json(403, { error: "Apenas um master pode cadastrar funcionários." });

  // 2. Valida a entrada.
  let body: any;
  try { body = await req.json(); } catch { return json(400, { error: "JSON inválido." }); }
  const nome = (body?.nome ?? "").trim();
  const matricula = (body?.matricula ?? "").trim();
  const tipoJornada = body?.tipoJornada === "semanal" ? "semanal" : "fixa";
  if (!nome || !matricula) return json(400, { error: "Nome e matrícula são obrigatórios." });

  const { data: existente } = await admin
    .from("funcionarios").select("id").eq("matricula", matricula).maybeSingle();
  if (existente) return json(409, { error: "Já existe um funcionário com essa matrícula." });

  // LOGIN escolhido pelo master (a função `login` resolve login -> conta).
  // Regras: obrigatório, não pode ser só números (conflitaria com matrículas)
  // e não pode repetir — é a identidade de entrada do funcionário.
  const login = normalizarLogin(String(body?.login ?? ""));
  if (!login) return json(400, { error: "Informe o login do funcionário (ex.: maria.silva)." });
  if (/^\d+$/.test(login)) {
    return json(400, { error: "O login não pode ser só números — números são reservados para matrículas." });
  }
  const { data: loginExistente } = await admin
    .from("funcionarios").select("nome").eq("login", login).maybeSingle();
  if (loginExistente) {
    return json(409, {
      error: `O login "${login}" já é usado por "${loginExistente.nome}". ` +
        "Escolha outro (ex.: acrescente um sobrenome ou número).",
    });
  }

  // 3. Cria a conta de login (senha inicial = matrícula, com no mínimo 6 chars).
  const pinInicial = matricula.length >= 6 ? matricula : matricula.padStart(6, "0");
  const { data: novo, error: authErr } = await admin.auth.admin.createUser({
    email: `${matricula}@ponto.interno`,
    password: pinInicial,
    email_confirm: true,
  });
  if (authErr || !novo?.user) return json(400, { error: "Falha ao criar login: " + (authErr?.message ?? "") });
  const id = novo.user.id;

  // 4. Grava o cadastro. Se falhar, desfaz a conta de login (rollback).
  const funcRow: Record<string, unknown> = {
    id, nome, matricula, login, is_master: false, ativo: true, precisa_trocar_pin: true,
    tipo_jornada: tipoJornada,
  };
  if (tipoJornada === "semanal") {
    funcRow.meta_semanal_minutos = body?.metaMinutos ?? null;
    funcRow.dias_meta = body?.diasPermitidos ?? null;
  }
  const { error: funcErr } = await admin.from("funcionarios").insert(funcRow);
  if (funcErr) {
    await admin.auth.admin.deleteUser(id);
    return json(400, { error: "Falha ao gravar cadastro: " + funcErr.message });
  }

  // 5. Jornada fixa: uma linha por dia da semana. Se falhar, desfaz TUDO
  //    (apaga o auth user; a linha em `funcionarios` cai por cascata) — melhor
  //    recadastrar do que deixar um funcionário sem jornada no sistema.
  if (tipoJornada === "fixa" && body?.jornadaSemanal) {
    const linhas = Object.entries(body.jornadaSemanal).map(([dia, j]: [string, any]) => ({
      funcionario_id: id,
      dia_semana: Number(dia),
      folga: !!j.folga,
      entrada: j.folga ? null : j.entrada || null,
      saida_almoco: j.folga ? null : j.saidaAlmoco || null,
      volta_almoco: j.folga ? null : j.voltaAlmoco || null,
      saida: j.folga ? null : j.saida || null,
    }));
    const { error: jErr } = await admin.from("jornadas").insert(linhas);
    if (jErr) {
      await admin.auth.admin.deleteUser(id);
      return json(400, { error: "Falha ao gravar a jornada (cadastro desfeito): " + jErr.message });
    }
  }

  return json(200, { ok: true, id, matricula, pinInicial });
});
