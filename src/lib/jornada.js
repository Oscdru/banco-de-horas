// Cálculos ligados à jornada semanal cadastrada do funcionário (chaves 0..6 =
// domingo..sábado, cada dia com entrada/saidaAlmoco/voltaAlmoco/saida/folga —
// mesmo formato de CadastroFuncionario e do adaptador de funcionariosApi).
// Usado para converter uma falta em desconto de banco de horas.

import { minutosDoDia, duracaoMinutos } from "./horario";

// Carga horária (minutos) prevista para um dia da jornada. Folga ou dia sem
// jornada = 0. Ex.: 08:00–12:00 / 13:00–17:00 -> 480 min (8h).
export function cargaHorariaDiaMinutos(jornadaDia) {
  if (!jornadaDia || jornadaDia.folga) return 0;
  return (
    duracaoMinutos(jornadaDia.entrada, jornadaDia.saidaAlmoco) +
    duracaoMinutos(jornadaDia.voltaAlmoco, jornadaDia.saida)
  );
}

// Dia da semana (0=domingo..6=sábado) de uma data DD/MM/AAAA.
export function diaSemanaDeData(dataStr) {
  const [dia, mes, ano] = dataStr.split("/").map(Number);
  return new Date(ano, mes - 1, dia).getDay();
}

// Quanto uma falta desconta do banco de horas (minutos), na JORNADA FIXA:
//  - parcial (ex.: saiu 2h mais cedo) -> as horas informadas em `duracao`;
//  - dia inteiro -> a carga horária prevista para aquele dia da semana.
export function descontoFaltaMinutos(falta, jornadaSemanal) {
  if (falta.escopo === "parcial" && falta.duracao) {
    return minutosDoDia(falta.duracao);
  }
  const jornadaDia = jornadaSemanal?.[diaSemanaDeData(falta.data)];
  return cargaHorariaDiaMinutos(jornadaDia);
}

// Desconto da falta considerando o TIPO de jornada do funcionário:
//  - jornada fixa -> usa a carga do dia (descontoFaltaMinutos);
//  - carga semanal (flexível) -> dia inteiro desconta a fatia diária da meta
//    (meta ÷ nº de dias em que ela pode ser cumprida); parcial usa as horas
//    informadas.
export function descontoFaltaFuncionario(falta, funcionario) {
  if (falta.escopo === "parcial" && falta.duracao) {
    return minutosDoDia(falta.duracao);
  }
  if (funcionario?.cargaSemanal) {
    const { metaMinutos, diasPermitidos } = funcionario.cargaSemanal;
    const n = diasPermitidos?.length || 1;
    return Math.round(metaMinutos / n);
  }
  return descontoFaltaMinutos(falta, funcionario?.jornadaSemanal);
}

// Semana (segunda a domingo) que contém a data DD/MM/AAAA. Retorna a chave de
// agrupamento (AAAAMMDD da segunda) e os limites em DD/MM/AAAA. Usado para
// agrupar o relógio por semana nas jornadas de carga horária semanal.
export function semanaDe(dataStr) {
  const [dia, mes, ano] = dataStr.split("/").map(Number);
  const d = new Date(ano, mes - 1, dia);
  const diaSemana = d.getDay(); // 0=domingo..6=sábado
  const recuoAteSegunda = diaSemana === 0 ? 6 : diaSemana - 1;
  const segunda = new Date(d);
  segunda.setDate(d.getDate() - recuoAteSegunda);
  const domingo = new Date(segunda);
  domingo.setDate(segunda.getDate() + 6);
  const fmt = (x) =>
    `${String(x.getDate()).padStart(2, "0")}/${String(x.getMonth() + 1).padStart(2, "0")}/${x.getFullYear()}`;
  const chave = `${segunda.getFullYear()}${String(segunda.getMonth() + 1).padStart(2, "0")}${String(segunda.getDate()).padStart(2, "0")}`;
  return { chave, inicio: fmt(segunda), fim: fmt(domingo) };
}

// Minutos trabalhados até uma hora de saída, respeitando o almoço da jornada
// do dia (para calcular falta por saída antecipada).
export function minutosTrabalhadosAte(jornadaDia, horaSaida) {
  if (!jornadaDia || jornadaDia.folga || !horaSaida) return 0;
  const t = minutosDoDia(horaSaida);
  const ent = minutosDoDia(jornadaDia.entrada);
  const saiAlm = minutosDoDia(jornadaDia.saidaAlmoco);
  const volAlm = minutosDoDia(jornadaDia.voltaAlmoco);
  if (t <= ent) return 0;
  if (t <= saiAlm) return t - ent;             // saiu antes do almoço
  if (t <= volAlm) return saiAlm - ent;         // saiu durante o almoço
  return (saiAlm - ent) + (t - volAlm);         // saiu à tarde
}

// Falta (minutos) por saída antecipada: carga do dia − trabalhado até a hora
// de saída informada. Ex.: jornada 08:00–18:00 (com almoço), saiu 17:00 -> 60.
export function descontoSaidaAntecipada(jornadaDia, horaSaida) {
  const falta = cargaHorariaDiaMinutos(jornadaDia) - minutosTrabalhadosAte(jornadaDia, horaSaida);
  return falta > 0 ? falta : 0;
}

// Minutos efetivamente trabalhados a partir das batidas do dia, pareando
// entrada/saída em ordem (1ª-2ª, 3ª-4ª, ...). Batida ímpar solta é ignorada.
export function minutosTrabalhados(horarios) {
  let total = 0;
  for (let i = 0; i + 1 < horarios.length; i += 2) {
    total += duracaoMinutos(horarios[i], horarios[i + 1]);
  }
  return total;
}

// Saldo (minutos) de um dia do relógio de ponto: trabalhado − carga horária
// prevista. Positivo = hora extra registrada; negativo = faltou carga.
export function saldoRelogioDiaMinutos(horarios, jornadaDia) {
  return minutosTrabalhados(horarios) - cargaHorariaDiaMinutos(jornadaDia);
}

function chaveDataRelogio(dataStr) {
  const [dia, mes, ano] = dataStr.split("/");
  return `${ano}${mes}${dia}`;
}

function saldoRelogioSemanal(dias, cargaSemanal) {
  const meta = cargaSemanal.metaMinutos;
  const permitidos = new Set(cargaSemanal.diasPermitidos || []);
  const porSemana = new Map();
  for (const d of dias) {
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

// Saldo do relógio de ponto de um funcionário (função pura). `dias` = lista de
// { data: "DD/MM/AAAA", horarios: ["HH:MM", ...] }. Ramifica por tipo de jornada:
//  - carga semanal: agrupa por semana (só dias permitidos), saldo = trab. − meta;
//  - jornada fixa: por dia, trab. − carga prevista.
export function calcularSaldoRelogio(funcionario, dias) {
  if (funcionario?.cargaSemanal) return saldoRelogioSemanal(dias, funcionario.cargaSemanal);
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
