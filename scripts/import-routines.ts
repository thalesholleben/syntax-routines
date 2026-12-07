// Importa rotinas de um JSON direto no banco, sem sessao HTTP (a senha do painel e so do dono do PC).
// Usa a MESMA validacao e a MESMA escrita das rotas: nao existe um segundo caminho para dado invalido entrar.
//   npm run import -- docs/exemplos/rotinas-exemplo.json          # banco padrao (data/app.db)
//   npm run import -- minhas-rotinas.json --data C:\outra\pasta    # outro DATA_DIR
//   npm run import -- rotinas.json --keep-ids --next-id 1000        # mudar de maquina sem trocar os numeros
// Formato: { "routines": [ <payload igual ao POST /api/routines> ] }. `directory` pode ser absoluto ou relativo a
// pasta mae configurada em Ajustes. Rotina com nome ja existente (sem diferenciar caixa) e pulada.
// `--keep-ids`: cada item traz `id` (inteiro positivo) e a rotina nasce com ele; id repetido no arquivo ou ja usado
// por outra rotina impede o arquivo inteiro. `--next-id N`: a proxima rotina criada depois (painel, CLI) recebe
// pelo menos N, para nao reaproveitar um numero que ainda vale na outra maquina.
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { z } from "zod";

import { openDb, transaction } from "../server/src/db";
import { createRoutine, type RoutineInput } from "../server/src/routines";
import { readSettings } from "../server/src/settings";
import { prepareRoutine } from "./routine-input";

const projectDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const USAGE = "uso: npm run import -- <rotinas.json> [--data <pasta>] [--keep-ids] [--next-id <n>]";

function parseArgs(argv: string[]): { file: string; dataDir: string; keepIds: boolean; nextId: number | null } {
  let file = "";
  let dataDir = path.join(projectDir, "data");
  let keepIds = false;
  let nextId: number | null = null;
  for (let index = 0; index < argv.length; index++) {
    const arg = argv[index];
    if (arg === "--data") {
      dataDir = path.resolve(argv[++index] ?? "");
    } else if (arg === "--keep-ids") {
      keepIds = true;
    } else if (arg === "--next-id") {
      const value = Number(argv[++index]);
      if (!Number.isSafeInteger(value) || value < 1) {
        console.error(`--next-id precisa de um inteiro positivo. ${USAGE}`);
        process.exit(2);
      }
      nextId = value;
    } else if (!file) {
      file = path.resolve(arg);
    }
  }
  if (!file) {
    console.error(USAGE);
    process.exit(2);
  }
  return { file, dataDir, keepIds, nextId };
}

const fileSchema = z.object({ routines: z.array(z.unknown()).min(1, "o arquivo precisa de pelo menos uma rotina") });

const { file, dataDir, keepIds, nextId } = parseArgs(process.argv.slice(2));
const raw: unknown = JSON.parse(readFileSync(file, "utf8"));
const parsedFile = fileSchema.safeParse(raw);
if (!parsedFile.success) {
  console.error(`arquivo inválido: ${z.prettifyError(parsedFile.error)}`);
  process.exit(1);
}

const db = openDb(path.join(dataDir, "app.db"));
try {
  const { rootDirectory } = readSettings(db);
  if (!rootDirectory) {
    console.error("defina a pasta mãe em Ajustes antes de importar (a validação de diretório depende dela).");
    process.exit(1);
  }
  const rows = db.prepare("SELECT id, name FROM routines").all() as { id: number; name: string }[];
  const existing = new Set(rows.map((row) => row.name.trim().toLowerCase()));
  const usedIds = new Set(rows.map((row) => Number(row.id)));

  // Valida tudo antes de gravar qualquer coisa: ou entra o arquivo inteiro, ou nada.
  const toCreate: { input: RoutineInput; id: number | null }[] = [];
  const problems: string[] = [];
  const skipped: string[] = [];
  parsedFile.data.routines.forEach((item, index) => {
    const label = `rotina #${index + 1}`;
    const record = typeof item === "object" && item !== null ? (item as Record<string, unknown>) : {};
    const prepared = prepareRoutine(rootDirectory, record);
    if (!prepared.ok) {
      problems.push(`${label} (${String(record.name ?? "sem nome")}): ${prepared.problem}`);
      return;
    }
    const { input } = prepared;
    if (existing.has(input.name.trim().toLowerCase())) {
      skipped.push(input.name);
      return;
    }
    let id: number | null = null;
    if (keepIds) {
      id = Number(record.id);
      if (!Number.isSafeInteger(id) || id < 1) {
        problems.push(`${label} (${input.name}): --keep-ids pede um "id" inteiro positivo em cada rotina`);
        return;
      }
      if (usedIds.has(id)) {
        problems.push(`${label} (${input.name}): o id ${id} já existe neste banco ou repete no arquivo`);
        return;
      }
      usedIds.add(id);
    }
    existing.add(input.name.trim().toLowerCase());
    toCreate.push({ input, id });
  });

  if (problems.length > 0) {
    console.error("nada foi importado; corrija o arquivo:");
    for (const problem of problems) console.error(`  - ${problem}`);
    process.exit(1);
  }

  const now = Date.now();
  transaction(db, () => {
    for (const { input, id: wantedId } of toCreate) {
      const id = createRoutine(db, input, now, wantedId);
      console.log(`criada #${id}: ${input.name} [${input.agentKind}]`);
    }
    if (nextId !== null) {
      // A sequencia do AUTOINCREMENT so sobe: nunca devolve um numero que ja foi usado neste banco.
      const current = db.prepare("SELECT seq FROM sqlite_sequence WHERE name = 'routines'").get() as { seq: number } | undefined;
      const wanted = Math.max(Number(current?.seq ?? 0), nextId - 1);
      if (current) db.prepare("UPDATE sqlite_sequence SET seq = :seq WHERE name = 'routines'").run({ seq: wanted });
      else db.prepare("INSERT INTO sqlite_sequence (name, seq) VALUES ('routines', :seq)").run({ seq: wanted });
      console.log(`próxima rotina nova: #${wanted + 1}`);
    }
  });
  for (const name of skipped) console.log(`pulada (já existe): ${name}`);
  console.log(`${toCreate.length} criada(s), ${skipped.length} pulada(s), banco ${path.join(dataDir, "app.db")}`);
} finally {
  db.close();
}
