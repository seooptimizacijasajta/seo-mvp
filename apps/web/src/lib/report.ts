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
