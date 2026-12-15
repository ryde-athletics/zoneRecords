#!/usr/bin/env node
// Usage: node scripts/dump.js <file.mdb> [table] [--format json|csv] [--out dir]
import { mkdirSync, writeFileSync } from "node:fs";
import { basename, extname, join } from "node:path";
import { openDb, listTables, getRows } from "../lib/db.js";

const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf(name);
  if (i < 0) return def;
  const v = args[i + 1];
  args.splice(i, 2);
  return v;
};
const format = opt("--format", "json");
const outRoot = opt("--out", "out");
const [file, table] = args;
if (!file || !["json", "csv"].includes(format)) {
  console.error("Usage: node scripts/dump.js <file.mdb> [table] [--format json|csv] [--out dir]");
  process.exit(1);
}

const db = openDb(file);
const outDir = join(outRoot, basename(file, extname(file)));
mkdirSync(outDir, { recursive: true });

const ser = (v) => {
  if (v === null || v === undefined) return null;
  if (v instanceof Date) return v.toISOString();
  if (Buffer.isBuffer(v)) return `base64:${v.toString("base64")}`;
  if (typeof v === "bigint") return v.toString();
  return v;
};
const csvCell = (v) => {
  v = ser(v);
  if (v === null) return "";
  const s = String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

const tables = table ? [table] : listTables(db);
for (const t of tables) {
  const rows = getRows(db, t);
  const safe = t.replace(/[^\w.-]+/g, "_");
  const path = join(outDir, `${safe}.${format}`);
  if (format === "json") {
    const clean = rows.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, ser(v)])));
    writeFileSync(path, JSON.stringify(clean, null, 2));
  } else {
    const cols = db.getTable(t).getColumnNames();
    const lines = [cols.map(csvCell).join(","), ...rows.map((r) => cols.map((c) => csvCell(r[c])).join(","))];
    writeFileSync(path, lines.join("\n") + "\n");
  }
  console.log(`${t}: ${rows.length} rows -> ${path}`);
}
