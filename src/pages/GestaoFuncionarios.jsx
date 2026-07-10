import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { Users, ArrowLeft, UserX, UserCheck, Trash2, ShieldAlert, X, History, Loader2, AlertCircle } from "lucide-react";
import { useAuth } from "../lib/auth";
import { listarFuncionarios, definirAtivoFuncionario, excluirFuncionario } from "../lib/funcionariosApi";

// Gestão real: a lista vem da tabela `funcionarios` do Supabase (RLS: só o
// master enxerga todos). Desativar/reativar é um update direto; a exclusão
// definitiva passa pela Edge Function `excluir-funcionario` (apaga a conta de
// login e o resto cai por cascata).
export default function GestaoFuncionarios() {
  const navigate = useNavigate();
  const { usuario } = useAuth();
  const [lista, setLista] = useState([]);
  const [carregandoLista, setCarregandoLista] = useState(true);
  const [erro, setErro] = useState("");
  const [confirmando, setConfirmando] = useState(null); // { id, tipo: "desativar" | "excluir" }
  const [textoConfirmacao, setTextoConfirmacao] = useState("");
  const [agindo, setAgindo] = useState(false);

  const recarregar = useCallback(async () => {
    const r = await listarFuncionarios();
    if (r.ok) { setLista(r.funcionarios); setErro(""); }
    else setErro(r.erro);
    setCarregandoLista(false);
  }, []);

  useEffect(() => { recarregar(); }, [recarregar]);

  const cancelar = () => {
    setConfirmando(null);
    setTextoConfirmacao("");
  };

  const handleDesativar = async (f) => {
    setAgindo(true);
    const r = await definirAtivoFuncionario(f.id, false);
    if (!r.ok) setErro(r.erro);
    cancelar();
    await recarregar();
    setAgindo(false);
  };

  const handleReativar = async (f) => {
    setAgindo(true);
    const r = await definirAtivoFuncionario(f.id, true);
    if (!r.ok) setErro(r.erro);
    await recarregar();
    setAgindo(false);
  };

  const handleExcluir = async (f) => {
    if (textoConfirmacao !== f.matricula) return;
    setAgindo(true);
    const r = await excluirFuncionario(f.id);
    if (!r.ok) setErro(r.erro);
    cancelar();
    await recarregar();
    setAgindo(false);
  };

  return (
    <div className="min-h-screen" style={{ background: "#F7F5F0" }}>
      <div className="max-w-3xl mx-auto px-4 py-8 sm:px-6 sm:py-10">

        <div className="mb-6 sm:mb-8 pb-5 sm:pb-6 border-b-2" style={{ borderColor: "#1C2321" }}>
          <button
            onClick={() => navigate("/master/divergencias")}
            className="flex items-center gap-1.5 text-sm font-semibold mb-3"
            style={{ color: "#4A5560" }}
          >
            <ArrowLeft size={14} /> Voltar
          </button>

          <div className="flex items-center gap-2 mb-1">
            <div
              className="w-8 h-8 flex items-center justify-center rounded-sm shrink-0"
              style={{ background: "#C98A2C" }}
            >
              <Users size={18} color="#F7F5F0" strokeWidth={2.5} />
            </div>
            <span
              className="text-xs tracking-[0.2em] uppercase font-semibold"
              style={{ color: "#4A5560", fontFamily: "'IBM Plex Mono', monospace" }}
            >
              Painel do Master
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold leading-tight" style={{ color: "#1C2321", fontFamily: "'IBM Plex Sans', sans-serif" }}>
            Gestão de funcionários
          </h1>
          <p className="text-sm mt-2" style={{ color: "#4A5560" }}>
            Desative quem se ausentou da empresa (reversível, mantém o histórico) ou exclua
            definitivamente só um cadastro feito por engano.
          </p>
        </div>

        {erro && (
          <div className="flex items-start gap-2 mb-4 p-3 rounded-md text-sm" style={{ background: "#F3DCD8", color: "#8A2C1C" }}>
            <AlertCircle size={16} className="shrink-0 mt-0.5" />
            <span>{erro}</span>
          </div>
        )}

        {carregandoLista ? (
          <div className="flex items-center gap-2 justify-center py-10 text-sm" style={{ color: "#8A8478" }}>
            <Loader2 size={16} className="animate-spin" /> Carregando funcionários...
          </div>
        ) : (
        <div className="flex flex-col gap-3">
          {lista.map((f) => {
            const protegido = f.is_master || f.matricula === usuario?.matricula;
            const confirmandoEste = confirmando?.id === f.id ? confirmando.tipo : null;

            return (
              <div
                key={f.id}
                className="rounded-lg border-2 p-4"
                style={{
                  borderColor: "#1C2321",
                  background: f.ativo ? "#FFFFFF" : "#EFEBE2",
                }}
              >
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="font-bold text-sm" style={{ color: "#1C2321" }}>{f.nome}</p>
                      {f.is_master && (
                        <span
                          className="text-[10px] uppercase tracking-wide font-bold px-1.5 py-0.5 rounded"
                          style={{ background: "#1C2321", color: "#F7F5F0" }}
                        >
                          Master
                        </span>
                      )}
                      <span
                        className="text-[10px] uppercase tracking-wide font-bold px-1.5 py-0.5 rounded"
                        style={{
                          background: f.ativo ? "#E4EDE6" : "#F3DCD8",
                          color: f.ativo ? "#2F5138" : "#8A2C1C",
                        }}
                      >
                        {f.ativo ? "Ativo" : "Inativo"}
                      </span>
                    </div>
                    <p className="text-xs mt-0.5" style={{ color: "#8A8478", fontFamily: "'IBM Plex Mono', monospace" }}>
                      Matrícula {f.matricula} · jornada {f.tipo_jornada === "semanal" ? "carga semanal" : "fixa"}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      onClick={() => navigate(`/master/funcionarios/${f.matricula}`)}
                      className="flex items-center gap-1.5 px-3 py-2 rounded-md text-xs font-semibold border-2"
                      style={{ borderColor: "#1C2321", color: "#1C2321", background: "#FFFFFF" }}
                    >
                      <History size={13} /> Histórico
                    </button>

                    {!protegido && !confirmandoEste && (
                      <>
                        {f.ativo ? (
                          <button
                            onClick={() => setConfirmando({ id: f.id, tipo: "desativar" })}
                            disabled={agindo}
                            className="flex items-center gap-1.5 px-3 py-2 rounded-md text-xs font-semibold border-2"
                            style={{ borderColor: "#8A4A1C", color: "#8A4A1C", background: "#FFFFFF" }}
                          >
                            <UserX size={13} /> Desativar
                          </button>
                        ) : (
                          <button
                            onClick={() => handleReativar(f)}
                            disabled={agindo}
                            className="flex items-center gap-1.5 px-3 py-2 rounded-md text-xs font-semibold border-2"
                            style={{ borderColor: "#2F5138", color: "#2F5138", background: "#FFFFFF" }}
                          >
                            <UserCheck size={13} /> Reativar
                          </button>
                        )}
                        <button
                          onClick={() => setConfirmando({ id: f.id, tipo: "excluir" })}
                          disabled={agindo}
                          className="flex items-center gap-1.5 px-3 py-2 rounded-md text-xs font-semibold border-2"
                          style={{ borderColor: "#8A2C1C", color: "#8A2C1C", background: "#FFFFFF" }}
                        >
                          <Trash2 size={13} /> Excluir
                        </button>
                      </>
                    )}

                    {protegido && (
                      <span className="text-xs" style={{ color: "#8A8478" }}>
                        {f.matricula === usuario?.matricula ? "Seu próprio usuário" : "Master protegido"}
                      </span>
                    )}
                  </div>
                </div>

                {confirmandoEste === "desativar" && (
                  <div className="flex flex-col sm:flex-row sm:items-center gap-3 mt-3 pt-3 border-t" style={{ borderColor: "#D8D3C7" }}>
                    <div className="flex items-start gap-2 text-sm flex-1" style={{ color: "#8A4A1C" }}>
                      <ShieldAlert size={15} className="shrink-0 mt-0.5" />
                      <span>Desativar {f.nome}? A conta para de conseguir logar, mas o histórico é mantido e pode ser revertido a qualquer momento.</span>
                    </div>
                    <div className="flex gap-2 shrink-0">
                      <button
                        onClick={() => handleDesativar(f)}
                        disabled={agindo}
                        className="px-3 py-2 rounded-md text-xs font-semibold"
                        style={{ background: "#8A4A1C", color: "#F7F5F0" }}
                      >
                        {agindo ? "Desativando..." : "Confirmar"}
                      </button>
                      <button
                        onClick={cancelar}
                        className="flex items-center gap-1 px-3 py-2 rounded-md text-xs font-semibold border-2"
                        style={{ borderColor: "#D8D3C7", color: "#4A5560" }}
                      >
                        <X size={13} /> Cancelar
                      </button>
                    </div>
                  </div>
                )}

                {confirmandoEste === "excluir" && (
                  <div className="mt-3 pt-3 border-t" style={{ borderColor: "#D8D3C7" }}>
                    <div className="flex items-start gap-2 text-sm mb-3" style={{ color: "#8A2C1C" }}>
                      <ShieldAlert size={15} className="shrink-0 mt-0.5" />
                      <span>
                        Isso apaga o cadastro e a conta de login de {f.nome} permanentemente — use só
                        se ele foi criado por engano. Para confirmar, digite a matrícula{" "}
                        <strong>{f.matricula}</strong> abaixo.
                      </span>
                    </div>
                    <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                      <input
                        type="text"
                        value={textoConfirmacao}
                        onChange={(e) => setTextoConfirmacao(e.target.value)}
                        placeholder={f.matricula}
                        className="w-full sm:w-40 px-3 py-2 rounded border-2 outline-none text-sm"
                        style={{ borderColor: "#D8D3C7", color: "#1C2321", fontFamily: "'IBM Plex Mono', monospace" }}
                      />
                      <div className="flex gap-2 shrink-0">
                        <button
                          onClick={() => handleExcluir(f)}
                          disabled={textoConfirmacao !== f.matricula || agindo}
                          className="px-3 py-2 rounded-md text-xs font-semibold"
                          style={{
                            background: textoConfirmacao === f.matricula && !agindo ? "#8A2C1C" : "#D8D3C7",
                            color: textoConfirmacao === f.matricula && !agindo ? "#F7F5F0" : "#8A8478",
                            cursor: textoConfirmacao === f.matricula && !agindo ? "pointer" : "not-allowed",
                          }}
                        >
                          {agindo ? "Excluindo..." : "Excluir definitivamente"}
                        </button>
                        <button
                          onClick={cancelar}
                          className="flex items-center gap-1 px-3 py-2 rounded-md text-xs font-semibold border-2"
                          style={{ borderColor: "#D8D3C7", color: "#4A5560" }}
                        >
                          <X size={13} /> Cancelar
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
        )}
      </div>
    </div>
  );
}
