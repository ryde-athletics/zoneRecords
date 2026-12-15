// Shared helpers for interpreting Hy-Tek Meet Manager (track & field) data.

export const trim = (s) => (typeof s === "string" ? s.trim() : s);

// Event_stroke codes as observed in the North Met zone DBs.
// "?" entries are inferred from context and should be confirmed.
export const STROKES = {
  A: { discipline: "Sprint", kind: "track" },
  B: { discipline: "Run", kind: "track" },
  D: { discipline: "Race Walk", kind: "track" },
  E: { discipline: "Hurdles", kind: "track" },
  H: { discipline: "AWD Run?", kind: "track" },
  K: { discipline: "High Jump", kind: "field" },
  L: { discipline: "AWD Field (L)?", kind: "field" },
  M: { discipline: "Long Jump", kind: "field" },
  N: { discipline: "Triple Jump", kind: "field" },
  O: { discipline: "Discus", kind: "field" },
  P: { discipline: "AWD Throw (P)?", kind: "field" },
  Q: { discipline: "Javelin", kind: "field" },
  R: { discipline: "Shot Put", kind: "field" },
  S: { discipline: "AWD Long Jump (S)?", kind: "field" },
  U: { discipline: "AWD Field (U)?", kind: "field" },
  W: { discipline: "Relay", kind: "track" },
};

export const GENDER = { M: "Boys", F: "Girls", B: "Boys", G: "Girls", X: "Mixed" };

/** Parse an event_note into a structured spec. Returns { spec, issues }. */
export function parseNote(rawNote) {
  const note = trim(rawNote) || "";
  const issues = [];
  const spec = {};
  if (!note) return { spec, issues };

  if (/[()]/.test(note) && (note.match(/\(/g) || []).length !== (note.match(/\)/g) || []).length) {
    issues.push(`unbalanced parentheses in note "${note}"`);
  }
  let m;
  if ((m = note.match(/(\d+)\s*cm/i))) spec.hurdleHeightCm = +m[1];
  else if ((m = note.match(/S\/H\s*([\d.]+)\s*m/i))) spec.hjStartM = +m[1];
  else if ((m = note.match(/([\d.]+)\s*kg/i))) spec.implementKg = +m[1];
  else if ((m = note.match(/([\d.]+)\s*gram/i))) spec.implementKg = +m[1] / 1000;
  else if (/pack start/i.test(note)) spec.packStart = true;
  else if ((m = note.match(/\((Jnr|Snr)\)/i))) spec.relayClass = m[1];
  else if (/multi class/i.test(note)) spec.multiClass = true;
  else issues.push(`unrecognised note "${note}"`);
  return { spec, issues };
}

export function fmtKg(kg) {
  return kg < 1 ? `${Math.round(kg * 1000)}g` : `${kg % 1 ? String(kg) : kg.toFixed(1)}kg`;
}

/** Human label in roughly the style of the xlsx records sheet. */
export function eventLabel(stroke, dist, spec) {
  const s = STROKES[stroke]?.discipline ?? `?${stroke}`;
  switch (stroke) {
    case "A":
    case "B":
      return `${dist}m${spec.packStart ? " Pack Start" : ""}${spec.multiClass ? " (Multi class)" : ""}`;
    case "D":
      return `${dist}m Race Walk`;
    case "E":
      return `${dist}m Hurdles (${spec.hurdleHeightCm}cm)`;
    case "W":
      return `4x${dist / 4}m Relay (${spec.relayClass})`;
    case "O":
    case "Q":
    case "R":
      return spec.implementKg ? `${s} (${fmtKg(spec.implementKg)})` : s;
    default:
      return dist ? `${dist}m ${s}` : s;
  }
}

/** Round a single-precision float mark to 2dp. */
export const round2 = (v) => Math.round(v * 100) / 100;

/** Format a mark: track -> m:ss.cc / ss.cc, field -> "x.xxm". */
export function fmtMark(v, kind) {
  const r = round2(v);
  if (kind === "field") return `${r.toFixed(2)}m`;
  if (r < 60) return r.toFixed(2);
  const min = Math.floor(r / 60);
  const sec = r - min * 60;
  return `${min}:${sec.toFixed(2).padStart(5, "0")}`;
}
