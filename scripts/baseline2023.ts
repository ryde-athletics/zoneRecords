#!/usr/bin/env node
// Build the canonical 2023 zone-records baseline: every record with the full
// event spec it was set under. Read-only against the MDB.
// Usage: node scripts/baseline2023.ts [path/to/2023.mdb] [--out dir]
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { openDb, getRows } from "../lib/db.ts";
import type { EventRow, RecordRow, RecordTagRow } from "../lib/hytek.ts";
import {
  trim, STROKES, GENDER, parseNote, eventLabel, fmtMark, round2,
  type Gender, type Kind, type Spec,
} from "../lib/athletics.ts";

export interface BaselineRecord {
  key: string;
  gender: Gender | string;
  age: string;
  discipline: string;
  distance: number | null;
  spec: Spec;
  event: string;
  mark: number;
  markText: string;
  kind: Kind;
  year: number | null;
  month: number | null;
  day: number | null;
  holder: string;
  team: string;
  relayNames: string | null;
  handTime: boolean;
  hidden: boolean;
  source: {
    tag_ptr: number;
    tag_name: string;
    event_ptr: number;
    Event_no: number;
    Event_stroke: string;
    event_note: string | null;
  };
}

export interface Anomaly {
  key: string | null;
  label: string | null;
  issue: string;
}

export interface UnrecordedEvent {
  Event_no: number;
  gender: string;
  age: string;
  event: string;
  stroke: string;
}

export interface Baseline {
  source: string;
  generated: string;
  records: BaselineRecord[];
  anomalies: Anomaly[];
  unrecorded: UnrecordedEvent[];
}

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { out: { type: "string", default: "out" } },
});
const outDir = values.out;
const file = positionals[0] ?? "data/Zone December 2023 for records.mdb";

const db = openDb(file);
const events = getRows<EventRow>(db, "Event");
const records = getRows<RecordRow>(db, "RecordsbyEvent");
const tags = new Map(getRows<RecordTagRow>(db, "RecordTags").map((t) => [t.tag_ptr, t]));
const evByPtr = new Map(events.map((e) => [e.Event_ptr, e]));

const describe = (r: BaselineRecord) => `${r.gender} ${r.age} ${r.event}`;
const ageStr = (lo: number, hi: number) => (lo === hi ? `${lo}` : `${lo}-${hi}`);
const anomalies: Anomaly[] = [];
const flag = (row: BaselineRecord, issue: string) => anomalies.push({ key: row.key, label: describe(row), issue });

const rows: BaselineRecord[] = [];
for (const r of records) {
  const e = evByPtr.get(r.event_ptr);
  if (!e) {
    anomalies.push({ key: null, label: null, issue: `record with event_ptr ${r.event_ptr} has no matching Event` });
    continue;
  }
  const stroke = trim(e.Event_stroke);
  const kind: Kind = STROKES[stroke]?.kind ?? (trim(e.Trk_Field) === "F" ? "field" : "track");
  const { spec, issues } = parseNote(e.event_note);
  const gender = GENDER[trim(r.tag_gender)] ?? trim(r.tag_gender);
  const age = ageStr(r.low_age, r.high_Age);
  const event = eventLabel(stroke, e.Event_dist, spec);
  const row: BaselineRecord = {
    key: `${gender}|${age}|${event}`,
    gender,
    age,
    discipline: STROKES[stroke]?.discipline ?? `?${stroke}`,
    distance: e.Event_dist || null,
    spec,
    event,
    mark: round2(r.Record_Time),
    markText: fmtMark(r.Record_Time, kind),
    kind,
    year: r.Record_year || null,
    month: r.Record_month || null,
    day: r.Record_day || null,
    holder: trim(r.Record_Holder),
    team: trim(r.Record_Holderteam),
    relayNames: trim(r.Relay_Names) || null,
    handTime: !!r.Record_handtime,
    hidden: !!r.hide_me,
    source: {
      tag_ptr: r.tag_ptr,
      tag_name: trim(tags.get(r.tag_ptr)?.tag_name),
      event_ptr: r.event_ptr,
      Event_no: e.Event_no,
      Event_stroke: stroke,
      event_note: trim(e.event_note) || null,
    },
  };
  rows.push(row);

  for (const i of issues) flag(row, i);
  const eGender = GENDER[trim(e.Event_gender)] ?? GENDER[trim(e.Event_sex)];
  if (eGender !== row.gender) flag(row, `record gender ${row.gender} differs from event gender ${eGender}`);
  if (r.low_age !== e.Low_age || r.high_Age !== e.High_Age)
    flag(row, `record ages ${row.age} differ from event ages ${ageStr(e.Low_age, e.High_Age)}`);
  if (row.hidden) flag(row, "hide_me is set (record hidden in Meet Manager)");
  if (!tags.has(r.tag_ptr)) flag(row, `tag_ptr ${r.tag_ptr} not in RecordTags`);
  if (!row.holder) flag(row, "no record holder");
  if (!row.year) flag(row, "no record year");
}

// Duplicates: same event/gender/age appearing more than once.
const byKey = Map.groupBy(rows, (r) => r.key);
for (const [key, list] of byKey) {
  if (list.length < 2) continue;
  const same = list.every((x) => x.mark === list[0].mark && x.holder === list[0].holder);
  anomalies.push({
    key,
    label: describe(list[0]),
    issue: `${list.length} records (tag_ptr ${list.map((x) => x.source.tag_ptr).join(", ")})${same ? " — identical duplicates" : " — DIFFERENT values"}`,
  });
}
const missingDates = rows.filter((r) => !r.month || !r.day).length;

// Events with no record.
const recordedPtrs = new Set(records.map((r) => r.event_ptr));
const unrecorded: UnrecordedEvent[] = events
  .filter((e) => !recordedPtrs.has(e.Event_ptr))
  .map((e) => {
    const stroke = trim(e.Event_stroke);
    return {
      Event_no: e.Event_no,
      gender: GENDER[trim(e.Event_gender)] ?? trim(e.Event_sex),
      age: ageStr(e.Low_age, e.High_Age),
      event: eventLabel(stroke, e.Event_dist, parseNote(e.event_note).spec),
      stroke,
    };
  })
  .sort((a, b) => a.Event_no - b.Event_no);

// Sort: discipline order, distance, event, gender, age.
const order = Object.keys(STROKES);
rows.sort(
  (a, b) =>
    order.indexOf(a.source.Event_stroke) - order.indexOf(b.source.Event_stroke) ||
    (a.distance ?? 0) - (b.distance ?? 0) ||
    a.event.localeCompare(b.event) ||
    a.gender.localeCompare(b.gender) ||
    parseInt(a.age, 10) - parseInt(b.age, 10) ||
    a.source.tag_ptr - b.source.tag_ptr
);

mkdirSync(outDir, { recursive: true });
const baseline: Baseline = { source: file, generated: new Date().toISOString(), records: rows, anomalies, unrecorded };
writeFileSync(join(outDir, "baseline-2023.json"), JSON.stringify(baseline, null, 2));

// Markdown report.
const md: string[] = [];
md.push(`# Zone records baseline — end of 2023`, "");
md.push(`Source: \`${file}\` → \`RecordsbyEvent\` joined to \`Event\`.`, "");
md.push(`- ${rows.length} record rows (${byKey.size} distinct event/gender/age combinations)`);
md.push(`- ${anomalies.length} anomalies flagged (see below); ${missingDates} records have no month/day (year only)`);
md.push(`- ${unrecorded.length} events in the 2023 meet have no record`, "");
md.push(`## Stroke-code legend (inferred — \`?\` = needs confirming)`, "");
md.push(`| Code | Discipline |`, `|---|---|`);
for (const [c, s] of Object.entries(STROKES)) md.push(`| ${c} | ${s.discipline} |`);
md.push("", `## Records`, "");

let section: string | null = null;
for (const r of rows) {
  if (r.discipline !== section) {
    section = r.discipline;
    md.push("", `### ${section}`, "", `| Event | Spec | Gender | Age | Mark | Holder | Team | Date | Ev# |`, `|---|---|---|---|---|---|---|---|---|`);
  }
  const specTxt = Object.entries(r.spec).map(([k, v]) => `${k}=${v}`).join(", ");
  const pad = (n: number) => String(n).padStart(2, "0");
  const date = r.year ? (r.month && r.day ? `${r.year}-${pad(r.month)}-${pad(r.day)}` : `${r.year}`) : "";
  const holder = r.relayNames ? `${r.holder} (${r.relayNames})` : r.holder;
  const flags = (r.hidden ? " *(hidden)*" : "") + (r.source.tag_ptr !== 6 ? ` *(tag ${r.source.tag_ptr})*` : "");
  md.push(`| ${r.event} | ${specTxt} | ${r.gender} | ${r.age} | ${r.markText} | ${holder}${flags} | ${r.team} | ${date} | ${r.source.Event_no} |`);
}

md.push("", `## Anomalies`, "");
if (!anomalies.length) md.push("None.");
for (const a of anomalies) md.push(`- ${a.label ? `**${a.label}**: ` : ""}${a.issue}`);

md.push("", `## 2023 events with no record`, "", `| Ev# | Gender | Age | Event | Code |`, `|---|---|---|---|---|`);
for (const u of unrecorded) md.push(`| ${u.Event_no} | ${u.gender} | ${u.age} | ${u.event} | ${u.stroke} |`);

writeFileSync(join(outDir, "baseline-2023.md"), md.join("\n") + "\n");
console.log(`${rows.length} records, ${anomalies.length} anomalies, ${unrecorded.length} unrecorded events`);
console.log(`-> ${join(outDir, "baseline-2023.json")}\n-> ${join(outDir, "baseline-2023.md")}`);
