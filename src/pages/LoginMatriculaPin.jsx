import { useState } from "react";
import { useNavigate, Navigate } from "react-router-dom";
import { Lock, Hash, AlertTriangle, ShieldAlert, CheckCircle2, HelpCircle, ArrowLeft } from "lucide-react";
import { useAuth } from "../lib/auth";
import { solicitarResetPin } from "../lib/funcionariosApi";

// Login real via Supabase (ver AuthContext.jsx). O lockout por tentativas é NO
// SERVIDOR (Edge Function `login`: 5 erros → 15 min de bloqueio + ban no auth
// user) — a tela só exibe a mensagem que o servidor devolver. "Esqueci meu PIN"
// chama a Edge Function `solicitar-reset-pin` (marca a solicitação para o
// master); a troca obrigatória no 1º acesso redireciona para /perfil/senha.

export default function LoginMatriculaPin() {
  const navigate = useNavigate();
  const { entrar, usuario, carregando } = useAuth();

  const [etapa, setEtapa] = useState("login"); // login | trocar-pin | esqueci-pin
  const [matricula, setMatricula] = useState("");
  const [pin, setPin] = useState("");
  const [entrando, setEntrando] = useState(false);
  const [erro, setErro] = useState("");
  const [bloqueio, setBloqueio] = useState(""); // mensagem de conta bloqueada (do servidor)

  const [matriculaEsqueci, setMatriculaEsqueci] = useState("");
  const [solicitacaoEnviada, setSolicitacaoEnviada] = useState(false);

  const handleLogin = async () => {
    setErro("");
    setBloqueio("");
    if (entrando) return;

    setEntrando(true);
    const { ok, usuario: u, erro: msgErro, bloqueado } = await entrar(matricula, pin);
    setEntrando(false);

    if (!ok) {
      // Mensagem vem do servidor (credencial errada ou bloqueio por tentativas).
      // Os campos ficam habilitados: em computador compartilhado, outra pessoa
      // pode tentar a própria matrícula mesmo com uma conta bloqueada.
      if (bloqueado) setBloqueio(msgErro);
      else setErro(msgErro || "Matrícula ou PIN incorretos.");
      return;
    }

    // 1º acesso / após reset do master: força a troca do PIN padrão antes de tudo.
    if (u.precisaTrocarPin) {
      navigate("/perfil/senha");
      return;
    }
    navigate(u.isMaster ? "/master/divergencias" : "/ponto");
  };

  const handleAbrirEsqueciPin = () => {
    setErro("");
    setBloqueio("");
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
      style={{ background: "var(--color-creme)" }}
    >
      <div className="w-full max-w-sm">
        <div className="flex items-center gap-2 mb-6 justify-center">
          <div
            className="w-9 h-9 flex items-center justify-center rounded-sm"
            style={{ background: "var(--color-dourado)" }}
          >
            <Lock size={18} style={{ color: "var(--color-creme)" }} strokeWidth={2.5} />
          </div>
          <span
            className="text-sm tracking-[0.15em] uppercase font-semibold"
            style={{ color: "var(--color-grafite)", fontFamily: "'IBM Plex Mono', monospace" }}
          >
            Controle de Ponto
          </span>
        </div>

        {etapa === "login" && (
          <div
            className="rounded-lg border-2 p-6"
            style={{ borderColor: "var(--color-tinta)", background: "var(--color-branco)" }}
          >
            <h1 className="text-lg font-bold mb-5" style={{ color: "var(--color-tinta)" }}>
              Entrar
            </h1>

            <div className="mb-4">
              <label
                htmlFor="login-matricula"
                className="flex items-center gap-1.5 text-xs uppercase tracking-wide font-semibold mb-1.5"
                style={{ color: "var(--color-grafite)" }}
              >
                <Hash size={13} /> Matrícula
              </label>
              <input
                id="login-matricula"
                type="text"
                inputMode="numeric"
                value={matricula}
                onChange={(e) => setMatricula(e.target.value)}
                placeholder="0000"
                className="w-full px-3 py-2.5 rounded border-2 outline-none text-lg tracking-widest"
                style={{
                  borderColor: "var(--color-borda)",
                  color: "var(--color-tinta)",
                  fontFamily: "'IBM Plex Mono', monospace",
                  background: "var(--color-branco)",
                }}
              />
            </div>

            <div className="mb-5">
              <label
                htmlFor="login-pin"
                className="flex items-center gap-1.5 text-xs uppercase tracking-wide font-semibold mb-1.5"
                style={{ color: "var(--color-grafite)" }}
              >
                <Lock size={13} /> PIN
              </label>
              <input
                id="login-pin"
                type="password"
                inputMode="numeric"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder="••••"
                className="w-full px-3 py-2.5 rounded border-2 outline-none text-lg tracking-widest"
                style={{
                  borderColor: "var(--color-borda)",
                  color: "var(--color-tinta)",
                  fontFamily: "'IBM Plex Mono', monospace",
                  background: "var(--color-branco)",
                }}
              />
            </div>

            {erro && (
              <div
                className="flex items-start gap-2 mb-4 p-2.5 rounded text-sm"
                style={{ background: "var(--color-aviso-fundo)", color: "var(--color-aviso)" }}
              >
                <AlertTriangle size={15} className="shrink-0 mt-0.5" />
                <span>{erro}</span>
              </div>
            )}

            {bloqueio && (
              <div
                className="flex items-start gap-2 mb-4 p-2.5 rounded text-sm"
                style={{ background: "var(--color-erro-fundo)", color: "var(--color-erro)" }}
              >
                <ShieldAlert size={15} className="shrink-0 mt-0.5" />
                <span>{bloqueio} Se for urgente, peça ao master para redefinir seu PIN.</span>
              </div>
            )}

            <button
              onClick={handleLogin}
              disabled={entrando || !matricula || !pin}
              className="w-full py-3 rounded-md font-semibold"
              style={{
                background: entrando || !matricula || !pin ? "var(--color-borda)" : "var(--color-dourado)",
                color: entrando || !matricula || !pin ? "var(--color-cinza)" : "var(--color-tinta)",
                cursor: entrando || !matricula || !pin ? "not-allowed" : "pointer",
              }}
            >
              {entrando ? "Entrando..." : "Entrar"}
            </button>

            <button
              onClick={handleAbrirEsqueciPin}
              className="w-full flex items-center justify-center gap-1.5 mt-3 text-sm font-semibold"
              style={{ color: "var(--color-grafite)" }}
            >
              <HelpCircle size={14} /> Esqueci meu PIN
            </button>

            <p className="text-xs mt-3 text-center" style={{ color: "var(--color-cinza)" }}>
              Acesso com sua matrícula e PIN.
            </p>
          </div>
        )}

        {etapa === "esqueci-pin" && (
          <div
            className="rounded-lg border-2 p-6"
            style={{ borderColor: "var(--color-tinta)", background: "var(--color-branco)" }}
          >
            {!solicitacaoEnviada ? (
              <>
                <h1 className="text-lg font-bold mb-1" style={{ color: "var(--color-tinta)" }}>
                  Esqueci meu PIN
                </h1>
                <p className="text-sm mb-5" style={{ color: "var(--color-grafite)" }}>
                  Este sistema não usa e-mail, só matrícula e PIN — por isso a redefinição
                  precisa ser feita por um master. Informe sua matrícula: um master vai
                  receber a solicitação e redefinir seu PIN para o padrão (igual à matrícula).
                </p>

                <div className="mb-5">
                  <label
                    htmlFor="esqueci-matricula"
                    className="flex items-center gap-1.5 text-xs uppercase tracking-wide font-semibold mb-1.5"
                    style={{ color: "var(--color-grafite)" }}
                  >
                    <Hash size={13} /> Matrícula
                  </label>
                  <input
                    id="esqueci-matricula"
                    type="text"
                    inputMode="numeric"
                    value={matriculaEsqueci}
                    onChange={(e) => setMatriculaEsqueci(e.target.value)}
                    placeholder="0000"
                    className="w-full px-3 py-2.5 rounded border-2 outline-none text-lg tracking-widest"
                    style={{ borderColor: "var(--color-borda)", color: "var(--color-tinta)", fontFamily: "'IBM Plex Mono', monospace" }}
                  />
                </div>

                <button
                  onClick={handleSolicitarReset}
                  disabled={!matriculaEsqueci}
                  className="w-full py-3 rounded-md font-semibold mb-3"
                  style={{
                    background: matriculaEsqueci ? "var(--color-dourado)" : "var(--color-borda)",
                    color: matriculaEsqueci ? "var(--color-tinta)" : "var(--color-cinza)",
                    cursor: matriculaEsqueci ? "pointer" : "not-allowed",
                  }}
                >
                  Solicitar redefinição
                </button>

                <button
                  onClick={handleVoltarLogin}
                  className="w-full flex items-center justify-center gap-1.5 text-sm font-semibold"
                  style={{ color: "var(--color-grafite)" }}
                >
                  <ArrowLeft size={14} /> Voltar para o login
                </button>
              </>
            ) : (
              <div className="text-center">
                <CheckCircle2 size={32} style={{ color: "var(--color-sucesso-claro)" }} className="mx-auto mb-3" />
                <h1 className="text-lg font-bold mb-1" style={{ color: "var(--color-tinta)" }}>
                  Solicitação enviada
                </h1>
                <p className="text-sm mb-5" style={{ color: "var(--color-grafite)" }}>
                  Se a matrícula informada existir, um master foi notificado e vai redefinir
                  seu PIN em breve. Procure o master responsável se for urgente.
                </p>
                <button
                  onClick={handleVoltarLogin}
                  className="w-full py-3 rounded-md font-semibold"
                  style={{ background: "var(--color-dourado)", color: "var(--color-tinta)" }}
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
