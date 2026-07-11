import { useState, useEffect } from "react";
import { useNavigate, Link } from "react-router-dom";
import { CalendarDays, Clock, PlusCircle, CalendarX, CheckCircle2, AlertCircle, LogOut, KeyRound } from "lucide-react";
import { useAuth } from "../lib/auth";
import { criarSolicitacao } from "../lib/solicitacoesApi";
import { meuFuncionario } from "../lib/funcionariosApi";
import { descontoSaidaAntecipada, descontoFaltaFuncionario, diaSemanaDeData } from "../lib/jornada";
import { formatarDuracao, minutosDoDia } from "../lib/horario";

// ATENÇÃO: o funcionário não bate mais ponto pelo app — quem registra o
// horário real de trabalho é o relógio de ponto físico. Aqui ele apenas
// DECLARA hora extra realizada ou comunica uma falta. O master compara essa
// declaração contra o relatório do relógio ("comparativo grotesco") e, ao
// confirmar, lança as horas no banco de horas. No Supabase, cada envio vira
// uma linha em `solicitacoes` (criado_em = now() do servidor) e a oficialização
// no relatório gera o lançamento correspondente em `banco_horas_lancamentos`.

// Converte o valor DD/MM/AAAA nativo (yyyy-mm-dd) para o formato do relatório
// do relógio de ponto, para as duas fontes casarem na comparação do master.
function isoParaDataChave(iso) {
  if (!iso) return "";
  const [ano, mes, dia] = iso.split("-");
  return `${dia}/${mes}/${ano}`;
}

function hojeIso() {
  const hoje = new Date();
  const mm = String(hoje.getMonth() + 1).padStart(2, "0");
  const dd = String(hoje.getDate()).padStart(2, "0");
  return `${hoje.getFullYear()}-${mm}-${dd}`;
}

const ABAS = [
  { key: "hora_extra", label: "Hora extra", icone: PlusCircle },
  { key: "falta", label: "Falta", icone: CalendarX },
];

export default function BaterPonto() {
  const navigate = useNavigate();
  const { usuario, logout } = useAuth();
  // Cadastro real (com jornada) do funcionário logado — usado nos cálculos.
  const [funcionario, setFuncionario] = useState(null);
  useEffect(() => { meuFuncionario().then(setFuncionario); }, []);
  const ehFlexivel = Boolean(funcionario?.cargaSemanal);
  const [enviando, setEnviando] = useState(false);

  const [aba, setAba] = useState("hora_extra");
  const [dataIso, setDataIso] = useState(hojeIso());
  const [duracao, setDuracao] = useState("");
  const [escopoFalta, setEscopoFalta] = useState("dia_todo"); // "dia_todo" | "parcial"
  const [justificativa, setJustificativa] = useState("");
  const [erro, setErro] = useState("");
  const [enviada, setEnviada] = useState(null); // { tipo, data, duracao, escopo }

  const handleSair = () => {
    logout();
    navigate("/login");
  };

  const trocarAba = (nova) => {
    setAba(nova);
    setErro("");
    setEnviada(null);
    setDuracao("");
    setEscopoFalta("dia_todo");
    setJustificativa("");
    setDataIso(hojeIso());
  };

  // A duração (HH:MM) serve tanto para a hora extra quanto para a falta
  // parcial (horas de falta) — o campo só aparece quando faz sentido.
  const usaDuracao = aba === "hora_extra" || (aba === "falta" && escopoFalta === "parcial");

  // Na falta parcial de jornada FIXA, o campo é a HORA DA SAÍDA e o desconto é
  // calculado pela jornada do dia; na flexível, é a quantidade de horas de falta.
  const parcialPorHoraSaida = aba === "falta" && escopoFalta === "parcial" && !ehFlexivel;

  const handleEnviar = async () => {
    setErro("");
    if (enviando) return;
    if (!funcionario) {
      setErro("Carregando seu cadastro — tente de novo em instantes.");
      return;
    }

    if (!dataIso) {
      setErro("Informe a data.");
      return;
    }
    if (aba === "hora_extra" && !duracao) {
      setErro("Informe a quantidade de horas extras (HH:MM).");
      return;
    }
    if (aba === "falta" && escopoFalta === "parcial" && !duracao) {
      setErro(parcialPorHoraSaida ? "Informe a hora da saída (HH:MM)." : "Informe as horas de falta (HH:MM).");
      return;
    }
    if ((aba === "hora_extra" || (aba === "falta" && escopoFalta === "parcial" && ehFlexivel)) && duracao === "00:00") {
      setErro("A quantidade de horas não pode ser zero.");
      return;
    }

    const dataChave = isoParaDataChave(dataIso);
    const ehParcial = aba === "falta" && escopoFalta === "parcial";

    // Calcula os MINUTOS no envio (a jornada é conhecida aqui) — o banco só
    // guarda `duracao_min`; nenhuma tela precisa recalcular depois.
    let duracaoMin = 0;
    let horaSaida = null;
    if (aba === "hora_extra") {
      duracaoMin = minutosDoDia(duracao);
    } else if (ehParcial && parcialPorHoraSaida) {
      const jornadaDia = funcionario?.jornadaSemanal?.[diaSemanaDeData(dataChave)];
      duracaoMin = descontoSaidaAntecipada(jornadaDia, duracao);
      if (duracaoMin <= 0) {
        setErro("A hora informada não gera falta — é igual ou depois do fim da sua jornada nesse dia.");
        return;
      }
      horaSaida = duracao;
    } else if (ehParcial) {
      duracaoMin = minutosDoDia(duracao);
    } else {
      // Falta de dia inteiro: carga do dia (fixa) ou fatia da meta (flexível).
      duracaoMin = descontoFaltaFuncionario({ escopo: "dia_todo", data: dataChave }, funcionario);
    }

    setEnviando(true);
    const r = await criarSolicitacao({
      tipo: aba,
      dataIso,
      duracaoMin,
      escopo: aba === "falta" ? escopoFalta : undefined,
      justificativa: justificativa.trim(),
    });
    setEnviando(false);
    if (!r.ok) {
      setErro(r.erro);
      return;
    }

    setEnviada({ tipo: aba, data: dataChave, duracao: formatarDuracao(duracaoMin), horaSaida, escopo: aba === "falta" ? escopoFalta : undefined });
    setDuracao("");
    setEscopoFalta("dia_todo");
    setJustificativa("");
    setDataIso(hojeIso());
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-8" style={{ background: "var(--color-creme)" }}>
      <div className="w-full max-w-sm sm:max-w-md">

        <div className="flex justify-end gap-2 mb-2">
          <Link
            to="/perfil/senha"
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-semibold border-2"
            style={{ borderColor: "var(--color-borda)", color: "var(--color-grafite)", background: "var(--color-branco)" }}
          >
            <KeyRound size={12} /> Trocar PIN
          </Link>
          <button
            onClick={handleSair}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-semibold border-2"
            style={{ borderColor: "var(--color-borda)", color: "var(--color-grafite)", background: "var(--color-branco)" }}
          >
            <LogOut size={12} /> Sair
          </button>
        </div>

        <div className="text-center mb-6">
          {usuario?.nome && (
            <p className="text-lg font-bold" style={{ color: "var(--color-tinta)" }}>
              {usuario.nome}
            </p>
          )}
        </div>

        {/* Alternância entre hora extra e falta */}
        <div className="grid grid-cols-2 gap-2 mb-5">
          {ABAS.map(({ key, label, icone: Icone }) => {
            const ativa = aba === key;
            return (
              <button
                key={key}
                onClick={() => trocarAba(key)}
                className="flex items-center justify-center gap-1.5 py-2.5 rounded-md text-sm font-semibold border-2"
                style={{
                  borderColor: ativa ? "var(--color-tinta)" : "var(--color-borda)",
                  background: ativa ? "var(--color-tinta)" : "var(--color-branco)",
                  color: ativa ? "var(--color-creme)" : "var(--color-grafite)",
                }}
              >
                <Icone size={15} /> {label}
              </button>
            );
          })}
        </div>

        <div
          className="rounded-lg border-2 p-4 sm:p-5 mb-5"
          style={{ borderColor: "var(--color-tinta)", background: "var(--color-branco)" }}
        >
          <div className="mb-4">
            <label
              htmlFor="ponto-data"
              className="flex items-center gap-1.5 text-xs uppercase tracking-wide font-semibold mb-1.5"
              style={{ color: "var(--color-grafite)" }}
            >
              <CalendarDays size={13} /> Data
            </label>
            <input
              id="ponto-data"
              type="date"
              value={dataIso}
              onChange={(e) => setDataIso(e.target.value)}
              className="w-full px-3 py-2.5 rounded border-2 outline-none text-base"
              style={{ borderColor: "var(--color-borda)", color: "var(--color-tinta)", fontFamily: "'IBM Plex Mono', monospace" }}
            />
          </div>

          {aba === "falta" && (
            <div className="mb-4">
              <label
                className="flex items-center gap-1.5 text-xs uppercase tracking-wide font-semibold mb-1.5"
                style={{ color: "var(--color-grafite)" }}
              >
                <CalendarX size={13} /> Tipo de falta
              </label>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { key: "dia_todo", label: "Dia inteiro" },
                  { key: "parcial", label: "Saída antecipada" },
                ].map(({ key, label }) => {
                  const ativa = escopoFalta === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={ativa}
                      onClick={() => { setEscopoFalta(key); setDuracao(""); setErro(""); }}
                      className="py-2 rounded-md text-sm font-semibold border-2"
                      style={{
                        borderColor: ativa ? "var(--color-tinta)" : "var(--color-borda)",
                        background: ativa ? "var(--color-tinta)" : "var(--color-branco)",
                        color: ativa ? "var(--color-creme)" : "var(--color-grafite)",
                      }}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
              {escopoFalta === "dia_todo" && (
                <p className="text-xs mt-1.5" style={{ color: "var(--color-cinza)" }}>
                  {ehFlexivel
                    ? "Desconta a fatia diária da sua meta semanal (meta ÷ dias)."
                    : "Desconta a carga horária do dia conforme sua jornada cadastrada."}
                </p>
              )}
            </div>
          )}

          {usaDuracao && (
            <div className="mb-4">
              <label
                htmlFor="ponto-duracao"
                className="flex items-center gap-1.5 text-xs uppercase tracking-wide font-semibold mb-1.5"
                style={{ color: "var(--color-grafite)" }}
              >
                <Clock size={13} />{" "}
                {aba === "hora_extra"
                  ? "Quantidade de horas extras (HH:MM)"
                  : parcialPorHoraSaida
                    ? "Hora da saída (HH:MM)"
                    : "Horas de falta (HH:MM)"}
              </label>
              <input
                id="ponto-duracao"
                type="time"
                value={duracao}
                onChange={(e) => setDuracao(e.target.value)}
                className="w-full px-3 py-2.5 rounded border-2 outline-none text-lg tracking-widest"
                style={{ borderColor: "var(--color-borda)", color: "var(--color-tinta)", fontFamily: "'IBM Plex Mono', monospace" }}
              />
              {parcialPorHoraSaida && (
                <p className="text-xs mt-1.5" style={{ color: "var(--color-cinza)" }}>
                  Informe a hora em que saiu; a falta é calculada pela sua jornada do dia.
                </p>
              )}
            </div>
          )}

          <div className="mb-1">
            <label
              htmlFor="ponto-justificativa"
              className="flex items-center gap-1.5 text-xs uppercase tracking-wide font-semibold mb-1.5"
              style={{ color: "var(--color-grafite)" }}
            >
              Justificativa <span style={{ color: "var(--color-cinza)" }}>(opcional)</span>
            </label>
            <textarea
              id="ponto-justificativa"
              value={justificativa}
              onChange={(e) => setJustificativa(e.target.value)}
              rows={3}
              placeholder={aba === "hora_extra" ? "Ex.: demanda extra no fechamento do mês." : "Ex.: consulta médica."}
              className="w-full px-3 py-2.5 rounded border-2 outline-none text-sm resize-none"
              style={{ borderColor: "var(--color-borda)", color: "var(--color-tinta)" }}
            />
          </div>
        </div>

        {erro && (
          <div
            className="flex items-start gap-2 mb-4 p-3 rounded-md text-sm"
            style={{ background: "var(--color-aviso-fundo)", color: "var(--color-aviso)" }}
          >
            <AlertCircle size={16} className="shrink-0 mt-0.5" />
            <span>{erro}</span>
          </div>
        )}

        {enviada && (
          <div
            className="flex items-start gap-2 mb-4 p-3 rounded-md text-sm"
            style={{ background: "var(--color-sucesso-fundo)", color: "var(--color-sucesso)" }}
          >
            <CheckCircle2 size={16} className="shrink-0 mt-0.5" />
            <span>
              {enviada.tipo === "hora_extra"
                ? `Hora extra de ${enviada.duracao} em ${enviada.data} enviada ao master.`
                : enviada.escopo === "parcial"
                  ? `Falta parcial de ${enviada.duracao}${enviada.horaSaida ? ` (saiu às ${enviada.horaSaida})` : ""} em ${enviada.data} comunicada ao master.`
                  : `Falta (dia inteiro) em ${enviada.data} comunicada ao master.`}{" "}
              Aguarde a análise e o lançamento.
            </span>
          </div>
        )}

        <button
          onClick={handleEnviar}
          disabled={enviando}
          className="w-full flex items-center justify-center gap-2 py-4 rounded-md font-bold text-lg"
          style={{ background: enviando ? "var(--color-borda)" : "var(--color-dourado)", color: enviando ? "var(--color-cinza)" : "var(--color-tinta)" }}
        >
          {aba === "hora_extra" ? <PlusCircle size={20} /> : <CalendarX size={20} />}
          {enviando ? "Enviando..." : aba === "hora_extra" ? "Enviar hora extra" : "Comunicar falta"}
        </button>
      </div>
    </div>
  );
}
