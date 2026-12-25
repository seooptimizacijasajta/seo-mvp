import { createHmac, timingSafeEqual } from "node:crypto";

export class PaymentError extends Error {
  constructor(public statusCode: number, public code: string, message: string) {
    super(message);
  }
}

const apiBase = () =>
  process.env.PADDLE_ENV === "production" ? "https://api.paddle.com" : "https://sandbox-api.paddle.com";

/** A purchase can be downloaded again for this long. */
export const DOWNLOAD_DAYS = 30;

const REVOKING_ACTIONS = new Set(["refund", "chargeback", "chargeback_warning"]);
const ACTIVE_STATUSES = new Set(["approved", "pending_approval"]);

/** A refund does not change the transaction status, so it has to be looked up separately. */
async function isRefunded(transactionId: string, apiKey: string): Promise<boolean> {
  let res: Response;
  try {
    res = await fetch(`${apiBase()}/adjustments?transaction_id=${transactionId}`, {
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(10000),
    });
  } catch {
    throw new PaymentError(502, "PADDLE_UNREACHABLE", "The payment could not be checked. Try again in a moment.");
  }
  if (res.status === 401 || res.status === 403) {
    // Paying customers must still get their files, so report the missing permission and go on.
    console.error("PADDLE_API_KEY has no adjustment.read permission: refunds are not checked");
    return false;
  }
  if (!res.ok) throw new PaymentError(502, "PADDLE_ERROR", "The payment could not be checked. Try again in a moment.");
  const list = ((await res.json()) as any)?.data;
  return (Array.isArray(list) ? list : []).some((a: any) => REVOKING_ACTIONS.has(a?.action) && ACTIVE_STATUSES.has(a?.status));
}

/**
 * Asks Paddle whether the transaction is paid and is for the Fix Pack.
 * Returns the website that was attached at checkout, so one payment covers one website.
 */
export async function verifyFixPackPurchase(transactionId: unknown): Promise<{ auditUrl: string }> {
  const apiKey = process.env.PADDLE_API_KEY || "";
  const priceId = process.env.PADDLE_PRICE_FIX_PACK || "";
  if (!apiKey || !priceId) throw new PaymentError(503, "PADDLE_NOT_CONFIGURED", "Payment check is not configured yet.");
  if (typeof transactionId !== "string" || !/^txn_[a-z0-9]{10,60}$/.test(transactionId))
    throw new PaymentError(400, "INVALID_TRANSACTION", "The transaction ID is not valid.");

  let res: Response;
  try {
    res = await fetch(`${apiBase()}/transactions/${transactionId}`, {
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(10000),
    });
  } catch {
    throw new PaymentError(502, "PADDLE_UNREACHABLE", "The payment could not be checked. Try again in a moment.");
  }
  if (res.status === 404 || res.status === 400)
    throw new PaymentError(404, "TRANSACTION_NOT_FOUND", "This transaction was not found.");
  if (res.status === 401 || res.status === 403)
    throw new PaymentError(503, "PADDLE_KEY_REJECTED", "Payment check is not configured correctly.");
  if (!res.ok) throw new PaymentError(502, "PADDLE_ERROR", "The payment could not be checked. Try again in a moment.");

  const txn = ((await res.json()) as any)?.data;
  if (txn?.status !== "completed" && txn?.status !== "paid")
    throw new PaymentError(402, "NOT_PAID", "This transaction is not paid.");
  if (!(txn.items || []).some((i: any) => i?.price?.id === priceId))
    throw new PaymentError(403, "WRONG_PRODUCT", "This transaction is not for the Fix Pack.");
  const auditUrl = txn.custom_data?.audit_url;
  if (typeof auditUrl !== "string" || !auditUrl)
    throw new PaymentError(422, "NO_WEBSITE", "No website is attached to this transaction. Contact support.");
  const paidAt = Date.parse(txn.billed_at || txn.created_at || "");
  if (Number.isFinite(paidAt) && Date.now() - paidAt > DOWNLOAD_DAYS * 24 * 60 * 60 * 1000)
    throw new PaymentError(410, "DOWNLOAD_EXPIRED", `Downloads are available for ${DOWNLOAD_DAYS} days after the purchase.`);
  if (await isRefunded(transactionId, apiKey))
    throw new PaymentError(403, "REFUNDED", "This purchase was refunded, so the files are no longer available.");
  return { auditUrl };
}

export function isValidPaddleSignature(header: unknown, rawBody: string, secret: string, now = Date.now()): boolean {
  if (typeof header !== "string") return false;
  const parts = header.split(";").map((p) => p.split("=") as [string, string]);
  const ts = parts.find(([k]) => k === "ts")?.[1];
  if (!ts || Math.abs(now / 1000 - Number(ts)) > 300 || Number.isNaN(Number(ts))) return false;
  const expected = createHmac("sha256", secret).update(`${ts}:${rawBody}`).digest();
  return parts
    .filter(([k]) => k === "h1")
    .some(([, v]) => {
      const got = Buffer.from(v || "", "hex");
      return got.length === expected.length && timingSafeEqual(got, expected);
    });
}
