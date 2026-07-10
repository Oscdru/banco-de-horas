import { useState } from "react";
import { useNavigate, Navigate } from "react-router-dom";
import { Lock, Hash, AlertTriangle, ShieldAlert, CheckCircle2, HelpCircle, ArrowLeft } from "lucide-react";
import { useAuth } from "../lib/auth";
import { solicitarResetPin } from "../lib/funcionariosApi";

// Login real via Supabase (ver AuthContext.jsx). O bloqueio por tentativas aqui
// ainda é só no cliente (UX) — o lockout de verdade (tentativas_falhas/
// bloqueado_ate no banco) entra numa etapa posterior. "Esqueci meu PIN" chama a
// Edge Function `solicitar-reset-pin` (marca a solicitação para o master); a
// troca obrigatória no 1º acesso redireciona para /perfil/senha.

const MAX_TENTATIVAS = 5;
const MINUTOS_BLOQUEIO = 15;

export default function LoginMatriculaPin() {
  const navigate = useNavigate();
  const { entrar, usuario, carregando } = useAuth();

  const [etapa, setEtapa] = useState("login"); // login | trocar-pin | esqueci-pin
  const [matricula, setMatricula] = useState("");
  const [pin, setPin] = useState("");
  const [entrando, setEntrando] = useState(false);
  const [tentativas, setTentativas] = useState(0);
  const [bloqueadoAte, setBloqueadoAte] = useState(null);
  const [erro, setErro] = useState("");

  const [matriculaEsqueci, setMatriculaEsqueci] = useState("");
  const [solicitacaoEnviada, setSolicitacaoEnviada] = useState(false);

  const bloqueado = bloqueadoAte && bloqueadoAte > Date.now();
  const minutosRestantes = bloqueado
    ? Math.ceil((bloqueadoAte - Date.now()) / 60000)
    : 0;

  const handleLogin = async () => {
    setErro("");
    if (bloqueado || entrando) return;

    setEntrando(true);
    const { ok, usuario: u } = await entrar(matricula, pin);
    setEntrando(false);

    if (!ok) {
      const novasTentativas = tentativas + 1;
      setTentativas(novasTentativas);
      if (novasTentativas >= MAX_TENTATIVAS) {
        setBloqueadoAte(Date.now() + MINUTOS_BLOQUEIO * 60000);
        setErro(`Muitas tentativas incorretas. Conta bloqueada por ${MINUTOS_BLOQUEIO} minutos.`);
      } else {
        setErro(`Matrícula ou PIN incorretos. Tentativa ${novasTentativas} de ${MAX_TENTATIVAS}.`);
      }
      return;
    }

    setTentativas(0);
    // 1º acesso / após reset do master: força a troca do PIN padrão antes de tudo.
    if (u.precisaTrocarPin) {
      navigate("/perfil/senha");
      return;
    }
    navigate(u.isMaster ? "/master/divergencias" : "/ponto");
  };

  const handleAbrirEsqueciPin = () => {
    setErro("");
    setMatriculaEsqueci(matricula);
    setSolicitacaoEnviada(false);
    setEtapa("esqueci-pin");
  };

  const handleSolicitarReset = async () => {
    // Não existe e-mail/telefone cadastrado neste sistema — a redefinição só
    // pode ser mediada por um master. A Edge Function responde igual exista ou
    // não a matrícula (não revela quais matrículas são válidas).
    await solicitarResetPin(matriculaEsqueci.trim());
    setSolicitacaoEnviada(true);
  };

  const handleVoltarLogin = () => {
    setEtapa("login");
    setSolicitacaoEnviada(false);
    setMatriculaEsqueci("");
  };

  // Já logado (ex.: F5 com sessão salva) → vai direto para a tela inicial.
  if (!carregando && usuario) {
    return <Navigate to={usuario.isMaster ? "/master/divergencias" : "/ponto"} replace />;
  }

  return (
    <div
      className="min-h-screen flex items-center justify-center px-4 py-10"
      style={{ background: "#F7F5F0" }}
    >
      <div className="w-full max-w-sm">
        <div className="flex items-center gap-2 mb-6 justify-center">
          <div
            className="w-9 h-9 flex items-center justify-center rounded-sm"
            style={{ background: "#C98A2C" }}
          >
            <Lock size={18} color="#F7F5F0" strokeWidth={2.5} />
          </div>
          <span
            className="text-sm tracking-[0.15em] uppercase font-semibold"
            style={{ color: "#4A5560", fontFamily: "'IBM Plex Mono', monospace" }}
          >
            Controle de Ponto
          </span>
        </div>

        {etapa === "login" && (
          <div
            className="rounded-lg border-2 p-6"
            style={{ borderColor: "#1C2321", background: "#FFFFFF" }}
          >
            <h1 className="text-lg font-bold mb-5" style={{ color: "#1C2321" }}>
              Entrar
            </h1>

            <div className="mb-4">
              <label
                className="flex items-center gap-1.5 text-xs uppercase tracking-wide font-semibold mb-1.5"
                style={{ color: "#4A5560" }}
              >
                <Hash size={13} /> Matrícula
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={matricula}
                onChange={(e) => setMatricula(e.target.value)}
                disabled={bloqueado}
                placeholder="0000"
                className="w-full px-3 py-2.5 rounded border-2 outline-none text-lg tracking-widest"
                style={{
                  borderColor: "#D8D3C7",
                  color: "#1C2321",
                  fontFamily: "'IBM Plex Mono', monospace",
                  background: bloqueado ? "#EFEBE2" : "#FFFFFF",
                }}
              />
            </div>

            <div className="mb-5">
              <label
                className="flex items-center gap-1.5 text-xs uppercase tracking-wide font-semibold mb-1.5"
                style={{ color: "#4A5560" }}
              >
                <Lock size={13} /> PIN
              </label>
              <input
                type="password"
                inputMode="numeric"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                disabled={bloqueado}
                placeholder="••••"
                className="w-full px-3 py-2.5 rounded border-2 outline-none text-lg tracking-widest"
                style={{
                  borderColor: "#D8D3C7",
                  color: "#1C2321",
                  fontFamily: "'IBM Plex Mono', monospace",
                  background: bloqueado ? "#EFEBE2" : "#FFFFFF",
                }}
              />
            </div>

            {erro && !bloqueado && (
              <div
                className="flex items-start gap-2 mb-4 p-2.5 rounded text-sm"
                style={{ background: "#F5E6D8", color: "#8A4A1C" }}
              >
                <AlertTriangle size={15} className="shrink-0 mt-0.5" />
                <span>{erro}</span>
              </div>
            )}

            {bloqueado && (
              <div
                className="flex items-start gap-2 mb-4 p-2.5 rounded text-sm"
                style={{ background: "#F3DCD8", color: "#8A2C1C" }}
              >
                <ShieldAlert size={15} className="shrink-0 mt-0.5" />
                <span>
                  Conta bloqueada por excesso de tentativas. Tente novamente em ~{minutosRestantes} min,
                  ou peça ao master para desbloquear.
                </span>
              </div>
            )}

            <button
              onClick={handleLogin}
              disabled={bloqueado || entrando || !matricula || !pin}
              className="w-full py-3 rounded-md font-semibold"
              style={{
                background: bloqueado || entrando || !matricula || !pin ? "#D8D3C7" : "#C98A2C",
                color: bloqueado || entrando || !matricula || !pin ? "#8A8478" : "#1C2321",
                cursor: bloqueado || entrando || !matricula || !pin ? "not-allowed" : "pointer",
              }}
            >
              {entrando ? "Entrando..." : "Entrar"}
            </button>

            <button
              onClick={handleAbrirEsqueciPin}
              className="w-full flex items-center justify-center gap-1.5 mt-3 text-sm font-semibold"
              style={{ color: "#4A5560" }}
            >
              <HelpCircle size={14} /> Esqueci meu PIN
            </button>

            <p className="text-xs mt-3 text-center" style={{ color: "#8A8478" }}>
              Acesso com sua matrícula e PIN.
            </p>
          </div>
        )}

        {etapa === "esqueci-pin" && (
          <div
            className="rounded-lg border-2 p-6"
            style={{ borderColor: "#1C2321", background: "#FFFFFF" }}
          >
            {!solicitacaoEnviada ? (
              <>
                <h1 className="text-lg font-bold mb-1" style={{ color: "#1C2321" }}>
                  Esqueci meu PIN
                </h1>
                <p className="text-sm mb-5" style={{ color: "#4A5560" }}>
                  Este sistema não usa e-mail, só matrícula e PIN — por isso a redefinição
                  precisa ser feita por um master. Informe sua matrícula: um master vai
                  receber a solicitação e redefinir seu PIN para o padrão (igual à matrícula).
                </p>

                <div className="mb-5">
                  <label
                    className="flex items-center gap-1.5 text-xs uppercase tracking-wide font-semibold mb-1.5"
                    style={{ color: "#4A5560" }}
                  >
                    <Hash size={13} /> Matrícula
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={matriculaEsqueci}
                    onChange={(e) => setMatriculaEsqueci(e.target.value)}
                    placeholder="0000"
                    className="w-full px-3 py-2.5 rounded border-2 outline-none text-lg tracking-widest"
                    style={{ borderColor: "#D8D3C7", color: "#1C2321", fontFamily: "'IBM Plex Mono', monospace" }}
                  />
                </div>

                <button
                  onClick={handleSolicitarReset}
                  disabled={!matriculaEsqueci}
                  className="w-full py-3 rounded-md font-semibold mb-3"
                  style={{
                    background: matriculaEsqueci ? "#C98A2C" : "#D8D3C7",
                    color: matriculaEsqueci ? "#1C2321" : "#8A8478",
                    cursor: matriculaEsqueci ? "pointer" : "not-allowed",
                  }}
                >
                  Solicitar redefinição
                </button>

                <button
                  onClick={handleVoltarLogin}
                  className="w-full flex items-center justify-center gap-1.5 text-sm font-semibold"
                  style={{ color: "#4A5560" }}
                >
                  <ArrowLeft size={14} /> Voltar para o login
                </button>
              </>
            ) : (
              <div className="text-center">
                <CheckCircle2 size={32} style={{ color: "#4F7A5C" }} className="mx-auto mb-3" />
                <h1 className="text-lg font-bold mb-1" style={{ color: "#1C2321" }}>
                  Solicitação enviada
                </h1>
                <p className="text-sm mb-5" style={{ color: "#4A5560" }}>
                  Se a matrícula informada existir, um master foi notificado e vai redefinir
                  seu PIN em breve. Procure o master responsável se for urgente.
                </p>
                <button
                  onClick={handleVoltarLogin}
                  className="w-full py-3 rounded-md font-semibold"
                  style={{ background: "#C98A2C", color: "#1C2321" }}
                >
                  Voltar para o login
                </button>
              </div>
            )}
          </div>
        )}

      </div>
    </div>
  );
}
