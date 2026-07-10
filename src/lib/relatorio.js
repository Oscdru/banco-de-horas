import { minutosDoDia } from "./horario";
import { buscarFuncionario } from "./mockFuncionarios";
import { saldoRelogioFuncionario, buscarDiaRelogio } from "./mockRelogioPonto";
import { listarSolicitacoesFuncionario } from "./mockSolicitacoes";
import { descontoFaltaFuncionario, diaSemanaDeData, saldoRelogioDiaMinutos } from "./jornada";
import { montarRelatorioHoras } from "./bancoHoras";

// Amarra os mocks (funcionário + relógio + declarações) com a conciliação pura
// (bancoHoras). Regra: uma declaração do app num dia que o relógio JÁ tem é um
// CONFLITO (coincidência de dia) — não soma sozinha; o master escolhe
// relógio × app no painel. Num dia que o relógio não tem, ela soma.

// Analisa uma declaração isolada contra o relógio (para o painel).
export function analisarDeclaracao(solicitacao) {
  const funcionario = buscarFuncionario(solicitacao.matricula);
  const valorApp =
    solicitacao.tipo === "hora_extra"
      ? (solicitacao.duracao ? minutosDoDia(solicitacao.duracao) : 0)
      : -descontoFaltaFuncionario(solicitacao, funcionario);

  // Jornada flexível não tem saldo por dia -> nunca é conflito; é notificação.
  if (funcionario?.cargaSemanal) return { conflito: false, funcionario, valorApp };

  const dia = buscarDiaRelogio(solicitacao.matricula, solicitacao.data);
  if (!dia) return { conflito: false, funcionario, valorApp };

  const jornadaDia = funcionario?.jornadaSemanal?.[diaSemanaDeData(solicitacao.data)];
  const valorRelogio = saldoRelogioDiaMinutos(dia.horarios, jornadaDia);
  return { conflito: true, funcionario, valorApp, valorRelogio };
}

// Relatório reconciliado do funcionário: saldo = relógio (todos os dias) + app
// dos dias que o relógio não tem + as escolhas já resolvidas nos conflitos.
// `conflitosPendentes` = declarações provisórias em dia que o relógio já tem
// (ainda a decidir no painel).
export function relatorioFuncionario(matricula) {
  const funcionario = buscarFuncionario(matricula);
  const relogio = saldoRelogioFuncionario(matricula);
  const declaracoes = listarSolicitacoesFuncionario(matricula).filter((s) => s.status !== "recusada");

  // Jornada semanal: o saldo vem da meta da semana; declarações são informativas.
  if (relogio.modo === "semanal") {
    return { funcionario, relogio, declaracoes, saldoOficial: relogio.minutos, relogioMinutos: relogio.minutos, itens: [], conflitosPendentes: 0 };
  }

  const escolhas = {};
  for (const d of declaracoes) if (d.origemAprovacao) escolhas[d.id] = d.origemAprovacao;
  const rel = montarRelatorioHoras({ declaracoes, relogioDetalhe: relogio.detalhe, funcionario, escolhas });
  const conflitosPendentes = declaracoes.filter(
    (d) => d.status === "provisorio" && buscarDiaRelogio(matricula, d.data)
  ).length;

  return { funcionario, relogio, declaracoes, conflitosPendentes, ...rel };
}
