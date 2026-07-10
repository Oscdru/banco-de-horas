// Helpers de horário no formato "HH:MM" (24h), compartilhados entre o cálculo
// de carga horária (CadastroFuncionario), o desconto de falta e o saldo do
// relógio de ponto (jornada.js).

export function minutosDoDia(horario) {
  const [h, m] = horario.split(":").map(Number);
  return h * 60 + m;
}

// Distância absoluta em minutos entre dois horários do mesmo dia.
export function diffMinutos(a, b) {
  return Math.abs(minutosDoDia(a) - minutosDoDia(b));
}

// Duração (minutos) de um intervalo início→fim no mesmo dia. Intervalo
// invertido ou vazio conta como zero — usado só para somar carga horária.
export function duracaoMinutos(inicio, fim) {
  if (!inicio || !fim) return 0;
  const diff = minutosDoDia(fim) - minutosDoDia(inicio);
  return diff > 0 ? diff : 0;
}

// Formata uma quantidade de minutos como "HH:MM". Aceita totais acima de 24h
// (ex.: saldo acumulado de banco de horas): 1830 -> "30:30".
export function formatarDuracao(minutos) {
  const total = Math.max(0, Math.round(minutos));
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}
