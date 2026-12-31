"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { API_BASE, normalizeUrl } from "../lib/api";
import { type Baseline, type Report, compare, dateOf } from "../lib/report";
import checks from "../data/checks.json";
import { BuyFixPackCard } from "./BuyFixPackCard";
import { Findings, Sheet } from "./ReportView";

const TOTAL = checks.reduce((sum, g) => sum + g.checks.length, 0);
const STEPS = ["Opening the start page", "Reading robots.txt and the sitemap", "Reading pages, up to 25", "Checking the links", "Writing the report"];

export function AuditTool({ sample }: { sample: React.ReactNode }) {
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState(0);
  const [error, setError] = useState("");
  const [report, setReport] = useState<Report | null>(null);
  const [bought, setBought] = useState(false);
  const [first, setFirst] = useState<Baseline | null>(null);
  const deliver = useCallback((full: Report, before: Baseline | null) => {
    setReport(full);
    setFirst(before);
    setBought(true);
  }, []);
  const result = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!busy) return;
    setStep(0);
    const timer = setInterval(() => setStep((s) => s + 1), 4000);
    return () => clearInterval(timer);
  }, [busy]);

  useEffect(() => {
    if (report) result.current?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
  }, [report]);

  // Links from our WordPress plugin carry the address, so the visitor does not type it twice. The check still waits for the button.
  useEffect(() => {
    const site = new URLSearchParams(window.location.search).get("site");
    if (site && /^[^\s<>"']{4,200}$/.test(site)) setUrl((now) => now || site);
  }, []);

  const run = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!url.trim()) return setError("Enter your website address first.");
    const target = normalizeUrl(url);
    setUrl(target);
    setError("");
    setBusy(true);
    try {
      const res = await fetch(`${API_BASE}/audit/site`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url: target }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || `The check did not finish (HTTP ${res.status}). Try again in a moment.`);
      setBought(false);
      setFirst(null);
      setReport(data.report);
    } catch (err: any) {
      setError(err instanceof TypeError ? "The check could not be reached. Look at your connection and try again." : err?.message || "The check did not finish. Try again in a moment.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <section className="hero">
        <div className="wrap hero-grid">
          <div className="hero-text">
            <h1>Check what is holding your website back in Google search</h1>
            <p className="lead">{TOTAL} checks on up to 25 pages: technical SEO, content, structure, AI search, security and local SEO. The score and the three main problems are free.</p>
            <form onSubmit={run} noValidate>
              <label htmlFor="site">Website address</label>
              <div className="field">
                <input id="site" type="text" inputMode="url" autoComplete="url" placeholder="example.com" value={url} onChange={(e) => setUrl(e.target.value)} disabled={busy} />
                <button type="submit" disabled={busy}>{busy ? "Checking..." : "Check my site"}</button>
              </div>
              {error ? <p role="alert" className="form-error">{error}</p> : null}
              {busy ? <p role="status" className="form-status"><i aria-hidden="true" />{step < 8 ? `${STEPS[Math.min(step, STEPS.length - 1)]}. This can take up to a minute or two.` : "Still working. Your site answers a little slowly, so we take our time to read it properly. Please keep this page open."}</p> : null}
              {!busy && !error ? <p className="form-note">No sign-up. Check only sites you own or may check.</p> : null}
            </form>
          </div>
          <div className="hero-sheet">{sample}</div>
        </div>
      </section>

      <div className="wrap" ref={result} style={{ scrollMarginTop: "12px" }}>
        {report ? (
          <section className="result" aria-label={`Report for ${report.host}`}>
            {bought && !first ? <p role="status" className="notice success">Your Fix Pack has been downloaded. The full report is below.</p> : null}
            <h2>Report for {report.host}</h2>
            {first ? <Progress first={first} now={report} /> : null}
            <Sheet report={report} />
            {report.pagesFound > report.pagesRead ? <p className="quiet">{report.pagesRead} of at least {report.pagesFound} pages were read. {report.pagesRead < (bought ? 200 : 25) ? "The site or the time limit stopped the rest." : bought ? "The Fix Pack reads up to 200." : "The free check reads up to 25, the Fix Pack up to 200."}</p> : null}
            <Findings report={report}>
              {bought ? null : <BuyFixPackCard report={report} onDelivered={deliver} />}
            </Findings>
          </section>
        ) : null}
        {!report || bought ? <BuyFixPackCard report={null} onDelivered={deliver} /> : null}
      </div>
    </>
  );
}

function Progress({ first, now }: { first: Baseline; now: Report }) {
  const { fixed, better, worse, left } = compare(first, now);
  const list = (title: string, items: { id: string; title: string }[], mark: string) =>
    items.length ? (
      <div>
        <h3>{title}</h3>
        <ul className="results">{items.map((c) => <li key={c.id}><i className={mark} aria-hidden="true" /><span>{c.title}</span></li>)}</ul>
      </div>
    ) : null;
  return (
    <div className="progress" role="status">
      <p className="progress-score"><span>{first.score}</span> on {dateOf(first.at)}, <strong>{now.score}</strong> now</p>
      <p>{fixed.length} {fixed.length === 1 ? "problem" : "problems"} fixed, {left} left.{!fixed.length && !better.length && !worse.length ? " Nothing has changed since the first check. If you did change something, clear the cache of your site and check again." : ""}</p>
      {list("Fixed", fixed, "pass")}
      {list("Better, but not done", better, "warn")}
      {list("New or worse", worse, "fail")}
      <p className="quiet">A check can read other pages than last time, so a small difference is normal.</p>
    </div>
  );
}
