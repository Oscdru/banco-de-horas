import { createContext, useContext } from "react";

// Contexto e hook de autenticação ficam neste módulo sem componentes para
// não quebrar o Fast Refresh — o provider (componente) mora em
// AuthContext.jsx e importa o contexto daqui.
export const AuthContext = createContext(null);

export function useAuth() {
  const contexto = useContext(AuthContext);
  if (!contexto) {
    throw new Error("useAuth precisa ser usado dentro de um AuthProvider");
  }
  return contexto;
}
