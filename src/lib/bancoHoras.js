import { minutosDoDia } from "./horario";
import { descontoFaltaFuncionario } from "./jornada";

// Valor da declaração em minutos, COM SINAL (+ hora extra / − falta).
function valorAppMin(declaracao, funcionario) {
  if (declaracao.tipo === "hora_extra") {
    return declaracao.duracao ? minutosDoDia(declaracao.duracao) : 0;
  }
  return -descontoFaltaFuncionario(declaracao, funcionario);
}

// Monta o relatório de horas de um funcionário conciliando as DECLARAÇÕES do app
// com o RELÓGIO de ponto (oficial). Regra (itens 2/5/7 do cliente):
//  - Dia que o relógio NÃO tem (notificação): a declaração SOMA pelo valor do
//    app (não há relógio para comparar).
//  - Dia que o relógio JÁ tem (conflito de coincidência): o saldo do dia já está
//    em `relogioMinutos`; por padrão vale o relógio (não conta em dobro). Se o
//    master escolheu o app, ajusta pela diferença.
// Assim cada ausência/hora extra é contada UMA vez.
//
// escolhas: { [idDeclaracao]: "app" | "relogio" } — ausente = "relogio".
export function montarRelatorioHoras({
  declaracoes = [],
  relogioDetalhe = [],
  funcionario = null,
  escolhas = {},
  toleranciaMin = 10,
}) {
  const relogioPorData = new Map(relogioDetalhe.map((d) => [d.data, d]));
  const relogioMinutos = relogioDetalhe.reduce((total, d) => total + d.saldo, 0);

  const itens = declaracoes.map((dec) => {
    const diaRelogio = relogioPorData.get(dec.data);
    const temRelogio = Boolean(diaRelogio);
    const valorApp = valorAppMin(dec, funcionario);
    // Sem relógio no dia, o app é a própria referência.
    const valorRelogio = temRelogio ? diaRelogio.saldo : valorApp;
    const divergente = temRelogio && Math.abs(valorApp - valorRelogio) > toleranciaMin;
    const escolha = escolhas[dec.id] === "app" ? "app" : "relogio";
    // Sem relógio: sempre vale o app (notificação). Com relógio: relógio por
    // padrão, app se o master escolheu.
    const valorAprovado = !temRelogio ? valorApp : escolha === "app" ? valorApp : valorRelogio;
    return { id: dec.id, tipo: dec.tipo, data: dec.data, escopo: dec.escopo, duracao: dec.duracao, temRelogio, valorApp, valorRelogio, divergente, escolha, valorAprovado };
  });

  let ajusteApp = 0;
  let foraRelogioMinutos = 0;
  for (const it of itens) {
    if (it.temRelogio) {
      if (it.escolha === "app") ajusteApp += it.valorApp - it.valorRelogio;
    } else {
      foraRelogioMinutos += it.valorApp; // notificação: soma o valor do app
    }
  }

  const saldoOficial = relogioMinutos + foraRelogioMinutos + ajusteApp;
  const avisos = itens.filter((it) => it.divergente);

  return { itens, relogioMinutos, saldoOficial, avisos };
}
