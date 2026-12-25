import type { jsPDF } from "jspdf";
import { type CheckItem, type Report, dateOf, problemsOf, verdict } from "./report";

const NAVY = "#112d50", INK = "#13243a", MUTE = "#4b5d73", LINE = "#c5d5e6", HOT = "#ff6a52";
const COLOR = { pass: "#1c7c54", warn: "#b7791f", fail: "#c2371f" } as const;
const W = 210, H = 297, M = 18, TEXT = W - 2 * M;

async function fontData(path: string): Promise<string> {
  const res = await fetch(path);
  if (!res.ok) throw new Error("The report font could not be loaded.");
  const bytes = new Uint8Array(await res.arrayBuffer());
  let out = "";
  for (let i = 0; i < bytes.length; i += 0x8000) out += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(out);
}

/** Letters outside the embedded font are dropped, so that they do not print as empty boxes. */
const clean = (s: string) => s.replace(/[^\u0020-\u007E\u00A0-\u024F\u0300-\u036F\u0370-\u03FF\u0400-\u04FF\u1E00-\u1EFF\u2000-\u206F\u20A0-\u20BF\u2100-\u2122]/g, "").trim();

export async function reportPdf(r: Report): Promise<Blob> {
  const [{ jsPDF }, regular, bold] = await Promise.all([import("jspdf"), fontData("/fonts/NotoSans-report.ttf"), fontData("/fonts/NotoSans-report-bold.ttf")]);
  const doc: jsPDF = new jsPDF({ unit: "mm", format: "a4", compress: true });
  doc.addFileToVFS("r.ttf", regular);
  doc.addFont("r.ttf", "Report", "normal");
  doc.addFileToVFS("b.ttf", bold);
  doc.addFont("b.ttf", "Report", "bold");
  doc.setProperties({ title: `SEO report for ${r.host}`, author: "Web SEO Solutions", creator: "app.webseosolutions.net" });
  let y = 0;

  const room = (need: number) => {
    if (y + need > H - 20) doc.addPage(), (y = 22);
  };
  const write = (text: string, { size = 10, bold = false, color = INK, x = M, width = TEXT - (x - M), gap = 1.5, keep = 0 } = {}) => {
    doc.setFont("Report", bold ? "bold" : "normal");
    doc.setFontSize(size);
    const lines: string[] = doc.splitTextToSize(clean(text), width);
    const step = size * 0.3528 * 1.42;
    if (keep) room(keep);
    for (const line of lines) {
      room(step);
      doc.setFont("Report", bold ? "bold" : "normal");
      doc.setFontSize(size);
      doc.setTextColor(color);
      doc.text(line, x, y + step * 0.72);
      y += step;
    }
    y += gap;
  };
  const heading = (text: string) => {
    room(34);
    y += 6;
    doc.setDrawColor(NAVY);
    doc.setLineWidth(0.7);
    doc.line(M, y, W - M, y);
    y += 3.5;
    write(text, { size: 16, bold: true, color: NAVY, gap: 2.5 });
  };

  // First page
  doc.setFillColor(NAVY);
  doc.rect(0, 0, W, 78, "F");
  doc.setFillColor(HOT);
  doc.rect(M, 18, 9, 1.6, "F");
  y = 24;
  write("SEO report", { size: 11, color: "#d5e8fa" });
  write(r.host, { size: 24, bold: true, color: "#ffffff", width: 112, gap: 3 });
  write(`${dateOf(r.checkedAt)}. ${r.pagesRead} ${r.pagesRead === 1 ? "page" : "pages"} read, ${r.linksChecked} links checked.`, { size: 10, color: "#d5e8fa", width: 112 });
  doc.setFont("Report", "bold");
  doc.setTextColor("#ffffff");
  doc.setFontSize(54);
  doc.text(String(r.score), W - M - 16, 48, { align: "right" });
  doc.setFontSize(12);
  doc.text("/100", W - M, 48, { align: "right" });
  doc.setFontSize(10);
  doc.text(verdict(r.score), W - M, 57, { align: "right" });

  y = 88;
  for (const g of r.groups) {
    doc.setFont("Report", "bold");
    doc.setFontSize(10.5);
    doc.setTextColor(INK);
    doc.text(g.name, M, y + 3.6);
    doc.setFillColor("#e6eef7");
    doc.rect(M + 42, y + 0.6, 108, 3.6, "F");
    if (g.score !== null) {
      doc.setFillColor(g.score >= 90 ? COLOR.pass : g.score >= 60 ? COLOR.warn : COLOR.fail);
      doc.rect(M + 42, y + 0.6, (108 * g.score) / 100, 3.6, "F");
    }
    doc.text(g.score === null ? "not scored" : String(g.score), W - M, y + 3.6, { align: "right" });
    y += 8.4;
  }
  y += 3;
  const left = problemsOf(r);
  write(`${r.counts.fail} serious, ${r.counts.warn} smaller, ${r.counts.pass} fine. The rest is for information or could not be scored.`, { bold: true });
  write("The score is our own summary of these checks. It is not a Google score and does not predict rankings.", { size: 9, color: MUTE });

  heading("What to fix, in order");
  if (!left.length) write("No problems were found in these checks.");
  left.forEach((c: CheckItem, i) => {
    room(30);
    const color = COLOR[c.status as "warn" | "fail"];
    doc.setFillColor(color);
    doc.rect(M, y + 0.6, 1.6, 4.6, "F");
    write(`${i + 1}. ${c.title}`, { size: 12, bold: true, x: M + 5, gap: 0.6 });
    write(`${c.status === "fail" ? "Serious" : "Smaller"}. ${r.groups.find((g) => g.id === c.group)?.name}. Time, roughly: ${c.effort}.`, { size: 8.5, color: MUTE, x: M + 5 });
    write(c.detail || "", { x: M + 5 });
    write(`How to fix it: ${c.fix}`, { x: M + 5 });
    const where = c.where || [];
    where.slice(0, 10).forEach((w) => write(w.length > 190 ? `${w.slice(0, 187)}...` : w, { size: 8.5, color: MUTE, x: M + 9, gap: 0.3 }));
    if (where.length > 10) write(`and ${where.length - 10} more in action-plan.md`, { size: 8.5, color: MUTE, x: M + 9, gap: 0.3 });
    y += 4;
  });

  heading("Already fine");
  for (const g of r.groups) {
    const fine = r.checks.filter((c) => c.group === g.id && c.status === "pass");
    if (!fine.length) continue;
    write(g.name, { bold: true, gap: 0.5, keep: 14 });
    fine.forEach((c) => write(`${c.title}. ${c.detail}`, { size: 9, color: MUTE, x: M + 4, gap: 0.4 }));
    y += 2;
  }
  const rest = r.checks.filter((c) => c.status === "info" || c.status === "skip");
  if (rest.length) {
    heading("Not scored");
    // Checks with the same explanation share one line.
    const same = new Map<string, string[]>();
    rest.forEach((c) => same.set(c.detail || "", [...(same.get(c.detail || "") || []), c.title]));
    same.forEach((titles, detail) => write(`${titles.join("; ")}. ${detail}`, { size: 9, color: MUTE, gap: 1.2 }));
  }
  heading("About this report");
  write("The checks were run by software on public pages, on the date above. They can miss problems or report something that is fine, so look at a page before you change it. Rankings also depend on content, competitors and links from other sites.", { size: 9, color: MUTE });
  write("Web SEO Solutions, seo@optimizacijasajta.org, app.webseosolutions.net", { size: 9, color: MUTE });

  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    doc.setDrawColor(LINE);
    doc.setLineWidth(0.2);
    doc.line(M, H - 13, W - M, H - 13);
    doc.setFont("Report", "normal");
    doc.setFontSize(8);
    doc.setTextColor(MUTE);
    doc.text(clean(`SEO report for ${r.host}`), M, H - 8.5);
    doc.text(`${p} / ${pages}`, W - M, H - 8.5, { align: "right" });
  }
  return doc.output("blob");
}
