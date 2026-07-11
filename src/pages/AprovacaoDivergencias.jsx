import { useState, useEffect, useCallback } from "react";
import { useNavigate, Link } from "react-router-dom";
import { ShieldCheck, X, Check, UserPlus, LogOut, Settings, KeyRound, KeySquare, Upload, Users, PlusCircle, CalendarX, History, FileClock, AlertTriangle } from "lucide-react";
import { useAuth } from "../lib/auth";
import { listarPendentes, recusarSolicitacao, escolherOrigem } from "../lib/solicitacoesApi";
import { diasComRelogio } from "../lib/relogioApi";
import { listarResetsPendentes, resetarPin } from "../lib/funcionariosApi";
import { formatarDuracao } from "../lib/horario";

// MODELO: a declaração do app entra provisória no histórico. O painel só
// notifica. Se cair num dia que o relógio JÁ tem (conflito de coincidência), o
// master escolhe a fonte oficial (Banco de Horas × APP) ou recusa. Se o dia não
// consta no relógio, é só uma notificação para "Limpar".
//
// Observação: sem o valor exato do relógio aqui (evita carregar a jornada de
// cada um), o card de conflito mostra o valor do app e leva ao relatório, onde
// a conciliação por dia é feita. "Limpar notificação" só esconde nesta sessão.

function fmt(min) {
  return `${min < 0 ? "−" : "+"}${formatarDuracao(Math.abs(min))}`;
}

function rotuloDeclaracao(s) {
  if (s.tipo === "hora_extra") return `Hora extra · ${s.duracao}`;
  if (s.escopo === "parcial") return `Falta parcial · ${s.duracao}`;
  return "Falta · dia inteiro";
}

export default function AprovacaoDivergencias() {
  const navigate = useNavigate();
  const { usuario, logout } = useAuth();
  const [pendentes, setPendentes] = useState([]);
  const [comRelogio, setComRelogio] = useState(new Set());
  const [resets, setResets] = useState([]); // solicitações de reset de PIN
  const [pinRedefinido, setPinRedefinido] = useState(null); // { matricula, pinInicial }
  const [limpas, setLimpas] = useState([]); // ids escondidos nesta sessão

  const recarregar = useCallback(async () => {
    const [r, rReset] = await Promise.all([listarPendentes(), listarResetsPendentes()]);
    if (rReset.ok) setResets(rReset.funcionarios);
    if (!r.ok) return;
    setPendentes(r.solicitacoes);
    const ids = [...new Set(r.solicitacoes.map((s) => s.funcionarioId))];
    setComRelogio(await diasComRelogio(ids));
  }, []);
  useEffect(() => { recarregar(); }, [recarregar]);

  // Conflito = dia da declaração já consta no relógio importado (chave
  // funcionarioId|DD/MM/AAAA). valorApp com sinal vem de duracao_min.
  const analisadas = pendentes
    .filter((s) => !limpas.includes(s.id))
    .map((s) => ({
      s,
      valorApp: s.tipo === "hora_extra" ? s.duracaoMin : -s.duracaoMin,
      conflito: comRelogio.has(`${s.funcionarioId}|${s.data}`),
    }));
  const conflitos = analisadas.filter((a) => a.conflito);
  const notificacoes = analisadas.filter((a) => !a.conflito);

  const nada = conflitos.length === 0 && notificacoes.length === 0 && resets.length === 0;

  const handleResolver = async (id, origem) => { await escolherOrigem(id, origem); recarregar(); };
  const handleRecusar = async (id) => { await recusarSolicitacao(id); recarregar(); };
  const handleLimpar = (id) => setLimpas((prev) => [...prev, id]);
  const handleRedefinirPin = async (id) => {
    const r = await resetarPin(id);
    if (r.ok) setPinRedefinido({ matricula: r.matricula, pinInicial: r.pinInicial });
    recarregar();
  };
  const handleSair = () => { logout(); navigate("/login"); };

  const acoesMaster = [
    { to: "/funcionarios/novo", icone: UserPlus, label: "Novo funcionário", destaque: true },
    { to: "/master/importar", icone: Upload, label: "Importar relógio" },
    { to: "/master/funcionarios", icone: Users, label: "Funcionários" },
    { to: "/master/configuracoes", icone: Settings, label: "Configurações" },
    { to: "/perfil/senha", icone: KeyRound, label: "Trocar meu PIN" },
  ];

  return (
    <div className="min-h-screen" style={{ background: "var(--color-creme)" }}>
      <div className="max-w-4xl mx-auto px-4 py-6 sm:px-6">

        <div className="mb-5 pb-4 border-b-2" style={{ borderColor: "var(--color-tinta)" }}>
          <div className="flex items-start justify-between gap-3 mb-3">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <div className="w-7 h-7 flex items-center justify-center rounded-sm shrink-0" style={{ background: "var(--color-dourado)" }}>
                  <ShieldCheck size={16} style={{ color: "var(--color-creme)" }} strokeWidth={2.5} />
                </div>
                <span className="text-xs tracking-[0.2em] uppercase font-semibold" style={{ color: "var(--color-grafite)", fontFamily: "'IBM Plex Mono', monospace" }}>
                  Painel do Master{usuario?.nome ? ` · ${usuario.nome}` : ""}
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl font-bold leading-tight" style={{ color: "var(--color-tinta)", fontFamily: "'IBM Plex Sans', sans-serif" }}>
                Painel do Master
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {acoesMaster.map(({ to, icone: Icone, label, destaque }) => (
              <Link key={to} to={to} className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-semibold border-2"
                style={destaque ? { borderColor: "var(--color-dourado)", background: "var(--color-dourado)", color: "var(--color-tinta)" } : { borderColor: "var(--color-tinta)", background: "var(--color-branco)", color: "var(--color-tinta)" }}>
                <Icone size={13} /> {label}
              </Link>
            ))}
            <button onClick={handleSair} className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-semibold border-2"
              style={{ borderColor: "var(--color-tinta)", background: "var(--color-branco)", color: "var(--color-tinta)" }}>
              <LogOut size={13} /> Sair
            </button>
          </div>

          <p className="text-sm mt-3" style={{ color: "var(--color-grafite)" }}>
            As declarações entram provisórias no histórico. Quando o dia coincide com o relógio já
            importado, aparece aqui como <strong>conflito</strong> para você escolher a fonte oficial.
          </p>
        </div>

        {pinRedefinido && (
          <div className="flex items-start gap-2 mb-4 p-3 rounded-md text-sm" style={{ background: "var(--color-sucesso-fundo)", color: "var(--color-sucesso)" }}>
            <KeyRound size={16} className="shrink-0 mt-0.5" />
            <span>
              PIN da matrícula <strong>{pinRedefinido.matricula}</strong> redefinido. Informe o PIN
              inicial ao funcionário: <strong className="tabular-nums" style={{ fontFamily: "'IBM Plex Mono', monospace" }}>{pinRedefinido.pinInicial}</strong>.
              Ele precisará trocá-lo no próximo acesso.
            </span>
          </div>
        )}

        {resets.length > 0 && (
          <div className="mb-5">
            <h2 className="flex items-center gap-1.5 text-xs uppercase tracking-wide font-semibold mb-2" style={{ color: "var(--color-grafite)" }}>
              <KeySquare size={14} /> Solicitações de redefinição de PIN
            </h2>
            <div className="flex flex-col gap-2">
              {resets.map((f) => (
                <div key={f.id} className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 rounded-lg border-2 p-3" style={{ borderColor: "var(--color-tinta)", background: "var(--color-branco)" }}>
                  <div>
                    <p className="font-bold text-sm" style={{ color: "var(--color-tinta)" }}>{f.nome}</p>
                    <p className="text-xs" style={{ color: "var(--color-cinza)", fontFamily: "'IBM Plex Mono', monospace" }}>Matrícula {f.matricula} · pediu redefinição de PIN</p>
                  </div>
                  <button onClick={() => handleRedefinirPin(f.id)} className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-md text-sm font-semibold" style={{ background: "var(--color-dourado)", color: "var(--color-tinta)" }}>
                    <KeyRound size={14} /> Redefinir para PIN padrão
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {conflitos.length > 0 && (
          <div className="mb-5">
            <h2 className="flex items-center gap-1.5 text-xs uppercase tracking-wide font-semibold mb-2" style={{ color: "var(--color-erro)" }}>
              <AlertTriangle size={14} /> Conflitos com o relógio — escolha a fonte oficial
            </h2>
            <div className="flex flex-col gap-2">
              {conflitos.map(({ s, valorApp }) => (
                <CardConflito
                  key={s.id}
                  s={s}
                  valorApp={valorApp}
                  onUsarRelogio={() => handleResolver(s.id, "relogio")}
                  onUsarApp={() => handleResolver(s.id, "app")}
                  onRecusar={() => handleRecusar(s.id)}
                />
              ))}
            </div>
          </div>
        )}

        {notificacoes.length > 0 && (
          <div className="mb-5">
            <h2 className="flex items-center gap-1.5 text-xs uppercase tracking-wide font-semibold mb-2" style={{ color: "var(--color-grafite)" }}>
              <PlusCircle size={14} /> Notificações (declarações recebidas)
            </h2>
            <div className="flex flex-col gap-2">
              {notificacoes.map(({ s, valorApp }) => (
                <CardNotificacao key={s.id} s={s} valorApp={valorApp} onLimpar={() => handleLimpar(s.id)} />
              ))}
            </div>
          </div>
        )}

        {nada && (
          <div className="text-center py-8 rounded-md font-semibold" style={{ background: "var(--color-sucesso-fundo)", color: "var(--color-sucesso)" }}>
            Nada novo — nenhuma notificação.
          </div>
        )}
      </div>
    </div>
  );
}

function Cabecalho({ s }) {
  const ehHoraExtra = s.tipo === "hora_extra";
  return (
    <div className="flex items-start justify-between gap-2 mb-2">
      <div className="min-w-0">
        <p className="font-bold text-sm truncate" style={{ color: "var(--color-tinta)" }}>{s.nome}</p>
        <p className="text-xs" style={{ color: "var(--color-cinza)", fontFamily: "'IBM Plex Mono', monospace" }}>Matrícula {s.matricula} · {s.data}</p>
      </div>
      <span className="flex items-center gap-1.5 shrink-0 px-2.5 py-1 rounded-md text-xs font-semibold"
        style={ehHoraExtra ? { background: "var(--color-aviso-fundo)", color: "var(--color-aviso)" } : { background: "var(--color-erro-fundo)", color: "var(--color-erro)" }}>
        {ehHoraExtra ? <PlusCircle size={13} /> : <CalendarX size={13} />}
        {rotuloDeclaracao(s)}
      </span>
    </div>
  );
}

function CardConflito({ s, valorApp, onUsarRelogio, onUsarApp, onRecusar }) {
  return (
    <div className="rounded-lg border-2 p-3 sm:p-4" style={{ borderColor: "var(--color-aviso)", background: "var(--color-aviso-fundo)" }}>
      <Cabecalho s={s} />
      {s.justificativa && (
        <p className="text-sm mb-2" style={{ color: "var(--color-grafite)" }}><span className="font-semibold">Justificativa:</span> {s.justificativa}</p>
      )}
      <p className="text-xs mb-2" style={{ color: "var(--color-aviso)" }}>
        Este dia já consta no relógio de ponto (declarado no app: <strong className="tabular-nums" style={{ fontFamily: "'IBM Plex Mono', monospace" }}>{fmt(valorApp)}</strong>).
        Escolha a fonte oficial — o valor exato de cada fonte aparece no relatório do funcionário.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <button onClick={onUsarRelogio} className="flex items-center gap-1.5 px-3 py-2 rounded-md text-sm font-semibold border-2" style={{ borderColor: "var(--color-tinta)", background: "var(--color-branco)", color: "var(--color-tinta)" }}>
          <FileClock size={14} /> Usar o relógio (oficial)
        </button>
        <button onClick={onUsarApp} className="flex items-center gap-1.5 px-3 py-2 rounded-md text-sm font-semibold border-2" style={{ borderColor: "var(--color-tinta)", background: "var(--color-branco)", color: "var(--color-tinta)" }}>
          <PlusCircle size={14} /> Usar o declarado no app
        </button>
        <Link to={`/master/funcionarios/${s.matricula}/relatorio`} className="flex items-center gap-1 text-xs font-semibold" style={{ color: "var(--color-grafite)" }}>
          <History size={13} /> Ver no relatório
        </Link>
        <button onClick={onRecusar} className="flex items-center gap-1.5 px-3 py-2 rounded-md text-sm font-semibold border-2 ml-auto" style={{ borderColor: "var(--color-erro)", color: "var(--color-erro)", background: "var(--color-branco)" }}>
          <X size={14} /> Recusar
        </button>
      </div>
    </div>
  );
}

function CardNotificacao({ s, valorApp, onLimpar }) {
  const ehHoraExtra = s.tipo === "hora_extra";
  return (
    <div className="rounded-lg border-2 p-3 sm:p-4" style={{ borderColor: "var(--color-tinta)", background: "var(--color-branco)" }}>
      <Cabecalho s={s} />
      <div className="flex items-center gap-1.5 mb-2 text-sm">
        <span className="text-xs uppercase tracking-wide font-semibold" style={{ color: "var(--color-cinza)" }}>No banco de horas</span>
        <span className="font-bold tabular-nums" style={{ color: ehHoraExtra ? "var(--color-sucesso)" : "var(--color-erro)", fontFamily: "'IBM Plex Mono', monospace" }}>{fmt(valorApp)}</span>
      </div>
      {s.justificativa && (
        <p className="text-sm mb-2" style={{ color: "var(--color-grafite)" }}><span className="font-semibold">Justificativa:</span> {s.justificativa}</p>
      )}
      <div className="flex items-center gap-2">
        <button onClick={onLimpar} className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-md text-sm font-semibold border-2" style={{ borderColor: "var(--color-tinta)", color: "var(--color-tinta)", background: "var(--color-branco)" }}>
          <Check size={14} /> Limpar notificação
        </button>
        <Link to={`/master/funcionarios/${s.matricula}`} className="flex items-center gap-1 ml-auto text-xs font-semibold" style={{ color: "var(--color-grafite)" }}>
          <History size={13} /> Histórico do funcionário
        </Link>
      </div>
    </div>
  );
}
