import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { openDb } from "../server/src/db";
import { writeSettings } from "../server/src/settings";

const projectDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const tsxCli = path.join(projectDir, "node_modules", "tsx", "dist", "cli.mjs");
const script = path.join(projectDir, "scripts", "import-routines.ts");

let tmp = "";
let root = "";
let dataDir = "";

beforeEach(() => {
  tmp = realpathSync.native(mkdtempSync(path.join(os.tmpdir(), "sr-import-")));
  root = path.join(tmp, "pasta-mae");
  dataDir = path.join(tmp, "data");
  mkdirSync(path.join(root, "ferramentas", "instagram"), { recursive: true });
  mkdirSync(path.join(root, "clientes", "loja"), { recursive: true });
  const db = openDb(path.join(dataDir, "app.db"));
  writeSettings(db, { rootDirectory: root });
  db.close();
});

afterEach(() => {
  rmSync(tmp, { recursive: true, force: true });
});

function runImport(file: string, extra: string[] = []) {
  const result = spawnSync(process.execPath, ["--disable-warning=ExperimentalWarning", tsxCli, script, file, "--data", dataDir, ...extra], {
    cwd: projectDir,
    encoding: "utf8",
    timeout: 60_000
  });
  return { code: result.status, out: `${result.stdout}\n${result.stderr}` };
}

function writeJson(name: string, routines: unknown[]): string {
  const file = path.join(tmp, name);
  writeFileSync(file, JSON.stringify({ routines }, null, 2));
  return file;
}

function readNames(): string[] {
  const db = openDb(path.join(dataDir, "app.db"));
  const rows = db.prepare("SELECT name, agent_kind AS kind, directory, command, interval_minutes AS interval FROM routines ORDER BY id").all() as {
    name: string;
  }[];
  db.close();
  return rows.map((row) => JSON.stringify(row));
}

function readState(): { routines: string[]; seq: number | null } {
  const db = openDb(path.join(dataDir, "app.db"));
  const rows = db.prepare("SELECT id, name, enabled FROM routines ORDER BY id").all() as { id: number; name: string; enabled: number }[];
  const seq = db.prepare("SELECT seq FROM sqlite_sequence WHERE name = 'routines'").get() as { seq: number } | undefined;
  db.close();
  return { routines: rows.map((row) => `${row.id}:${row.name}:${row.enabled}`), seq: seq ? Number(seq.seq) : null };
}

const script15 = {
  name: "Fila do Instagram",
  agentKind: "SCRIPT",
  directory: "ferramentas/instagram",
  model: null,
  effort: "",
  timeoutMinutes: 20,
  isFallbackEnabled: false,
  days: [0, 1, 2, 3, 4, 5, 6],
  time: "00:00",
  intervalMinutes: 15,
  prompt: "",
  command: "powershell -NoProfile -File publicar.ps1",
  missedPolicy: "SKIP",
  isEnabled: true
};

const agentWeekly = {
  name: "Resumo do Google Ads",
  agentKind: "CLAUDE",
  directory: path.join(root, "clientes", "loja"),
  model: "claude-opus-5",
  effort: "high",
  timeoutMinutes: 60,
  isFallbackEnabled: true,
  days: [1],
  time: "09:00",
  intervalMinutes: null,
  prompt: "faz o resumo",
  command: "",
  missedPolicy: "RUN_ON_BOOT",
  isEnabled: true
};

// Cada comando sobe um tsx (~1,5 s); com a maquina ocupada o teste passa dos 5 s padrao do vitest.
describe("import-routines", { timeout: 30_000 }, () => {
  it("importa com a validacao das rotas, resolve diretorio relativo a pasta mae e pula repetidas na segunda vez", () => {
    const file = writeJson("ok.json", [script15, agentWeekly]);
    const first = runImport(file);
    expect(first.code, first.out).toBe(0);
    expect(first.out).toContain("criada #1: Fila do Instagram [SCRIPT]");
    expect(first.out).toContain("criada #2: Resumo do Google Ads [CLAUDE]");
    expect(readNames()).toEqual([
      JSON.stringify({ name: "Fila do Instagram", kind: "SCRIPT", directory: path.join(root, "ferramentas", "instagram"), command: "powershell -NoProfile -File publicar.ps1", interval: 15 }),
      JSON.stringify({ name: "Resumo do Google Ads", kind: "CLAUDE", directory: path.join(root, "clientes", "loja"), command: null, interval: null })
    ]);

    const second = runImport(file);
    expect(second.code, second.out).toBe(0);
    expect(second.out).toContain("pulada (já existe): Fila do Instagram");
    expect(second.out).toContain("0 criada(s), 2 pulada(s)");
    expect(readNames()).toHaveLength(2);
  });

  it("um item invalido ou fora da pasta mae impede o arquivo inteiro", () => {
    const invalid = writeJson("invalido.json", [script15, { ...agentWeekly, name: "Sem prompt", prompt: "   " }]);
    const result = runImport(invalid);
    expect(result.code).toBe(1);
    expect(result.out).toContain("nada foi importado");
    expect(result.out).toContain("Sem prompt");
    expect(readNames()).toHaveLength(0);

    const outside = writeJson("fora.json", [{ ...script15, directory: tmp }]);
    const outsideResult = runImport(outside);
    expect(outsideResult.code).toBe(1);
    expect(outsideResult.out).toContain("fora da pasta mãe");
    expect(readNames()).toHaveLength(0);
  });
  it("--keep-ids mantem o numero de cada rotina, nasce desligada e --next-id empurra a proxima criada", () => {
    const file = writeJson("ids.json", [{ ...script15, id: 120 }, { ...agentWeekly, id: 7 }]);
    const result = runImport(file, ["--keep-ids", "--next-id", "1000"]);
    expect(result.code, result.out).toBe(0);
    expect(result.out).toContain("criada #120: Fila do Instagram [SCRIPT] (desligada)");
    expect(result.out).toContain("criada #7: Resumo do Google Ads [CLAUDE] (desligada)");
    expect(result.out).toContain("próxima rotina nova: #1000");
    expect(readState()).toEqual({ routines: ["7:Resumo do Google Ads:0", "120:Fila do Instagram:0"], seq: 999 });

    const again = runImport(file, ["--keep-ids"]);
    expect(again.code, again.out).toBe(0);
    expect(again.out).toContain("0 criada(s), 2 pulada(s)");

    const later = runImport(writeJson("nova.json", [{ ...script15, name: "Depois do corte" }]));
    expect(later.code, later.out).toBe(0);
    expect(later.out).toContain("criada #1000: Depois do corte [SCRIPT]");
    expect(readState().routines).toContain("1000:Depois do corte:1");
  });

  it("--keep-ids recusa o arquivo inteiro antes de qualquer descarte por nome", () => {
    expect(runImport(writeJson("base.json", [{ ...script15, id: 7 }]), ["--keep-ids", "--next-id", "50"]).code).toBe(0);
    const before = readState();
    const valid = { ...agentWeekly, name: "Valida antes", id: 20 };
    const cases: [string, unknown[], string][] = [
      ["nome igual sem id", [valid, { ...script15 }], '--keep-ids pede um "id"'],
      ["nome igual com id diferente", [valid, { ...script15, id: 8 }], "já existe com o id 7, não 8"],
      ["id repetido no arquivo", [valid, { ...agentWeekly, name: "Outra", id: 20 }], "o id 20 repete no arquivo"],
      ["id ocupado por outra rotina", [valid, { ...agentWeekly, name: "Outra", id: 7 }], "o id 7 já é de outra rotina"],
      ["id booleano", [valid, { ...agentWeekly, name: "Outra", id: true }], '--keep-ids pede um "id"'],
      ["id em lista", [valid, { ...agentWeekly, name: "Outra", id: [120] }], '--keep-ids pede um "id"'],
      ["id texto", [valid, { ...agentWeekly, name: "Outra", id: "21" }], '--keep-ids pede um "id"'],
      ["id zero", [valid, { ...agentWeekly, name: "Outra", id: 0 }], '--keep-ids pede um "id"']
    ];
    for (const [name, routines, message] of cases) {
      const result = runImport(writeJson(`caso-${cases.findIndex((item) => item[0] === name)}.json`, routines), ["--keep-ids", "--next-id", "900"]);
      expect(result.code, `${name}: ${result.out}`).toBe(1);
      expect(result.out, name).toContain("nada foi importado");
      expect(result.out, name).toContain(message);
      expect(readState(), name).toEqual(before);
    }
  });
});
