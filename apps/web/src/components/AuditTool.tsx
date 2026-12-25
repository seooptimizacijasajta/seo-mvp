"use client";

import React, { useEffect, useRef, useState } from "react";
import { API_BASE, normalizeUrl } from "../lib/api";
import type { Report } from "../lib/report";
import { BuyFixPackCard } from "./BuyFixPackCard";
import { Findings, Sheet } from "./ReportView";

const STEPS = ["Opening the start page", "Reading robots.txt and the sitemap", "Reading pages, up to 25", "Checking the links", "Writing the report"];

export function AuditTool({ sample }: { sample: React.ReactNode }) {
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState(0);
  const [error, setError] = useState("");
  const [report, setReport] = useState<Report | null>(null);
  const [bought, setBought] = useState(false);
  const result = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!busy) return;
    setStep(0);
    const timer = setInterval(() => setStep((s) => Math.min(s + 1, STEPS.length - 1)), 4000);
    return () => clearInterval(timer);
  }, [busy]);

  useEffect(() => {
    if (report) result.current?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
  }, [report]);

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
            <p className="lead">55 checks on up to 25 pages: technical SEO, content, AI search, security and local SEO. The score and the three main problems are free.</p>
            <form onSubmit={run} noValidate>
              <label htmlFor="site">Website address</label>
              <div className="field">
                <input id="site" type="text" inputMode="url" autoComplete="url" placeholder="example.com" value={url} onChange={(e) => setUrl(e.target.value)} disabled={busy} />
                <button type="submit" disabled={busy}>{busy ? "Checking..." : "Check my site"}</button>
              </div>
              {error ? <p role="alert" className="form-error">{error}</p> : null}
              {busy ? <p role="status" className="form-status"><i aria-hidden="true" />{STEPS[step]}. This can take up to a minute or two.</p> : null}
              {!busy && !error ? <p className="form-note">No sign-up. Check only sites you own or may check.</p> : null}
            </form>
          </div>
          <div className="hero-sheet">{sample}</div>
        </div>
      </section>

      <div className="wrap" ref={result} style={{ scrollMarginTop: "12px" }}>
        {report ? (
          <section className="result" aria-label={`Report for ${report.host}`}>
            {bought ? <p role="status" className="notice success">Your Fix Pack has been downloaded. The full report is below.</p> : null}
            <h2>Report for {report.host}</h2>
            <Sheet report={report} />
            {report.pagesFound > report.pagesRead ? <p className="quiet">{report.pagesRead} of at least {report.pagesFound} pages were read. {report.pagesRead < 25 ? "The site or the time limit stopped the rest." : "One check reads up to 25."}</p> : null}
            <Findings report={report}>
              {bought ? null : <BuyFixPackCard report={report} onDelivered={(full) => { setReport(full); setBought(true); }} />}
            </Findings>
          </section>
        ) : null}
        {!report || bought ? <BuyFixPackCard report={null} onDelivered={(full) => { setReport(full); setBought(true); }} /> : null}
      </div>
    </>
  );
}
