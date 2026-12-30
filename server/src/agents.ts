// Agentes, modelos e efforts aceitos, copiados de dispatch-settings.ts do Syntax Ops.
// Claude Code: `--effort <low|medium|high|xhigh|max>`. Codex: `-c model_reasoning_effort=<low|medium|high|xhigh|max>`.
// `minimal` saiu do Codex: os modelos gpt-6* respondem 400 (medido em 09/12/2026).

export const AGENT_KINDS = ["CLAUDE", "CODEX"] as const;
export type AgentKind = (typeof AGENT_KINDS)[number];

/** Quem executa a rotina: um dos agentes ou um script (comando direto, sem modelo). */
export const EXECUTOR_KINDS = ["CLAUDE", "CODEX", "SCRIPT"] as const;
export type ExecutorKind = (typeof EXECUTOR_KINDS)[number];

export function isAgentKind(kind: string): kind is AgentKind {
  return (AGENT_KINDS as readonly string[]).includes(kind);
}

export const EFFORTS_BY_KIND: Record<AgentKind, readonly string[]> = {
  CLAUDE: ["low", "medium", "high", "xhigh", "max"],
  CODEX: ["low", "medium", "high", "xhigh", "max"]
};

// Do mais novo para o mais antigo, como os CLIs listam. A geracao entra no rotulo desde que existem
// duas em uso (SOL 6 e SOL 5.6 sao modelos diferentes); o `value` e o que vai no `--model`, e nao muda.
export const MODELS_BY_KIND: Record<AgentKind, readonly { value: string; label: string }[]> = {
  CLAUDE: [
    { value: "claude-fable-5-2", label: "Fable 5.2" },
    { value: "claude-opus-5-6", label: "Opus 5.6" },
    { value: "claude-opus-5-5", label: "Opus 5.5" },
    { value: "claude-opus-5", label: "Opus 5" },
    { value: "claude-sonnet-5-6", label: "Sonnet 5.6" },
    { value: "claude-sonnet-5-5", label: "Sonnet 5.5" },
    { value: "claude-sonnet-5", label: "Sonnet 5" },
    { value: "claude-haiku-5-5", label: "Haiku 5.5" },
    { value: "claude-haiku-4-5-20251001", label: "Haiku 4.5" }
  ],
  // Os gpt-6.2 pedem Codex CLI novo: com conta ChatGPT, o 0.159 recusa e o 0.174 roda.
  CODEX: [
    { value: "gpt-6.2-astra", label: "ASTRA 6.2" },
    { value: "gpt-6.2-sol", label: "SOL 6.2" },
    { value: "gpt-6.1-sol", label: "SOL 6.1" },
    { value: "gpt-6.1-terra", label: "TERRA 6.1" },
    { value: "gpt-6-astra", label: "ASTRA 6" },
    { value: "gpt-6-sol", label: "SOL 6" },
    { value: "gpt-6-luna", label: "LUNA 6" },
    { value: "gpt-5.6-sol", label: "SOL 5.6" },
    { value: "gpt-5.6-luna", label: "LUNA 5.6" }
  ]
};

export const TIMEOUT_OPTIONS_MINUTES = [15, 30, 60, 90, 120, 180, 240] as const;
export const TIMEOUT_DEFAULT_MINUTES = 60;
export const TIMEOUT_CEILING_MINUTES = 240;
/** Mesmo teto do Syntax Ops (`maxAttempts @default(3)`). */
export const MAX_ATTEMPTS = 3;

/** Intervalos aceitos em "a cada N minutos". Todos dividem 1440, entao a grade recomeça limpa a cada meia-noite. */
export const INTERVAL_OPTIONS_MINUTES = [5, 10, 15, 20, 30, 60, 120, 180, 240, 360, 720] as const;
/** Comando de uma rotina de script: uma linha, como seria digitada no cmd. */
export const COMMAND_MAX_CHARS = 2000;

export function otherAgent(kind: AgentKind): AgentKind {
  return kind === "CLAUDE" ? "CODEX" : "CLAUDE";
}

/** Modelo e effort de quem assume no limite de uso; nulo = padrao do CLI e effort da rotina. */
export interface FallbackProfile {
  model: string | null;
  effort: string | null;
}

/**
 * Le `FALLBACK_CLAUDE_MODEL`, `FALLBACK_CLAUDE_EFFORT`, `FALLBACK_CODEX_MODEL` e `FALLBACK_CODEX_EFFORT` (ambiente do
 * servico ou `.env`). Effort que o agente nao aceita e ignorado; modelo recusado cai no padrao do CLI, no runner.
 */
export function readFallbackProfiles(env: NodeJS.ProcessEnv): Record<AgentKind, FallbackProfile> {
  const read = (kind: AgentKind): FallbackProfile => {
    const effort = env[`FALLBACK_${kind}_EFFORT`]?.trim() ?? "";
    return { model: env[`FALLBACK_${kind}_MODEL`]?.trim() || null, effort: EFFORTS_BY_KIND[kind].includes(effort) ? effort : null };
  };
  return { CLAUDE: read("CLAUDE"), CODEX: read("CODEX") };
}

/** Effort que nao existe no agente vira "medium"; `minimal`, aposentado no Codex, vira "low". */
export function normalizeEffort(kind: AgentKind, effort: string): string {
  if (EFFORTS_BY_KIND[kind].includes(effort)) return effort;
  return effort === "minimal" ? "low" : "medium";
}
