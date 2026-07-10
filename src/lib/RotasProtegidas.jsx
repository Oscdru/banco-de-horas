import { Navigate } from "react-router-dom";
import { useAuth } from "./auth";

// Enquanto a sessão está sendo carregada (getSession no F5), não redireciona —
// senão pisca a tela de login antes de confirmar quem está logado.
export function RequireAuth({ children }) {
  const { usuario, carregando } = useAuth();
  if (carregando) return null;
  if (!usuario) return <Navigate to="/login" replace />;
  return children;
}

// Só deixa passar quem já está logado E é master. Alguém logado mas sem
// permissão é mandado para a própria tela de ponto, não para o login —
// já está autenticado, só não tem essa permissão.
export function RequireMaster({ children }) {
  const { usuario, carregando } = useAuth();
  if (carregando) return null;
  if (!usuario) return <Navigate to="/login" replace />;
  if (!usuario.isMaster) return <Navigate to="/ponto" replace />;
  return children;
}
