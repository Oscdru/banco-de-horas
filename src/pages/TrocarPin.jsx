import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Lock, AlertTriangle, CheckCircle2, ArrowLeft, ShieldAlert, LogOut } from "lucide-react";
import { useAuth } from "../lib/auth";
import { trocarPin } from "../lib/funcionariosApi";

// Troca de PIN pelo próprio usuário logado. Dois modos:
//  - voluntária (pelo menu "Trocar meu PIN");
//  - OBRIGATÓRIA no 1º acesso / após reset do master (usuario.precisaTrocarPin),
//    quando não há "Voltar" — só sair ou trocar.
// O PIN é a senha do Supabase Auth; a troca é feita no servidor (Edge Function
// `trocar-pin`), que confere o PIN atual e grava o novo.
export default function TrocarPin() {
  const navigate = useNavigate();
  const { usuario, recarregarUsuario, logout } = useAuth();

  const obrigatorio = !!usuario?.precisaTrocarPin;
  const rotaHome = usuario?.isMaster ? "/master/divergencias" : "/ponto";

  const [pinAtualDigitado, setPinAtualDigitado] = useState("");
  const [novoPin, setNovoPin] = useState("");
  const [confirmarPin, setConfirmarPin] = useState("");
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [sucesso, setSucesso] = useState(false);

  const pinPadrao = usuario
    ? (usuario.matricula.length >= 6 ? usuario.matricula : usuario.matricula.padStart(6, "0"))
    : "";

  const handleSalvar = async () => {
    setErro("");
    if (!/^\d{6}$/.test(novoPin)) {
      setErro("O novo PIN deve ter 6 dígitos numéricos.");
      return;
    }
    if (novoPin === pinPadrao) {
      setErro("Escolha um PIN diferente do PIN padrão da matrícula.");
      return;
    }
    if (novoPin !== confirmarPin) {
      setErro("Os PINs não coincidem.");
      return;
    }

    setSalvando(true);
    const r = await trocarPin(pinAtualDigitado, novoPin);
    setSalvando(false);
    if (!r.ok) {
      setErro(r.erro);
      return;
    }

    setSucesso(true);
    setPinAtualDigitado("");
    setNovoPin("");
    setConfirmarPin("");
    const u = await recarregarUsuario();
    // No 1º acesso, segue direto para a tela inicial depois de trocar.
    if (obrigatorio) {
      setTimeout(() => navigate(u?.isMaster ? "/master/divergencias" : "/ponto"), 900);
    }
  };

  const handleSair = async () => { await logout(); navigate("/login"); };

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-10" style={{ background: "#F7F5F0" }}>
      <div className="w-full max-w-sm">
        <div
          className="rounded-lg border-2 p-6"
          style={{ borderColor: "#1C2321", background: "#FFFFFF" }}
        >
          {obrigatorio ? (
            <button
              onClick={handleSair}
              className="flex items-center gap-1.5 text-sm font-semibold mb-4"
              style={{ color: "#4A5560" }}
            >
              <LogOut size={14} /> Sair
            </button>
          ) : (
            <button
              onClick={() => navigate(rotaHome)}
              className="flex items-center gap-1.5 text-sm font-semibold mb-4"
              style={{ color: "#4A5560" }}
            >
              <ArrowLeft size={14} /> Voltar
            </button>
          )}

          <h1 className="text-lg font-bold mb-1" style={{ color: "#1C2321" }}>
            {obrigatorio ? "Defina um novo PIN" : "Trocar meu PIN"}
          </h1>
          <p className="text-sm mb-5" style={{ color: "#4A5560" }}>
            {usuario?.nome} · Matrícula {usuario?.matricula}
          </p>

          {obrigatorio && !sucesso && (
            <div
              className="flex items-start gap-2 mb-4 p-2.5 rounded text-sm"
              style={{ background: "#F5E6D8", color: "#8A4A1C" }}
            >
              <ShieldAlert size={15} className="shrink-0 mt-0.5" />
              <span>
                Por segurança, é preciso trocar o PIN padrão antes de continuar. Informe o PIN
                atual (o padrão informado pelo master) e escolha um novo.
              </span>
            </div>
          )}

          {sucesso && (
            <div
              className="flex items-start gap-2 mb-4 p-2.5 rounded text-sm"
              style={{ background: "#E4EDE6", color: "#2F5138" }}
            >
              <CheckCircle2 size={15} className="shrink-0 mt-0.5" />
              <span>{obrigatorio ? "PIN atualizado. Entrando..." : "PIN atualizado com sucesso."}</span>
            </div>
          )}

          <div className="mb-4">
            <label
              className="flex items-center gap-1.5 text-xs uppercase tracking-wide font-semibold mb-1.5"
              style={{ color: "#4A5560" }}
            >
              <Lock size={13} /> PIN atual
            </label>
            <input
              type="password"
              inputMode="numeric"
              value={pinAtualDigitado}
              onChange={(e) => setPinAtualDigitado(e.target.value)}
              placeholder="••••••"
              className="w-full px-3 py-2.5 rounded border-2 outline-none text-lg tracking-widest"
              style={{ borderColor: "#D8D3C7", color: "#1C2321", fontFamily: "'IBM Plex Mono', monospace" }}
            />
          </div>

          <div className="mb-4">
            <label
              className="block text-xs uppercase tracking-wide font-semibold mb-1.5"
              style={{ color: "#4A5560" }}
            >
              Novo PIN (6 dígitos)
            </label>
            <input
              type="password"
              inputMode="numeric"
              value={novoPin}
              onChange={(e) => setNovoPin(e.target.value)}
              placeholder="••••••"
              className="w-full px-3 py-2.5 rounded border-2 outline-none text-lg tracking-widest"
              style={{ borderColor: "#D8D3C7", color: "#1C2321", fontFamily: "'IBM Plex Mono', monospace" }}
            />
          </div>

          <div className="mb-5">
            <label
              className="block text-xs uppercase tracking-wide font-semibold mb-1.5"
              style={{ color: "#4A5560" }}
            >
              Confirmar novo PIN
            </label>
            <input
              type="password"
              inputMode="numeric"
              value={confirmarPin}
              onChange={(e) => setConfirmarPin(e.target.value)}
              placeholder="••••••"
              className="w-full px-3 py-2.5 rounded border-2 outline-none text-lg tracking-widest"
              style={{ borderColor: "#D8D3C7", color: "#1C2321", fontFamily: "'IBM Plex Mono', monospace" }}
            />
          </div>

          {erro && (
            <div
              className="flex items-start gap-2 mb-4 p-2.5 rounded text-sm"
              style={{ background: "#F5E6D8", color: "#8A4A1C" }}
            >
              <AlertTriangle size={15} className="shrink-0 mt-0.5" />
              <span>{erro}</span>
            </div>
          )}

          <button
            onClick={handleSalvar}
            disabled={salvando || sucesso || !pinAtualDigitado || !novoPin || !confirmarPin}
            className="w-full py-3 rounded-md font-semibold"
            style={{
              background: salvando || sucesso || !pinAtualDigitado || !novoPin || !confirmarPin ? "#D8D3C7" : "#C98A2C",
              color: salvando || sucesso || !pinAtualDigitado || !novoPin || !confirmarPin ? "#8A8478" : "#1C2321",
              cursor: salvando || sucesso || !pinAtualDigitado || !novoPin || !confirmarPin ? "not-allowed" : "pointer",
            }}
          >
            {salvando ? "Salvando..." : "Salvar novo PIN"}
          </button>
        </div>
      </div>
    </div>
  );
}
