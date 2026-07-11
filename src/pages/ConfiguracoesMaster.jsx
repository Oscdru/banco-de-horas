import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Settings, ArrowLeft, CheckCircle2, BellRing } from "lucide-react";

// Espelha a tabela `configuracoes` do schema. Hoje há um único ajuste: o dia da
// semana em que o master recebe o lembrete para revisar as solicitações
// pendentes (hora extra / falta) dos funcionários.
//
// NOTA: não existe auto-aprovação por timeout. Hora extra e falta sempre
// dependem da confirmação manual do master (comparando com o relógio de ponto),
// então não faria sentido "aplicar automaticamente" uma declaração sem revisão.
const DIAS_SEMANA = [
  { valor: "domingo", label: "Domingo" },
  { valor: "segunda", label: "Segunda-feira" },
  { valor: "terca", label: "Terça-feira" },
  { valor: "quarta", label: "Quarta-feira" },
  { valor: "quinta", label: "Quinta-feira" },
  { valor: "sexta", label: "Sexta-feira" },
  { valor: "sabado", label: "Sábado" },
];

export default function ConfiguracoesMaster() {
  const navigate = useNavigate();

  // TODO Supabase: ler/gravar em `configuracoes` via RPC.
  const [diaLembreteSalvo, setDiaLembreteSalvo] = useState("sexta");
  const [diaLembrete, setDiaLembrete] = useState(diaLembreteSalvo);
  const [sucesso, setSucesso] = useState(false);

  const alterado = diaLembrete !== diaLembreteSalvo;

  const handleSalvar = () => {
    setDiaLembreteSalvo(diaLembrete);
    setSucesso(true);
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
              <Settings size={18} style={{ color: "var(--color-creme)" }} strokeWidth={2.5} />
            </div>
            <span
              className="text-xs tracking-[0.2em] uppercase font-semibold"
              style={{ color: "var(--color-grafite)", fontFamily: "'IBM Plex Mono', monospace" }}
            >
              Painel do Master
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold leading-tight" style={{ color: "var(--color-tinta)", fontFamily: "'IBM Plex Sans', sans-serif" }}>
            Configurações
          </h1>
        </div>

        <div className="rounded-lg border-2 p-5 sm:p-6 mb-5" style={{ borderColor: "var(--color-tinta)", background: "var(--color-branco)" }}>
          <div className="flex items-center gap-2 mb-4">
            <BellRing size={16} style={{ color: "var(--color-dourado)" }} />
            <h2 className="text-sm font-bold" style={{ color: "var(--color-tinta)" }}>
              Lembrete para revisar solicitações
            </h2>
          </div>

          <div className="mb-4">
            <label htmlFor="config-dia-lembrete" className="block text-xs uppercase tracking-wide font-semibold mb-1.5" style={{ color: "var(--color-grafite)" }}>
              Dia da semana do lembrete
            </label>
            <select
              id="config-dia-lembrete"
              value={diaLembrete}
              onChange={(e) => { setDiaLembrete(e.target.value); setSucesso(false); }}
              className="w-full sm:w-1/2 px-3 py-2.5 rounded border-2 outline-none text-sm"
              style={{ borderColor: "var(--color-borda)", color: "var(--color-tinta)", background: "var(--color-branco)" }}
            >
              {DIAS_SEMANA.map((d) => (
                <option key={d.valor} value={d.valor}>{d.label}</option>
              ))}
            </select>
          </div>

          <p className="text-xs mb-4" style={{ color: "var(--color-cinza)" }}>
            Toda semana, neste dia, o master é lembrado de revisar as solicitações de hora extra
            e falta que estiverem pendentes. Nada é aprovado automaticamente — a confirmação é
            sempre manual, comparando com o relatório do relógio de ponto.
          </p>

          {sucesso && !alterado && (
            <div className="flex items-start gap-2 mb-4 p-2.5 rounded text-sm" style={{ background: "var(--color-sucesso-fundo)", color: "var(--color-sucesso)" }}>
              <CheckCircle2 size={15} className="shrink-0 mt-0.5" />
              <span>Configurações salvas.</span>
            </div>
          )}

          <button
            onClick={handleSalvar}
            disabled={!alterado}
            className="px-5 py-2.5 rounded-md font-semibold text-sm"
            style={{
              background: alterado ? "var(--color-dourado)" : "var(--color-borda)",
              color: alterado ? "var(--color-tinta)" : "var(--color-cinza)",
              cursor: alterado ? "pointer" : "not-allowed",
            }}
          >
            Salvar
          </button>
        </div>
      </div>
    </div>
  );
}
