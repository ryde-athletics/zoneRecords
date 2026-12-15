import { readFileSync } from "node:fs";
import MDBReader from "mdb-reader";

/**
 * Open an Access .mdb/.accdb file read-only.
 * Set MDB_PASSWORD in the environment if the database is password-protected.
 */
export function openDb(path) {
  const buf = readFileSync(path);
  const password = process.env.MDB_PASSWORD;
  return new MDBReader(buf, password ? { password } : undefined);
}

export function listTables(db, { includeSystem = false } = {}) {
  return db.getTableNames({ normalTables: true, systemTables: includeSystem, linkedTables: false });
}

export function getSchema(db, table) {
  return db.getTable(table).getColumns().map((c) => ({
    name: c.name,
    type: c.type,
    size: c.size,
    nullable: c.nullable,
  }));
}

export function getRowCount(db, table) {
  return db.getTable(table).rowCount;
}

export function getRows(db, table, { limit, offset, columns } = {}) {
  return db.getTable(table).getData({ rowLimit: limit, rowOffset: offset, columns });
}
