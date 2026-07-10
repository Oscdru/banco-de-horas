import { describe, it, expect } from "vitest";
import { montarRelatorioHoras } from "./bancoHoras.js";

// As declarações chegam com `duracaoMin` já calculado no envio (convenção do
// projeto): sempre positivo; o sinal vem do tipo (+extra / −falta). 06/07/2026
// é segunda; 07/07 é terça.

describe("montarRelatorioHoras", () => {
  it("hora extra: o relógio prevalece (5h declaradas viram o que o relógio mostra)", () => {
    const args = {
      declaracoes: [{ id: 1, tipo: "hora_extra", duracao: "05:00", duracaoMin: 300, data: "06/07/2026" }],
      relogioDetalhe: [{ data: "06/07/2026", trabalhado: 540, previsto: 480, saldo: 60 }], // +1h no relógio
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
      declaracoes: [{ id: 2, tipo: "falta", escopo: "parcial", duracao: "02:00", duracaoMin: 120, data: "06/07/2026" }],
      relogioDetalhe: [{ data: "06/07/2026", trabalhado: 360, previsto: 480, saldo: -120 }],
    });
    expect(r.itens[0]).toMatchObject({ valorApp: -120, valorRelogio: -120, divergente: false });
    expect(r.saldoOficial).toBe(-120); // só o relógio, uma vez
    expect(r.avisos).toHaveLength(0);
  });

  it("falta de dia inteiro que o relógio não lista usa o valor gravado (pela jornada no envio)", () => {
    const r = montarRelatorioHoras({
      declaracoes: [{ id: 3, tipo: "falta", escopo: "dia_todo", duracaoMin: 480, data: "07/07/2026" }],
      relogioDetalhe: [],
    });
    expect(r.itens[0]).toMatchObject({ temRelogio: false, valorApp: -480, valorRelogio: -480 });
    expect(r.saldoOficial).toBe(-480);
  });

  it("hora extra num dia SEM relógio (notificação) soma pelo valor do app", () => {
    const r = montarRelatorioHoras({
      declaracoes: [{ id: 4, tipo: "hora_extra", duracao: "05:00", duracaoMin: 300, data: "07/07/2026" }],
      relogioDetalhe: [],
    });
    expect(r.itens[0]).toMatchObject({ temRelogio: false, valorApp: 300, divergente: false });
    expect(r.saldoOficial).toBe(300); // sem relógio -> soma
  });

  it("soma o saldo geral do relógio, incluindo dias não declarados", () => {
    const r = montarRelatorioHoras({
      declaracoes: [{ id: 5, tipo: "hora_extra", duracao: "01:00", duracaoMin: 60, data: "06/07/2026" }],
      relogioDetalhe: [
        { data: "06/07/2026", trabalhado: 540, previsto: 480, saldo: 60 },  // declarado (+1h)
        { data: "07/07/2026", trabalhado: 420, previsto: 480, saldo: -60 }, // não declarado (−1h)
      ],
    });
    expect(r.relogioMinutos).toBe(0);
    expect(r.saldoOficial).toBe(0); // +1h declarado e −1h não declarado se anulam
  });
});
