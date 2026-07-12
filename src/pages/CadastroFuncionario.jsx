import { useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { Clock, User, Save, AlertCircle, ArrowLeft, KeyRound } from "lucide-react";
import { criarFuncionario } from "../lib/funcionariosApi";
import { duracaoMinutos } from "../lib/horario";

const DIAS = [
  { key: 1, label: "Segunda", abrev: "SEG" },
  { key: 2, label: "Terça", abrev: "TER" },
  { key: 3, label: "Quarta", abrev: "QUA" },
  { key: 4, label: "Quinta", abrev: "QUI" },
  { key: 5, label: "Sexta", abrev: "SEX" },
  { key: 6, label: "Sábado", abrev: "SAB" },
  { key: 0, label: "Domingo", abrev: "DOM" },
];

function formatMinutos(total) {
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${h}h${m > 0 ? ` ${m}min` : ""}`;
}

const jornadaVazia = () => ({
  entrada: "", saidaAlmoco: "", voltaAlmoco: "", saida: "", folga: false,
});

// Normaliza um login: sem acentos, minúsculo, espaços viram pontos.
// A MESMA regra vive na Edge Function `login` (resolução) e em
// `criar-funcionario` (gravação) — mudar aqui exige mudar lá.
function normalizarLogin(s) {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/[^a-z0-9\s._-]/g, "").replace(/[\s\-_]+/g, ".")
    .replace(/\.+/g, ".").replace(/^\.|\.$/g, "");
}

// Sugestão de login a partir do nome completo: primeiro.último
// ("Maria da Silva" -> "maria.silva"). O master pode editar.
function sugerirLogin(nome) {
  const partes = normalizarLogin(nome).split(".").filter(Boolean);
  if (partes.length === 0) return "";
  return partes.length === 1 ? partes[0] : `${partes[0]}.${partes[partes.length - 1]}`;
}

export default function CadastroFuncionario() {
  const navigate = useNavigate();
  const [nome, setNome] = useState("");
  const [matricula, setMatricula] = useState("");
  const [login, setLogin] = useState("");
  // Enquanto o master não mexer no campo, o login acompanha o nome digitado.
  const [loginEditado, setLoginEditado] = useState(false);
  const [modoJornada, setModoJornada] = useState("fixa"); // "fixa" | "semanal"
  const [jornadas, setJornadas] = useState(
    Object.fromEntries(DIAS.map((d) => [d.key, jornadaVazia()]))
  );
  // Jornada flexível (carga horária semanal):
  const [metaHoras, setMetaHoras] = useState("");
  const [metaMin, setMetaMin] = useState("");
  const [diasFlex, setDiasFlex] = useState([1, 2, 3, 4, 5]); // seg–sex por padrão
  const [salvo, setSalvo] = useState(null); // { pinInicial } após salvar com sucesso
  const [salvando, setSalvando] = useState(false);
  const [erroSalvar, setErroSalvar] = useState("");

  const metaMinutos = (Number(metaHoras) || 0) * 60 + (Number(metaMin) || 0);
  const toggleDiaFlex = (key) => {
    setSalvo(null);
    setDiasFlex((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  };

  const atualizarDia = (diaKey, campo, valor) => {
    setSalvo(null);
    setJornadas((prev) => ({
      ...prev,
      [diaKey]: { ...prev[diaKey], [campo]: valor },
    }));
  };

  const totalMinutosPorDia = useMemo(() => {
    const totais = {};
    for (const dia of DIAS) {
      const j = jornadas[dia.key];
      if (j.folga) { totais[dia.key] = 0; continue; }
      const manha = duracaoMinutos(j.entrada, j.saidaAlmoco);
      const tarde = duracaoMinutos(j.voltaAlmoco, j.saida);
      totais[dia.key] = manha + tarde;
    }
    return totais;
  }, [jornadas]);

  const totalSemanal = useMemo(
    () => Object.values(totalMinutosPorDia).reduce((a, b) => a + b, 0),
    [totalMinutosPorDia]
  );

  // Todo dia precisa ser folga OU ter os 4 horários. Um dia útil deixado em
  // branco sem marcar folga entraria com carga 0 — e depois falta de dia
  // inteiro descontaria 0 e o saldo do relógio ficaria inflado sem ninguém
  // perceber. Por isso bloqueamos o cadastro nesse caso (não só no parcial).
  const jornadaIncompleta = DIAS.some((d) => {
    const j = jornadas[d.key];
    if (j.folga) return false;
    return !(j.entrada && j.saidaAlmoco && j.voltaAlmoco && j.saida);
  });

  const cargaSemanalInvalida = modoJornada === "semanal" && (metaMinutos <= 0 || diasFlex.length === 0);

  const podeSalvar =
    nome.trim() && matricula.trim() && normalizarLogin(login) &&
    (modoJornada === "fixa" ? !jornadaIncompleta : !cargaSemanalInvalida);

  const handleSalvar = async () => {
    if (!podeSalvar || salvando) return;
    setErroSalvar("");
    setSalvando(true);
    // Cadastro real via Edge Function (cria login + cadastro + jornada no
    // Supabase, de forma atômica). PIN inicial = matrícula com 6 dígitos.
    const resultado = await criarFuncionario({
      nome: nome.trim(),
      matricula: matricula.trim(),
      login: normalizarLogin(login),
      tipoJornada: modoJornada,
      ...(modoJornada === "fixa"
        ? { jornadaSemanal: jornadas }
        : { metaMinutos, diasPermitidos: [...diasFlex].sort((a, b) => a - b) }),
    });
    setSalvando(false);
    if (!resultado.ok) {
      setErroSalvar(resultado.erro);
      return;
    }
    setSalvo({ pinInicial: resultado.pinInicial });
    setNome("");
    setMatricula("");
    setLogin("");
    setLoginEditado(false);
    setJornadas(Object.fromEntries(DIAS.map((d) => [d.key, jornadaVazia()])));
    setMetaHoras("");
    setMetaMin("");
    setDiasFlex([1, 2, 3, 4, 5]);
  };

  return (
    <div className="min-h-screen" style={{ background: "var(--color-creme)" }}>
      <div className="max-w-4xl mx-auto px-4 py-8 sm:px-6 sm:py-10">

        {/* Cabeçalho estilo cartão de ponto */}
        <div
          className="mb-6 sm:mb-8 pb-5 sm:pb-6 border-b-2"
          style={{ borderColor: "var(--color-tinta)" }}
        >
          <button
            onClick={() => navigate(-1)}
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
              <Clock size={18} style={{ color: "var(--color-creme)" }} strokeWidth={2.5} />
            </div>
            <span
              className="text-xs tracking-[0.2em] uppercase font-semibold"
              style={{ color: "var(--color-grafite)", fontFamily: "'IBM Plex Mono', monospace" }}
            >
              Cadastro de Jornada
            </span>
          </div>
          <h1
            className="text-2xl sm:text-3xl font-bold leading-tight"
            style={{ color: "var(--color-tinta)", fontFamily: "'IBM Plex Sans', sans-serif" }}
          >
            Novo Funcionário
          </h1>
        </div>

        {/* Dados básicos */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
          <div>
            <label
              htmlFor="cad-nome"
              className="flex items-center gap-1.5 text-xs uppercase tracking-wide font-semibold mb-1.5"
              style={{ color: "var(--color-grafite)" }}
            >
              <User size={13} /> Nome completo
            </label>
            <input
              id="cad-nome"
              type="text"
              value={nome}
              onChange={(e) => {
                setNome(e.target.value);
                if (!loginEditado) setLogin(sugerirLogin(e.target.value));
              }}
              placeholder="Ex: Maria da Silva"
              className="w-full px-3 py-2.5 rounded border-2 outline-none transition-colors focus:border-current"
              style={{ borderColor: "var(--color-borda)", color: "var(--color-tinta)", background: "var(--color-branco)" }}
            />
          </div>
          <div>
            <label
              htmlFor="cad-matricula"
              className="flex items-center gap-1.5 text-xs uppercase tracking-wide font-semibold mb-1.5"
              style={{ color: "var(--color-grafite)" }}
            >
              Matrícula
            </label>
            <input
              id="cad-matricula"
              type="text"
              value={matricula}
              onChange={(e) => setMatricula(e.target.value)}
              placeholder="Ex: 0042"
              className="w-full px-3 py-2.5 rounded border-2 outline-none transition-colors"
              style={{ borderColor: "var(--color-borda)", color: "var(--color-tinta)", background: "var(--color-branco)", fontFamily: "'IBM Plex Mono', monospace" }}
            />
            <p className="text-xs mt-1" style={{ color: "var(--color-cinza)" }}>
              Deve ser igual ao identificador usado no relógio de ponto.
            </p>
          </div>
          <div>
            <label
              htmlFor="cad-login"
              className="flex items-center gap-1.5 text-xs uppercase tracking-wide font-semibold mb-1.5"
              style={{ color: "var(--color-grafite)" }}
            >
              Login
            </label>
            <input
              id="cad-login"
              type="text"
              value={login}
              onChange={(e) => { setLogin(e.target.value); setLoginEditado(true); }}
              onBlur={() => setLogin(normalizarLogin(login))}
              placeholder="Ex: maria.silva"
              className="w-full px-3 py-2.5 rounded border-2 outline-none transition-colors"
              style={{ borderColor: "var(--color-borda)", color: "var(--color-tinta)", background: "var(--color-branco)", fontFamily: "'IBM Plex Mono', monospace" }}
            />
            <p className="text-xs mt-1" style={{ color: "var(--color-cinza)" }}>
              Como o funcionário entra no app (além da matrícula). Sugerido do nome — pode editar.
            </p>
          </div>
        </div>

        {/* Tipo de jornada */}
        <div className="mb-4">
          <h2 className="text-xs uppercase tracking-wide font-semibold mb-2" style={{ color: "var(--color-grafite)" }}>
            Tipo de jornada
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {[
              { key: "fixa", titulo: "Jornada fixa por dia", sub: "Horários de entrada/saída em cada dia." },
              { key: "semanal", titulo: "Carga horária semanal", sub: "Meta de horas na semana, dias flexíveis." },
            ].map(({ key, titulo, sub }) => {
              const ativa = modoJornada === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => { setModoJornada(key); setSalvo(null); }}
                  className="text-left rounded-md border-2 p-3"
                  style={{ borderColor: ativa ? "var(--color-tinta)" : "var(--color-borda)", background: ativa ? "var(--color-tinta)" : "var(--color-branco)" }}
                >
                  <span className="block text-sm font-bold" style={{ color: ativa ? "var(--color-creme)" : "var(--color-tinta)" }}>{titulo}</span>
                  <span className="block text-xs mt-0.5" style={{ color: ativa ? "var(--color-borda)" : "var(--color-cinza)" }}>{sub}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Jornada FIXA — desktop: tabela / mobile: cartões empilhados */}
        {modoJornada === "fixa" && (
        <div className="mb-6">
          <h2
            className="text-xs uppercase tracking-wide font-semibold mb-3"
            style={{ color: "var(--color-grafite)" }}
          >
            Jornada esperada por dia da semana
          </h2>

          {/* Cabeçalho de colunas — só desktop */}
          <div
            className="hidden sm:grid gap-2 px-3 py-2 text-xs uppercase tracking-wide font-semibold"
            style={{ gridTemplateColumns: "90px 1fr 1fr 1fr 1fr 90px", color: "var(--color-cinza)" }}
          >
            <span>Dia</span>
            <span>Entrada</span>
            <span>Saída almoço</span>
            <span>Volta almoço</span>
            <span>Saída</span>
            <span className="text-right">Folga</span>
          </div>

          <div className="flex flex-col gap-2">
            {DIAS.map((dia) => {
              const j = jornadas[dia.key];
              const totalDia = totalMinutosPorDia[dia.key];
              return (
                <div
                  key={dia.key}
                  className="rounded-md border-2 p-3 sm:p-2 sm:grid sm:items-center sm:gap-2"
                  style={{
                    borderColor: j.folga ? "var(--color-borda)" : "var(--color-tinta)",
                    background: j.folga ? "var(--color-areia)" : "var(--color-branco)",
                    gridTemplateColumns: "90px 1fr 1fr 1fr 1fr 90px",
                  }}
                >
                  <div className="flex items-center justify-between sm:block mb-2 sm:mb-0">
                    <span
                      className="font-bold text-sm"
                      style={{ color: "var(--color-tinta)", fontFamily: "'IBM Plex Mono', monospace" }}
                    >
                      {dia.abrev}
                    </span>
                    <span className="sm:hidden text-xs" style={{ color: "var(--color-cinza)" }}>
                      {dia.label}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:contents gap-2">
                    <TimeField
                      label="Entrada"
                      value={j.entrada}
                      disabled={j.folga}
                      onChange={(v) => atualizarDia(dia.key, "entrada", v)}
                    />
                    <TimeField
                      label="Saída almoço"
                      value={j.saidaAlmoco}
                      disabled={j.folga}
                      onChange={(v) => atualizarDia(dia.key, "saidaAlmoco", v)}
                    />
                    <TimeField
                      label="Volta almoço"
                      value={j.voltaAlmoco}
                      disabled={j.folga}
                      onChange={(v) => atualizarDia(dia.key, "voltaAlmoco", v)}
                    />
                    <TimeField
                      label="Saída"
                      value={j.saida}
                      disabled={j.folga}
                      onChange={(v) => atualizarDia(dia.key, "saida", v)}
                    />
                  </div>

                  <div className="flex items-center justify-between sm:justify-end mt-2 sm:mt-0 pt-2 sm:pt-0 border-t sm:border-0" style={{ borderColor: "var(--color-areia-escura)" }}>
                    <label className="flex items-center gap-1.5 text-xs cursor-pointer" style={{ color: "var(--color-grafite)" }}>
                      <input
                        type="checkbox"
                        checked={j.folga}
                        onChange={(e) => atualizarDia(dia.key, "folga", e.target.checked)}
                      />
                      Folga
                    </label>
                    {!j.folga && totalDia > 0 && (
                      <span
                        className="text-xs font-semibold sm:hidden"
                        style={{ color: "var(--color-dourado)", fontFamily: "'IBM Plex Mono', monospace" }}
                      >
                        {formatMinutos(totalDia)}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
        )}

        {/* Jornada SEMANAL (flexível) */}
        {modoJornada === "semanal" && (
          <div className="mb-6">
            <h2 className="text-xs uppercase tracking-wide font-semibold mb-3" style={{ color: "var(--color-grafite)" }}>
              Carga horária semanal e dias permitidos
            </h2>
            <div className="rounded-md border-2 p-4" style={{ borderColor: "var(--color-tinta)", background: "var(--color-branco)" }}>
              <label htmlFor="cad-meta-horas" className="block text-xs uppercase tracking-wide font-semibold mb-1.5" style={{ color: "var(--color-grafite)" }}>
                Meta de horas na semana
              </label>
              <div className="flex items-center gap-2 mb-4">
                <input
                  id="cad-meta-horas"
                  type="number" min="0" inputMode="numeric"
                  value={metaHoras}
                  onChange={(e) => { setMetaHoras(e.target.value); setSalvo(null); }}
                  placeholder="20"
                  className="w-20 px-3 py-2 rounded border-2 outline-none text-lg"
                  style={{ borderColor: "var(--color-borda)", color: "var(--color-tinta)", fontFamily: "'IBM Plex Mono', monospace" }}
                />
                <span className="text-sm font-semibold" style={{ color: "var(--color-grafite)" }}>h</span>
                <input
                  aria-label="Minutos adicionais da meta semanal"
                  type="number" min="0" max="59" inputMode="numeric"
                  value={metaMin}
                  onChange={(e) => { setMetaMin(e.target.value); setSalvo(null); }}
                  placeholder="00"
                  className="w-20 px-3 py-2 rounded border-2 outline-none text-lg"
                  style={{ borderColor: "var(--color-borda)", color: "var(--color-tinta)", fontFamily: "'IBM Plex Mono', monospace" }}
                />
                <span className="text-sm font-semibold" style={{ color: "var(--color-grafite)" }}>min</span>
              </div>

              <label className="block text-xs uppercase tracking-wide font-semibold mb-1.5" style={{ color: "var(--color-grafite)" }}>
                Dias em que pode cumprir a meta
              </label>
              <div className="flex flex-wrap gap-2">
                {DIAS.map((dia) => {
                  const ativa = diasFlex.includes(dia.key);
                  return (
                    <button
                      key={dia.key}
                      type="button"
                      aria-pressed={ativa}
                      aria-label={dia.label}
                      onClick={() => toggleDiaFlex(dia.key)}
                      className="px-3 py-2 rounded-md text-xs font-bold border-2"
                      style={{
                        borderColor: ativa ? "var(--color-tinta)" : "var(--color-borda)",
                        background: ativa ? "var(--color-tinta)" : "var(--color-branco)",
                        color: ativa ? "var(--color-creme)" : "var(--color-grafite)",
                        fontFamily: "'IBM Plex Mono', monospace",
                      }}
                    >
                      {dia.abrev}
                    </button>
                  );
                })}
              </div>
              <p className="text-xs mt-3" style={{ color: "var(--color-cinza)" }}>
                Ela distribui as horas como quiser entre esses dias. No fim da semana, se não atingir a
                meta, desconta do banco de horas; se ultrapassar, credita.
              </p>
            </div>
          </div>
        )}

        {erroSalvar && (
          <div
            className="flex items-start gap-2 mb-6 p-3 rounded-md text-sm"
            style={{ background: "var(--color-aviso-fundo)", color: "var(--color-aviso)" }}
          >
            <AlertCircle size={16} className="shrink-0 mt-0.5" />
            <span>{erroSalvar}</span>
          </div>
        )}

        {modoJornada === "fixa" && jornadaIncompleta && (
          <div
            className="flex items-start gap-2 mb-6 p-3 rounded-md text-sm"
            style={{ background: "var(--color-aviso-fundo)", color: "var(--color-aviso)" }}
          >
            <AlertCircle size={16} className="shrink-0 mt-0.5" />
            <span>Cada dia precisa ter os quatro horários preenchidos ou estar marcado como <strong>Folga</strong> — dias sem expediente devem ser marcados como folga, não deixados em branco.</span>
          </div>
        )}

        {cargaSemanalInvalida && (
          <div
            className="flex items-start gap-2 mb-6 p-3 rounded-md text-sm"
            style={{ background: "var(--color-aviso-fundo)", color: "var(--color-aviso)" }}
          >
            <AlertCircle size={16} className="shrink-0 mt-0.5" />
            <span>Informe uma <strong>meta de horas maior que zero</strong> e marque <strong>ao menos um dia</strong> em que ela pode ser cumprida.</span>
          </div>
        )}

        {/* Carga horária semanal — calculada (fixa) ou a meta informada (semanal) */}
        <div
          className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 p-4 rounded-md mb-6"
          style={{ background: "var(--color-tinta)" }}
        >
          <span className="text-sm" style={{ color: "var(--color-pedra)" }}>
            {modoJornada === "fixa"
              ? "Carga horária semanal (calculada automaticamente)"
              : "Meta de carga horária semanal"}
          </span>
          <span
            className="text-xl font-bold"
            style={{ color: "var(--color-creme)", fontFamily: "'IBM Plex Mono', monospace" }}
          >
            {formatMinutos(modoJornada === "fixa" ? totalSemanal : metaMinutos)}
          </span>
        </div>

        {salvo && (
          <div
            className="flex items-start gap-2 mb-6 p-4 rounded-md text-sm"
            style={{ background: "var(--color-sucesso-fundo)", color: "var(--color-sucesso)" }}
          >
            <KeyRound size={16} className="shrink-0 mt-0.5" />
            <span>
              <strong>Funcionário cadastrado!</strong> PIN inicial:{" "}
              <strong style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "1.1em" }}>{salvo.pinInicial}</strong>
              {" "}— informe ao funcionário; ele deverá trocá-lo no primeiro acesso.
            </span>
          </div>
        )}

        <button
          onClick={handleSalvar}
          disabled={!podeSalvar || salvando}
          className="w-full sm:w-auto flex items-center justify-center gap-2 px-6 py-3 rounded-md font-semibold transition-opacity"
          style={{
            background: podeSalvar && !salvando ? "var(--color-dourado)" : "var(--color-borda)",
            color: podeSalvar && !salvando ? "var(--color-tinta)" : "var(--color-cinza)",
            cursor: podeSalvar && !salvando ? "pointer" : "not-allowed",
          }}
        >
          <Save size={16} />
          {salvando ? "Cadastrando..." : "Salvar funcionário"}
        </button>
      </div>
    </div>
  );
}

function TimeField({ label, value, onChange, disabled }) {
  return (
    <div>
      <span className="sm:hidden text-xs block mb-1" style={{ color: "var(--color-cinza)" }}>
        {label}
      </span>
      <input
        type="time"
        aria-label={label}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        className="w-full px-2 py-2 rounded border-2 outline-none text-sm"
        style={{
          borderColor: disabled ? "var(--color-areia-escura)" : "var(--color-borda)",
          background: disabled ? "var(--color-areia)" : "var(--color-branco)",
          color: "var(--color-tinta)",
          fontFamily: "'IBM Plex Mono', monospace",
        }}
      />
    </div>
  );
}
