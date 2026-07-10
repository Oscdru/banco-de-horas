// "Banco" em memória dos dias importados do relógio de ponto físico, por
// matrícula + data (DD/MM/AAAA). Alimentado pela importação do relatório
// (ver ImportarRelogio.jsx) e consultado no painel do master para comparar a
// declaração do funcionário (hora extra / falta) contra a presença real
// registrada no relógio — o "comparativo grotesco". Vira a tabela
// `relogio_ponto` no Supabase (o PDF em si continua sendo descartado; só as
// batidas extraídas ficam guardadas).
//
//   matricula -> string
//   data      -> DD/MM/AAAA (mesmo formato do relatório e das solicitações)
//   horarios  -> ["08:00", "12:00", ...] batidas do dia (só horário)
import { buscarFuncionario } from "./mockFuncionarios";
import { saldoRelogioDiaMinutos, minutosTrabalhados, cargaHorariaDiaMinutos, diaSemanaDeData, semanaDe } from "./jornada";

export const RELOGIO_PONTO_MOCK = [];

export function registrarDiaRelogio(matricula, data, horarios) {
  const existente = RELOGIO_PONTO_MOCK.find(
    (d) => d.matricula === matricula && d.data === data
  );
  if (existente) {
    existente.horarios = horarios;
  } else {
    RELOGIO_PONTO_MOCK.push({ matricula, data, horarios });
  }
}

// Retorna { matricula, data, horarios } do dia, ou null se aquele dia ainda
// não foi importado do relógio para essa matrícula.
export function buscarDiaRelogio(matricula, data) {
  return (
    RELOGIO_PONTO_MOCK.find((d) => d.matricula === matricula && d.data === data) ?? null
  );
}

function chaveDataRelogio(dataStr) {
  const [dia, mes, ano] = dataStr.split("/");
  return `${ano}${mes}${dia}`;
}

// Saldo do relógio de ponto (do PDF) para o funcionário. Ramifica pelo tipo de
// jornada:
//  - CARGA SEMANAL (flexível): agrupa os dias por semana (seg–dom), soma o
//    trabalhado e compara com a meta semanal; saldo = trabalhado − meta
//    (positivo credita, negativo debita). `modo: "semanal"`.
//  - JORNADA FIXA: para cada dia, trabalhado − carga prevista. `modo: "fixa"`.
// É o lado "oficial" que o app compara com as declarações.
export function saldoRelogioFuncionario(matricula) {
  const funcionario = buscarFuncionario(matricula);
  const dias = RELOGIO_PONTO_MOCK.filter((d) => d.matricula === matricula);

  if (funcionario?.cargaSemanal) {
    return saldoRelogioSemanal(dias, funcionario.cargaSemanal);
  }

  const jornada = funcionario?.jornadaSemanal;
  const detalhe = dias
    .map((d) => {
      const jornadaDia = jornada?.[diaSemanaDeData(d.data)];
      return {
        data: d.data,
        horarios: d.horarios,
        trabalhado: minutosTrabalhados(d.horarios),
        previsto: cargaHorariaDiaMinutos(jornadaDia),
        saldo: saldoRelogioDiaMinutos(d.horarios, jornadaDia),
      };
    })
    .sort((a, b) => chaveDataRelogio(b.data).localeCompare(chaveDataRelogio(a.data)));

  const minutos = detalhe.reduce((total, d) => total + d.saldo, 0);
  return { modo: "fixa", minutos, dias: detalhe.length, detalhe };
}

function saldoRelogioSemanal(dias, cargaSemanal) {
  const meta = cargaSemanal.metaMinutos;
  const permitidos = new Set(cargaSemanal.diasPermitidos || []);
  const porSemana = new Map();
  for (const d of dias) {
    // Item 1: só conta trabalho nos dias em que a meta pode ser cumprida.
    if (permitidos.size > 0 && !permitidos.has(diaSemanaDeData(d.data))) continue;
    const s = semanaDe(d.data);
    if (!porSemana.has(s.chave)) {
      porSemana.set(s.chave, { chave: s.chave, inicio: s.inicio, fim: s.fim, trabalhado: 0, dias: [] });
    }
    const semana = porSemana.get(s.chave);
    const trabalhado = minutosTrabalhados(d.horarios);
    semana.trabalhado += trabalhado;
    semana.dias.push({ data: d.data, horarios: d.horarios, trabalhado });
  }

  const detalhe = [...porSemana.values()]
    .map((s) => ({ ...s, meta, saldo: s.trabalhado - meta }))
    .sort((a, b) => b.chave.localeCompare(a.chave));

  const minutos = detalhe.reduce((total, s) => total + s.saldo, 0);
  return { modo: "semanal", minutos, semanas: detalhe.length, detalhe };
}
