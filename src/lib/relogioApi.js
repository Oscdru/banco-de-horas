import { supabase } from "./supabaseClient";

// Batidas do relógio de ponto (tabela `relogio_ponto_dias`) e oficialização do
// banco de horas. RLS: só master gerencia o relógio e o ledger.

export function brParaIso(br) {
  const [d, m, a] = br.split("/");
  return `${a}-${m}-${d}`;
}
export function isoParaBr(iso) {
  const [a, m, d] = iso.split("-");
  return `${d}/${m}/${a}`;
}
const hhmm = (t) => (t ? t.slice(0, 5) : "");

// Importa/atualiza as batidas de um funcionário. `dias` = [{ data:"DD/MM/AAAA",
// horarios:["HH:MM",...] }]. Upsert por (funcionario_id, data) — reimportar
// substitui o dia.
export async function importarDiasRelogio(funcionarioId, dias) {
  const { data: { user } } = await supabase.auth.getUser();
  const rows = dias.map((d) => ({
    funcionario_id: funcionarioId,
    data: brParaIso(d.data),
    horarios: d.horarios,
    importado_por: user?.id ?? null,
  }));
  const { error } = await supabase
    .from("relogio_ponto_dias")
    .upsert(rows, { onConflict: "funcionario_id,data" });
  if (error) return { ok: false, erro: error.message };
  return { ok: true };
}

// Todos os dias importados de um funcionário, no formato do app.
export async function listarDiasRelogio(funcionarioId) {
  const { data, error } = await supabase
    .from("relogio_ponto_dias")
    .select("data, horarios")
    .eq("funcionario_id", funcionarioId);
  if (error || !data) return [];
  return data.map((r) => ({ data: isoParaBr(r.data), horarios: (r.horarios ?? []).map(hhmm) }));
}

// Dias do relógio para vários funcionários de uma vez (para o painel detectar
// conflitos). Retorna um Set de chaves "funcionarioId|DD/MM/AAAA".
export async function diasComRelogio(funcionarioIds) {
  if (!funcionarioIds.length) return new Set();
  const { data, error } = await supabase
    .from("relogio_ponto_dias")
    .select("funcionario_id, data")
    .in("funcionario_id", funcionarioIds);
  if (error || !data) return new Set();
  return new Set(data.map((r) => `${r.funcionario_id}|${isoParaBr(r.data)}`));
}

// Oficializa o relatório: marca as declarações como 'oficial' com o valor/origem
// escolhidos e regrava o ledger `banco_horas_lancamentos` do funcionário
// (apaga e insere — idempotente). `lancamentos` = [{ data:"YYYY-MM-DD",
// minutos, origem, solicitacaoId? }]. `decisoes` = [{ id, valorAprovadoMin, origem }].
export async function oficializarRelatorio(funcionarioId, lancamentos, decisoes) {
  const { data: { user } } = await supabase.auth.getUser();
  const decidiuPor = user?.id ?? null;

  // 1. Regrava o ledger.
  await supabase.from("banco_horas_lancamentos").delete().eq("funcionario_id", funcionarioId);
  if (lancamentos.length) {
    const rows = lancamentos.map((l) => ({
      funcionario_id: funcionarioId,
      data: l.data,
      minutos: l.minutos,
      origem: l.origem,
      solicitacao_id: l.solicitacaoId ?? null,
      criado_por: decidiuPor,
    }));
    const { error } = await supabase.from("banco_horas_lancamentos").insert(rows);
    if (error) return { ok: false, erro: "Falha ao gravar o banco de horas: " + error.message };
  }
  // 2. Oficializa as declarações decididas.
  const quando = new Date().toISOString();
  for (const d of decisoes) {
    await supabase.from("solicitacoes").update({
      status: "oficial",
      valor_aprovado_min: d.valorAprovadoMin,
      origem_aprovacao: d.origem,
      decidido_por: decidiuPor,
      decidido_em: quando,
    }).eq("id", d.id);
  }
  return { ok: true };
}
