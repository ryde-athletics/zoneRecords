#!/usr/bin/env node
// Usage: node scripts/inspect.ts <file.mdb> [--sys] [--table NAME]
import { parseArgs } from "node:util";
import { openDb, listTables, getSchema, getRowCount } from "../lib/db.ts";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { sys: { type: "boolean", default: false }, table: { type: "string" } },
});
const file = positionals[0];
if (!file) {
  console.error("Usage: node scripts/inspect.ts <file.mdb> [--sys] [--table NAME]");
  process.exit(1);
}

const db = openDb(file);
console.log(`# ${file}`);
console.log(`created: ${db.getCreationDate()?.toISOString() ?? "?"}\n`);

for (const t of listTables(db, { includeSystem: values.sys })) {
  if (values.table && t !== values.table) continue;
  console.log(`## ${t}  (${getRowCount(db, t)} rows)`);
  for (const c of getSchema(db, t)) {
    console.log(`   ${c.name.padEnd(28)} ${c.type}${c.size ? `(${c.size})` : ""}${c.nullable ? "" : " NOT NULL"}`);
  }
  console.log();
}
