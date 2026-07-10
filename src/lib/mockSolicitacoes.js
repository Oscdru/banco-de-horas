// "Banco" em memória das solicitações que o funcionário envia pelo app (ver
// BaterPonto.jsx): declaração de hora extra realizada e comunicação de falta.
// Vira a tabela `solicitacoes` quando o Supabase entrar.
//
// FLUXO: a declaração chega primeiro e entra PROVISÓRIA no histórico na hora
// (só notifica o master, sem exigir validação). A OFICIALIZAÇÃO acontece depois,
// na geração do relatório de horas, que exige o PDF do relógio: aí o master vê o
// comparativo APP × relógio por lançamento e o relógio (oficial) prevalece.
//
// tipo: "hora_extra" | "falta"
//   data          -> DD/MM/AAAA (mesmo formato do relatório do relógio de ponto)
//   duracao       -> HH:MM (hora_extra: quantidade declarada; falta parcial: horas de falta)
//   escopo        -> só para falta: "dia_todo" | "parcial"
//   justificativa -> texto livre, opcional
//   status        -> "provisorio" (no histórico, sujeito ao relógio)
//                  | "oficial" (validado com o PDF na geração do relatório)
//                  | "recusada"
import { minutosDoDia } from "./horario";
import { buscarFuncionario } from "./mockFuncionarios";
import { descontoFaltaFuncionario } from "./jornada";

export const SOLICITACOES_MOCK = [];

let proximoId = 1;

export function adicionarSolicitacao(solicitacao) {
  const nova = {
    id: proximoId++,
    status: "provisorio",
    criadoEm: new Date().toISOString(),
    ...solicitacao,
  };
  SOLICITACOES_MOCK.push(nova);
  return nova;
}

// Oficializa os lançamentos na geração do relatório: grava o valor aprovado
// (relógio ou app, escolha do master) e marca como "oficial". Recebe os `itens`
// já conciliados por montarRelatorioHoras (ver bancoHoras.js).
// TODO Supabase: persistir status/valor/origem e gerar o lançamento definitivo
// em banco_horas_lancamentos de forma atômica.
export function oficializarSolicitacoes(itens) {
  for (const item of itens) {
    const s = SOLICITACOES_MOCK.find((x) => x.id === item.id);
    if (s) {
      s.status = "oficial";
      s.valorAprovadoMin = item.valorAprovado;
      s.origemAprovacao = item.escolha;
    }
  }
}

// Master resolve um CONFLITO no painel (declaração em dia que o relógio já tem):
// escolhe a origem oficial (relógio ou app) e o lançamento sai de provisório.
export function resolverConflito(id, origem) {
  const s = SOLICITACOES_MOCK.find((x) => x.id === id);
  if (s) {
    s.origemAprovacao = origem; // "relogio" | "app"
    s.status = "oficial";
  }
}

export function recusarSolicitacao(id) {
  const s = SOLICITACOES_MOCK.find((x) => x.id === id);
  if (s) s.status = "recusada";
}

// "Limpar notificação": tira do painel sem mudar o status — segue contando no
// banco de horas (é só uma declaração vista, sem conflito com o relógio).
export function limparNotificacao(id) {
  const s = SOLICITACOES_MOCK.find((x) => x.id === id);
  if (s) s.notificacaoLimpa = true;
}

// Ordena por data (DD/MM/AAAA) decrescente; empate resolve pelo id (mais
// recente primeiro). AAAAMMDD é comparável lexicograficamente.
function chaveData(dataStr) {
  const [dia, mes, ano] = dataStr.split("/");
  return `${ano}${mes}${dia}`;
}

// Todo o histórico de solicitações de um funcionário (qualquer status),
// mais recentes primeiro. Base da tela de histórico/relatório.
export function listarSolicitacoesFuncionario(matricula) {
  return SOLICITACOES_MOCK
    .filter((s) => s.matricula === matricula)
    .sort((a, b) => {
      const ca = chaveData(a.data);
      const cb = chaveData(b.data);
      if (ca !== cb) return cb.localeCompare(ca);
      return b.id - a.id;
    });
}

// Saldo PROVISÓRIO do banco de horas (declarações do app que ainda contam no
// histórico; qualquer uma não recusada entra). Vira o valor OFICIAL só depois
// da conciliação com o relógio na geração do relatório.
//   hora extra  -> credita os minutos declarados;
//   falta       -> debita a carga horária (dia inteiro) ou as horas informadas
//                  (parcial), conforme a jornada cadastrada do funcionário.
// minutosSaldo é o líquido (extra − falta) e pode ser negativo. `temProvisorio`
// indica que há lançamento ainda não oficializado pelo relógio.
export function saldoFuncionario(matricula) {
  const funcionario = buscarFuncionario(matricula);
  const validas = SOLICITACOES_MOCK.filter(
    (s) => s.matricula === matricula && s.status !== "recusada"
  );
  const minutosExtra = validas
    .filter((s) => s.tipo === "hora_extra" && s.duracao)
    .reduce((total, s) => total + minutosDoDia(s.duracao), 0);
  const faltas = validas.filter((s) => s.tipo === "falta");
  const minutosFalta = faltas.reduce(
    (total, s) => total + descontoFaltaFuncionario(s, funcionario),
    0
  );
  return {
    minutosExtra,
    minutosFalta,
    minutosSaldo: minutosExtra - minutosFalta,
    faltas: faltas.length,
    temProvisorio: validas.some((s) => s.status === "provisorio"),
  };
}
