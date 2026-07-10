import { describe, it, expect } from "vitest";
import { minutosDoDia, diffMinutos, duracaoMinutos, formatarDuracao } from "./horario.js";

describe("minutosDoDia", () => {
  it("converte HH:MM em minutos desde a meia-noite", () => {
    expect(minutosDoDia("00:00")).toBe(0);
    expect(minutosDoDia("08:05")).toBe(485);
    expect(minutosDoDia("23:59")).toBe(1439);
  });
});

describe("diffMinutos", () => {
  it("é a distância absoluta, independente da ordem dos argumentos", () => {
    expect(diffMinutos("08:00", "08:05")).toBe(5);
    expect(diffMinutos("08:05", "08:00")).toBe(5);
    expect(diffMinutos("12:00", "12:00")).toBe(0);
  });
});

describe("duracaoMinutos", () => {
  it("mede o intervalo início→fim no mesmo dia", () => {
    expect(duracaoMinutos("08:00", "12:00")).toBe(240);
  });

  it("conta zero para intervalo invertido ou incompleto", () => {
    expect(duracaoMinutos("12:00", "08:00")).toBe(0);
    expect(duracaoMinutos("", "12:00")).toBe(0);
    expect(duracaoMinutos("08:00", "")).toBe(0);
  });
});

describe("formatarDuracao", () => {
  it("formata minutos como HH:MM, com zero à esquerda", () => {
    expect(formatarDuracao(0)).toBe("00:00");
    expect(formatarDuracao(150)).toBe("02:30");
    expect(formatarDuracao(5)).toBe("00:05");
  });

  it("aceita totais acima de 24h (saldo acumulado)", () => {
    expect(formatarDuracao(1830)).toBe("30:30");
  });
});
