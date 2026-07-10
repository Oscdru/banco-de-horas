import { describe, it, expect } from "vitest";
import { montarRelatorioHoras } from "./bancoHoras.js";

const UTIL = { entrada: "08:00", saidaAlmoco: "12:00", voltaAlmoco: "13:00", saida: "17:00", folga: false };
const FOLGA = { folga: true };
// 0=domingo..6=sábado. 06/07/2026 = segunda; 07/07 = terça.
const JORNADA = { 0: FOLGA, 1: UTIL, 2: UTIL, 3: UTIL, 4: UTIL, 5: UTIL, 6: FOLGA };

describe("montarRelatorioHoras", () => {
  it("hora extra: o relógio prevalece (5h declaradas viram o que o relógio mostra)", () => {
    const args = {
      declaracoes: [{ id: 1, tipo: "hora_extra", duracao: "05:00", data: "06/07/2026" }],
      relogioDetalhe: [{ data: "06/07/2026", trabalhado: 540, previsto: 480, saldo: 60 }], // +1h no relógio
      funcionario: { jornadaSemanal: JORNADA },
    };
    const r = montarRelatorioHoras(args);
    expect(r.itens[0]).toMatchObject({ valorApp: 300, valorRelogio: 60, divergente: true, escolha: "relogio", valorAprovado: 60 });
    expect(r.saldoOficial).toBe(60); // vale o relógio
    expect(r.avisos).toHaveLength(1);

    // master escolhe manter o valor do app
    const rApp = montarRelatorioHoras({ ...args, escolhas: { 1: "app" } });
    expect(rApp.saldoOficial).toBe(300);
  });

  it("falta parcial coberta pelo relógio não conta em dobro (dentro de ±10 min)", () => {
    const r = montarRelatorioHoras({
      declaracoes: [{ id: 2, tipo: "falta", escopo: "parcial", duracao: "02:00", data: "06/07/2026" }],
      relogioDetalhe: [{ data: "06/07/2026", trabalhado: 360, previsto: 480, saldo: -120 }],
      funcionario: { jornadaSemanal: JORNADA },
    });
    expect(r.itens[0]).toMatchObject({ valorApp: -120, valorRelogio: -120, divergente: false });
    expect(r.saldoOficial).toBe(-120); // só o relógio, uma vez
    expect(r.avisos).toHaveLength(0);
  });

  it("falta de dia inteiro que o relógio não lista usa a jornada cadastrada", () => {
    const r = montarRelatorioHoras({
      declaracoes: [{ id: 3, tipo: "falta", escopo: "dia_todo", data: "07/07/2026" }],
      relogioDetalhe: [],
      funcionario: { jornadaSemanal: JORNADA },
    });
    expect(r.itens[0]).toMatchObject({ temRelogio: false, valorApp: -480, valorRelogio: -480 });
    expect(r.saldoOficial).toBe(-480);
  });

  it("hora extra num dia SEM relógio (notificação) soma pelo valor do app", () => {
    const r = montarRelatorioHoras({
      declaracoes: [{ id: 4, tipo: "hora_extra", duracao: "05:00", data: "07/07/2026" }],
      relogioDetalhe: [],
      funcionario: { jornadaSemanal: JORNADA },
    });
    expect(r.itens[0]).toMatchObject({ temRelogio: false, valorApp: 300, divergente: false });
    expect(r.saldoOficial).toBe(300); // sem relógio -> soma
  });

  it("soma o saldo geral do relógio, incluindo dias não declarados", () => {
    const r = montarRelatorioHoras({
      declaracoes: [{ id: 5, tipo: "hora_extra", duracao: "01:00", data: "06/07/2026" }],
      relogioDetalhe: [
        { data: "06/07/2026", trabalhado: 540, previsto: 480, saldo: 60 },  // declarado (+1h)
        { data: "07/07/2026", trabalhado: 420, previsto: 480, saldo: -60 }, // não declarado (−1h)
      ],
      funcionario: { jornadaSemanal: JORNADA },
    });
    expect(r.relogioMinutos).toBe(0);
    expect(r.saldoOficial).toBe(0); // +1h declarado e −1h não declarado se anulam
  });
});
