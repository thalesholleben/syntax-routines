import { describe, expect, it } from "vitest";

import { normalizeEffort } from "./agents";
import { classifyError, decideRetry, parseLimitReset } from "./retry-policy";

const now = new Date(2026, 8, 14, 10, 0, 0);

describe("classifyError", () => {
  it("limite de uso", () => {
    expect(classifyError("Claude AI usage limit reached")).toBe("limit");
    expect(classifyError("429 Too Many Requests")).toBe("limit");
  });

  it.each([
    "You've hit your 5-hour limit",
    "You've hit your session limit · resets 7:20pm (America/Sao_Paulo)",
    "You've hit your weekly limit · resets Sep 17 at 3pm",
    "You've hit your Opus limit",
    "You've hit your org's monthly usage limit",
    "You've hit your limit",
    "You've reached your Fable limit for this week."
  ])("mensagem real do Claude: %s", (message) => {
    expect(classifyError(`CLAUDE encerrou com código 1.\n${message}`)).toBe("limit");
  });

  it("fatal", () => {
    expect(classifyError("Error: not authenticated")).toBe("fatal");
    expect(classifyError("'claud' is not recognized as an internal or external command")).toBe("fatal");
    expect(classifyError("'claud' não é reconhecido como um comando interno ou externo")).toBe("fatal");
  });

  it("transitorio", () => {
    expect(classifyError("CLAUDE encerrou com codigo 1.\nsocket hang up")).toBe("transient");
    expect(classifyError("The file is over the size limit")).toBe("transient");
  });
});

describe("parseLimitReset", () => {
  it("horario no futuro fica no mesmo dia", () => {
    expect(parseLimitReset("usage limit reached, resets at 3pm", now)).toEqual(new Date(2026, 8, 14, 15, 0, 0));
  });

  it("horario que ja passou vai para o dia seguinte", () => {
    expect(parseLimitReset("limit reached, resets at 9am", now)).toEqual(new Date(2026, 8, 15, 9, 0, 0));
  });

  it("mensagem real do Codex com try again at", () => {
    const message =
      "You've hit your usage limit. Upgrade to Pro (https://chatgpt.com/explore/pro), visit https://chatgpt.com/codex/settings/usage to purchase more credits or try again at 7:45 AM.";
    const earlyMorning = new Date(2026, 8, 14, 4, 22, 0);
    expect(classifyError(message)).toBe("limit");
    expect(parseLimitReset(message, earlyMorning)).toEqual(new Date(2026, 8, 14, 7, 45, 0));
    expect(decideRetry({ text: message, attemptCount: 1, maxAttempts: 3, now: earlyMorning }).nextRetryAt).toEqual(
      new Date(2026, 8, 14, 7, 50, 0)
    );
  });

  it("limite de 5 horas do Claude, com o fuso depois do horario", () => {
    expect(parseLimitReset("You've hit your 5-hour limit · resets 7:20pm (America/Sao_Paulo)", now)).toEqual(new Date(2026, 8, 14, 19, 20, 0));
  });

  it.each([
    ["You've hit your weekly limit · resets Sep 17 at 3pm", new Date(2026, 8, 17, 15, 0, 0)],
    ["You've hit your weekly limit · resets Sep 17, 3:30pm (America/Sao_Paulo)", new Date(2026, 8, 17, 15, 30, 0)],
    ["You’ve hit your usage limit. Visit https://chatgpt.com/codex/settings/usage or try again at Nov 27th, 2026 4:30 PM.", new Date(2026, 10, 27, 16, 30, 0)],
    ["You’ve hit your usage limit, try again at Oct 1st, 2026 12:32 AM.", new Date(2026, 9, 1, 0, 32, 0)]
  ])("data por extenso: %s", (message, expected) => {
    expect(parseLimitReset(message, now)).toEqual(expected);
  });

  it("data sem ano vira o ano seguinte so na virada do ano", () => {
    const newYearsEve = new Date(2026, 11, 30, 10, 0, 0);
    expect(parseLimitReset("weekly limit · resets Jan 2 at 3pm", newYearsEve)).toEqual(new Date(2027, 0, 2, 15, 0, 0));
    // Mensagem lida logo depois do reset: continua sendo hoje, nao daqui a um ano.
    const justAfter = new Date(2026, 8, 17, 15, 2, 0);
    expect(parseLimitReset("weekly limit · resets Sep 17 at 3pm", justAfter)).toEqual(new Date(2026, 8, 17, 15, 0, 0));
  });

  it("data sem horario nao inventa hora", () => {
    expect(parseLimitReset("weekly limit · resets Sep 17, 2026", now)).toBeNull();
    expect(parseLimitReset("weekly limit · resets Sep 17", now)).toBeNull();
  });

  it("relativo", () => {
    expect(parseLimitReset("try again in 2 hours", now)).toEqual(new Date(now.getTime() + 2 * 3_600_000));
  });

  it("ISO", () => {
    expect(parseLimitReset("resets at 2026-09-14T18:30:00Z", now)).toEqual(new Date("2026-09-14T18:30:00Z"));
  });

  it("epoch em segundos", () => {
    const future = Math.floor(now.getTime() / 1000) + 3600;
    expect(parseLimitReset(`reset ${future}`, now)).toEqual(new Date(future * 1000));
  });

  it("sem horario", () => {
    expect(parseLimitReset("usage limit reached", now)).toBeNull();
  });
});

describe("decideRetry", () => {
  it("limite reagenda para o reset + 5 min", () => {
    expect(decideRetry({ text: "usage limit reached, resets at 3pm", attemptCount: 1, maxAttempts: 3, now })).toMatchObject({
      status: "ERROR",
      reason: "limit",
      nextRetryAt: new Date(2026, 8, 14, 15, 5, 0),
      rawResetAt: new Date(2026, 8, 14, 15, 0, 0)
    });
  });

  it("limite sem horario espera 1 h", () => {
    expect(decideRetry({ text: "rate limit", attemptCount: 1, maxAttempts: 3, now }).nextRetryAt).toEqual(
      new Date(now.getTime() + 3_600_000)
    );
  });

  it("transitorio faz backoff dobrando", () => {
    expect(decideRetry({ text: "boom", attemptCount: 1, maxAttempts: 3, now }).nextRetryAt).toEqual(new Date(now.getTime() + 30_000));
    expect(decideRetry({ text: "boom", attemptCount: 2, maxAttempts: 3, now }).nextRetryAt).toEqual(new Date(now.getTime() + 60_000));
  });

  it("esgota na terceira tentativa", () => {
    expect(decideRetry({ text: "usage limit reached", attemptCount: 3, maxAttempts: 3, now }).status).toBe("FAILED");
  });

  it("fatal falha na primeira", () => {
    expect(decideRetry({ text: "spawn claude ENOENT", attemptCount: 1, maxAttempts: 3, now })).toMatchObject({
      status: "FAILED",
      reason: "fatal"
    });
  });
});

describe("normalizeEffort", () => {
  it("mantem effort valido, aproxima o minimal aposentado e troca o resto por medium", () => {
    expect(normalizeEffort("CODEX", "high")).toBe("high");
    expect(normalizeEffort("CODEX", "max")).toBe("max");
    expect(normalizeEffort("CODEX", "minimal")).toBe("low");
    expect(normalizeEffort("CODEX", "none")).toBe("medium");
  });
});
