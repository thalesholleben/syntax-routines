// Politica de retry para jobs dos agentes secundarios (Claude/Codex).
// - Limite de uso (rate limit com horario de reset): reagenda para reset + 5 min.
// - Erro transitorio: backoff exponencial.
// - Apos maxAttempts: FAILED (terminal).

const RETRY_BUFFER_MS = 5 * 60 * 1000; // 5 minutos apos o reset informado
const BASE_BACKOFF_MS = 30 * 1000;
const MAX_BACKOFF_MS = 30 * 60 * 1000;
const DEFAULT_LIMIT_BACKOFF_MS = 60 * 60 * 1000; // 1h se detectou limite mas sem horario

export type ErrorClass = "limit" | "transient" | "fatal";

const LIMIT_MARKERS = [
  /usage limit/i,
  /rate.?limit/i,
  /\blimit reached\b/i,
  // Claude Code: "You've hit your 5-hour limit", "... session limit", "... Opus limit", "You've reached your Fable limit".
  /\b(?:hit|reached) your (?:[^\s.]+ ){0,4}limit\b/i,
  /too many requests/i,
  /\b429\b/,
  /quota/i,
  /resets? (?:at|in)/i,
  /try again (?:later|in)/i,
  /overloaded/i
];

const FATAL_MARKERS = [
  /not authenticated/i,
  /authentication (?:failed|error)/i,
  /invalid api key/i,
  /permission denied/i,
  /command not found/i,
  /no such file or directory/i,
  /ENOENT/i,
  // Windows com shell: binario inexistente nao gera ENOENT; o cmd imprime isto e sai com codigo 1.
  /is not recognized as an internal or external command/i,
  /n[aã]o [eé] reconhecido como um comando interno/i
];

export function classifyError(text: string): ErrorClass {
  const sample = text.slice(0, 8000);
  if (LIMIT_MARKERS.some((re) => re.test(sample))) return "limit";
  if (FATAL_MARKERS.some((re) => re.test(sample))) return "fatal";
  return "transient";
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const HALF_YEAR_MS = 182 * 24 * 60 * 60 * 1000;

function to24Hour(hour: number, meridiem: string | undefined): number {
  if (meridiem?.toLowerCase() === "pm" && hour < 12) return hour + 12;
  if (meridiem?.toLowerCase() === "am" && hour === 12) return 0;
  return hour;
}

/**
 * Tenta extrair o horario de reset do limite a partir do stdout/stderr.
 * Suporta "resets at 3pm", "resets at 15:00", "resets Dec 12 at 3pm", "try again in 2 hours", epoch e ISO.
 */
export function parseLimitReset(text: string, now = new Date()): Date | null {
  const sample = text.slice(0, 8000);

  // ISO 8601
  const iso = /resets?\s+(?:at\s+)?(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?(?:Z|[+-]\d{2}:?\d{2})?)/i.exec(sample);
  if (iso) {
    const date = new Date(iso[1]);
    if (!Number.isNaN(date.getTime())) return date;
  }

  // epoch seconds (10 digitos) ou ms (13 digitos)
  const epoch = /reset[^0-9]{0,20}(\d{10,13})/i.exec(sample);
  if (epoch) {
    const num = Number(epoch[1]);
    const date = new Date(epoch[1].length >= 13 ? num : num * 1000);
    if (!Number.isNaN(date.getTime()) && date.getTime() > now.getTime()) return date;
  }

  // "try again in 2 hours" / "in 45 minutes" / "in 30 seconds"
  const relative = /(?:try again|reset[s]?)\s+in\s+(\d+)\s*(second|minute|hour|day)s?/i.exec(sample);
  if (relative) {
    const amount = Number(relative[1]);
    const unitMs = { second: 1000, minute: 60_000, hour: 3_600_000, day: 86_400_000 }[relative[2].toLowerCase()] ?? 60_000;
    return new Date(now.getTime() + amount * unitMs);
  }

  // Limite semanal. Claude: "resets Dec 12 at 3pm" / "resets Dec 12, 3pm"; Codex: "try again at Nov 27th, 2026 4:30 PM"
  const dated =
    /(?:resets?|try again)\s+(?:at\s+|on\s+)?(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?(?:,|\s+at)?\s+(\d{1,2})(?!\d)(?::(\d{2}))?\s*(am|pm)?/i.exec(
      sample
    );
  if (dated) {
    const month = MONTHS.indexOf(dated[1].toLowerCase());
    const hour = to24Hour(Number(dated[4]), dated[6]);
    const target = new Date(dated[3] ? Number(dated[3]) : now.getFullYear(), month, Number(dated[2]), hour, Number(dated[5] ?? 0));
    // Sem ano no texto, "Jan 2" lido em dezembro e do ano que vem; um reset que acabou de passar continua neste ano.
    if (!dated[3] && now.getTime() - target.getTime() > HALF_YEAR_MS) target.setFullYear(target.getFullYear() + 1);
    return target;
  }

  // "resets at 3pm" / "resets at 3:30am" / "reset at 15:00" / Codex: "try again at 7:45 AM"
  const clock = /(?:reset[s]?|try again)\s+(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i.exec(sample);
  if (clock) {
    const hour = to24Hour(Number(clock[1]), clock[3]);
    const minutes = clock[2] ? Number(clock[2]) : 0;
    if (hour >= 0 && hour <= 23 && minutes >= 0 && minutes <= 59) {
      const target = new Date(now);
      target.setHours(hour, minutes, 0, 0);
      if (target.getTime() <= now.getTime()) target.setDate(target.getDate() + 1);
      return target;
    }
  }

  return null;
}

export interface RetryDecision {
  status: "ERROR" | "FAILED";
  nextRetryAt: Date | null;
  reason: ErrorClass;
  /** Horário bruto de reset informado pelo CLI (sem o buffer de 5 min). Só presente em erros de limite. */
  rawResetAt?: Date | null;
}

/** Decide o proximo passo de retry para um job que falhou. */
export function decideRetry(input: {
  text: string;
  attemptCount: number;
  maxAttempts: number;
  now?: Date;
}): RetryDecision {
  const now = input.now ?? new Date();
  const klass = classifyError(input.text);

  if (klass === "fatal") {
    return { status: "FAILED", nextRetryAt: null, reason: klass };
  }
  if (input.attemptCount >= input.maxAttempts) {
    return { status: "FAILED", nextRetryAt: null, reason: klass };
  }

  if (klass === "limit") {
    const reset = parseLimitReset(input.text, now);
    const nextRetryAt = reset
      ? new Date(reset.getTime() + RETRY_BUFFER_MS)
      : new Date(now.getTime() + DEFAULT_LIMIT_BACKOFF_MS);
    return { status: "ERROR", nextRetryAt, reason: klass, rawResetAt: reset };
  }

  // transitorio: backoff exponencial com teto
  const backoff = Math.min(MAX_BACKOFF_MS, BASE_BACKOFF_MS * 2 ** Math.max(0, input.attemptCount - 1));
  return { status: "ERROR", nextRetryAt: new Date(now.getTime() + backoff), reason: klass };
}
