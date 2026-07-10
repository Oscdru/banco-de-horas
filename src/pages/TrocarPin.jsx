import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Lock, AlertTriangle, CheckCircle2, ArrowLeft } from "lucide-react";
import { useAuth } from "../lib/auth";
import { buscarFuncionario } from "../lib/mockFuncionarios";

// Troca voluntária de PIN, feita pelo próprio usuário já logado — diferente
// da troca obrigatória do primeiro acesso (essa fica em LoginMatriculaPin.jsx).
export default function TrocarPin() {
  const navigate = useNavigate();
  const { usuario } = useAuth();

  const [pinAtualDigitado, setPinAtualDigitado] = useState("");
  const [novoPin, setNovoPin] = useState("");
  const [confirmarPin, setConfirmarPin] = useState("");
  const [erro, setErro] = useState("");
  const [sucesso, setSucesso] = useState(false);

  const rotaVoltar = usuario?.isMaster ? "/master/divergencias" : "/ponto";

  const handleSalvar = () => {
    setErro("");
    const funcionario = buscarFuncionario(usuario.matricula);

    if (pinAtualDigitado !== funcionario.pinAtual) {
      setErro("PIN atual incorreto.");
      return;
    }
    if (!/^\d{4,6}$/.test(novoPin)) {
      setErro("O novo PIN deve ter entre 4 e 6 dígitos numéricos.");
      return;
    }
    if (novoPin === usuario.matricula) {
      setErro("O novo PIN não pode ser igual à matrícula.");
      return;
    }
    if (novoPin !== confirmarPin) {
      setErro("Os PINs não coincidem.");
      return;
    }

    // TODO Supabase: gravar hash do novo PIN via RPC, nunca em texto plano.
    funcionario.pinAtual = novoPin;
    funcionario.precisaTrocarPin = false;
    setSucesso(true);
    setPinAtualDigitado("");
    setNovoPin("");
    setConfirmarPin("");
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-10" style={{ background: "#F7F5F0" }}>
      <div className="w-full max-w-sm">
        <div
          className="rounded-lg border-2 p-6"
          style={{ borderColor: "#1C2321", background: "#FFFFFF" }}
        >
          <button
            onClick={() => navigate(rotaVoltar)}
            className="flex items-center gap-1.5 text-sm font-semibold mb-4"
            style={{ color: "#4A5560" }}
          >
            <ArrowLeft size={14} /> Voltar
          </button>

          <h1 className="text-lg font-bold mb-1" style={{ color: "#1C2321" }}>
            Trocar meu PIN
          </h1>
          <p className="text-sm mb-5" style={{ color: "#4A5560" }}>
            {usuario?.nome} · Matrícula {usuario?.matricula}
          </p>

          {sucesso && (
            <div
              className="flex items-start gap-2 mb-4 p-2.5 rounded text-sm"
              style={{ background: "#E4EDE6", color: "#2F5138" }}
            >
              <CheckCircle2 size={15} className="shrink-0 mt-0.5" />
              <span>PIN atualizado com sucesso.</span>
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
              placeholder="••••"
              className="w-full px-3 py-2.5 rounded border-2 outline-none text-lg tracking-widest"
              style={{ borderColor: "#D8D3C7", color: "#1C2321", fontFamily: "'IBM Plex Mono', monospace" }}
            />
          </div>

          <div className="mb-4">
            <label
              className="block text-xs uppercase tracking-wide font-semibold mb-1.5"
              style={{ color: "#4A5560" }}
            >
              Novo PIN (4 a 6 dígitos)
            </label>
            <input
              type="password"
              inputMode="numeric"
              value={novoPin}
              onChange={(e) => setNovoPin(e.target.value)}
              placeholder="••••"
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
              placeholder="••••"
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
            disabled={!pinAtualDigitado || !novoPin || !confirmarPin}
            className="w-full py-3 rounded-md font-semibold"
            style={{
              background: !pinAtualDigitado || !novoPin || !confirmarPin ? "#D8D3C7" : "#C98A2C",
              color: !pinAtualDigitado || !novoPin || !confirmarPin ? "#8A8478" : "#1C2321",
              cursor: !pinAtualDigitado || !novoPin || !confirmarPin ? "not-allowed" : "pointer",
            }}
          >
            Salvar novo PIN
          </button>
        </div>
      </div>
    </div>
  );
}
