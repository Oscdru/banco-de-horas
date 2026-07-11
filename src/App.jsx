import { lazy, Suspense } from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import LoginMatriculaPin from './pages/LoginMatriculaPin'
import BaterPonto from './pages/BaterPonto'
import CadastroFuncionario from './pages/CadastroFuncionario'
import AprovacaoDivergencias from './pages/AprovacaoDivergencias'
import TrocarPin from './pages/TrocarPin'
import ConfiguracoesMaster from './pages/ConfiguracoesMaster'
import GestaoFuncionarios from './pages/GestaoFuncionarios'
import HistoricoFuncionario from './pages/HistoricoFuncionario'
import RelatorioHoras from './pages/RelatorioHoras'
import { RequireAuth, RequireMaster } from './lib/RotasProtegidas'

// A importação do relógio puxa a pdfjs-dist (a maior dependência do projeto).
// Carregada sob demanda para não pesar no bundle inicial de todo mundo — só o
// master, ao abrir a tela de importar, baixa esse pedaço.
const ImportarRelogio = lazy(() => import('./pages/ImportarRelogio'))

function App() {
  return (
    <Suspense fallback={null}>
      <Routes>
        <Route path="/" element={<Navigate to="/login" replace />} />
        <Route path="/login" element={<LoginMatriculaPin />} />
        <Route path="/ponto" element={<RequireAuth><BaterPonto /></RequireAuth>} />
        <Route path="/perfil/senha" element={<RequireAuth><TrocarPin /></RequireAuth>} />
        <Route path="/funcionarios/novo" element={<RequireMaster><CadastroFuncionario /></RequireMaster>} />
        <Route path="/master/divergencias" element={<RequireMaster><AprovacaoDivergencias /></RequireMaster>} />
        <Route path="/master/configuracoes" element={<RequireMaster><ConfiguracoesMaster /></RequireMaster>} />
        <Route path="/master/funcionarios" element={<RequireMaster><GestaoFuncionarios /></RequireMaster>} />
        <Route path="/master/funcionarios/:matricula" element={<RequireMaster><HistoricoFuncionario /></RequireMaster>} />
        <Route path="/master/funcionarios/:matricula/relatorio" element={<RequireMaster><RelatorioHoras /></RequireMaster>} />
        <Route path="/master/importar" element={<RequireMaster><ImportarRelogio /></RequireMaster>} />
        {/* URL desconhecida: volta ao login em vez de tela em branco (o rewrite
            de SPA da Vercel manda QUALQUER caminho para o app). */}
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </Suspense>
  )
}

export default App
