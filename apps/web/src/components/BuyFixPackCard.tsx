"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import JSZip from "jszip";
import { API_BASE } from "../lib/api";
import { type Baseline, type Report, baselineOf, problemsOf } from "../lib/report";

type PaddleEvent = { name?: string; data?: { transaction_id?: string } };

declare global {
  interface Window {
    Paddle?: {
      Environment?: { set: (env: "sandbox" | "production") => void };
      Initialize?: (opts: { token: string; eventCallback?: (event: PaddleEvent) => void }) => void;
      Checkout?: {
        open: (opts: {
          items: Array<{ priceId: string; quantity: number }>;
          customData?: Record<string, string>;
          settings?: Record<string, unknown>;
        }) => void;
        close?: () => void;
      };
    };
  }
}

type PaddleConfig = { environment: "sandbox" | "production"; clientToken: string; priceId: string };
type Step = { read: number; of: number; step: "pages" | "links" | "files" };
type Notice = { kind: "info" | "error" | "success"; text: string; done?: number } | null;

/** Tells a waiting buyer what is really happening, and that nothing is stuck. */
function waiting({ read, of, step }: Step): Notice {
  if (step === "links") return { kind: "info", done: 0.9, text: `All ${read} pages are read. Now we check the links on them. Almost there.` };
  if (step === "files") return { kind: "info", done: 0.97, text: "Writing your report and files. Just a moment." };
  if (!read) return { kind: "info", done: 0.02, text: "Opening your website. We check every page properly, so a large site can take a few minutes. Your payment is safe, please keep this page open." };
  return { kind: "info", done: Math.max(0.03, 0.85 * (read / Math.max(of, read))), text: `${read} of ${Math.max(of, read)} pages read. We check every page properly, so a large site can take a few minutes. Your payment is safe, please keep this page open.` };
}

const STORAGE_KEY = "fixPackTransaction";

type SavedPurchase = { id: string; host: string; first?: Baseline; wordpress?: boolean };

function readSaved(): SavedPurchase | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    if (raw.startsWith("txn_")) return { id: raw, host: "" }; // saved before the website was stored
    const value = JSON.parse(raw);
    return typeof value?.id === "string" ? { id: value.id, host: String(value.host || ""), wordpress: value.wordpress === true, first: value.first?.states ? value.first : undefined } : null;
  } catch {
    return null;
  }
}

function writeSaved(value: SavedPurchase | null) {
  try {
    if (value) localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
    else localStorage.removeItem(STORAGE_KEY);
  } catch {}
}

type PluginFiles = Record<string, string>;

/** WordPress wants all files inside one folder of the ZIP. */
async function pluginZip(files: PluginFiles): Promise<Blob> {
  const zip = new JSZip();
  for (const [name, content] of Object.entries(files)) zip.file(`web-seo-fix-pack/${name}`, content);
  return zip.generateAsync({ type: "blob", compression: "DEFLATE" });
}

function saveFile(blob: Blob, name: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}

const hostOf = (address: string) => new URL(address).hostname.replace(/^www\./, "");

let paddleScript: Promise<void> | null = null;
// Paddle is set up once per page, so the current card registers what happens after a payment.
let paddleReady = false;
let onPaid: (id: string) => void = () => {};
function loadPaddleScript(): Promise<void> {
  if (window.Paddle?.Checkout) return Promise.resolve();
  paddleScript ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://cdn.paddle.com/paddle/v2/paddle.js";
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      script.remove();
      paddleScript = null;
      reject(new Error("The payment window could not load. Turn off your ad blocker for this page and try again."));
    };
    document.head.appendChild(script);
  });
  return paddleScript;
}

async function readJson(res: Response): Promise<any> {
  return res.json().catch(() => ({}));
}

/** Reads the answer line by line: first how far the check is, in the end the result. */
async function readPack(res: Response, onStep: (step: Step) => void): Promise<any> {
  if (!res.body || !(res.headers.get("content-type") || "").includes("ndjson")) return readJson(res);
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let text = "";
  let last: any = null;
  const take = (line: string) => {
    if (!line.trim()) return;
    last = JSON.parse(line);
    if (typeof last.read === "number") onStep(last);
  };
  for (;;) {
    const { done, value } = await reader.read();
    text += done ? decoder.decode() : decoder.decode(value, { stream: true });
    const lines = text.split("\n");
    text = lines.pop()!;
    lines.forEach(take);
    if (done) break;
  }
  take(text);
  if (!last?.targetUrl && !last?.message) throw new Error("The connection was lost. Your payment is safe: press the download button to try again.");
  return last;
}

/** With a report: the offer for that website. Without one: only the way back to an earlier purchase. */
export function BuyFixPackCard({ report, onDelivered }: { report: Report | null; onDelivered: (report: Report, first: Baseline | null) => void }) {
  const [busy, setBusy] = useState<"checkout" | "download" | "recheck" | "plugin" | null>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const [transactionId, setTransactionId] = useState("");
  const [showRestore, setShowRestore] = useState(false);
  const [saved, setSaved] = useState<SavedPurchase | null>(null);
  const checkoutHost = useRef("");
  const plugin = useRef<{ id: string; files: PluginFiles } | null>(null);

  useEffect(() => {
    setSaved(readSaved());
  }, []);

  const download = useCallback(async (id: string, want: "download" | "recheck" | "plugin" = "download") => {
    const recheck = want === "recheck";
    const txn = id.trim();
    if (!txn) return;
    const pluginDone = () => setNotice({ kind: "success", text: "The plugin has been downloaded. Do not unpack it. In WordPress open Plugins, Add New, Upload Plugin, choose the file and activate it. Then open SEO Fix Pack in the menu. Make a backup first." });
    if (want === "plugin" && plugin.current?.id === txn) {
      saveFile(await pluginZip(plugin.current.files), "web-seo-fix-pack.zip");
      pluginDone();
      return;
    }
    setBusy(want);
    setNotice({ kind: "info", text: recheck ? "Reading your website again, up to 200 pages. A large site can take a few minutes." : "Checking the payment. Then we read your website, up to 200 pages. A large site can take a few minutes, so keep this page open." });
    try {
      let res: Response;
      // Paddle can need a few seconds to mark a new payment as paid.
      for (let attempt = 0; ; attempt++) {
        res = await fetch(`${API_BASE}/billing/fix-pack`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ transactionId: txn, recheck, stream: true }),
        });
        if (res.status !== 402 || attempt >= 4) break;
        await new Promise((r) => setTimeout(r, 2500));
      }
      const data = await readPack(res, (step) => setNotice(waiting(step)));
      if (!res.ok || !data.targetUrl) throw new Error(data.message || `The files could not be prepared (HTTP ${res.status}).`);

      const host = hostOf(data.targetUrl);
      const old = readSaved();
      const first = old?.id === txn && old.first ? old.first : baselineOf(data.report);
      const purchase = { id: txn, host, first, wordpress: data.report?.wordpress === true };
      if (data.wpPlugin) plugin.current = { id: txn, files: data.wpPlugin };
      writeSaved(purchase);
      setSaved(purchase);
      setTransactionId("");
      setShowRestore(false);
      if (recheck) {
        setNotice(null);
        onDelivered(data.report, first);
        return;
      }
      if (want === "plugin") {
        if (!data.wpPlugin) throw new Error("The plugin could not be prepared. Please try again in a few minutes.");
        saveFile(await pluginZip(data.wpPlugin), "web-seo-fix-pack.zip");
        pluginDone();
        onDelivered(data.report, null);
        return;
      }

      const zip = new JSZip();
      for (const [name, content] of Object.entries(data.files as Record<string, string>)) zip.file(name, content);
      zip.file("seo-report.pdf", await (await import("../lib/pdf")).reportPdf(data.report));
      if (purchase.wordpress && data.wpPlugin) zip.file("web-seo-fix-pack.zip", await pluginZip(data.wpPlugin));
      saveFile(await zip.generateAsync({ type: "blob" }), `fix-pack-${host}.zip`);
      setNotice({ kind: "success", text: `Your Fix Pack for ${host} has been downloaded. The full report is also open on this page.${purchase.wordpress ? " Your site runs on WordPress, so you can also download the plugin below." : ""}` });
      onDelivered(data.report, null);
    } catch (err: any) {
      setNotice({ kind: "error", text: err?.message || "The files could not be prepared." });
    } finally {
      setBusy(null);
    }
  }, [onDelivered]);

  const buy = async () => {
    if (!report) return;
    setBusy("checkout");
    setNotice(null);
    try {
      const configRes = await fetch(`${API_BASE}/billing/config`, { cache: "no-store" });
      if (!configRes.ok) throw new Error("Checkout is not available yet. Please try again later.");
      const cfg: PaddleConfig = await configRes.json();

      await loadPaddleScript();
      onPaid = (id) => {
        const purchase = { id, host: checkoutHost.current };
        writeSaved(purchase);
        setSaved(purchase);
        window.Paddle?.Checkout?.close?.();
        void download(id);
      };
      if (!paddleReady) {
        if (cfg.environment === "sandbox") window.Paddle?.Environment?.set("sandbox");
        window.Paddle?.Initialize?.({
          token: cfg.clientToken,
          eventCallback: (event) => {
            const id = event.data?.transaction_id;
            if (event.name === "checkout.completed" && id) onPaid(id);
          },
        });
        paddleReady = true;
      }
      checkoutHost.current = hostOf(report.targetUrl);
      window.Paddle?.Checkout?.open({
        items: [{ priceId: cfg.priceId, quantity: 1 }],
        customData: { audit_url: report.targetUrl },
        settings: { allowLogout: true },
      });
      setNotice(null);
    } catch (err: any) {
      setNotice({ kind: "error", text: err?.message || "Could not start the checkout." });
    } finally {
      setBusy(null);
    }
  };

  const left = report ? problemsOf(report).length : 0;

  return (
    <div className={report ? "offer" : "restore"}>
      {report ? (
        <>
          <div className="offer-top">
            <div>
              <h3>SEO Fix Pack for {report.host}</h3>
              <p>{left ? `All ${left} problems explained, with the pages concerned, the fix and the files to do it.` : "The full report and the files, for your records or your developer."}</p>
            </div>
            <p className="offer-price"><strong>$29</strong> once</p>
          </div>
          <ul className="offer-list">
            {report.wordpress ? <li><strong>Plugin for your WordPress site</strong>, made from this report: turn on the fixes with a button</li> : null}
            {report.pagesFound > report.pagesRead ? <li><strong>A check of up to 200 pages.</strong> The free check read {report.pagesRead} of at least {report.pagesFound}</li> : null}
            <li>PDF report to read or send to your developer</li>
            <li>Action plan, in order of importance</li>
            <li>AI fix file for ChatGPT, Claude or Cursor</li>
            <li>Structured data, robots.txt, security headers and a local SEO plan</li>
            <li>Tables of all pages read and all broken links</li>
          </ul>
          <div className="offer-go">
            <button type="button" className="buy" onClick={buy} disabled={busy !== null}>{busy === "checkout" ? "Opening the checkout..." : "Get the Fix Pack for $29"}</button>
            <a href="/sample-report">See a sample first</a>
          </div>
          <p className="quiet">One-time payment through Paddle, tax may apply. By buying you accept the <a href="/terms">terms</a>. You can ask for a <a href="/refunds">refund</a> within 14 days.</p>
        </>
      ) : null}

      {notice ? <p role={notice.kind === "error" ? "alert" : "status"} className={`notice ${notice.kind}`}>{notice.text}</p> : null}
      {notice?.done ? <div className="bar" aria-hidden="true"><i style={{ width: `${Math.round(notice.done * 100)}%` }} /></div> : null}

      {saved ? (
        <div className="saved">
          <p><strong>Your purchase{saved.host ? ` for ${saved.host}` : ""}</strong></p>
          <p className="quiet">Made some changes? Check again and see what is fixed. New checks and downloads work for 30 days after the purchase. Keep the transaction ID to use it on another device: {saved.id}</p>
          <div className="offer-go">
            <button type="button" className="buy" onClick={() => download(saved.id, "recheck")} disabled={busy !== null}>{busy === "recheck" ? "Checking again..." : "Check again and compare"}</button>
            <button type="button" className="plain" onClick={() => download(saved.id)} disabled={busy !== null}>{busy === "download" ? "Preparing..." : `Download again${saved.host ? ` for ${saved.host}` : ""}`}</button>
            <button type="button" className={saved.wordpress ? "plain" : "link"} onClick={() => download(saved.id, "plugin")} disabled={busy !== null}>{busy === "plugin" ? "Preparing..." : saved.wordpress ? "Download the WordPress plugin" : "Site on WordPress? Download the plugin"}</button>
            <button
              type="button"
              className="link"
              disabled={busy !== null}
              onClick={() => {
                writeSaved(null);
                setSaved(null);
                setNotice({ kind: "info", text: "Removed from this browser. The transaction ID still works for 30 days after the purchase." });
              }}
            >
              Remove from this browser
            </button>
          </div>
        </div>
      ) : null}

      {showRestore ? (
        <div className="restore-form">
          <label>
            Transaction ID from your purchase
            <input type="text" value={transactionId} onChange={(e) => setTransactionId(e.target.value)} placeholder="txn_..." />
          </label>
          <button type="button" className="plain" onClick={() => download(transactionId)} disabled={busy !== null || !transactionId.trim()}>{busy === "download" ? "Preparing..." : "Download Fix Pack"}</button>
        </div>
      ) : (
        <button type="button" className="link" onClick={() => setShowRestore(true)}>Already paid? Enter the transaction ID</button>
      )}
    </div>
  );
}
