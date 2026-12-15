import { readFileSync } from "node:fs";
import MDBReader, { type Value, type ColumnType } from "mdb-reader";

export type Row = Record<string, Value>;

export interface ColumnInfo {
  name: string;
  type: ColumnType;
  size: number;
  nullable: boolean;
}

/**
 * Open an Access .mdb/.accdb file read-only.
 * Set MDB_PASSWORD in the environment if the database is password-protected.
 */
export function openDb(path: string): MDBReader {
  const buf = readFileSync(path);
  const password = process.env.MDB_PASSWORD;
  return new MDBReader(buf, password ? { password } : undefined);
}

export function listTables(db: MDBReader, { includeSystem = false } = {}): string[] {
  return db.getTableNames({ normalTables: true, systemTables: includeSystem, linkedTables: false });
}

export function getSchema(db: MDBReader, table: string): ColumnInfo[] {
  return db
    .getTable(table)
    .getColumns()
    .map((c) => ({ name: c.name, type: c.type, size: c.size, nullable: c.nullable }));
}

export function getRowCount(db: MDBReader, table: string): number {
  return db.getTable(table).rowCount;
}

/**
 * Read rows from a table. Pass a row interface as T for typed access —
 * it is an unchecked assertion about the table's shape.
 */
export function getRows<T extends object = Row>(
  db: MDBReader,
  table: string,
  opts: { limit?: number; offset?: number; columns?: string[] } = {}
): T[] {
  return db.getTable(table).getData({
    rowLimit: opts.limit,
    rowOffset: opts.offset,
    columns: opts.columns,
  }) as unknown as T[];
}
