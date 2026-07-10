// ATENÇÃO: "banco" em memória só para as telas funcionarem sem Supabase
// ainda conectado. Isso vira a tabela `funcionarios` (pin_hash, precisa_trocar_pin
// etc.) quando o backend real entrar — inclusive `resetPinSolicitado` deveria
// virar uma coluna própria (ou uma tabela de solicitações) em vez de um
// campo solto aqui.
//
// is_master vem do banco (funcionarios.is_master) — o PRIMEIRO master
// (matrícula 0001 aqui) não é criado por nenhuma tela: ele precisa ser
// inserido manualmente direto no Supabase (ver sql/seed_master_inicial.sql).

// Jornada de demonstração: 08:00–12:00 / 13:00–17:00 de segunda a sexta,
// sábado e domingo de folga. Mesmo formato produzido por CadastroFuncionario
// (chaves 0..6 = domingo..sábado) e consumido por ImportarRelogio, para os
// funcionários seed serem utilizáveis na importação do relógio de ponto.
function jornadaPadraoDemo() {
  const util = { entrada: "08:00", saidaAlmoco: "12:00", voltaAlmoco: "13:00", saida: "17:00", folga: false };
  const folga = { entrada: "", saidaAlmoco: "", voltaAlmoco: "", saida: "", folga: true };
  return { 0: folga, 1: util, 2: util, 3: util, 4: util, 5: util, 6: folga };
}

export const FUNCIONARIOS_MOCK = [
  {
    matricula: "0001",
    pinAtual: "0001", // PIN inicial = matrícula, por decisão do cliente
    precisaTrocarPin: true,
    nome: "Master Inicial",
    isMaster: true,
    resetPinSolicitado: false,
    ativo: true,
    jornadaSemanal: null,
  },
  {
    matricula: "0042",
    pinAtual: "0042",
    precisaTrocarPin: true,
    nome: "Maria da Silva",
    isMaster: false,
    resetPinSolicitado: false,
    ativo: true,
    jornadaSemanal: jornadaPadraoDemo(),
  },
  // Funcionária do relatório de exemplo usado nos testes do parser e do PDF
  // oficial testado (Betha/Pontual, matrícula 1076).
  {
    matricula: "1076",
    pinAtual: "1076",
    precisaTrocarPin: true,
    nome: "Lorraine Tamires de Souza Oliveira",
    isMaster: false,
    resetPinSolicitado: false,
    ativo: true,
    jornadaSemanal: jornadaPadraoDemo(),
  },
];

export function buscarFuncionario(matricula) {
  return FUNCIONARIOS_MOCK.find((f) => f.matricula === matricula) ?? null;
}

// Cadastra um novo funcionário no "banco" em memória. PIN inicial = matrícula,
// igual à regra usada pelo master ao redefinir PIN (ver AprovacaoDivergencias).
// `matriculas.UNIQUE` no schema real — replicamos a checagem aqui para o
// mock não aceitar duplicata que o Supabase rejeitaria depois.
// jornadaSemanal (fixa por dia) OU cargaSemanal ({ metaMinutos, diasPermitidos })
// para jornada flexível — nunca os dois ao mesmo tempo.
export function adicionarFuncionario({ nome, matricula, jornadaSemanal, cargaSemanal }) {
  if (buscarFuncionario(matricula)) {
    return { ok: false, erro: "Já existe um funcionário cadastrado com essa matrícula." };
  }
  const novo = {
    matricula,
    pinAtual: matricula,
    precisaTrocarPin: true,
    nome,
    isMaster: false,
    resetPinSolicitado: false,
    ativo: true,
    jornadaSemanal: jornadaSemanal ?? null,
    cargaSemanal: cargaSemanal ?? null,
  };
  FUNCIONARIOS_MOCK.push(novo);
  return { ok: true, funcionario: novo };
}

// Desativação (soft-delete): preserva o cadastro e o histórico, só impede
// login novo. Usado para funcionário que se ausentou da empresa.
export function definirAtivo(matricula, ativo) {
  const f = buscarFuncionario(matricula);
  if (!f) return { ok: false, erro: "Funcionário não encontrado." };
  f.ativo = ativo;
  return { ok: true };
}

// Remoção definitiva: só para cadastro feito por engano. Em produção isso
// precisa checar no Supabase se já existem marcações/divergências ligadas
// à matrícula antes de permitir — apagar histórico de um funcionário real
// não é a intenção aqui, só corrigir um cadastro que nunca deveria existir.
export function removerFuncionarioPermanente(matricula) {
  const indice = FUNCIONARIOS_MOCK.findIndex((f) => f.matricula === matricula);
  if (indice === -1) return { ok: false, erro: "Funcionário não encontrado." };
  FUNCIONARIOS_MOCK.splice(indice, 1);
  return { ok: true };
}
