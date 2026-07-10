import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { parseRelogioPdf } from "./parseRelogioPdf.js";

// Fixture reconstruída a partir dos achados documentados sobre o relatório
// real recebido (Sistema Pontual/Betha, funcionária 1076). O PDF original
// não está mais disponível para re-extração byte-a-byte; este arquivo cobre
// os mesmos casos de borda confirmados: dia completo, dias com marcação
// única (esquecimento), e os dois casos de marcação quebrada entre páginas
// sem repetição do cabeçalho "Data:".
const fixturePath = join(dirname(fileURLToPath(import.meta.url)), "__fixtures__", "relatorio-marcacoes-exemplo.txt");

function carregarFixture() {
  return readFileSync(fixturePath, "utf-8");
}

describe("parseRelogioPdf", () => {
  it("extrai matrícula, nome e período do cabeçalho", () => {
    const resultado = parseRelogioPdf(carregarFixture());
    expect(resultado.matricula).toBe("1076");
    expect(resultado.nome).toBe("LORRAINE TAMIRES DE SOUZA OLIVEIRA");
    expect(resultado.periodoInicio).toBe("02/02/2026");
    expect(resultado.periodoFim).toBe("06/07/2026");
  });

  it("agrupa marcações corretamente por dia, na ordem do relatório", () => {
    const resultado = parseRelogioPdf(carregarFixture());
    expect(resultado.dias.map((d) => d.data)).toEqual([
      "02/02/2026",
      "03/02/2026",
      "09/02/2026",
      "24/02/2026",
      "20/03/2026",
      "28/04/2026",
      "15/05/2026",
      "28/05/2026",
      "23/06/2026",
      "06/07/2026",
    ]);
  });

  it("reconhece dia com as 4 marcações completas (03/02/2026)", () => {
    const resultado = parseRelogioPdf(carregarFixture());
    const dia = resultado.dias.find((d) => d.data === "03/02/2026");
    expect(dia.marcacoes.map((m) => m.horario)).toEqual(["08:02", "12:08", "13:00", "14:55"]);
  });

  it("reconhece dias com marcação única (esquecimento de bater ponto)", () => {
    const resultado = parseRelogioPdf(carregarFixture());
    for (const data of ["09/02/2026", "24/02/2026", "28/04/2026", "23/06/2026"]) {
      const dia = resultado.dias.find((d) => d.data === data);
      expect(dia.marcacoes).toHaveLength(1);
    }
  });

  it("junta marcações de um mesmo dia quebradas entre páginas (20/03/2026)", () => {
    const resultado = parseRelogioPdf(carregarFixture());
    const dia = resultado.dias.find((d) => d.data === "20/03/2026");
    // 10:41 e 12:00 estão antes da quebra de página; 16:40 aparece depois,
    // sem repetir "Data:" — precisa continuar pertencendo a este dia.
    expect(dia.marcacoes.map((m) => m.horario)).toEqual(["10:41", "12:00", "16:40"]);
  });

  it("junta marcações de um mesmo dia quebradas entre duas páginas de ruído seguidas (28/05/2026)", () => {
    const resultado = parseRelogioPdf(carregarFixture());
    const dia = resultado.dias.find((d) => d.data === "28/05/2026");
    expect(dia.marcacoes.map((m) => m.horario)).toEqual(["08:01", "12:05", "13:10", "16:17"]);
  });

  it("ignora linhas de ruído de cabeçalho/rodapé de página sem afetar o dia corrente", () => {
    const resultado = parseRelogioPdf(carregarFixture());
    const totalMarcacoes = resultado.dias.reduce((acc, d) => acc + d.marcacoes.length, 0);
    // 4+4+1+1+3+1+4+4+1+4 = 27
    expect(totalMarcacoes).toBe(27);
  });
});
