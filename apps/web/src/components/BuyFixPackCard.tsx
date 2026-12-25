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

export function BuyFixPackCard() {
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
        setStatusMsg("Checkout is not available yet. Please try again later.");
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
      setStatusMsg(err?.message || "Could not start the checkout.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ marginTop: "20px", padding: "20px", borderRadius: "14px", backgroundColor: "#ffffff", border: "1px solid #e2e8f0" }}>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "16px" }}>
        <div style={{ flex: "1 1 260px" }}>
          <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 700, color: "#0f172a" }}>SEO Fix Pack ($29)</h3>
          <p style={{ margin: "4px 0 0 0", fontSize: "14px", color: "#475569" }}>
            Robots, sitemap, llms/ai configuration and disavow files, ready to implement.
          </p>
        </div>
        <button
          type="button"
          onClick={handleCheckout}
          disabled={loading}
          style={{ padding: "11px 16px", fontSize: "14px", fontWeight: 600, color: "#ffffff", backgroundColor: "#047857", border: "none", borderRadius: "10px", cursor: loading ? "not-allowed" : "pointer", opacity: loading ? 0.6 : 1 }}
        >
          {loading ? "Opening..." : "Buy Fix Pack — $29"}
        </button>
      </div>
      {statusMsg ? <p role="alert" style={{ margin: "10px 0 0 0", fontSize: "13px", color: "#92400e" }}>{statusMsg}</p> : null}
    </div>
  );
}
