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
      if (!res.ok) throw new Error(`On-Page / Local error: HTTP ${res.status}`);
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
      if (!res.ok) throw new Error(`Backlink check error: HTTP ${res.status}`);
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
      if (!res.ok) throw new Error(`CSV download error: HTTP ${res.status}`);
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
    () => getCrawlBlockMessage(onpageLocal?.status ?? report?.status, onpageLocal?.blockedReason),
    [onpageLocal?.status, onpageLocal?.blockedReason, report?.status]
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
    if (report && !crawlBlockMessage && !report.hasLlmsTxt) score -= 15;
    if (backlinks) score -= Math.min(backlinks.summary.red * 5, 25);
    if (onpageLocal) {
      if (!onpageLocal.onPage.title) score -= 10;
      if (!onpageLocal.onPage.metaDescription) score -= 10;
      if (onpageLocal.onPage.h1Count === 0) score -= 10;
    }
    return Math.max(0, Math.min(100, score));
  }, [report, onpageLocal, backlinks, crawlBlockMessage]);

  return (
    <div style={{ fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif", maxWidth: "1040px", margin: "0 auto", borderRadius: "20px", overflow: "hidden", backgroundColor: "#ffffff", border: "1px solid #e2e8f0", boxShadow: "0 20px 50px rgba(15, 23, 42, 0.08)" }}>
      <div style={{ background: "linear-gradient(135deg, #0f172a 0%, #1e293b 55%, #1d4ed8 100%)", color: "#ffffff", padding: "24px 28px", display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: "16px" }}>
        <div>
          <div style={{ display: "inline-flex", alignItems: "center", gap: "8px", padding: "4px 10px", borderRadius: "999px", backgroundColor: "rgba(255,255,255,0.12)", fontSize: "12px", fontWeight: 600, marginBottom: "8px" }}>
            <span style={{ width: "7px", height: "7px", borderRadius: "50%", backgroundColor: "#34d399" }} />
            SEO & AI Readiness Engine
          </div>
          <h2 style={{ margin: 0, fontSize: "24px", fontWeight: 800, letterSpacing: "-0.02em" }}>Audit, Link Check & Fix Pack</h2>
          <p style={{ margin: "6px 0 0 0", fontSize: "14px", color: "#cbd5e1" }}>Fast technical site audit, On-Page & Local SEO checks, a check of the links on your page, and a ready-made Fix Pack.</p>
        </div>

        {healthScore !== null && (
          <div style={{ padding: "12px 18px", borderRadius: "14px", backgroundColor: "rgba(15, 23, 42, 0.45)", border: "1px solid rgba(255,255,255,0.16)", textAlign: "right" }}>
            <div style={{ fontSize: "11px", textTransform: "uppercase", letterSpacing: "0.06em", color: "#94a3b8", fontWeight: 700 }}>Health Score</div>
            <div style={{ fontSize: "28px", fontWeight: 800, color: healthScore >= 75 ? "#34d399" : healthScore >= 45 ? "#fbbf24" : "#f87171" }}>{healthScore}/100</div>
          </div>
        )}
      </div>

      <div style={{ padding: "24px 28px", backgroundColor: "#f8fafc" }}>
        <div style={{ backgroundColor: "#ffffff", padding: "16px", borderRadius: "14px", border: "1px solid #e2e8f0", marginBottom: "18px" }}>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "10px" }}>
            <input
              type="text"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://example.com"
              className="seo-url-input"
              style={{ flex: "1 1 260px", padding: "12px 14px", fontSize: "14px", borderRadius: "10px", border: "1px solid #cbd5e1", color: "#0f172a", backgroundColor: "#ffffff", outline: "none" }}
            />
            <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
              <span style={{ fontSize: "12px", fontWeight: 600, color: "#64748b" }}>Max</span>
              <input
                type="number"
                min={1}
                max={300}
                value={maxLinks}
                onChange={(e) => setMaxLinks(Number(e.target.value))}
                style={{ width: "74px", padding: "12px 10px", fontSize: "14px", borderRadius: "10px", border: "1px solid #cbd5e1", textAlign: "center", color: "#0f172a" }}
              />
            </div>
            <button onClick={runQuickAudit} disabled={loading} style={primaryBtn("#0f172a", loading)}>{activeAction === "audit" ? "Scanning..." : "Quick Audit"}</button>
            <button onClick={runOnpageLocal} disabled={loading} style={primaryBtn("#0d9488", loading)}>{activeAction === "onpage" ? "Checking..." : "On-Page / Local"}</button>
            <button onClick={runBacklinksCheck} disabled={loading} style={primaryBtn("#7c3aed", loading)}>{activeAction === "backlinks" ? "Checking..." : "Page Links"}</button>
            <button onClick={downloadCsv} disabled={loading} style={outlineBtn(loading)}>{activeAction === "csv" ? "Exporting..." : "Broken Links CSV"}</button>
            <button onClick={previewFixPack} disabled={loading} style={primaryBtn("#2563eb", loading)}>{activeAction === "fixpack" ? "Checking..." : "Preview Fix Pack"}</button>
          </div>
        </div>

        <style>{`.seo-url-input::placeholder { color: #94a3b8; opacity: 1; } .seo-url-input:focus { border-color: #2563eb !important; box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.14); }`}</style>

        {error && <div role="alert" style={{ padding: "12px 16px", marginBottom: "18px", borderRadius: "12px", backgroundColor: "#fef2f2", border: "1px solid #fecaca", color: "#b91c1c", fontSize: "14px", fontWeight: 500 }}>{error}</div>}

        {crawlBlockMessage && (
          <div style={{ padding: "14px 16px", marginBottom: "18px", borderRadius: "12px", backgroundColor: "#fffbeb", border: "1px solid #fcd34d", color: "#92400e", fontSize: "14px", fontWeight: 600 }}>
            ⚠ {crawlBlockMessage} — HTML crawl was blocked, so some fields may be empty.
          </div>
        )}

        {report && (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "14px", marginBottom: "20px" }}>
            <div style={metricCard}><div style={metricLabel}>TTFB / Status</div><div style={metricValue}>{report.ttfbMs ?? "—"} ms</div><div style={metricSub}>HTTP {report.status ?? "—"}</div></div>
            <div style={metricCard}><div style={metricLabel}>Broken Links</div><div style={{ ...metricValue, color: (report.brokenLinksCount ?? 0) > 0 ? "#dc2626" : "#059669" }}>{crawlBlockMessage ? "—" : report.brokenLinksCount ?? 0}</div><div style={metricSub}>Errors detected</div></div>
            <div style={metricCard}><div style={metricLabel}>llms.txt</div><div style={{ ...metricValue, color: report.hasLlmsTxt ? "#059669" : "#d97706" }}>{crawlBlockMessage ? "—" : report.hasLlmsTxt ? "YES" : "NO"}</div><div style={metricSub}>AI index file</div></div>
          </div>
        )}

        {onpageLocal && (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: "14px", marginBottom: "20px" }}>
            <div style={metricCard}>
              <div style={metricLabel}>On-Page SEO</div>
              <div style={{ marginTop: "10px", fontSize: "13px", color: "#334155", lineHeight: 1.7 }}>
                <div><strong>Title:</strong> {onpageLocal.onPage.title || "Missing"} ({onpageLocal.onPage.titleLength} chars)</div>
                <div><strong>Meta Description:</strong> {onpageLocal.onPage.metaDescription || "Missing"} ({onpageLocal.onPage.metaDescriptionLength} chars)</div>
                <div><strong>H1 Count:</strong> {onpageLocal.onPage.h1Count} {onpageLocal.onPage.h1Preview[0] ? `— "${onpageLocal.onPage.h1Preview[0]}"` : ""}</div>
                <div><strong>Canonical:</strong> {onpageLocal.onPage.canonical || "Missing"}</div>
                <div><strong>Images Missing Alt:</strong> {onpageLocal.onPage.missingAltImages} / {onpageLocal.onPage.totalImages}</div>
              </div>
            </div>

            <div style={metricCard}>
              <div style={metricLabel}>Local SEO & Crawl Signals</div>
              <div style={{ marginTop: "10px", fontSize: "13px", color: "#334155", lineHeight: 1.7 }}>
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
          <div style={{ marginBottom: "20px", padding: "20px", borderRadius: "14px", backgroundColor: "#ffffff", border: "1px solid #e2e8f0" }}>
            <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: "12px", marginBottom: "14px" }}>
              <div>
                <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 700, color: "#0f172a" }}>Links on this page ({backlinks.summary.total})</h3>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", marginTop: "8px" }}>
                  <FilterChip active={riskFilter === "all"} onClick={() => setRiskFilter("all")} label={`All (${backlinks.summary.total})`} />
                  <FilterChip active={riskFilter === "red"} onClick={() => setRiskFilter("red")} label={`🔴 Risky (${backlinks.summary.red})`} />
                  <FilterChip active={riskFilter === "yellow"} onClick={() => setRiskFilter("yellow")} label={`🟡 Medium (${backlinks.summary.yellow})`} />
                  <FilterChip active={riskFilter === "green"} onClick={() => setRiskFilter("green")} label={`🟢 Safe (${backlinks.summary.green})`} />
                </div>
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
                <button onClick={() => downloadTextFile(backlinks.csv, "page-links.csv", "text/csv")} style={outlineBtn(false)}>Download page-links.csv</button>
              </div>
            </div>

            <div style={{ overflowX: "auto", maxHeight: "420px", border: "1px solid #e2e8f0", borderRadius: "12px", backgroundColor: "#fff" }}>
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
                      <tr key={`${item.url}-${idx}`} style={{ borderTop: "1px solid #e2e8f0" }}>
                        <td style={tdStyle}>
                          <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", padding: "3px 9px", borderRadius: "999px", backgroundColor: meta.bg, color: meta.text, border: `1px solid ${meta.border}`, fontWeight: 600, fontSize: "12px" }}>
                            <span style={{ width: "8px", height: "8px", borderRadius: "50%", backgroundColor: meta.dot }} />
                            {meta.label}
                          </span>
                        </td>
                        <td style={tdStyle}>
                          <div style={{ fontWeight: 600, color: "#0f172a", wordBreak: "break-all" }}>{item.url}</div>
                          {item.anchorText && <div style={{ fontSize: "12px", color: "#64748b" }}>Anchor: {item.anchorText}</div>}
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
          <div style={{ padding: "20px", borderRadius: "14px", backgroundColor: "#eff6ff", border: "1px solid #bfdbfe" }}>
            <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 700, color: "#0f172a" }}>Fix Pack preview</h3>
            {fixPack.ready ? (
              <>
                <p style={{ margin: "6px 0 0 0", fontSize: "14px", color: "#334155" }}>
                  {fixPack.issueCount === 0 ? "No problems found in these checks." : `${fixPack.issueCount} item(s) to fix or review.`} The paid pack contains:
                </p>
                <ul style={{ margin: "10px 0 0 0", paddingLeft: "20px", fontSize: "14px", lineHeight: 1.7, color: "#0f172a" }}>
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
    
      {(Boolean((typeof report !== "undefined" && (report as any)?.brokenLinks?.length > 0)) ||
        Boolean(typeof crawlBlockMessage !== "undefined" && crawlBlockMessage) ||
        Boolean(typeof report !== "undefined" && typeof (report as any)?.score === "number" && (report as any).score < 75)) && (
        <div className="mt-4 rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 text-sm">
          <p className="font-semibold">
            Želite da mi ručno popravimo ove greške i dublje ispitamo sajt?
          </p>
          <p className="mt-1 opacity-90">
            Pored $29 Fix Pack-a radimo ručnu SEO sanaciju, provjeru toksičnih linkova,
            optimizaciju brzine/TTFB-a, indeksiranje i brzi hosting.
          </p>
          <a
            href={`https://webseosolutions.net/?auditUrl=${encodeURIComponent(
              report?.url
                ? report.url
                : typeof window !== "undefined"
                  ? window.location.href
                  : ""
            )}`}
            target="_blank"
            rel="noreferrer"
            className="mt-3 inline-block rounded bg-amber-500 px-3 py-1.5 font-medium text-black"
          >
            Zatraži ručnu SEO popravku
          </a>
        </div>
      )}
</div>
  );
}

function FilterChip({ active, onClick, label }: { active: boolean; onClick: () => void; label: string }) {
  return (
    <button onClick={onClick} style={{ padding: "5px 11px", fontSize: "12px", fontWeight: 600, borderRadius: "999px", border: active ? "1px solid #0f172a" : "1px solid #cbd5e1", backgroundColor: active ? "#0f172a" : "#ffffff", color: active ? "#ffffff" : "#334155", cursor: "pointer" }}>
      {label}
    </button>
  );
}

const primaryBtn = (bg: string, disabled: boolean): React.CSSProperties => ({ padding: "11px 16px", fontSize: "14px", fontWeight: 600, color: "#ffffff", backgroundColor: bg, border: "none", borderRadius: "10px", cursor: disabled ? "not-allowed" : "pointer", opacity: disabled ? 0.6 : 1 });
const outlineBtn = (disabled: boolean): React.CSSProperties => ({ padding: "11px 15px", fontSize: "14px", fontWeight: 600, color: "#0f172a", backgroundColor: "#ffffff", border: "1px solid #cbd5e1", borderRadius: "10px", cursor: disabled ? "not-allowed" : "pointer", opacity: disabled ? 0.6 : 1 });
const metricCard: React.CSSProperties = { padding: "18px", borderRadius: "14px", backgroundColor: "#ffffff", border: "1px solid #e2e8f0", boxShadow: "0 2px 8px rgba(15, 23, 42, 0.03)" };
const metricLabel: React.CSSProperties = { fontSize: "12px", fontWeight: 700, color: "#64748b", textTransform: "uppercase", letterSpacing: "0.04em" };
const metricValue: React.CSSProperties = { marginTop: "8px", fontSize: "24px", fontWeight: 800, color: "#0f172a" };
const metricSub: React.CSSProperties = { marginTop: "3px", fontSize: "13px", color: "#64748b" };
const thStyle: React.CSSProperties = { padding: "11px 14px", fontWeight: 700, color: "#334155", fontSize: "12px", textTransform: "uppercase", letterSpacing: "0.03em" };
const tdStyle: React.CSSProperties = { padding: "11px 14px", verticalAlign: "top", color: "#334155" };

