import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error(
    'Variáveis VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY não configuradas. Copie .env.example para .env e preencha com as credenciais do projeto Supabase.'
  )
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey)

// id do usuário logado SEM ir à rede: lê a sessão do storage local. Usar isso
// em vez de `auth.getUser()` (que faz uma chamada ao servidor Auth a cada uso)
// onde só precisamos do id para montar um insert/update — a segurança real fica
// na RLS de cada tabela, não nessa leitura.
export async function idUsuarioAtual() {
  const { data: { session } } = await supabase.auth.getSession()
  return session?.user?.id ?? null
}
