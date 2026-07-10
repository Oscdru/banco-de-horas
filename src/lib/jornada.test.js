import { describe, it, expect } from "vitest";
import { cargaHorariaDiaMinutos, diaSemanaDeData, descontoFaltaMinutos, descontoFaltaFuncionario, semanaDe, minutosTrabalhados, saldoRelogioDiaMinutos, descontoSaidaAntecipada } from "./jornada.js";

const UTIL = { entrada: "08:00", saidaAlmoco: "12:00", voltaAlmoco: "13:00", saida: "17:00", folga: false };
const FOLGA = { entrada: "", saidaAlmoco: "", voltaAlmoco: "", saida: "", folga: true };
// 0=domingo..6=sábado
const JORNADA = { 0: FOLGA, 1: UTIL, 2: UTIL, 3: UTIL, 4: UTIL, 5: UTIL, 6: FOLGA };

describe("cargaHorariaDiaMinutos", () => {
  it("soma os dois turnos do dia útil", () => {
    expect(cargaHorariaDiaMinutos(UTIL)).toBe(480); // 8h
  });

  it("é zero em folga ou dia sem jornada", () => {
    expect(cargaHorariaDiaMinutos(FOLGA)).toBe(0);
    expect(cargaHorariaDiaMinutos(null)).toBe(0);
    expect(cargaHorariaDiaMinutos(undefined)).toBe(0);
  });
});

describe("diaSemanaDeData", () => {
  it("identifica o dia da semana de uma data DD/MM/AAAA", () => {
    expect(diaSemanaDeData("06/07/2026")).toBe(1); // segunda-feira
    expect(diaSemanaDeData("05/07/2026")).toBe(0); // domingo
  });
});

describe("descontoFaltaMinutos", () => {
  it("falta parcial desconta as horas informadas", () => {
    const falta = { escopo: "parcial", duracao: "02:00", data: "06/07/2026" };
    expect(descontoFaltaMinutos(falta, JORNADA)).toBe(120);
  });

  it("falta de dia inteiro desconta a carga horária daquele dia", () => {
    const falta = { escopo: "dia_todo", data: "06/07/2026" }; // segunda, dia útil
    expect(descontoFaltaMinutos(falta, JORNADA)).toBe(480);
  });

  it("dia inteiro em folga não desconta nada", () => {
    const falta = { escopo: "dia_todo", data: "05/07/2026" }; // domingo
    expect(descontoFaltaMinutos(falta, JORNADA)).toBe(0);
  });
});

describe("descontoFaltaFuncionario", () => {
  const fixo = { jornadaSemanal: JORNADA };
  const flexivel = { cargaSemanal: { metaMinutos: 1200, diasPermitidos: [1, 2, 3, 4, 5] } }; // 20h em 5 dias

  it("jornada fixa: dia inteiro usa a carga do dia; parcial usa as horas", () => {
    expect(descontoFaltaFuncionario({ escopo: "dia_todo", data: "06/07/2026" }, fixo)).toBe(480);
    expect(descontoFaltaFuncionario({ escopo: "parcial", duracao: "02:00", data: "06/07/2026" }, fixo)).toBe(120);
  });

  it("carga semanal: dia inteiro desconta a fatia diária da meta (20h ÷ 5 = 4h)", () => {
    expect(descontoFaltaFuncionario({ escopo: "dia_todo", data: "06/07/2026" }, flexivel)).toBe(240);
  });

  it("carga semanal: parcial ainda usa as horas informadas", () => {
    expect(descontoFaltaFuncionario({ escopo: "parcial", duracao: "01:30", data: "06/07/2026" }, flexivel)).toBe(90);
  });
});

describe("descontoSaidaAntecipada", () => {
  // UTIL = 08:00–12:00 / 13:00–17:00 (carga 8h = 480 min)
  it("desconta a carga do dia menos o trabalhado até a hora de saída", () => {
    expect(descontoSaidaAntecipada(UTIL, "16:00")).toBe(60);   // saiu 1h antes
    expect(descontoSaidaAntecipada(UTIL, "11:00")).toBe(300);  // saiu de manhã (trab. 3h)
  });

  it("é zero se saiu no fim da jornada ou depois", () => {
    expect(descontoSaidaAntecipada(UTIL, "17:00")).toBe(0);
    expect(descontoSaidaAntecipada(UTIL, "18:00")).toBe(0);
  });

  it("saída durante o almoço conta só o período da manhã", () => {
    expect(descontoSaidaAntecipada(UTIL, "12:30")).toBe(240); // trab. 4h, falta 4h
  });
});

describe("semanaDe", () => {
  it("agrupa qualquer dia na semana de segunda a domingo que o contém", () => {
    // 08/07/2026 é uma quarta-feira -> semana 06/07 (seg) a 12/07 (dom)
    expect(semanaDe("08/07/2026")).toMatchObject({ inicio: "06/07/2026", fim: "12/07/2026" });
    // domingo pertence à semana que começou na segunda anterior
    expect(semanaDe("12/07/2026")).toMatchObject({ inicio: "06/07/2026", fim: "12/07/2026" });
    // segunda é o próprio início
    expect(semanaDe("06/07/2026")).toMatchObject({ inicio: "06/07/2026", fim: "12/07/2026" });
  });
});

describe("minutosTrabalhados", () => {
  it("pareia entrada/saída e soma os turnos", () => {
    expect(minutosTrabalhados(["08:00", "12:00", "13:00", "17:00"])).toBe(480); // 8h
    expect(minutosTrabalhados(["08:00", "16:00"])).toBe(480); // 8h corridas
  });

  it("ignora batida ímpar solta e trata dia sem batida como zero", () => {
    expect(minutosTrabalhados(["08:00", "12:00", "13:00"])).toBe(240); // só o 1º par
    expect(minutosTrabalhados([])).toBe(0);
  });
});

describe("saldoRelogioDiaMinutos", () => {
  it("é trabalhado menos a carga prevista do dia", () => {
    // saiu 2h mais cedo: 08–12 / 13–16 = 7h, previsto 8h -> -60 min
    expect(saldoRelogioDiaMinutos(["08:00", "12:00", "13:00", "16:00"], UTIL)).toBe(-60);
    // cumpriu a jornada: 0
    expect(saldoRelogioDiaMinutos(["08:00", "12:00", "13:00", "17:00"], UTIL)).toBe(0);
    // dia sem batida em dia útil: -8h
    expect(saldoRelogioDiaMinutos([], UTIL)).toBe(-480);
  });
});
