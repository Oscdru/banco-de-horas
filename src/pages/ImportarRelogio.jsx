import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Upload, ArrowLeft, FileText, CheckCircle2, AlertCircle, Loader2 } from "lucide-react";
import { extrairTextoPdf } from "../lib/extrairTextoPdf";
import { parseRelogioPdf } from "../lib/parseRelogioPdf";
import { buscarFuncionarioReal } from "../lib/funcionariosApi";
import { importarDiasRelogio } from "../lib/relogioApi";

// O funcionário não bate mais ponto pelo app. A importação EXTRAI e GRAVA as
// batidas do relógio físico por funcionário + dia na tabela `relogio_ponto_dias`
// (Supabase). Essas batidas viram a fonte oficial das horas: alimentam o
// comparativo do painel e o relatório oficial. O PDF é lido só no navegador e
// descartado; só os horários extraídos ficam gravados.
async function processarRelatorio(relatorio) {
  if (!relatorio.matricula) {
    return { ok: false, erro: "Não foi possível identificar a matrícula no PDF. Confirme se é o relatório do relógio de ponto (Sistema Pontual/Betha)." };
  }

  const funcionario = await buscarFuncionarioReal(relatorio.matricula);
  if (!funcionario) {
    return { ok: false, erro: `Matrícula ${relatorio.matricula} (${relatorio.nome ?? "sem nome no relatório"}) não corresponde a nenhum funcionário cadastrado.` };
  }

  const dias = relatorio.dias.map((dia) => ({ data: dia.data, horarios: dia.marcacoes.map((m) => m.horario) }));
  const totalMarcacoes = dias.reduce((t, d) => t + d.horarios.length, 0);

  const r = await importarDiasRelogio(funcionario.id, dias);
  if (!r.ok) return { ok: false, erro: "Falha ao gravar as batidas no banco: " + r.erro };

  return {
    ok: true,
    nome: funcionario.nome,
    matricula: funcionario.matricula,
    totalDias: relatorio.dias.length,
    totalMarcacoes,
  };
}

export default function ImportarRelogio() {
  const navigate = useNavigate();
  const inputRef = useRef(null);
  const [nomeArquivo, setNomeArquivo] = useState("");
  const [processando, setProcessando] = useState(false);
  const [erro, setErro] = useState("");
  const [resultado, setResultado] = useState(null);

  const handleArquivo = async (evento) => {
    const arquivo = evento.target.files?.[0];
    if (!arquivo) return;

    setErro("");
    setResultado(null);
    setNomeArquivo(arquivo.name);
    setProcessando(true);

    try {
      const buffer = await arquivo.arrayBuffer();
      const texto = await extrairTextoPdf(buffer);
      const relatorio = parseRelogioPdf(texto);
      const saida = await processarRelatorio(relatorio);
      if (saida.ok) {
        setResultado(saida);
      } else {
        setErro(saida.erro);
      }
    } catch {
      setErro("Não foi possível ler este arquivo. Confirme se é um PDF do relatório do relógio de ponto (Sistema Pontual/Betha).");
    } finally {
      setProcessando(false);
      // O arquivo, o buffer e o texto extraído só existem dentro deste
      // handler — nada deles é guardado em estado. As batidas por dia já foram
      // gravadas no banco (relogio_ponto_dias); aqui fica só o resumo abaixo.
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  return (
    <div className="min-h-screen" style={{ background: "var(--color-creme)" }}>
      <div className="max-w-2xl mx-auto px-4 py-8 sm:px-6 sm:py-10">

        <div className="mb-6 sm:mb-8 pb-5 sm:pb-6 border-b-2" style={{ borderColor: "var(--color-tinta)" }}>
          <button
            onClick={() => navigate("/master/divergencias")}
            className="flex items-center gap-1.5 text-sm font-semibold mb-3"
            style={{ color: "var(--color-grafite)" }}
          >
            <ArrowLeft size={14} /> Voltar
          </button>

          <div className="flex items-center gap-2 mb-1">
            <div
              className="w-8 h-8 flex items-center justify-center rounded-sm shrink-0"
              style={{ background: "var(--color-dourado)" }}
            >
              <Upload size={18} style={{ color: "var(--color-creme)" }} strokeWidth={2.5} />
            </div>
            <span
              className="text-xs tracking-[0.2em] uppercase font-semibold"
              style={{ color: "var(--color-grafite)", fontFamily: "'IBM Plex Mono', monospace" }}
            >
              Painel do Master
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold leading-tight" style={{ color: "var(--color-tinta)", fontFamily: "'IBM Plex Sans', sans-serif" }}>
            Importar relatório do relógio de ponto
          </h1>
        </div>

        <div className="rounded-lg border-2 p-5 sm:p-6 mb-5" style={{ borderColor: "var(--color-tinta)", background: "var(--color-branco)" }}>
          <p className="text-sm mb-4" style={{ color: "var(--color-grafite)" }}>
            Envie o PDF exportado do relógio de ponto físico. O app identifica o funcionário
            pela matrícula e guarda as batidas de cada dia — elas ficam disponíveis no painel
            de aprovações para comparar com as horas extras e faltas declaradas pelo funcionário
            (conferir se ele estava presente no dia). O arquivo é lido só neste navegador e
            descartado assim que a leitura termina; apenas os horários extraídos ficam guardados.
          </p>

          <label
            className="flex flex-col items-center justify-center gap-2 px-4 py-8 rounded-md border-2 border-dashed cursor-pointer text-center"
            style={{ borderColor: "var(--color-borda)", background: "var(--color-creme)" }}
          >
            <FileText size={28} style={{ color: "var(--color-cinza)" }} />
            <span className="text-sm font-semibold" style={{ color: "var(--color-tinta)" }}>
              {nomeArquivo || "Clique para escolher o PDF do relatório"}
            </span>
            <span className="text-xs" style={{ color: "var(--color-cinza)" }}>Formato aceito: .pdf</span>
            <input
              ref={inputRef}
              type="file"
              accept="application/pdf"
              onChange={handleArquivo}
              className="hidden"
            />
          </label>

          {processando && (
            <div className="flex items-center gap-2 mt-4 text-sm" style={{ color: "var(--color-grafite)" }}>
              <Loader2 size={15} className="animate-spin" /> Lendo o relatório...
            </div>
          )}

          {erro && (
            <div
              className="flex items-start gap-2 mt-4 p-3 rounded-md text-sm"
              style={{ background: "var(--color-aviso-fundo)", color: "var(--color-aviso)" }}
            >
              <AlertCircle size={16} className="shrink-0 mt-0.5" />
              <span>{erro}</span>
            </div>
          )}

          {resultado && (
            <div
              className="flex flex-col gap-2 mt-4 p-4 rounded-md text-sm"
              style={{ background: "var(--color-sucesso-fundo)", color: "var(--color-sucesso)" }}
            >
              <div className="flex items-start gap-2">
                <CheckCircle2 size={16} className="shrink-0 mt-0.5" />
                <span>
                  <strong>{resultado.nome}</strong> (matrícula {resultado.matricula}) —{" "}
                  {resultado.totalDias} dia{resultado.totalDias > 1 ? "s" : ""} e{" "}
                  {resultado.totalMarcacoes} batida{resultado.totalMarcacoes === 1 ? "" : "s"} importada{resultado.totalMarcacoes === 1 ? "" : "s"} do relógio.
                </span>
              </div>
              <p>
                As batidas já estão disponíveis para o comparativo das declarações desse
                funcionário no painel de aprovações.
              </p>
              <button
                onClick={() => navigate("/master/divergencias")}
                className="self-start px-3 py-2 rounded-md font-semibold text-sm mt-1"
                style={{ background: "var(--color-tinta)", color: "var(--color-creme)" }}
              >
                Ir para aprovações
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
