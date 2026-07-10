import { supabase } from "./supabaseClient";
import { formatarDuracao } from "./horario";

// Solicitações (declarações de hora extra / falta) na tabela `solicitacoes`.
// RLS: funcionário insere/lê as próprias; master lê todas e decide.
//
// Convenção: `duracao_min` é SEMPRE calculado no envio (app conhece a jornada)
// e guardado positivo; o sinal vem do tipo (+extra / −falta). Painel e
// histórico só exibem — nenhuma tela precisa recalcular jornada.

// "YYYY-MM-DD" (banco) -> "DD/MM/AAAA" (exibição, mesmo formato do relógio).
export function dataBr(iso) {
  const [a, m, d] = iso.split("-");
  return `${d}/${m}/${a}`;
}

// Linha do banco -> forma que as telas usam.
function adaptar(row) {
  return {
    id: row.id,
    funcionarioId: row.funcionario_id,
    tipo: row.tipo,
    data: dataBr(row.data),
    duracao: row.duracao_min != null ? formatarDuracao(row.duracao_min) : null,
    duracaoMin: row.duracao_min ?? 0,
    escopo: row.escopo ?? undefined,
    justificativa: row.justificativa ?? "",
    status: row.status,
    origemAprovacao: row.origem_aprovacao ?? null,
    nome: row.funcionarios?.nome,
    matricula: row.funcionarios?.matricula,
  };
}

// Funcionário logado declara (status nasce 'provisorio'; criado_em = now() do servidor).
export async function criarSolicitacao({ tipo, dataIso, duracaoMin, escopo, justificativa }) {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, erro: "Sessão expirada — entre novamente." };
  const { error } = await supabase.from("solicitacoes").insert({
    funcionario_id: user.id,
    tipo,
    data: dataIso,
    duracao_min: duracaoMin,
    escopo: escopo ?? null,
    justificativa: justificativa || null,
  });
  if (error) return { ok: false, erro: "Não foi possível enviar. Tente novamente." };
  return { ok: true };
}

// Painel do master: todas as provisórias, mais recentes primeiro.
export async function listarPendentes() {
  const { data, error } = await supabase
    .from("solicitacoes")
    .select("id, funcionario_id, tipo, data, duracao_min, escopo, justificativa, status, funcionarios!funcionario_id(nome, matricula)")
    .eq("status", "provisorio")
    .order("criado_em", { ascending: false });
  if (error) return { ok: false, erro: "Não foi possível carregar as solicitações." };
  return { ok: true, solicitacoes: data.map(adaptar) };
}

export async function recusarSolicitacao(id) {
  const { data: { user } } = await supabase.auth.getUser();
  const { error } = await supabase
    .from("solicitacoes")
    .update({ status: "recusada", decidido_por: user?.id ?? null, decidido_em: new Date().toISOString() })
    .eq("id", id);
  if (error) return { ok: false, erro: "Não foi possível recusar." };
  return { ok: true };
}

// Master resolve um conflito escolhendo a fonte ("relogio" | "app").
export async function escolherOrigem(id, origem) {
  const { data: { user } } = await supabase.auth.getUser();
  const { error } = await supabase
    .from("solicitacoes")
    .update({ origem_aprovacao: origem, decidido_por: user?.id ?? null, decidido_em: new Date().toISOString() })
    .eq("id", id);
  if (error) return { ok: false, erro: "Não foi possível registrar a escolha." };
  return { ok: true };
}

// Histórico de um funcionário (todos os status), mais recentes primeiro.
export async function listarDoFuncionario(funcionarioId) {
  const { data, error } = await supabase
    .from("solicitacoes")
    .select("id, funcionario_id, tipo, data, duracao_min, escopo, justificativa, status, origem_aprovacao")
    .eq("funcionario_id", funcionarioId)
    .order("data", { ascending: false });
  if (error) return { ok: false, erro: "Não foi possível carregar o histórico." };
  return { ok: true, solicitacoes: data.map(adaptar) };
}
