import { supabase, idUsuarioAtual } from "./supabaseClient";

// Cadastro real de funcionário via Edge Function `criar-funcionario` (só
// master). A função cria a conta de login (email sintético matricula@ponto.interno,
// PIN inicial = matrícula completada a 6 dígitos), a linha em `funcionarios` e a
// jornada — tudo no servidor, com rollback se algo falhar.
//
// payload:
//   { nome, matricula, tipoJornada: "fixa", jornadaSemanal: {0..6: {entrada,...,folga}} }
//   { nome, matricula, tipoJornada: "semanal", metaMinutos, diasPermitidos: [1..5] }
// Retorna { ok: true, pinInicial } ou { ok: false, erro }.
async function erroDaFuncao(error, padrao) {
  try {
    const corpo = await error.context?.json?.();
    if (corpo?.error) return corpo.error;
  } catch { /* corpo não-JSON: usa o padrão */ }
  return padrao;
}

export async function criarFuncionario(payload) {
  const { data, error } = await supabase.functions.invoke("criar-funcionario", { body: payload });
  if (error) return { ok: false, erro: await erroDaFuncao(error, "Falha ao cadastrar. Tente novamente.") };
  return { ok: true, pinInicial: data.pinInicial };
}

// Lista todos os funcionários (a RLS garante: só master enxerga todos).
export async function listarFuncionarios() {
  const { data, error } = await supabase
    .from("funcionarios")
    .select("id, nome, matricula, is_master, ativo, tipo_jornada")
    .order("matricula");
  if (error) return { ok: false, erro: "Não foi possível carregar os funcionários." };
  return { ok: true, funcionarios: data };
}

// Desativar/reativar (soft-delete): update direto, permitido pela RLS de master.
export async function definirAtivoFuncionario(id, ativo) {
  const { error } = await supabase.from("funcionarios").update({ ativo }).eq("id", id);
  if (error) return { ok: false, erro: "Não foi possível alterar o status." };
  return { ok: true };
}

// Converte as linhas de `jornadas` (banco) para o formato usado pelo app
// (chaves 0..6, horários "HH:MM"). Tempo no Postgres vem como "HH:MM:SS".
function adaptarJornada(linhas) {
  if (!linhas?.length) return null;
  const hm = (t) => (t ? t.slice(0, 5) : "");
  const dias = {};
  for (const l of linhas) {
    dias[l.dia_semana] = l.folga
      ? { entrada: "", saidaAlmoco: "", voltaAlmoco: "", saida: "", folga: true }
      : { entrada: hm(l.entrada), saidaAlmoco: hm(l.saida_almoco), voltaAlmoco: hm(l.volta_almoco), saida: hm(l.saida), folga: false };
  }
  return dias;
}

function adaptarFuncionario(f, jornadas) {
  return {
    id: f.id,
    nome: f.nome,
    matricula: f.matricula,
    isMaster: f.is_master,
    ativo: f.ativo,
    jornadaSemanal: f.tipo_jornada === "fixa" ? adaptarJornada(jornadas) : null,
    cargaSemanal: f.tipo_jornada === "semanal"
      ? { metaMinutos: f.meta_semanal_minutos ?? 0, diasPermitidos: f.dias_meta ?? [] }
      : null,
  };
}

// A jornada (linhas de `jornadas`) vem embutida na MESMA query via embed do
// PostgREST — evita um segundo round-trip por funcionário carregado. Para a
// jornada semanal o array vem vazio e é ignorado por adaptarFuncionario.
const CAMPOS_FUNC =
  "id, nome, matricula, is_master, ativo, tipo_jornada, meta_semanal_minutos, dias_meta, " +
  "jornadas(dia_semana, folga, entrada, saida_almoco, volta_almoco, saida)";

function montarFuncionario(f) {
  if (!f) return null;
  return adaptarFuncionario(f, f.jornadas);
}

// Funcionário logado, com jornada, no formato do app (para cálculos no envio).
export async function meuFuncionario() {
  const uid = await idUsuarioAtual();
  if (!uid) return null;
  const { data: f } = await supabase.from("funcionarios").select(CAMPOS_FUNC).eq("id", uid).maybeSingle();
  return montarFuncionario(f);
}

// Busca por matrícula (master enxerga todos pela RLS), com jornada.
export async function buscarFuncionarioReal(matricula) {
  const { data: f } = await supabase.from("funcionarios").select(CAMPOS_FUNC).eq("matricula", matricula).maybeSingle();
  return montarFuncionario(f);
}

// Exclusão definitiva via Edge Function `excluir-funcionario`: apaga a conta de
// login (auth user) e, por cascata, o cadastro e a jornada. Só para cadastros
// feitos por engano; masters não podem ser excluídos.
export async function excluirFuncionario(id) {
  const { error } = await supabase.functions.invoke("excluir-funcionario", { body: { id } });
  if (error) return { ok: false, erro: await erroDaFuncao(error, "Falha ao excluir. Tente novamente.") };
  return { ok: true };
}

// ---- Gestão de PIN (etapa 6) ------------------------------------------------

// Troca do próprio PIN (usuário logado). Verifica o PIN atual e grava o novo no
// servidor (Edge Function `trocar-pin`).
export async function trocarPin(pinAtual, novoPin) {
  const { error } = await supabase.functions.invoke("trocar-pin", { body: { pinAtual, novoPin } });
  if (error) return { ok: false, erro: await erroDaFuncao(error, "Não foi possível trocar o PIN.") };
  return { ok: true };
}

// "Esqueci meu PIN": pública (sem sessão). Marca a solicitação para o master.
// Resposta sempre igual, exista ou não a matrícula (não revela matrículas).
export async function solicitarResetPin(matricula) {
  const { error } = await supabase.functions.invoke("solicitar-reset-pin", { body: { matricula } });
  if (error) return { ok: false, erro: await erroDaFuncao(error, "Não foi possível enviar a solicitação.") };
  return { ok: true };
}

// Reset de PIN pelo master (Edge Function `resetar-pin`): volta ao PIN padrão e
// força nova troca. Retorna o PIN inicial para o master informar ao funcionário.
export async function resetarPin(id) {
  const { data, error } = await supabase.functions.invoke("resetar-pin", { body: { id } });
  if (error) return { ok: false, erro: await erroDaFuncao(error, "Não foi possível redefinir o PIN.") };
  return { ok: true, pinInicial: data.pinInicial, matricula: data.matricula };
}

// Funcionários que pediram redefinição de PIN (só master enxerga, pela RLS).
export async function listarResetsPendentes() {
  const { data, error } = await supabase
    .from("funcionarios")
    .select("id, nome, matricula")
    .eq("reset_pin_solicitado", true)
    .order("matricula");
  if (error) return { ok: false, erro: "Não foi possível carregar as solicitações de PIN." };
  return { ok: true, funcionarios: data };
}
