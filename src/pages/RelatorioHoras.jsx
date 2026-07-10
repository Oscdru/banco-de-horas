import { useState, useEffect, useCallback } from "react";
import { useNavigate, useParams, Link } from "react-router-dom";
import { ArrowLeft, Printer, Upload, Wallet, FileClock, CheckCircle2, AlertTriangle, Loader2 } from "lucide-react";
import { relatorioFuncionario } from "../lib/relatorio";
import { oficializarRelatorio, brParaIso } from "../lib/relogioApi";
import { formatarDuracao } from "../lib/horario";

function fmt(min) {
  return `${min < 0 ? "−" : "+"}${formatarDuracao(Math.abs(min))}`;
}

// Relatório oficial de horas: exige o relógio importado; mostra um EXTRATO limpo
// (por dia: data, entrada, saída, previsão, total; ou por semana na jornada
// flexível) e o saldo oficial. "Oficializar" grava o banco de horas
// (`banco_horas_lancamentos`) e marca as declarações como oficiais, e imprime.
export default function RelatorioHoras() {
  const { matricula } = useParams();
  const [rel, setRel] = useState(null);
  const [carregando, setCarregando] = useState(true);
  const [oficializando, setOficializando] = useState(false);
  const [oficializado, setOficializado] = useState(false);

  const carregar = useCallback(async () => {
    const r = await relatorioFuncionario(matricula);
    setRel(r);
    setCarregando(false);
  }, [matricula]);
  useEffect(() => { carregar(); }, [carregar]);

  if (carregando) {
    return (
      <Casca>
        <div className="flex items-center gap-2 justify-center py-10 text-sm" style={{ color: "#8A8478" }}>
          <Loader2 size={16} className="animate-spin" /> Carregando relatório...
        </div>
      </Casca>
    );
  }

  const funcionario = rel?.funcionario;
  if (!funcionario) {
    return (
      <Casca>
        <div className="rounded-lg border-2 p-6 text-center" style={{ borderColor: "#1C2321", background: "#FFFFFF" }}>
          <p className="font-semibold" style={{ color: "#1C2321" }}>Matrícula {matricula} não encontrada.</p>
        </div>
      </Casca>
    );
  }

  const { relogio, saldoOficial, conflitosPendentes, itens, declaracoes } = rel;

  if (relogio.detalhe.length === 0) {
    return (
      <Casca funcionario={funcionario}>
        <div className="rounded-lg border-2 p-6 text-center" style={{ borderColor: "#8A4A1C", background: "#F5E6D8" }}>
          <Upload size={28} style={{ color: "#8A4A1C" }} className="mx-auto mb-2" />
          <p className="font-bold mb-1" style={{ color: "#8A4A1C" }}>Importe o relógio de ponto primeiro</p>
          <p className="text-sm mb-4" style={{ color: "#8A4A1C" }}>
            O relatório oficial só pode ser emitido com o PDF do relógio (a fonte oficial das horas).
          </p>
          <Link to="/master/importar" className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md text-sm font-semibold" style={{ background: "#C98A2C", color: "#1C2321" }}>
            <Upload size={14} /> Importar PDF do relógio
          </Link>
        </div>
      </Casca>
    );
  }

  const negativo = saldoOficial < 0;
  const ehSemanal = relogio.modo === "semanal";

  const handleOficializar = async () => {
    if (oficializando) return;
    setOficializando(true);

    let lancamentos;
    let decisoes;
    if (ehSemanal) {
      lancamentos = relogio.detalhe.map((s) => ({ data: brParaIso(s.inicio), minutos: s.saldo, origem: "relogio" }));
      decisoes = declaracoes.map((d) => ({ id: d.id, valorAprovadoMin: 0, origem: "relogio" }));
    } else {
      lancamentos = [
        ...relogio.detalhe.map((d) => ({ data: brParaIso(d.data), minutos: d.saldo, origem: "relogio" })),
        ...itens.filter((it) => !it.temRelogio).map((it) => ({ data: brParaIso(it.data), minutos: it.valorAprovado, origem: "app", solicitacaoId: it.id })),
      ];
      decisoes = itens.map((it) => ({ id: it.id, valorAprovadoMin: it.valorAprovado, origem: it.escolha }));
    }

    const r = await oficializarRelatorio(funcionario.id, lancamentos, decisoes);
    setOficializando(false);
    if (r.ok) {
      setOficializado(true);
      await carregar();
      setTimeout(() => window.print(), 100);
    }
  };

  return (
    <Casca funcionario={funcionario}>
      <div className="rounded-lg border-2 p-4 mb-4" style={{ borderColor: "#1C2321", background: negativo ? "#F3DCD8" : "#E4EDE6" }}>
        <span className="flex items-center gap-1.5 text-xs uppercase tracking-wide font-semibold" style={{ color: negativo ? "#8A2C1C" : "#2F5138" }}>
          <Wallet size={13} /> Saldo oficial de banco de horas
        </span>
        <p className="text-4xl font-bold tabular-nums mt-1" style={{ color: negativo ? "#8A2C1C" : "#2F5138", fontFamily: "'IBM Plex Mono', monospace" }}>
          {fmt(saldoOficial)}
        </p>
        <p className="text-xs mt-1" style={{ color: negativo ? "#8A2C1C" : "#2F5138" }}>
          Relógio de ponto (oficial) {ehSemanal ? "por semana" : ""} + declarações do app dos dias que o relógio não tem.
        </p>
      </div>

      {conflitosPendentes > 0 && (
        <div className="flex items-start gap-2 mb-4 p-3 rounded-md text-sm print:hidden" style={{ background: "#F5E6D8", color: "#8A4A1C" }}>
          <AlertTriangle size={16} className="shrink-0 mt-0.5" />
          <span>{conflitosPendentes} conflito{conflitosPendentes > 1 ? "s" : ""} com o relógio ainda a decidir no painel — resolva antes de emitir para o saldo ficar definitivo.</span>
        </div>
      )}

      <h2 className="flex items-center gap-1.5 text-xs uppercase tracking-wide font-semibold mb-2" style={{ color: "#4A5560" }}>
        <FileClock size={14} /> Extrato do relógio de ponto {ehSemanal ? "(por semana)" : ""}
      </h2>
      <div className="flex flex-col gap-2">
        {ehSemanal
          ? relogio.detalhe.map((s) => <LinhaSemana key={s.chave} s={s} />)
          : relogio.detalhe.map((d) => <LinhaDia key={d.data} d={d} />)}
      </div>

      <div className="flex items-center gap-2 mt-5 print:hidden">
        <button onClick={handleOficializar} disabled={oficializando} className="flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-md text-sm font-bold" style={{ background: oficializando ? "#D8D3C7" : "#C98A2C", color: oficializando ? "#8A8478" : "#1C2321" }}>
          <Printer size={15} /> {oficializando ? "Oficializando..." : "Oficializar e emitir relatório"}
        </button>
        {oficializado && (
          <span className="flex items-center gap-1.5 text-sm font-semibold" style={{ color: "#2F5138" }}>
            <CheckCircle2 size={15} /> Lançamentos oficializados.
          </span>
        )}
      </div>
    </Casca>
  );
}

function LinhaDia({ d }) {
  const { data, horarios, previsto, saldo } = d;
  const negativo = saldo < 0;
  const entrada = horarios[0] ?? "—";
  const saida = horarios.length > 1 ? horarios[horarios.length - 1] : "—";
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border-2 p-3" style={{ borderColor: "#1C2321", background: "#FFFFFF" }}>
      <span className="text-sm font-semibold tabular-nums" style={{ color: "#1C2321", fontFamily: "'IBM Plex Mono', monospace" }}>{data}</span>
      <span className="text-sm tabular-nums" style={{ color: "#4A5560", fontFamily: "'IBM Plex Mono', monospace" }}>entrada {entrada} · saída {saida}</span>
      <span className="text-xs" style={{ color: "#8A8478" }}>prev. {formatarDuracao(previsto)}</span>
      <span className="ml-auto text-sm font-bold tabular-nums" style={{ color: negativo ? "#8A2C1C" : "#2F5138", fontFamily: "'IBM Plex Mono', monospace" }}>{fmt(saldo)}</span>
    </div>
  );
}

function LinhaSemana({ s }) {
  const negativo = s.saldo < 0;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border-2 p-3" style={{ borderColor: "#1C2321", background: "#FFFFFF" }}>
      <span className="text-sm font-semibold tabular-nums" style={{ color: "#1C2321", fontFamily: "'IBM Plex Mono', monospace" }}>{s.inicio}–{s.fim}</span>
      <span className="text-xs" style={{ color: "#8A8478" }}>{s.dias.length} dia{s.dias.length === 1 ? "" : "s"} · trab. {formatarDuracao(s.trabalhado)} / meta {formatarDuracao(s.meta)}</span>
      <span className="ml-auto text-sm font-bold tabular-nums" style={{ color: negativo ? "#8A2C1C" : "#2F5138", fontFamily: "'IBM Plex Mono', monospace" }}>{fmt(s.saldo)}</span>
    </div>
  );
}

function Casca({ children, funcionario }) {
  const navigate = useNavigate();
  return (
    <div className="min-h-screen" style={{ background: "#F7F5F0" }}>
      <div className="max-w-3xl mx-auto px-4 py-8 sm:px-6 sm:py-10">
        <button
          onClick={() => navigate(funcionario ? `/master/funcionarios/${funcionario.matricula}` : "/master/funcionarios")}
          className="flex items-center gap-1.5 text-sm font-semibold mb-3 print:hidden"
          style={{ color: "#4A5560" }}
        >
          <ArrowLeft size={14} /> Voltar
        </button>
        <div className="mb-6 pb-5 border-b-2" style={{ borderColor: "#1C2321" }}>
          <span className="text-xs tracking-[0.2em] uppercase font-semibold" style={{ color: "#4A5560", fontFamily: "'IBM Plex Mono', monospace" }}>
            Painel do Master · Relatório oficial de horas
          </span>
          <h1 className="text-2xl sm:text-3xl font-bold leading-tight mt-1" style={{ color: "#1C2321", fontFamily: "'IBM Plex Sans', sans-serif" }}>
            {funcionario ? funcionario.nome : "Relatório de horas"}
          </h1>
          {funcionario && (
            <p className="text-xs mt-1" style={{ color: "#8A8478", fontFamily: "'IBM Plex Mono', monospace" }}>
              Matrícula {funcionario.matricula} · {funcionario.ativo ? "Ativo" : "Inativo"}
            </p>
          )}
        </div>
        {children}
      </div>
    </div>
  );
}
