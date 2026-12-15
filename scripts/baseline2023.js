#!/usr/bin/env node
// Build the canonical 2023 zone-records baseline: every record with the full
// event spec it was set under. Read-only against the MDB.
// Usage: node scripts/baseline2023.js [path/to/2023.mdb] [--out dir]
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { openDb, getRows } from "../lib/db.js";
import { trim, STROKES, GENDER, parseNote, eventLabel, fmtMark, round2 } from "../lib/athletics.js";

const args = process.argv.slice(2);
const oi = args.indexOf("--out");
const outDir = oi >= 0 ? args.splice(oi, 2)[1] : "out";
const file = args[0] ?? "data/Zone December 2023 for records.mdb";

const db = openDb(file);
const events = getRows(db, "Event");
const records = getRows(db, "RecordsbyEvent");
const tags = Object.fromEntries(getRows(db, "RecordTags").map((t) => [t.tag_ptr, t]));
const evByPtr = new Map(events.map((e) => [e.Event_ptr, e]));

const anomalies = [];
const flag = (row, msg) => anomalies.push({ key: row?.key ?? null, label: row ? describe(row) : null, issue: msg });
const describe = (r) => `${r.gender} ${r.age} ${r.event}`;
const ageStr = (lo, hi) => (lo === hi ? `${lo}` : `${lo}-${hi}`);

const rows = [];
for (const r of records) {
  const e = evByPtr.get(r.event_ptr);
  if (!e) {
    anomalies.push({ key: null, issue: `record with event_ptr ${r.event_ptr} has no matching Event` });
    continue;
  }
  const stroke = trim(e.Event_stroke);
  const kind = STROKES[stroke]?.kind ?? (trim(e.Trk_Field) === "F" ? "field" : "track");
  const { spec, issues } = parseNote(e.event_note);
  const row = {
    key: null,
    gender: GENDER[trim(r.tag_gender)] ?? trim(r.tag_gender),
    age: ageStr(r.low_age, r.high_Age),
    discipline: STROKES[stroke]?.discipline ?? `?${stroke}`,
    distance: e.Event_dist || null,
    spec,
    event: eventLabel(stroke, e.Event_dist, spec),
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
      tag_name: trim(tags[r.tag_ptr]?.tag_name),
      event_ptr: r.event_ptr,
      Event_no: e.Event_no,
      Event_stroke: stroke,
      event_note: trim(e.event_note) || null,
    },
  };
  row.key = `${row.gender}|${row.age}|${row.event}`;
  rows.push(row);

  for (const i of issues) flag(row, i);
  const eGender = GENDER[trim(e.Event_gender)] ?? GENDER[trim(e.Event_sex)];
  if (eGender !== row.gender) flag(row, `record gender ${row.gender} differs from event gender ${eGender}`);
  if (r.low_age !== e.Low_age || r.high_Age !== e.High_Age)
    flag(row, `record ages ${row.age} differ from event ages ${ageStr(e.Low_age, e.High_Age)}`);
  if (row.hidden) flag(row, "hide_me is set (record hidden in Meet Manager)");
  if (!tags[r.tag_ptr]) flag(row, `tag_ptr ${r.tag_ptr} not in RecordTags`);
  if (!row.holder) flag(row, "no record holder");
  if (!row.year) flag(row, "no record year");
}

// Duplicates: same event/gender/age appearing more than once.
const byKey = Object.groupBy(rows, (r) => r.key);
for (const [k, list] of Object.entries(byKey)) {
  if (list.length > 1) {
    const same = list.every((x) => x.mark === list[0].mark && x.holder === list[0].holder);
    anomalies.push({
      key: k,
      label: describe(list[0]),
      issue: `${list.length} records (tag_ptr ${list.map((x) => x.source.tag_ptr).join(", ")})${same ? " — identical duplicates" : " — DIFFERENT values"}`,
    });
  }
}
const missingDates = rows.filter((r) => !r.month || !r.day).length;

// Events with no record.
const recordedPtrs = new Set(records.map((r) => r.event_ptr));
const unrecorded = events
  .filter((e) => !recordedPtrs.has(e.Event_ptr))
  .map((e) => {
    const stroke = trim(e.Event_stroke);
    const { spec } = parseNote(e.event_note);
    return {
      Event_no: e.Event_no,
      gender: GENDER[trim(e.Event_gender)] ?? trim(e.Event_sex),
      age: ageStr(e.Low_age, e.High_Age),
      event: eventLabel(stroke, e.Event_dist, spec),
      stroke,
    };
  })
  .sort((a, b) => a.Event_no - b.Event_no);

// Sort: discipline order, distance, gender, age.
const order = Object.keys(STROKES);
const ageNum = (a) => parseInt(a, 10);
rows.sort(
  (a, b) =>
    order.indexOf(a.source.Event_stroke) - order.indexOf(b.source.Event_stroke) ||
    (a.distance ?? 0) - (b.distance ?? 0) ||
    a.event.localeCompare(b.event) ||
    a.gender.localeCompare(b.gender) ||
    ageNum(a.age) - ageNum(b.age) ||
    a.source.tag_ptr - b.source.tag_ptr
);

mkdirSync(outDir, { recursive: true });
writeFileSync(
  join(outDir, "baseline-2023.json"),
  JSON.stringify({ source: file, generated: new Date().toISOString(), records: rows, anomalies, unrecorded }, null, 2)
);

// Markdown report.
const md = [];
md.push(`# Zone records baseline — end of 2023`, "");
md.push(`Source: \`${file}\` → \`RecordsbyEvent\` joined to \`Event\`.`, "");
md.push(`- ${rows.length} record rows (${Object.keys(byKey).length} distinct event/gender/age combinations)`);
md.push(`- ${anomalies.length} anomalies flagged (see below); ${missingDates} records have no month/day (year only)`);
md.push(`- ${unrecorded.length} events in the 2023 meet have no record`, "");
md.push(`## Stroke-code legend (inferred — \`?\` = needs confirming)`, "");
md.push(`| Code | Discipline |`, `|---|---|`);
for (const [c, s] of Object.entries(STROKES)) md.push(`| ${c} | ${s.discipline} |`);
md.push("");

md.push(`## Records`, "");
let section = null;
for (const r of rows) {
  if (r.discipline !== section) {
    section = r.discipline;
    md.push("", `### ${section}`, "", `| Event | Spec | Gender | Age | Mark | Holder | Team | Date | Ev# |`, `|---|---|---|---|---|---|---|---|---|`);
  }
  const specTxt = Object.entries(r.spec).map(([k, v]) => `${k}=${v}`).join(", ") || "";
  const date = r.year ? (r.month && r.day ? `${r.year}-${String(r.month).padStart(2, "0")}-${String(r.day).padStart(2, "0")}` : `${r.year}`) : "";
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
