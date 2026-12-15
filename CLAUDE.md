# North Met Zone records — project context

## Goal
North Met Zone (Little Athletics) championship records were up to date after the **Dec 2023** zone champs. They weren't maintained for 2024, 2025 or 2026, partly because event specs changed (hurdle heights/distances, implement weights, new 16s / U20 / Para age groups). The aim is to get the Hy-Tek Meet Manager databases into a state the zone organisers can keep maintaining.

Work proceeds one step at a time, confirming with the user between steps:
1. **2023 baseline**: every 2023 record plus the event spec it was set under. ✅ Done: `scripts/baseline2023.ts` → `out/baseline-2023.{json,md}`.
2. **Validate the xlsx** (`data/zone_records_November 2026 with 2 corrections.xlsx`, one person's view of current records) against the baseline. Next up.
3. Decide how to represent spec changes: freeze old records and start new ones, and map age groups such as old "17" (U17) vs new 16s/17s/U20.
4. Write the new records into the database(s).

2024 and 2025 meet results aren't in the repo yet. The user will supply them when we reach validation of those years.

## Data (`data/`, never modify in place)
- `Zone December 2023 for records.mdb`: 2023/24 champs. `RecordsbyEvent` (256 rows) holds the master records. All tags are "Zone" (tag_ptr 6; one duplicate under tag 11).
- `2026 North Met Zone full results.mdb`: 2026/27 champs (27 Nov 2026). `RecordsbyEvent` is **empty**.
- Both are Jet4 Hy-Tek Meet Manager (track & field) DBs.

## Hy-Tek schema notes
- `RecordsbyEvent.event_ptr` → `Event.Event_ptr`. A record stores `Record_Time` for both times (seconds) and distances (metres), as single-precision floats, so always round to 2dp. Text fields are space-padded, so always trim them.
- The spec lives in `Event.event_note`, e.g. `(76cm)`, `(1.0 Kg)`, `(500 Gram)`, `(S/H 1.20m)` (high jump start height), `Pack Start`, `(Jnr)`/`(Snr)`.
- `Event_stroke` codes are mapped in `lib/athletics.ts` (`STROKES`). Codes marked `?` are inferred, not confirmed.
- **2023** encodes the age group in `Event.Low_age/High_Age` (Div_no = 0). **2026** sets ages to 0–109 and puts the age group in `Event.Div_no` → `Divisions` ("16s", "Under 20", "Para 13s-14s", …).

## Tooling (TypeScript, Node 24, ESM)
- **TypeScript only, no `.js` source.** Node 24 runs `.ts` directly via type stripping. There's no build step.
  - Use erasable syntax only: no enums, namespaces or parameter properties.
  - Relative imports must include the `.ts` extension.
  - `npm run typecheck` (`tsc`, `noEmit`, strict) checks types.
- `lib/db.ts`: read-only access via `mdb-reader` (`openDb`, `listTables`, `getSchema`, `getRows<T>`). Set `MDB_PASSWORD` if a DB is password-protected.
- `lib/hytek.ts`: typed row interfaces for the Hy-Tek tables we read (Event, RecordsbyEvent, RecordTags, Divisions).
- `lib/athletics.ts`: stroke codes, note→spec parsing, event labels, mark formatting.
- `node scripts/inspect.ts <mdb> [--table T]`: lists the schema and row counts.
- `node scripts/dump.ts <mdb> [table] [--format json|csv]`: writes snapshots to `out/<dbname>/`.
- `node scripts/baseline2023.ts`: builds the 2023 records baseline. Its output types (`Baseline`, `BaselineRecord`) are exported for later steps.
- Writing is planned but not built yet: a small Java helper using Jackcess/UCanAccess (Java 17 is installed). It must always work on copies, never on `data/` originals.
- `out/` is generated output and is gitignored.
