"use client";

import React, { useMemo, useState } from "react";
import { API_BASE, normalizeUrl } from "../lib/api";
import { BuyFixPackCard } from "./BuyFixPackCard";

type RiskLevel = "green" | "yellow" | "red";

interface QuickAuditReport {
  url?: string;
  ttfbMs?: number;
  status?: number;
  brokenLinksCount?: number;
  hasLlmsTxt?: boolean;
  aiBots?: { bot: string; use: "search" | "training"; allowed: boolean }[];
  [key: string]: any;
}

interface OnpageLocalData {
  url: string;
  status: number | null;
  ttfbMs: number;
  blockedReason: string | null;
  onPage: {
    title: string | null;
    titleLength: number;
    metaDescription: string | null;
    metaDescriptionLength: number;
    h1Count: number;
    h1Preview: string[];
    canonical: string | null;
    totalImages: number;
    missingAltImages: number;
  };
  localSeo: {
    hasJsonLd: boolean;
    schemaTypes: string[];
    telLinks: string[];
    mailtoLinks: string[];
    hasGoogleMapsEmbed: boolean;
    robotsTxtOk: boolean;
    sitemapXmlOk: boolean;
  };
}

interface FixPackPreview {
  ready: boolean;
  reason: string | null;
  files: string[];
  issueCount: number;
}

// The API and the dashboard name some fields differently.
function toReport(data: any): QuickAuditReport {
  return {
    ...data,
    url: data.targetUrl,
    status: data.statusCode ?? undefined,
    brokenLinksCount: data.brokenLinks?.length ?? 0,
    hasLlmsTxt: Boolean(data.llms?.llmsTxtExists),
  };
}

function blockedAi(bots: { bot: string; use: string; allowed: boolean }[]): string {
  const names = bots.filter((b) => b.use === "search" && !b.allowed).map((b) => b.bot);
  return names.length ? `Blocked in robots.txt: ${names.join(", ")}` : "";
}

async function errorText(res: Response, fallback: string): Promise<string> {
  const data = await res.json().catch(() => ({}));
  return data.message || `${fallback}: HTTP ${res.status}`;
}

interface BacklinkItem {
  url: string;
  domain: string;
  anchorText: string;
  rel: string[];
  kind: "internal" | "external";
  status: number | null;
  risk: RiskLevel;
  reasons: string[];
}

interface BacklinksResponse {
  sourceUrl: string;
  summary: { total: number; green: number; yellow: number; red: number };
  items: BacklinkItem[];
  csv: string;
}

const RISK_META: Record<RiskLevel, { label: string; bg: string; text: string; border: string; dot: string }> = {
  red: { label: "Risky", bg: "#fef2f2", text: "#991b1b", border: "#fecaca", dot: "#ef4444" },
  yellow: { label: "Medium", bg: "#fffbeb", text: "#92400e", border: "#fde68a", dot: "#f59e0b" },
  green: { label: "Safe", bg: "#ecfdf5", text: "#065f46", border: "#a7f3d0", dot: "#10b981" },
};

function getCrawlBlockMessage(status?: number | null, blockedReason?: string | null): string | null {
  if (blockedReason) return blockedReason;
  if (status === 403) return "Blocked by WAF / Firewall (HTTP 403)";
  if (status === 429) return "Rate limited by target server (HTTP 429)";
  if (status && status >= 500) return `Target server error (HTTP ${status})`;
  return null;
}

export function AuditFixPackPanel() {
  const [url, setUrl] = useState("");
  const [maxLinks, setMaxLinks] = useState(50);
  const [loading, setLoading] = useState(false);
  const [activeAction, setActiveAction] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<QuickAuditReport | null>(null);
  const [onpageLocal, setOnpageLocal] = useState<OnpageLocalData | null>(null);
  const [fixPack, setFixPack] = useState<FixPackPreview | null>(null);
  const [backlinks, setBacklinks] = useState<BacklinksResponse | null>(null);
  const [riskFilter, setRiskFilter] = useState<"all" | RiskLevel>("all");

  // Every tool needs an address. Never fall back to a sample website.
  const requireUrl = (): string | null => {
    if (!url.trim()) {
      setError("Enter your website address first.");
      return null;
    }
    const target = normalizeUrl(url);
    setUrl(target);
    return target;
  };

  const runQuickAudit = async () => {
    const targetUrl = requireUrl();
    if (!targetUrl) return;
    setLoading(true);
    setActiveAction("audit");
    setError(null);
    try {
      const res = await fetch(`${API_BASE}/audit/quick`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: targetUrl, maxLinks: Number(maxLinks) || 10 }),
      });
      if (!res.ok) throw new Error(await errorText(res, "Audit error"));
      setReport(toReport(await res.json()));
    } catch (err: any) {
      setError(err?.message || "Failed to fetch");
    } finally {
      setLoading(false);
      setActiveAction(null);
    }
  };

  const runOnpageLocal = async () => {
    const targetUrl = requireUrl();
    if (!targetUrl) return;
    setLoading(true);
    setActiveAction("onpage");
    setError(null);
    try {
      const res = await fetch(`${API_BASE}/audit/onpage-local`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: targetUrl }),
      });
      if (!res.ok) throw new Error(await errorText(res, "On-page check error"));
      const data: OnpageLocalData = await res.json();
      setOnpageLocal(data);
    } catch (err: any) {
      setError(err?.message || "Failed to fetch");
    } finally {
      setLoading(false);
      setActiveAction(null);
    }
  };

  const runBacklinksCheck = async () => {
    const targetUrl = requireUrl();
    if (!targetUrl) return;
    setLoading(true);
    setActiveAction("backlinks");
    setError(null);
    try {
      const res = await fetch(`${API_BASE}/audit/backlinks`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: targetUrl, maxLinks: Number(maxLinks) || 50, checkStatuses: true }),
      });
      if (!res.ok) throw new Error(await errorText(res, "Link check error"));
      const data: BacklinksResponse = await res.json();
      setBacklinks(data);
      setRiskFilter("all");
    } catch (err: any) {
      setError(err?.message || "Failed to fetch");
    } finally {
      setLoading(false);
      setActiveAction(null);
    }
  };

  const downloadCsv = async () => {
    const targetUrl = requireUrl();
    if (!targetUrl) return;
    setLoading(true);
    setActiveAction("csv");
    setError(null);
    try {
      const res = await fetch(
        `${API_BASE}/audit/broken-links.csv?url=${encodeURIComponent(targetUrl)}&maxLinks=${maxLinks}`
      );
      if (!res.ok) throw new Error(await errorText(res, "CSV download error"));
      const blob = await res.blob();
      triggerDownload(blob, "broken-links-report.csv");
    } catch (err: any) {
      setError(err?.message || "Failed to fetch");
    } finally {
      setLoading(false);
      setActiveAction(null);
    }
  };

  const previewFixPack = async () => {
    const targetUrl = requireUrl();
    if (!targetUrl) return;
    setLoading(true);
    setActiveAction("fixpack");
    setError(null);
    try {
      const res = await fetch(`${API_BASE}/audit/fix-pack`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: targetUrl, maxLinks: Number(maxLinks) || 10 }),
      });
      if (!res.ok) throw new Error(await errorText(res, "Fix Pack error"));
      const data = await res.json();
      setFixPack(data);
      setReport(toReport(data.report));
    } catch (err: any) {
      setError(err?.message || "Failed to fetch");
    } finally {
      setLoading(false);
      setActiveAction(null);
    }
  };

  const triggerDownload = (blob: Blob, filename: string) => {
    const objectUrl = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = objectUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(objectUrl);
  };

  const downloadTextFile = (content: string, filename: string, mime = "text/plain") => {
    const blob = new Blob([content], { type: `${mime};charset=utf-8` });
    triggerDownload(blob, filename);
  };

  const crawlBlockMessage = useMemo(
    () => getCrawlBlockMessage(onpageLocal?.status ?? report?.status, onpageLocal?.blockedReason ?? (report?.blocked ? "The website showed a bot protection page instead of its content" : null)),
    [onpageLocal?.status, onpageLocal?.blockedReason, report?.status, report?.blocked]
  );

  const filteredLinks = useMemo(() => {
    if (!backlinks) return [];
    if (riskFilter === "all") return backlinks.items;
    return backlinks.items.filter((item) => item.risk === riskFilter);
  }, [backlinks, riskFilter]);

  const healthScore = useMemo(() => {
    if (!report && !onpageLocal) return null;
    let score = 100;
    const st = onpageLocal?.status ?? report?.status;
    if (st && st >= 400) score -= 35;
    else if (st && st >= 300) score -= 10;
    score -= Math.min((report?.brokenLinksCount ?? 0) * 8, 40);
    if (backlinks) score -= Math.min(backlinks.summary.red * 5, 25);
    if (onpageLocal) {
      if (!onpageLocal.onPage.title) score -= 10;
      if (!onpageLocal.onPage.metaDescription) score -= 10;
      if (onpageLocal.onPage.h1Count === 0) score -= 10;
    }
    return Math.max(0, Math.min(100, score));
  }, [report, onpageLocal, backlinks, crawlBlockMessage]);

  return (
    <div style={{ borderRadius: "12px", overflow: "hidden", backgroundColor: "#ffffff", border: "1px solid #c5d5e6", boxShadow: "0 24px 50px -24px rgba(11, 33, 64, 0.45)" }}>
      <div style={{ padding: "clamp(16px, 3vw, 28px)" }}>
        <div style={{ marginBottom: "18px" }}>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "10px" }}>
            <label style={{ flex: "1 1 300px", fontWeight: 650, fontSize: "15px" }}>
              Website address
              <input
                type="text"
                inputMode="url"
                autoComplete="url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !loading) void runQuickAudit();
                }}
                placeholder="https://example.com"
                className="seo-url-input"
                style={{ display: "block", width: "100%", minHeight: "50px", marginTop: "6px", padding: "0 14px", fontSize: "16px", borderRadius: "8px", border: "2px solid #112d50", color: "#13243a", backgroundColor: "#ffffff" }}
              />
            </label>
            <label style={{ fontWeight: 650, fontSize: "15px" }}>
              Links to check
              <input
                type="number"
                min={1}
                max={300}
                value={maxLinks}
                onChange={(e) => setMaxLinks(Number(e.target.value))}
                style={{ display: "block", width: "124px", minHeight: "50px", marginTop: "6px", padding: "0 12px", fontSize: "16px", borderRadius: "8px", border: "1px solid #7d92aa", color: "#13243a", backgroundColor: "#ffffff" }}
              />
            </label>
            <button onClick={runQuickAudit} disabled={loading} style={{ ...primaryBtn("#ff6a52", loading), color: "#23100c", minHeight: "50px", alignSelf: "end" }}>{activeAction === "audit" ? "Checking..." : "Check for free"}</button>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "10px", marginTop: "14px" }}>
            <button onClick={runOnpageLocal} disabled={loading} style={outlineBtn(loading)}>{activeAction === "onpage" ? "Checking..." : "On-page and local SEO"}</button>
            <button onClick={runBacklinksCheck} disabled={loading} style={outlineBtn(loading)}>{activeAction === "backlinks" ? "Checking..." : "Links on the page"}</button>
            <button onClick={downloadCsv} disabled={loading} style={outlineBtn(loading)}>{activeAction === "csv" ? "Exporting..." : "Broken links CSV"}</button>
            <button onClick={previewFixPack} disabled={loading} style={outlineBtn(loading)}>{activeAction === "fixpack" ? "Checking..." : "Preview Fix Pack"}</button>
          </div>
        </div>

        {error && <div role="alert" style={{ padding: "12px 16px", marginBottom: "18px", borderRadius: "12px", backgroundColor: "#fef2f2", border: "1px solid #fecaca", color: "#b91c1c", fontSize: "14px", fontWeight: 500 }}>{error}</div>}

        {crawlBlockMessage && (
          <div style={{ padding: "14px 16px", marginBottom: "18px", borderRadius: "12px", backgroundColor: "#fffbeb", border: "1px solid #fcd34d", color: "#92400e", fontSize: "14px", fontWeight: 600 }}>
            {crawlBlockMessage}. The page could not be read, so some results are empty. Try again in a few minutes.
          </div>
        )}

        {loading && <p role="status" style={{ margin: "0 0 18px 0", color: "#4b5d73" }}>Checking the page. This can take up to a minute.</p>}

        {healthScore !== null && !crawlBlockMessage && (
          <p style={{ margin: "0 0 14px 0", fontSize: "18px", fontWeight: 700 }}>
            Score for the checks you ran: <span style={{ color: healthScore >= 75 ? "#047857" : healthScore >= 45 ? "#92400e" : "#b91c1c" }}>{healthScore}/100</span>
          </p>
        )}

        {report && (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "14px", marginBottom: "20px" }}>
            <div style={metricCard}><div style={metricLabel}>Response time</div><div style={metricValue}>{report.ttfbMs ?? "—"} ms</div><div style={metricSub}>HTTP {report.status ?? "—"}</div></div>
            <div style={metricCard}><div style={metricLabel}>Broken links</div><div style={{ ...metricValue, color: (report.brokenLinksCount ?? 0) > 0 ? "#dc2626" : "#059669" }}>{crawlBlockMessage ? "—" : report.brokenLinksCount ?? 0}</div><div style={metricSub}>{crawlBlockMessage ? "Not checked" : `of ${report.linksChecked ?? 0} links checked`}</div></div>
            <div style={metricCard}><div style={metricLabel}>llms.txt</div><div style={{ ...metricValue, color: "#13243a" }}>{crawlBlockMessage ? "—" : report.hasLlmsTxt ? "Found" : "Not found"}</div><div style={metricSub}>Optional file for AI tools</div></div>
            {report.aiBots && <div style={metricCard}><div style={metricLabel}>AI search bots</div><div style={metricValue}>{crawlBlockMessage ? "—" : `${report.aiBots.filter((b) => b.use === "search" && b.allowed).length} of ${report.aiBots.filter((b) => b.use === "search").length} allowed`}</div><div style={metricSub}>{crawlBlockMessage ? "Not checked" : blockedAi(report.aiBots) || "ChatGPT, Claude and Perplexity, by robots.txt"}</div></div>}
          </div>
        )}

        {onpageLocal && (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(300px, 100%), 1fr))", gap: "14px", marginBottom: "20px" }}>
            <div style={metricCard}>
              <div style={metricLabel}>On-page SEO</div>
              <div style={{ marginTop: "10px", fontSize: "15px", color: "#13243a", lineHeight: 1.7, overflowWrap: "anywhere" }}>
                <div><strong>Title:</strong> {onpageLocal.onPage.title || "Missing"} ({onpageLocal.onPage.titleLength} chars)</div>
                <div><strong>Meta Description:</strong> {onpageLocal.onPage.metaDescription || "Missing"} ({onpageLocal.onPage.metaDescriptionLength} chars)</div>
                <div><strong>H1 Count:</strong> {onpageLocal.onPage.h1Count} {onpageLocal.onPage.h1Preview[0] ? `— "${onpageLocal.onPage.h1Preview[0]}"` : ""}</div>
                <div><strong>Canonical:</strong> {onpageLocal.onPage.canonical || "Missing"}</div>
                <div><strong>Images Missing Alt:</strong> {onpageLocal.onPage.missingAltImages} / {onpageLocal.onPage.totalImages}</div>
              </div>
            </div>

            <div style={metricCard}>
              <div style={metricLabel}>Local SEO and crawling</div>
              <div style={{ marginTop: "10px", fontSize: "15px", color: "#13243a", lineHeight: 1.7, overflowWrap: "anywhere" }}>
                <div><strong>JSON-LD Schema:</strong> {onpageLocal.localSeo.hasJsonLd ? `YES (${onpageLocal.localSeo.schemaTypes.join(", ") || "detected"})` : "NO"}</div>
                <div><strong>Phone (tel:):</strong> {onpageLocal.localSeo.telLinks.join(", ") || "Not found"}</div>
                <div><strong>Email (mailto:):</strong> {onpageLocal.localSeo.mailtoLinks.join(", ") || "Not found"}</div>
                <div><strong>Google Maps Embed:</strong> {onpageLocal.localSeo.hasGoogleMapsEmbed ? "YES" : "NO"}</div>
                <div><strong>robots.txt / sitemap.xml:</strong> {onpageLocal.localSeo.robotsTxtOk ? "200 OK" : "Missing"} / {onpageLocal.localSeo.sitemapXmlOk ? "200 OK" : "Missing"}</div>
              </div>
            </div>
          </div>
        )}

        {backlinks && (
          <div style={{ marginBottom: "20px", padding: "20px", borderRadius: "14px", backgroundColor: "#ffffff", border: "1px solid #c5d5e6" }}>
            <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: "12px", marginBottom: "14px" }}>
              <div>
                <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 700, color: "#13243a" }}>Links on this page ({backlinks.summary.total})</h3>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", marginTop: "8px" }}>
                  <FilterChip active={riskFilter === "all"} onClick={() => setRiskFilter("all")} label={`All (${backlinks.summary.total})`} />
                  <FilterChip active={riskFilter === "red"} onClick={() => setRiskFilter("red")} label={`Risky (${backlinks.summary.red})`} />
                  <FilterChip active={riskFilter === "yellow"} onClick={() => setRiskFilter("yellow")} label={`Medium (${backlinks.summary.yellow})`} />
                  <FilterChip active={riskFilter === "green"} onClick={() => setRiskFilter("green")} label={`Safe (${backlinks.summary.green})`} />
                </div>
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
                <button onClick={() => downloadTextFile(backlinks.csv, "page-links.csv", "text/csv")} style={outlineBtn(false)}>Download page-links.csv</button>
              </div>
            </div>

            <div style={{ overflowX: "auto", maxHeight: "420px", border: "1px solid #c5d5e6", borderRadius: "12px", backgroundColor: "#fff" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "13px" }}>
                <thead>
                  <tr style={{ backgroundColor: "#f1f5f9", textAlign: "left" }}>
                    <th style={thStyle}>Rating</th>
                    <th style={thStyle}>URL / Domain</th>
                    <th style={thStyle}>Type</th>
                    <th style={thStyle}>Status</th>
                    <th style={thStyle}>Reason</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredLinks.map((item, idx) => {
                    const meta = RISK_META[item.risk];
                    return (
                      <tr key={`${item.url}-${idx}`} style={{ borderTop: "1px solid #c5d5e6" }}>
                        <td style={tdStyle}>
                          <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", padding: "3px 9px", borderRadius: "999px", backgroundColor: meta.bg, color: meta.text, border: `1px solid ${meta.border}`, fontWeight: 600, fontSize: "12px" }}>
                            <span style={{ width: "8px", height: "8px", borderRadius: "50%", backgroundColor: meta.dot }} />
                            {meta.label}
                          </span>
                        </td>
                        <td style={tdStyle}>
                          <div style={{ fontWeight: 600, color: "#13243a", wordBreak: "break-all" }}>{item.url}</div>
                          {item.anchorText && <div style={{ fontSize: "12px", color: "#4b5d73" }}>Anchor: {item.anchorText}</div>}
                        </td>
                        <td style={tdStyle}>{item.kind === "external" ? "External" : "Internal"}</td>
                        <td style={tdStyle}>{item.status ?? "—"}</td>
                        <td style={tdStyle}>{item.reasons.join(", ")}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {fixPack && (
          <div style={{ padding: "20px", borderRadius: "14px", backgroundColor: "#d5e8fa" }}>
            <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 700, color: "#13243a" }}>Fix Pack preview</h3>
            {fixPack.ready ? (
              <>
                <p style={{ margin: "6px 0 0 0", fontSize: "14px", color: "#334155" }}>
                  {fixPack.issueCount === 0 ? "No problems found in these checks." : `${fixPack.issueCount} item(s) to fix or review.`} The paid pack contains:
                </p>
                <ul style={{ margin: "10px 0 0 0", paddingLeft: "20px", fontSize: "14px", lineHeight: 1.7, color: "#13243a" }}>
                  {fixPack.files.map((name) => (
                    <li key={name}>{name}</li>
                  ))}
                </ul>
              </>
            ) : (
              <p style={{ margin: "6px 0 0 0", fontSize: "14px", color: "#92400e" }}>{fixPack.reason}</p>
            )}
          </div>
        )}

        <BuyFixPackCard url={url} />
      </div>
    
      {(report || onpageLocal) && (
        <p style={{ margin: 0, padding: "16px clamp(16px, 3vw, 28px)", backgroundColor: "#d5e8fa" }}>
          Want us to make the changes for you? <a href="https://www.webseosolutions.net/#contact" style={{ fontWeight: 700 }}>Contact Web SEO Solutions</a>
        </p>
      )}
    </div>
  );
}

function FilterChip({ active, onClick, label }: { active: boolean; onClick: () => void; label: string }) {
  return (
    <button onClick={onClick} style={{ padding: "5px 11px", fontSize: "12px", fontWeight: 600, borderRadius: "999px", border: active ? "1px solid #13243a" : "1px solid #cbd5e1", backgroundColor: active ? "#13243a" : "#ffffff", color: active ? "#ffffff" : "#334155", cursor: "pointer" }}>
      {label}
    </button>
  );
}

const primaryBtn = (bg: string, disabled: boolean): React.CSSProperties => ({ minHeight: "44px", padding: "0 22px", fontSize: "16px", fontWeight: 700, color: "#ffffff", backgroundColor: bg, border: "none", borderRadius: "8px", cursor: disabled ? "not-allowed" : "pointer", opacity: disabled ? 0.6 : 1 });
const outlineBtn = (disabled: boolean): React.CSSProperties => ({ minHeight: "44px", padding: "0 16px", fontSize: "15px", fontWeight: 650, color: "#112d50", backgroundColor: "#ffffff", border: "1px solid #7d92aa", borderRadius: "8px", cursor: disabled ? "not-allowed" : "pointer", opacity: disabled ? 0.6 : 1 });
const metricCard: React.CSSProperties = { padding: "18px", borderRadius: "8px", backgroundColor: "#ffffff", border: "1px solid #c5d5e6" };
const metricLabel: React.CSSProperties = { fontSize: "15px", fontWeight: 650, color: "#4b5d73" };
const metricValue: React.CSSProperties = { marginTop: "8px", fontSize: "24px", fontWeight: 800, color: "#13243a" };
const metricSub: React.CSSProperties = { marginTop: "3px", fontSize: "13px", color: "#4b5d73" };
const thStyle: React.CSSProperties = { padding: "11px 14px", fontWeight: 700, color: "#334155", fontSize: "12px", textTransform: "uppercase", letterSpacing: "0.03em" };
const tdStyle: React.CSSProperties = { padding: "11px 14px", verticalAlign: "top", color: "#334155" };

