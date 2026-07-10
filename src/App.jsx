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
import ImportarRelogio from './pages/ImportarRelogio'
import { RequireAuth, RequireMaster } from './lib/RotasProtegidas'

function App() {
  return (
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
    </Routes>
  )
}

export default App
