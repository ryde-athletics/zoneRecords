// Row shapes for the Hy-Tek Meet Manager tables we use.
// Only the columns we read are declared; see `scripts/inspect.ts` for full schemas.

export interface EventRow {
  Event_no: number;
  Event_ltr: string | null;
  Event_ptr: number;
  Ind_rel: string; // I = individual, R = relay
  Event_sex: string; // B / G / X
  Event_gender: string; // M / F / X
  Event_dist: number;
  Event_stroke: string;
  Low_age: number;
  High_Age: number;
  Trk_Field: string; // T / F
  Res_Meas: string;
  Div_no: number;
  event_note: string | null;
}

export interface RecordRow {
  tag_ptr: number;
  event_ptr: number;
  low_age: number;
  high_Age: number;
  Div_abbr: string | null;
  Record_month: number;
  Record_day: number;
  Record_year: number;
  Record_Holder: string | null;
  Record_Holderteam: string | null;
  Relay_Names: string | null;
  Record_Time: number;
  Record_course: string | null;
  Record_handtime: boolean;
  tag_gender: string;
  hide_me: boolean;
  Mult_ptr: number;
}

export interface RecordTagRow {
  tag_ptr: number;
  tag_order: number;
  tag_name: string | null;
  tag_flag: string | null;
  team_no: number;
  allow_exh: boolean;
  allow_foreigner: boolean;
  wind_notrequired: boolean;
}

export interface DivisionRow {
  Div_no: number;
  Div_name: string | null;
  low_age: number;
  high_age: number;
  Div_abbr: string | null;
}
