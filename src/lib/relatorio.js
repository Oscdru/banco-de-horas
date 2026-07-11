import { calcularSaldoRelogio } from "./jornada";
import { montarRelatorioHoras } from "./bancoHoras";
import { buscarFuncionarioReal } from "./funcionariosApi";
import { listarDoFuncionario } from "./solicitacoesApi";
import { listarDiasRelogio } from "./relogioApi";

// Relatório reconciliado do funcionário (do Supabase). Saldo = saldo do relógio
// (todos os dias importados) + declarações do app dos dias que o relógio NÃO
// tem; conflitos (dia coincide) valem o relógio por padrão, ou a escolha já
// registrada (origem_aprovacao). Jornada semanal: saldo vem da meta da semana.
export async function relatorioFuncionario(matricula) {
  const funcionario = await buscarFuncionarioReal(matricula);
  if (!funcionario) return { funcionario: null };

  const [rDecl, dias] = await Promise.all([
    listarDoFuncionario(funcionario.id),
    listarDiasRelogio(funcionario.id),
  ]);
  const declaracoes = (rDecl.ok ? rDecl.solicitacoes : []).filter((s) => s.status !== "recusada");
  const relogio = calcularSaldoRelogio(funcionario, dias);

  if (relogio.modo === "semanal") {
    return {
      funcionario, relogio, declaracoes, itens: [],
      saldoOficial: relogio.minutos, relogioMinutos: relogio.minutos, conflitosPendentes: 0,
    };
  }

  const escolhas = {};
  for (const d of declaracoes) if (d.origemAprovacao) escolhas[d.id] = d.origemAprovacao;
  const rel = montarRelatorioHoras({ declaracoes, relogioDetalhe: relogio.detalhe, escolhas });

  const datasComRelogio = new Set(relogio.detalhe.map((d) => d.data));
  // Conflito PENDENTE = ainda sem escolha de fonte (origem_aprovacao nula).
  const conflitosPendentes = declaracoes.filter(
    (d) => d.status === "provisorio" && !d.origemAprovacao && datasComRelogio.has(d.data)
  ).length;

  return { funcionario, relogio, declaracoes, conflitosPendentes, ...rel };
}
