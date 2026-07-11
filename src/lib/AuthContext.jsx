import { useState, useEffect, useCallback } from "react";
import { AuthContext } from "./auth";
import { supabase, idUsuarioAtual } from "./supabaseClient";

// Autenticação real via Supabase (modelo "e-mail sintético"): o login é por
// matrícula + PIN, mapeados para email `matricula@ponto.interno` + senha = PIN.
// A sessão vem de supabase.auth.onAuthStateChange (que emite INITIAL_SESSION ao
// assinar), então sobrevive ao F5. Depois de autenticar, lê a linha em
// `funcionarios` para saber nome e permissão (is_master).
const SUFIXO_EMAIL = "@ponto.interno";

function paraUsuario(func) {
  return {
    matricula: func.matricula,
    nome: func.nome,
    isMaster: func.is_master,
    precisaTrocarPin: func.precisa_trocar_pin,
  };
}

async function carregarFuncionario(userId) {
  const { data } = await supabase
    .from("funcionarios")
    .select("nome, matricula, is_master, precisa_trocar_pin, ativo")
    .eq("id", userId)
    .maybeSingle();
  return data ?? null;
}

export function AuthProvider({ children }) {
  const [usuario, setUsuario] = useState(null);
  const [carregando, setCarregando] = useState(true);

  useEffect(() => {
    let ativo = true;

    async function sincronizar(session) {
      if (!session?.user) {
        if (ativo) { setUsuario(null); setCarregando(false); }
        return;
      }
      const func = await carregarFuncionario(session.user.id);
      if (!ativo) return;
      // Sem cadastro ou inativo: não mantém logado (mesmo que o Auth aceite).
      if (!func || !func.ativo) {
        await supabase.auth.signOut();
        setUsuario(null);
      } else {
        setUsuario(paraUsuario(func));
      }
      setCarregando(false);
    }

    // Fonte única: onAuthStateChange emite INITIAL_SESSION ao assinar (resolve o
    // F5), além de login/logout/atualização. TOKEN_REFRESHED não muda a
    // identidade, então não re-busca o funcionário. O trabalho é adiado com
    // setTimeout(0) para rodar FORA do lock interno do auth (recomendação do
    // supabase-js: evita deadlock ao chamar supabase.from/signOut no callback).
    const { data: sub } = supabase.auth.onAuthStateChange((evento, session) => {
      if (evento === "TOKEN_REFRESHED") return;
      setTimeout(() => sincronizar(session), 0);
    });

    return () => { ativo = false; sub.subscription.unsubscribe(); };
  }, []);

  // Login por matrícula + PIN. Retorna { ok, usuario } ou { ok:false, erro }.
  // Autentica pela Edge Function `login` (lockout NO SERVIDOR: 5 erros → 15 min
  // de bloqueio + ban no auth user); ela devolve os tokens e o setSession
  // instala a sessão (dispara onAuthStateChange normalmente).
  const entrar = useCallback(async (matricula, pin) => {
    const { data, error } = await supabase.functions.invoke("login", {
      body: { matricula, pin },
    });

    let userId = null;
    if (!error && data?.ok) {
      const { data: sess, error: sessErr } = await supabase.auth.setSession({
        access_token: data.access_token,
        refresh_token: data.refresh_token,
      });
      if (sessErr || !sess?.user) {
        return { ok: false, erro: "Não foi possível iniciar a sessão. Tente novamente." };
      }
      userId = sess.user.id;
    } else {
      // Erro "de negócio" da função (credencial errada / bloqueio) vem como
      // JSON { error } — repassa a mensagem para a tela. Status 429 = conta
      // bloqueada por tentativas (a tela mostra o banner de bloqueio).
      const detalhe = error?.context?.json
        ? await error.context.json().catch(() => null)
        : null;
      if (detalhe?.error) {
        return { ok: false, erro: detalhe.error, bloqueado: error.context.status === 429 };
      }
      // Função indisponível (ex.: ainda não deployada): fallback direto no
      // Auth para não travar o app — sem o lockout do servidor, mas um ban já
      // aplicado continua valendo (o GoTrue checa o ban no signIn). O fallback
      // só resolve MATRÍCULA (não tem como buscar o nome sem sessão).
      console.warn("Edge Function 'login' indisponível — login direto no Auth (sem lockout).");
      if (!/^\d+$/.test(matricula)) {
        return { ok: false, erro: "Login pelo nome indisponível no momento — entre com a matrícula." };
      }
      const { data: direto, error: dirErr } = await supabase.auth.signInWithPassword({
        email: `${matricula}${SUFIXO_EMAIL}`,
        password: pin,
      });
      if (dirErr) return { ok: false, erro: "Matrícula ou PIN incorretos." };
      userId = direto.user.id;
    }

    const func = await carregarFuncionario(userId);
    if (!func || !func.ativo) {
      await supabase.auth.signOut();
      return { ok: false, erro: "Matrícula ou PIN incorretos." };
    }
    const u = paraUsuario(func);
    setUsuario(u);
    return { ok: true, usuario: u };
  }, []);

  const logout = useCallback(async () => {
    await supabase.auth.signOut();
    setUsuario(null);
  }, []);

  // Recarrega a linha do funcionário da sessão atual (ex.: após trocar o PIN,
  // para o `precisaTrocarPin` refletir o novo estado). Retorna o usuário novo.
  const recarregarUsuario = useCallback(async () => {
    const uid = await idUsuarioAtual();
    if (!uid) { setUsuario(null); return null; }
    const func = await carregarFuncionario(uid);
    const u = func && func.ativo ? paraUsuario(func) : null;
    setUsuario(u);
    return u;
  }, []);

  return (
    <AuthContext.Provider value={{ usuario, carregando, entrar, logout, recarregarUsuario }}>
      {children}
    </AuthContext.Provider>
  );
}
