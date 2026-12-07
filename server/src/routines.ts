import type { AgentKind, ExecutorKind } from "./agents";
import { transaction, type Db } from "./db";
import { checkDirectory } from "./directories";
import { DEFAULT_LANGUAGE, LocalizedError, messages, type Language } from "./i18n";
import { nextOccurrence, type MissedPolicy } from "./schedule";

export class NotFoundError extends LocalizedError {}
export class ConflictError extends LocalizedError {}

export type RunStatus = "QUEUED" | "RUNNING" | "SUCCEEDED" | "FAILED" | "SKIPPED" | "CANCELED";
export type TriggerType = "SCHEDULE" | "MANUAL";

export interface RoutineInput {
  name: string;
  agentKind: ExecutorKind;
  directory: string;
  model: string | null;
  effort: string;
  timeoutMinutes: number;
  isFallbackEnabled: boolean;
  days: number[];
  time: string;
  /** "A cada N minutos" nos dias marcados; nulo = hora fixa em `time`. */
  intervalMinutes: number | null;
  /** Janela do intervalo (HH:MM); inicio igual ao fim = o dia inteiro. */
  windowStart: string;
  windowEnd: string;
  prompt: string;
  /** Linha de comando da rotina de script; nulo nos agentes. */
  command: string | null;
  missedPolicy: MissedPolicy;
  isEnabled: boolean;
  /** Manda o e-mail de falha desta rotina (com o destinatario de Ajustes preenchido). */
  notifyOnFailure: boolean;
}

/** Linha de `routines` com alias camelCase; booleanos ainda em 0/1. */
export interface RoutineRow {
  id: number;
  name: string;
  agentKind: ExecutorKind;
  directory: string;
  model: string | null;
  effort: string;
  timeoutMinutes: number;
  isFallbackEnabled: number;
  daysJson: string;
  time: string;
  intervalMinutes: number | null;
  windowStart: string;
  windowEnd: string;
  prompt: string;
  command: string | null;
  missedPolicy: MissedPolicy;
  isEnabled: number;
  notifyOnFailure: number;
  createdAt: number;
  updatedAt: number;
}

export interface RunRow {
  id: number;
  routineId: number;
  triggerType: TriggerType;
  scheduledFor: number;
  runAt: number | null;
  status: RunStatus;
  forceAgent: AgentKind | null;
  agentKind: ExecutorKind | null;
  attempt: number;
  startedAt: number | null;
  finishedAt: number | null;
  exitCode: number | null;
  result: string | null;
  error: string | null;
  note: string | null;
  notifiedAt: number | null;
  notifyAttempts: number;
  /** Aviso de falha com entrega incerta (saiu inteiro, sem confirmacao): nao e reenviado. */
  notifyUncertainAt: number | null;
  /** Reserva do aviso em envio; sobra so se o processo morreu no meio, e ai vira incerta. */
  notifySendingAt: number | null;
  createdAt: number;
}

export interface RoutineView extends Omit<RoutineRow, "isFallbackEnabled" | "isEnabled" | "notifyOnFailure" | "daysJson"> {
  isFallbackEnabled: boolean;
  isEnabled: boolean;
  notifyOnFailure: boolean;
  days: number[];
  nextRunAt: number | null;
  lastRun: RunRow | null;
  activeRun: RunRow | null;
  directoryWarning: string | null;
}

export const ROUTINE_COLUMNS = `id, name, agent_kind AS "agentKind", directory, model, effort,
  timeout_minutes AS "timeoutMinutes", fallback_enabled AS "isFallbackEnabled", days_json AS "daysJson", time,
  interval_minutes AS "intervalMinutes", window_start AS "windowStart", window_end AS "windowEnd", prompt, command, missed_policy AS "missedPolicy", enabled AS "isEnabled",
  notify_on_failure AS "notifyOnFailure", created_at AS "createdAt", updated_at AS "updatedAt"`;

export const RUN_COLUMNS = `id, routine_id AS "routineId", trigger_type AS "triggerType", scheduled_for AS "scheduledFor",
  run_at AS "runAt", status, force_agent AS "forceAgent", agent_kind AS "agentKind", attempt, started_at AS "startedAt",
  finished_at AS "finishedAt", exit_code AS "exitCode", result, error, note, notified_at AS "notifiedAt",
  notify_attempts AS "notifyAttempts", notify_uncertain_at AS "notifyUncertainAt",
  notify_sending_at AS "notifySendingAt", created_at AS "createdAt"`;

function toParams(input: RoutineInput, nowMs: number) {
  return {
    name: input.name,
    agentKind: input.agentKind,
    directory: input.directory,
    model: input.model,
    effort: input.effort,
    timeoutMinutes: input.timeoutMinutes,
    fallbackEnabled: input.isFallbackEnabled ? 1 : 0,
    daysJson: JSON.stringify([...new Set(input.days)].sort((a, b) => a - b)),
    time: input.time,
    intervalMinutes: input.intervalMinutes,
    windowStart: input.windowStart,
    windowEnd: input.windowEnd,
    prompt: input.prompt,
    command: input.command,
    missedPolicy: input.missedPolicy,
    enabled: input.isEnabled ? 1 : 0,
    notifyOnFailure: input.notifyOnFailure ? 1 : 0,
    now: nowMs
  };
}

/**
 * `id` explicito so vem do import com `--keep-ids` (mudar de maquina sem trocar o numero da rotina); sem ele o
 * SQLite da o proximo da sequencia, como sempre.
 */
export function createRoutine(db: Db, input: RoutineInput, nowMs: number, id: number | null = null): number {
  const result = db
    .prepare(
      `INSERT INTO routines (id, name, agent_kind, directory, model, effort, timeout_minutes, fallback_enabled, days_json, time,
        interval_minutes, window_start, window_end, prompt, command, missed_policy, enabled, notify_on_failure, created_at, updated_at)
      VALUES (:id, :name, :agentKind, :directory, :model, :effort, :timeoutMinutes, :fallbackEnabled, :daysJson, :time,
        :intervalMinutes, :windowStart, :windowEnd, :prompt, :command, :missedPolicy, :enabled, :notifyOnFailure, :now, :now)`
    )
    .run({ ...toParams(input, nowMs), id });
  return Number(result.lastInsertRowid);
}

export function updateRoutine(db: Db, id: number, input: RoutineInput, nowMs: number): void {
  const result = db
    .prepare(
      `UPDATE routines SET name = :name, agent_kind = :agentKind, directory = :directory, model = :model, effort = :effort,
        timeout_minutes = :timeoutMinutes, fallback_enabled = :fallbackEnabled, days_json = :daysJson, time = :time,
        interval_minutes = :intervalMinutes, window_start = :windowStart, window_end = :windowEnd, prompt = :prompt, command = :command, missed_policy = :missedPolicy,
        enabled = :enabled, notify_on_failure = :notifyOnFailure, updated_at = :now
      WHERE id = :id`
    )
    .run({ ...toParams(input, nowMs), id });
  if (Number(result.changes) === 0) throw new NotFoundError("routineNotFound");
}

/**
 * Liga e desliga a rotina mexendo so em `enabled`. E o caminho do interruptor do cartao e do `enable`/`disable`
 * do CLI: pausar nao revalida o resto do cadastro, senao uma rotina cuja pasta saiu do ar nao poderia ser pausada.
 * `updated_at` sobe junto, como em qualquer alteracao, para o agendador nao disparar horario que ja passou.
 */
export function setRoutineEnabled(db: Db, id: number, isEnabled: boolean, nowMs: number): void {
  const result = db
    .prepare("UPDATE routines SET enabled = :enabled, updated_at = :now WHERE id = :id")
    .run({ enabled: isEnabled ? 1 : 0, now: nowMs, id });
  if (Number(result.changes) === 0) throw new NotFoundError("routineNotFound");
}

export function getRoutine(db: Db, id: number): RoutineRow | undefined {
  return db.prepare(`SELECT ${ROUTINE_COLUMNS} FROM routines WHERE id = :id`).get({ id }) as unknown as RoutineRow | undefined;
}

export function hasActiveRun(db: Db, routineId: number): boolean {
  const row = db
    .prepare("SELECT 1 AS found FROM runs WHERE routine_id = :routineId AND status IN ('QUEUED', 'RUNNING') LIMIT 1")
    .get({ routineId });
  return row !== undefined;
}

export function deleteRoutine(db: Db, id: number): void {
  transaction(db, () => {
    if (!getRoutine(db, id)) throw new NotFoundError("routineNotFound");
    if (hasActiveRun(db, id)) throw new ConflictError("deleteWithActiveRun");
    db.prepare("DELETE FROM routines WHERE id = :id").run({ id });
  });
}

export function toRoutineFields(row: RoutineRow): Omit<RoutineView, "nextRunAt" | "lastRun" | "activeRun" | "directoryWarning"> {
  const { daysJson, isFallbackEnabled, isEnabled, notifyOnFailure, ...rest } = row;
  return {
    ...rest,
    days: JSON.parse(daysJson) as number[],
    isFallbackEnabled: isFallbackEnabled === 1,
    isEnabled: isEnabled === 1,
    notifyOnFailure: notifyOnFailure === 1
  };
}

export function listRoutines(db: Db, nowMs: number, rootDirectory: string, language: Language = DEFAULT_LANGUAGE): RoutineView[] {
  const rows = db.prepare(`SELECT ${ROUTINE_COLUMNS} FROM routines ORDER BY name COLLATE NOCASE, id`).all() as unknown as RoutineRow[];
  const lastRun = db.prepare(
    `SELECT ${RUN_COLUMNS} FROM runs WHERE routine_id = :routineId AND status NOT IN ('QUEUED', 'RUNNING')
    ORDER BY COALESCE(finished_at, created_at) DESC, id DESC LIMIT 1`
  );
  const activeRun = db.prepare(
    `SELECT ${RUN_COLUMNS} FROM runs WHERE routine_id = :routineId AND status IN ('QUEUED', 'RUNNING') ORDER BY id LIMIT 1`
  );
  return rows.map((row) => {
    const fields = toRoutineFields(row);
    const directory = checkDirectory(rootDirectory, row.directory);
    return {
      ...fields,
      nextRunAt: fields.isEnabled ? nextOccurrence(fields, nowMs) : null,
      lastRun: (lastRun.get({ routineId: row.id }) as unknown as RunRow | undefined) ?? null,
      activeRun: (activeRun.get({ routineId: row.id }) as unknown as RunRow | undefined) ?? null,
      directoryWarning: directory.ok ? null : messages(language)[directory.reason]
    };
  });
}

/**
 * Poe uma execucao manual na fila. Mesmas invariantes do botao "Executar agora" do painel, num caminho so:
 * o agendador do app e o CLI chamam esta funcao. Quem despacha continua sendo o agendador.
 */
export function enqueueManualRun(db: Db, routineId: number, nowMs: number, language: Language = DEFAULT_LANGUAGE): number {
  return transaction(db, () => {
    if (!getRoutine(db, routineId)) throw new NotFoundError("routineNotFound");
    if (hasActiveRun(db, routineId)) throw new ConflictError("routineHasActiveRun");
    const result = db
      .prepare(
        `INSERT INTO runs (routine_id, trigger_type, scheduled_for, run_at, status, note, created_at)
        VALUES (:routineId, 'MANUAL', :now, :now, 'QUEUED', :note, :now)`
      )
      .run({ routineId, now: nowMs, note: messages(language).noteManual });
    return Number(result.lastInsertRowid);
  });
}

/** Historico da rotina, mais recente primeiro, paginado por id (`beforeId`). */
export function listRuns(db: Db, routineId: number, beforeId: number | null, limit: number): RunRow[] {
  return db
    .prepare(
      `SELECT ${RUN_COLUMNS} FROM runs WHERE routine_id = :routineId AND (:beforeId IS NULL OR id < :beforeId)
      ORDER BY id DESC LIMIT :limit`
    )
    .all({ routineId, beforeId, limit }) as unknown as RunRow[];
}

export function getRun(db: Db, id: number): RunRow | undefined {
  return db.prepare(`SELECT ${RUN_COLUMNS} FROM runs WHERE id = :id`).get({ id }) as unknown as RunRow | undefined;
}
