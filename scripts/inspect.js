#!/usr/bin/env node
// Usage: node scripts/inspect.js <file.mdb> [--sys] [--table NAME]
import { openDb, listTables, getSchema, getRowCount } from "../lib/db.js";

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith("--") && args[args.indexOf(a) - 1] !== "--table");
if (!file) {
  console.error("Usage: node scripts/inspect.js <file.mdb> [--sys] [--table NAME]");
  process.exit(1);
}
const includeSystem = args.includes("--sys");
const ti = args.indexOf("--table");
const only = ti >= 0 ? args[ti + 1] : null;

const db = openDb(file);
console.log(`# ${file}`);
console.log(`created: ${db.getCreationDate?.()?.toISOString?.() ?? "?"}\n`);

for (const t of listTables(db, { includeSystem })) {
  if (only && t !== only) continue;
  const cols = getSchema(db, t);
  console.log(`## ${t}  (${getRowCount(db, t)} rows)`);
  for (const c of cols) console.log(`   ${c.name.padEnd(28)} ${c.type}${c.size ? `(${c.size})` : ""}${c.nullable ? "" : " NOT NULL"}`);
  console.log();
}
