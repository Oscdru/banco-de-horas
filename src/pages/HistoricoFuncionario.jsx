import { useState, useEffect } from "react";
import { useNavigate, useParams, Link } from "react-router-dom";
import { ArrowLeft, Printer, PlusCircle, CalendarX, Clock, Wallet, FileClock, AlertTriangle, FileCheck, Loader2 } from "lucide-react";
import { buscarFuncionarioReal } from "../lib/funcionariosApi";
import { listarDoFuncionario } from "../lib/solicitacoesApi";
import { listarDiasRelogio } from "../lib/relogioApi";
import { calcularSaldoRelogio } from "../lib/jornada";
import { formatarDuracao } from "../lib/horario";

// "+HH:MM" / "−HH:MM" — saldo líquido pode ser negativo (mais faltas que extras).
function formatarSaldoAssinado(minutos) {
  const sinal = minutos < 0 ? "−" : "+";
  return `${sinal}${formatarDuracao(Math.abs(minutos))}`;
}

// Histórico de lançamentos (hora extra / falta) e saldo PROVISÓRIO de horas de
// um funcionário — soma das declarações do app. O valor oficial é conciliado
// com o relógio de ponto na geração do relatório (ver relatorio.js / bancoHoras.js).

const STATUS_ESTILO = {
  provisorio: { label: "Provisório", background: "var(--color-aviso-fundo)", color: "var(--color-aviso)" },
  oficial: { label: "Oficial", background: "var(--color-sucesso-fundo)", color: "var(--color-sucesso)" },
  recusada: { label: "Recusada", background: "var(--color-erro-fundo)", color: "var(--color-erro)" },
};

export default function HistoricoFuncionario() {
  const navigate = useNavigate();
  const { matricula } = useParams();
  // Funcionário, lançamentos e relógio importado vêm todos do Supabase.
  const [funcionario, setFuncionario] = useState(null);
  const [lancamentos, setLancamentos] = useState([]);
  const [relogio, setRelogio] = useState({ modo: "fixa", minutos: 0, detalhe: [] });
  const [carregando, setCarregando] = useState(true);

  useEffect(() => {
    (async () => {
      const f = await buscarFuncionarioReal(matricula);
      if (f) {
        const [r, dias] = await Promise.all([listarDoFuncionario(f.id), listarDiasRelogio(f.id)]);
        if (r.ok) setLancamentos(r.solicitacoes);
        setRelogio(calcularSaldoRelogio(f, dias));
      }
      setFuncionario(f);
      setCarregando(false);
    })();
  }, [matricula]);

  if (carregando) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: "var(--color-creme)" }}>
        <span className="flex items-center gap-2 text-sm" style={{ color: "var(--color-cinza)" }}>
          <Loader2 size={16} className="animate-spin" /> Carregando histórico...
        </span>
      </div>
    );
  }

  if (!funcionario) {
    return (
      <div className="min-h-screen" style={{ background: "var(--color-creme)" }}>
        <div className="max-w-3xl mx-auto px-4 py-8 sm:px-6 sm:py-10">
          <button
            onClick={() => navigate("/master/funcionarios")}
            className="flex items-center gap-1.5 text-sm font-semibold mb-4"
            style={{ color: "var(--color-grafite)" }}
          >
            <ArrowLeft size={14} /> Voltar
          </button>
          <div className="rounded-lg border-2 p-6 text-center" style={{ borderColor: "var(--color-tinta)", background: "var(--color-branco)" }}>
            <p className="font-semibold" style={{ color: "var(--color-tinta)" }}>
              Matrícula {matricula} não encontrada.
            </p>
          </div>
        </div>
      </div>
    );
  }

  // Somatórios do lado app, direto dos lançamentos (duracao_min gravado no envio).
  const validas = lancamentos.filter((s) => s.status !== "recusada");
  const minutosExtra = validas.filter((s) => s.tipo === "hora_extra").reduce((t, s) => t + s.duracaoMin, 0);
  const minutosFalta = validas.filter((s) => s.tipo === "falta").reduce((t, s) => t + s.duracaoMin, 0);
  const faltas = validas.filter((s) => s.tipo === "falta").length;
  // Saldo = relógio + declarações do app dos dias que o relógio NÃO tem
  // (conflitos, dias que o relógio já cobre, ficam a decidir no relatório).
  const datasRelogio = new Set(relogio.detalhe.map((d) => d.data));
  const appForaDoRelogio = validas.filter((s) => !datasRelogio.has(s.data));
  const extraForaMin = appForaDoRelogio.filter((s) => s.tipo === "hora_extra").reduce((t, s) => t + s.duracaoMin, 0);
  const faltaForaMin = appForaDoRelogio.filter((s) => s.tipo === "falta").reduce((t, s) => t + s.duracaoMin, 0);
  const conflitosPendentes = validas.filter((s) => s.status === "provisorio" && !s.origemAprovacao && datasRelogio.has(s.data)).length;
  const saldoOficial = relogio.minutos + extraForaMin - faltaForaMin;
  const saldoNegativo = saldoOficial < 0;

  return (
    <div className="min-h-screen" style={{ background: "var(--color-creme)" }}>
      <div className="max-w-3xl mx-auto px-4 py-8 sm:px-6 sm:py-10">

        <button
          onClick={() => navigate("/master/funcionarios")}
          className="flex items-center gap-1.5 text-sm font-semibold mb-3 print:hidden"
          style={{ color: "var(--color-grafite)" }}
        >
          <ArrowLeft size={14} /> Voltar
        </button>

        <div className="mb-6 pb-5 border-b-2" style={{ borderColor: "var(--color-tinta)" }}>
          {/* No celular o título fica em cima e os botões embaixo (largura
              total); lado a lado só a partir de sm — senão os botões espremem
              o nome do funcionário a uma palavra por linha. */}
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
            <div>
              <span
                className="text-xs tracking-[0.2em] uppercase font-semibold"
                style={{ color: "var(--color-grafite)", fontFamily: "'IBM Plex Mono', monospace" }}
              >
                Painel do Master · Relatório individual
              </span>
              <h1 className="text-2xl sm:text-3xl font-bold leading-tight mt-1" style={{ color: "var(--color-tinta)", fontFamily: "'IBM Plex Sans', sans-serif" }}>
                {funcionario.nome}
              </h1>
              <p className="text-xs mt-1" style={{ color: "var(--color-cinza)", fontFamily: "'IBM Plex Mono', monospace" }}>
                Matrícula {funcionario.matricula} · {funcionario.ativo ? "Ativo" : "Inativo"}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 sm:shrink-0 print:hidden">
              <Link
                to={`/master/funcionarios/${funcionario.matricula}/relatorio`}
                className="flex items-center gap-1.5 px-3 py-2 rounded-md text-sm font-semibold"
                style={{ background: "var(--color-dourado)", color: "var(--color-tinta)" }}
              >
                <FileCheck size={14} /> Gerar relatório de horas
              </Link>
              <button
                onClick={() => window.print()}
                className="flex items-center gap-1.5 px-3 py-2 rounded-md text-sm font-semibold border-2"
                style={{ borderColor: "var(--color-tinta)", color: "var(--color-tinta)", background: "var(--color-branco)" }}
              >
                <Printer size={14} /> Imprimir provisório
              </button>
            </div>
          </div>
        </div>

        {/* Saldo reconciliado: relógio de ponto + declarações do app */}
        <div
          className="rounded-lg border-2 p-4 mb-3"
          style={{ borderColor: "var(--color-tinta)", background: saldoNegativo ? "var(--color-erro-fundo)" : "var(--color-sucesso-fundo)" }}
        >
          <span className="flex items-center gap-1.5 text-xs uppercase tracking-wide font-semibold" style={{ color: saldoNegativo ? "var(--color-erro)" : "var(--color-sucesso)" }}>
            <Wallet size={13} /> Saldo do banco de horas
          </span>
          <p className="text-4xl font-bold tabular-nums mt-1" style={{ color: saldoNegativo ? "var(--color-erro)" : "var(--color-sucesso)", fontFamily: "'IBM Plex Mono', monospace" }}>
            {formatarSaldoAssinado(saldoOficial)}
          </p>
          <p className="text-xs mt-1" style={{ color: saldoNegativo ? "var(--color-erro)" : "var(--color-sucesso)" }}>
            {conflitosPendentes > 0
              ? `Relógio + app. ${conflitosPendentes} conflito${conflitosPendentes > 1 ? "s" : ""} com o relógio aguardando sua decisão no painel.`
              : relogio.detalhe.length === 0
                ? "Ainda sem relógio importado — considera só as declarações do app."
                : "Conciliado: relógio de ponto + declarações do app (dias que o relógio não tem)."}
          </p>
        </div>

        <div className="grid grid-cols-3 gap-3 mb-3">
          <div className="rounded-lg border-2 p-3" style={{ borderColor: "var(--color-tinta)", background: "var(--color-branco)" }}>
            <span className="flex items-center gap-1.5 text-[11px] uppercase tracking-wide font-semibold" style={{ color: "var(--color-cinza)" }}>
              <PlusCircle size={12} /> Horas extras
            </span>
            <p className="text-xl font-bold tabular-nums mt-0.5" style={{ color: "var(--color-sucesso)", fontFamily: "'IBM Plex Mono', monospace" }}>
              +{formatarDuracao(minutosExtra)}
            </p>
          </div>
          <div className="rounded-lg border-2 p-3" style={{ borderColor: "var(--color-tinta)", background: "var(--color-branco)" }}>
            <span className="flex items-center gap-1.5 text-[11px] uppercase tracking-wide font-semibold" style={{ color: "var(--color-cinza)" }}>
              <CalendarX size={12} /> Descontos (faltas)
            </span>
            <p className="text-xl font-bold tabular-nums mt-0.5" style={{ color: "var(--color-erro)", fontFamily: "'IBM Plex Mono', monospace" }}>
              −{formatarDuracao(minutosFalta)}
            </p>
          </div>
          <div className="rounded-lg border-2 p-3" style={{ borderColor: "var(--color-tinta)", background: "var(--color-branco)" }}>
            <span className="flex items-center gap-1.5 text-[11px] uppercase tracking-wide font-semibold" style={{ color: "var(--color-cinza)" }}>
              <CalendarX size={12} /> Nº de faltas
            </span>
            <p className="text-xl font-bold tabular-nums mt-0.5" style={{ color: "var(--color-tinta)", fontFamily: "'IBM Plex Mono', monospace" }}>
              {faltas}
            </p>
          </div>
        </div>

        <h2 className="flex items-center gap-1.5 text-xs uppercase tracking-wide font-semibold mb-2 mt-6" style={{ color: "var(--color-grafite)" }}>
          <Clock size={14} /> Lançamentos do app
        </h2>

        {lancamentos.length === 0 ? (
          <div className="rounded-lg border-2 p-6 text-center text-sm" style={{ borderColor: "var(--color-borda)", background: "var(--color-branco)", color: "var(--color-cinza)" }}>
            Nenhum lançamento registrado para este funcionário.
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {lancamentos.map((l) => (
              <LinhaLancamento key={l.id} lancamento={l} />
            ))}
          </div>
        )}

        {relogio.detalhe.length > 0 && (
          <>
            <h2 className="flex items-center gap-1.5 text-xs uppercase tracking-wide font-semibold mb-2 mt-6" style={{ color: "var(--color-grafite)" }}>
              <FileClock size={14} /> Relógio de ponto importado (base do relatório oficial)
              {relogio.modo === "semanal" && <span style={{ color: "var(--color-cinza)" }}>· por semana (carga semanal)</span>}
            </h2>
            <div className="flex flex-col gap-2">
              {relogio.modo === "semanal"
                ? relogio.detalhe.map((s) => <LinhaRelogioSemana key={s.chave} semana={s} />)
                : relogio.detalhe.map((d) => <LinhaRelogio key={d.data} dia={d} />)}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function LinhaRelogio({ dia }) {
  const { data, horarios, previsto, saldo } = dia;
  const negativo = saldo < 0;
  // Batida ímpar = não fecha par entrada/saída (esquecimento). O trabalhado
  // do dia sai subestimado; o master precisa conferir manualmente.
  const incompleta = horarios.length % 2 === 1;
  const entrada = horarios[0] ?? "—";
  const saida = horarios.length > 1 ? horarios[horarios.length - 1] : "—";
  return (
    <div
      className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border-2 p-3"
      style={{ borderColor: incompleta ? "var(--color-aviso)" : "var(--color-tinta)", background: incompleta ? "var(--color-aviso-fundo)" : "var(--color-branco)" }}
    >
      <span className="text-sm font-semibold tabular-nums" style={{ color: "var(--color-tinta)", fontFamily: "'IBM Plex Mono', monospace" }}>
        {data}
      </span>
      <span className="text-sm tabular-nums" style={{ color: "var(--color-grafite)", fontFamily: "'IBM Plex Mono', monospace" }}>
        entrada {entrada} · saída {saida}
      </span>
      <span className="text-xs" style={{ color: "var(--color-cinza)" }}>
        prev. {formatarDuracao(previsto)}
      </span>
      {incompleta && (
        <span className="flex items-center gap-1 text-xs font-semibold" style={{ color: "var(--color-aviso)" }}>
          <AlertTriangle size={12} /> batida incompleta
        </span>
      )}
      <span className="ml-auto text-sm font-bold tabular-nums" style={{ color: negativo ? "var(--color-erro)" : "var(--color-sucesso)", fontFamily: "'IBM Plex Mono', monospace" }}>
        {formatarSaldoAssinado(saldo)}
      </span>
    </div>
  );
}

// Linha por SEMANA (jornada de carga horária semanal): trabalhado × meta.
function LinhaRelogioSemana({ semana }) {
  const { inicio, fim, trabalhado, meta, saldo, dias } = semana;
  const negativo = saldo < 0;
  return (
    <div
      className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border-2 p-3"
      style={{ borderColor: "var(--color-tinta)", background: "var(--color-branco)" }}
    >
      <span className="text-sm font-semibold tabular-nums" style={{ color: "var(--color-tinta)", fontFamily: "'IBM Plex Mono', monospace" }}>
        {inicio}–{fim}
      </span>
      <span className="text-xs" style={{ color: "var(--color-cinza)" }}>
        {dias.length} dia{dias.length === 1 ? "" : "s"} · trab. {formatarDuracao(trabalhado)} / meta {formatarDuracao(meta)}
      </span>
      <span className="ml-auto text-sm font-bold tabular-nums" style={{ color: negativo ? "var(--color-erro)" : "var(--color-sucesso)", fontFamily: "'IBM Plex Mono', monospace" }}>
        {formatarSaldoAssinado(saldo)}
      </span>
    </div>
  );
}

function LinhaLancamento({ lancamento }) {
  const { data, tipo, duracao, escopo, justificativa, status } = lancamento;
  const ehHoraExtra = tipo === "hora_extra";
  const statusEstilo = STATUS_ESTILO[status] ?? STATUS_ESTILO.provisorio;

  const rotuloTipo = ehHoraExtra
    ? `Hora extra · ${duracao}`
    : escopo === "parcial"
      ? `Falta parcial · ${duracao}`
      : "Falta · dia inteiro";

  // Impacto no banco de horas (duracao_min já calculado no envio).
  const minutos = `${ehHoraExtra ? "+" : "−"}${duracao}`;

  return (
    <div
      className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border-2 p-3"
      style={{ borderColor: "var(--color-tinta)", background: "var(--color-branco)" }}
    >
      <span className="text-sm font-semibold tabular-nums" style={{ color: "var(--color-tinta)", fontFamily: "'IBM Plex Mono', monospace" }}>
        {data}
      </span>
      <span
        className="flex items-center gap-1.5 px-2 py-0.5 rounded text-xs font-semibold"
        style={ehHoraExtra ? { background: "var(--color-aviso-fundo)", color: "var(--color-aviso)" } : { background: "var(--color-erro-fundo)", color: "var(--color-erro)" }}
      >
        {ehHoraExtra ? <PlusCircle size={12} /> : <CalendarX size={12} />}
        {rotuloTipo}
      </span>
      <span className="text-sm font-bold tabular-nums" style={{ color: ehHoraExtra ? "var(--color-sucesso)" : "var(--color-erro)", fontFamily: "'IBM Plex Mono', monospace" }}>
        {minutos}
      </span>
      {justificativa && (
        <span className="text-sm" style={{ color: "var(--color-grafite)" }}>
          {justificativa}
        </span>
      )}
      <span
        className="ml-auto px-2 py-0.5 rounded text-xs font-semibold"
        style={{ background: statusEstilo.background, color: statusEstilo.color }}
      >
        {statusEstilo.label}
      </span>
    </div>
  );
}
