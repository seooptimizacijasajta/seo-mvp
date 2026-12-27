export type Status = "pass" | "warn" | "fail" | "info" | "skip";
export interface CheckItem {
  id: string;
  group: string;
  title: string;
  status: Status;
  detail?: string;
  fix?: string;
  effort?: string;
  where?: string[];
  whereTotal?: number;
  locked?: boolean;
  weight?: number;
}
export interface Report {
  targetUrl: string;
  host: string;
  checkedAt: string;
  pagesRead: number;
  pagesFound: number;
  linksChecked: number;
  /** Missing in reports made before the plugin existed. */
  wordpress?: boolean;
  score: number;
  groups: { id: string; name: string; score: number | null }[];
  counts: Record<Status, number>;
  checks: CheckItem[];
}

export const isProblem = (c: CheckItem) => c.status === "fail" || c.status === "warn";
const rank = (c: CheckItem) => (c.status === "fail" ? 1.2 : 0.5) * (c.weight || 1);
export const problemsOf = (r: Report) => r.checks.filter(isProblem).sort((a, b) => rank(b) - rank(a));
export const verdict = (score: number) => (score >= 90 ? "In good shape" : score >= 75 ? "Good, with things to fix" : score >= 50 ? "Needs work" : "Serious problems");
export const dateOf = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/** The first result of a buyer, kept in the browser to compare with later checks. */
export interface Baseline {
  at: string;
  score: number;
  states: Record<string, Status>;
}
export const baselineOf = (r: Report): Baseline => ({ at: r.checkedAt, score: r.score, states: Object.fromEntries(r.checks.map((c) => [c.id, c.status])) });

const LEVEL: Partial<Record<Status, number>> = { fail: 0, warn: 1, pass: 2 };

/** Results that could not be scored in one of the checks are left out, because they say nothing about progress. */
export function compare(before: Baseline, now: Report) {
  const fixed: CheckItem[] = [], better: CheckItem[] = [], worse: CheckItem[] = [];
  for (const c of now.checks) {
    const a = LEVEL[before.states[c.id]], b = LEVEL[c.status];
    if (a === undefined || b === undefined || a === b) continue;
    if (b === 2) fixed.push(c);
    else (b > a ? better : worse).push(c);
  }
  return { fixed, better, worse, left: problemsOf(now).length };
}
