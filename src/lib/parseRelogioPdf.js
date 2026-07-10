// Parser do relatório de marcações do relógio de ponto físico (Sistema
// Pontual/Betha). Recebe o TEXTO já extraído do PDF (ex: via pdf-parse) e
// devolve uma estrutura { matricula, nome, periodoInicio, periodoFim, dias }.
//
// A coluna "Tipo" do relatório é sempre o literal "ENTRADA/SAÍDA" em toda
// linha — nunca diz qual das 4 marcações esperadas ela representa. Esse
// parser só extrai os pares (horário, relógio) na ordem em que aparecem; as
// batidas do dia viram trabalho efetivo (pares entrada/saída) no cálculo do
// saldo do relógio (ver jornada.js / mockRelogioPonto.js).
//
// Cuidado de parsing: o relatório pode quebrar as marcações de um dia entre
// duas páginas sem repetir o cabeçalho "Data:". Por isso o "dia atual" só
// muda quando uma nova linha "Data:" aparece — linhas de cabeçalho/rodapé de
// página (numeração, título do relatório, nome da prefeitura, etc.) são
// ignoradas sem resetar o dia em andamento.

// IMPORTANTE: a extração de texto do pdfjs segue a ordem do CONTEÚDO do PDF,
// não a ordem visual das colunas. No relatório real da Betha/Pontual as linhas
// saem assim (validado com PDF oficial da Prefeitura de Floraí):
//   marcação  -> "11 - CMEI WANDA MARIA DE LUCCA   ENTRADA/SAÍDA 08:02"
//                (relógio, depois o tipo, e a HORA no fim)
//   cabeçalho -> "1076 - LORRAINE TAMIRES DE SOUZA OLIVEIRA Funcionário:"
//                (o rótulo "Funcionário:" vem por último)
//   período   -> "Período: 02/02/2026 até 06/07/2026" (usa "até", não "a")
// Por isso os matchers abaixo são tolerantes à posição de cada campo.
const RE_TEM_FUNCIONARIO = /Funcion[áa]rio:/i;
const RE_MAT_NOME = /(\d+)\s*-\s*(.+)/;
const RE_PERIODO = /Per[íi]odo:\s*(\d{2}\/\d{2}\/\d{4})\s*(?:a|at[ée])\s*(\d{2}\/\d{2}\/\d{4})/i;
const RE_DATA = /^Data:\s*(\d{2}\/\d{2}\/\d{4})\s*$/i;
const RE_TIPO = /ENTRADA\/SA[ÍI]DA/i;
const RE_HORA = /(\d{2}:\d{2})/;

export function parseRelogioPdf(rawText) {
  const linhas = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  let matricula = null;
  let nome = null;
  let periodoInicio = null;
  let periodoFim = null;
  const dias = [];
  let diaAtual = null;

  for (const linha of linhas) {
    // Cabeçalho do funcionário: "1076 - NOME" em qualquer posição da linha que
    // contenha "Funcionário:".
    if (RE_TEM_FUNCIONARIO.test(linha)) {
      const m = linha.replace(RE_TEM_FUNCIONARIO, " ").match(RE_MAT_NOME);
      if (m) {
        matricula = m[1];
        nome = m[2].trim();
      }
      continue;
    }

    const mPeriodo = linha.match(RE_PERIODO);
    if (mPeriodo) {
      periodoInicio = mPeriodo[1];
      periodoFim = mPeriodo[2];
      continue;
    }

    const mData = linha.match(RE_DATA);
    if (mData) {
      diaAtual = { data: mData[1], marcacoes: [] };
      dias.push(diaAtual);
      continue;
    }

    // Marcação: qualquer linha que tenha o tipo "ENTRADA/SAÍDA" e um horário,
    // independentemente da ordem das colunas. O relógio é o que sobra depois de
    // remover o tipo e a hora.
    if (RE_TIPO.test(linha) && diaAtual) {
      const mHora = linha.match(RE_HORA);
      if (mHora) {
        const relogio = linha
          .replace(RE_TIPO, " ")
          .replace(mHora[0], " ")
          .replace(/\s+/g, " ")
          .trim();
        diaAtual.marcacoes.push({ horario: mHora[1], relogio });
        continue;
      }
    }

    // Linha de ruído (cabeçalho/rodapé de página, numeração, título do
    // relatório etc.) — ignorada sem alterar diaAtual, pois uma marcação
    // pode continuar na página seguinte sem repetir "Data:".
  }

  return { matricula, nome, periodoInicio, periodoFim, dias };
}
