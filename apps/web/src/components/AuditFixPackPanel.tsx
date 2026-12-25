"use client";

import React, { useState } from "react";

declare global {
  interface Window {
    Paddle?: {
      Environment?: { set: (env: "sandbox" | "production") => void };
      Initialize?: (opts: { token: string }) => void;
      Checkout?: {
        open: (opts: { items: Array<{ priceId: string; quantity: number }> }) => void;
      };
    };
  }
}

type PaddleConfig = {
  provider: string;
  environment: "sandbox" | "production";
  clientToken: string;
  priceId: string;
};

function loadPaddleScript(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (window.Paddle?.Checkout) return resolve();
    const existing = document.querySelector('script[data-paddle-js="v2"]') as HTMLScriptElement | null;
    if (existing) {
      existing.addEventListener("load", () => resolve(), { once: true });
      existing.addEventListener("error", () => reject(new Error("Paddle script load failed")), { once: true });
      return;
    }
    const script = document.createElement("script");
    script.src = "https://cdn.paddle.com/paddle/v2/paddle.js";
    script.async = true;
    script.dataset.paddleJs = "v2";
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Paddle script load failed"));
    document.head.appendChild(script);
  });
}

export default function AuditFixPackPanel({ auditId }: { auditId?: string }) {
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const handleCheckout = async () => {
    setLoading(true);
    setStatusMsg(null);
    try {
      const apiUrl = (process.env.NEXT_PUBLIC_API_URL || "https://webseosolutions-api.vercel.app").replace(/\/$/, "");
      let cfg: PaddleConfig | null = null;

      const res = await fetch(`${apiUrl}/billing/config`, { cache: "no-store" });
      if (res.ok) {
        cfg = await res.json();
      } else {
        const envToken = process.env.NEXT_PUBLIC_PADDLE_CLIENT_TOKEN || "";
        const envPrice = process.env.NEXT_PUBLIC_PADDLE_PRICE_FIX_PACK || "";
        const envMode = process.env.NEXT_PUBLIC_PADDLE_ENV === "production" ? "production" : "sandbox";
        if (envToken && envPrice) {
          cfg = { provider: "paddle", environment: envMode, clientToken: envToken, priceId: envPrice };
        }
      }

      if (!cfg?.clientToken || !cfg?.priceId) {
        setStatusMsg("Paddle jos nije konfigurisan na API-ju (dodaj PADDLE_CLIENT_TOKEN i PADDLE_PRICE_FIX_PACK).");
        return;
      }

      await loadPaddleScript();
      if (cfg.environment === "sandbox") {
        window.Paddle?.Environment?.set("sandbox");
      }
      window.Paddle?.Initialize?.({ token: cfg.clientToken });
      window.Paddle?.Checkout?.open({
        items: [{ priceId: cfg.priceId, quantity: 1 }],
      });
    } catch (err: any) {
      setStatusMsg(err?.message || "Greska pri pokretanju Paddle checkouta.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="rounded-xl border border-slate-700/60 bg-slate-900/60 p-5 space-y-3">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-semibold text-white">SEO Fix Pack ($29)</h3>
          <p className="text-sm text-slate-300">
            Robots, sitemap, llms/ai konfiguracija i disavow paket spreman za implementaciju.
          </p>
        </div>
        <button
          type="button"
          onClick={handleCheckout}
          disabled={loading}
          className="rounded-lg bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-60"
        >
          {loading ? "Otvaranje..." : "Buy Fix Pack — $29"}
        </button>
      </div>
      {auditId ? <p className="text-xs text-slate-400">Audit ID: {auditId}</p> : null}
      {statusMsg ? <p className="text-xs text-amber-300">{statusMsg}</p> : null}
    </div>
  );
}
