#!/usr/bin/env node
// Usage: node scripts/dump.ts <file.mdb> [table] [--format json|csv] [--out dir]
import { mkdirSync, writeFileSync } from "node:fs";
import { basename, extname, join } from "node:path";
import { parseArgs } from "node:util";
import type { Value } from "mdb-reader";
import { openDb, listTables, getRows } from "../lib/db.ts";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { format: { type: "string", default: "json" }, out: { type: "string", default: "out" } },
});
const [file, table] = positionals;
const format = values.format;
if (!file || (format !== "json" && format !== "csv")) {
  console.error("Usage: node scripts/dump.ts <file.mdb> [table] [--format json|csv] [--out dir]");
  process.exit(1);
}

const db = openDb(file);
const outDir = join(values.out, basename(file, extname(file)));
mkdirSync(outDir, { recursive: true });

type Plain = string | number | boolean | null | unknown[];
const ser = (v: Value | undefined): Plain => {
  if (v === null || v === undefined) return null;
  if (v instanceof Date) return v.toISOString();
  if (Buffer.isBuffer(v)) return `base64:${v.toString("base64")}`;
  if (typeof v === "bigint") return v.toString();
  return v;
};
const csvCell = (v: Value | undefined): string => {
  const p = ser(v);
  if (p === null) return "";
  const s = typeof p === "object" ? JSON.stringify(p) : String(p);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

const tables = table ? [table] : listTables(db);
for (const t of tables) {
  const rows = getRows(db, t);
  const path = join(outDir, `${t.replace(/[^\w.-]+/g, "_")}.${format}`);
  if (format === "json") {
    const clean = rows.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, ser(v)])));
    writeFileSync(path, JSON.stringify(clean, null, 2));
  } else {
    const cols = db.getTable(t).getColumnNames();
    const lines = [cols.join(","), ...rows.map((r) => cols.map((c) => csvCell(r[c])).join(","))];
    writeFileSync(path, lines.join("\n") + "\n");
  }
  console.log(`${t}: ${rows.length} rows -> ${path}`);
}
