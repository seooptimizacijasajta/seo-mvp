"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import JSZip from "jszip";
import { API_BASE, normalizeUrl } from "../lib/api";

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
type Notice = { kind: "info" | "error" | "success"; text: string } | null;

const STORAGE_KEY = "fixPackTransaction";

let paddleScript: Promise<void> | null = null;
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

export function BuyFixPackCard({ url }: { url: string }) {
  const [busy, setBusy] = useState<"checkout" | "download" | null>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const [transactionId, setTransactionId] = useState("");
  const [showRestore, setShowRestore] = useState(false);
  const initialized = useRef(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        setTransactionId(saved);
        setShowRestore(true);
      }
    } catch {}
  }, []);

  const download = useCallback(async (id: string) => {
    const txn = id.trim();
    if (!txn) return;
    setBusy("download");
    setNotice({ kind: "info", text: "Checking the payment and preparing your files. This can take up to a minute." });
    try {
      let res: Response;
      // Paddle can need a few seconds to mark a new payment as paid.
      for (let attempt = 0; ; attempt++) {
        res = await fetch(`${API_BASE}/billing/fix-pack`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ transactionId: txn }),
        });
        if (res.status !== 402 || attempt >= 4) break;
        await new Promise((r) => setTimeout(r, 2500));
      }
      const data = await readJson(res);
      if (!res.ok) throw new Error(data.message || `The files could not be prepared (HTTP ${res.status}).`);

      const zip = new JSZip();
      for (const [name, content] of Object.entries(data.files as Record<string, string>)) zip.file(name, content);
      const blob = await zip.generateAsync({ type: "blob" });
      const host = new URL(data.targetUrl).hostname.replace(/^www\./, "");
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = `fix-pack-${host}.zip`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(link.href), 10000);
      setNotice({ kind: "success", text: `Your Fix Pack for ${host} has been downloaded.` });
    } catch (err: any) {
      setNotice({ kind: "error", text: err?.message || "The files could not be prepared." });
    } finally {
      setBusy(null);
    }
  }, []);

  const buy = async () => {
    if (!url.trim()) {
      setNotice({ kind: "error", text: "Enter your website address at the top first." });
      return;
    }
    const target = normalizeUrl(url);
    setBusy("checkout");
    setNotice({ kind: "info", text: `Checking that a Fix Pack can be made for ${target}` });
    try {
      const previewRes = await fetch(`${API_BASE}/audit/fix-pack`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: target }),
      });
      const preview = await readJson(previewRes);
      if (!previewRes.ok) throw new Error(preview.message || "The website could not be checked.");
      if (!preview.ready) throw new Error(preview.reason);

      const configRes = await fetch(`${API_BASE}/billing/config`, { cache: "no-store" });
      if (!configRes.ok) throw new Error("Checkout is not available yet. Please try again later.");
      const cfg: PaddleConfig = await configRes.json();

      await loadPaddleScript();
      if (!initialized.current) {
        if (cfg.environment === "sandbox") window.Paddle?.Environment?.set("sandbox");
        window.Paddle?.Initialize?.({
          token: cfg.clientToken,
          eventCallback: (event) => {
            const id = event.data?.transaction_id;
            if (event.name !== "checkout.completed" || !id) return;
            try {
              localStorage.setItem(STORAGE_KEY, id);
            } catch {}
            setTransactionId(id);
            setShowRestore(true);
            window.Paddle?.Checkout?.close?.();
            void download(id);
          },
        });
        initialized.current = true;
      }
      window.Paddle?.Checkout?.open({
        items: [{ priceId: cfg.priceId, quantity: 1 }],
        customData: { audit_url: preview.targetUrl },
        settings: { allowLogout: true },
      });
      setNotice(null);
    } catch (err: any) {
      setNotice({ kind: "error", text: err?.message || "Could not start the checkout." });
    } finally {
      setBusy(null);
    }
  };

  const colors = { info: "#334155", error: "#b91c1c", success: "#047857" };
  const button = (bg: string, fg: string): React.CSSProperties => ({ padding: "11px 16px", fontSize: "14px", fontWeight: 600, color: fg, backgroundColor: bg, border: "1px solid " + (bg === "#ffffff" ? "#cbd5e1" : bg), borderRadius: "10px", cursor: busy ? "not-allowed" : "pointer", opacity: busy ? 0.6 : 1 });

  return (
    <div style={{ marginTop: "20px", padding: "20px", borderRadius: "14px", backgroundColor: "#ffffff", border: "1px solid #e2e8f0" }}>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "16px" }}>
        <div style={{ flex: "1 1 260px" }}>
          <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 700, color: "#0f172a" }}>SEO Fix Pack ($29)</h3>
          <p style={{ margin: "4px 0 0 0", fontSize: "14px", color: "#475569" }}>
            For one website: an action plan, robots.txt, a sitemap draft, structured data, llms.txt, ai.txt and a broken link report. The ZIP downloads after payment.
          </p>
        </div>
        <button type="button" onClick={buy} disabled={busy !== null} style={button("#047857", "#ffffff")}>
          {busy === "checkout" ? "Checking..." : "Buy Fix Pack — $29"}
        </button>
      </div>

      {notice ? (
        <p role={notice.kind === "error" ? "alert" : "status"} style={{ margin: "12px 0 0 0", fontSize: "14px", color: colors[notice.kind], overflowWrap: "anywhere" }}>
          {notice.text}
        </p>
      ) : null}

      {showRestore ? (
        <div style={{ marginTop: "14px", display: "flex", flexWrap: "wrap", alignItems: "end", gap: "10px" }}>
          <label style={{ flex: "1 1 260px", fontSize: "13px", fontWeight: 600, color: "#334155" }}>
            Transaction ID. Keep it: it downloads your pack again.
            <input
              type="text"
              value={transactionId}
              onChange={(e) => setTransactionId(e.target.value)}
              placeholder="txn_..."
              style={{ display: "block", boxSizing: "border-box", width: "100%", marginTop: "6px", padding: "11px 12px", fontSize: "14px", borderRadius: "10px", border: "1px solid #cbd5e1", color: "#0f172a" }}
            />
          </label>
          <button type="button" onClick={() => download(transactionId)} disabled={busy !== null || !transactionId.trim()} style={button("#ffffff", "#0f172a")}>
            {busy === "download" ? "Preparing..." : "Download Fix Pack"}
          </button>
        </div>
      ) : (
        <button type="button" onClick={() => setShowRestore(true)} style={{ marginTop: "10px", padding: "6px 0", fontSize: "13px", color: "#334155", background: "none", border: "none", textDecoration: "underline", cursor: "pointer" }}>
          Already paid? Download again
        </button>
      )}
    </div>
  );
}
