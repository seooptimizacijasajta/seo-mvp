import { FREE_LIMITS, PAID_LIMITS, type Progress, type SiteFacts, collectSite } from "./siteAudit.js";
import { parsePublicUrl } from "./auditChecks.js";

const FRESH_MS = 30 * 60 * 1000;
const FALLBACK_MS = 24 * 60 * 60 * 1000;
/** For a buyer who has just changed the site and wants to see the difference. */
export const RECHECK_MS = 60 * 1000;
/** Pages kept in memory, over all saved sites. */
const MAX_SAVED_PAGES = 1500;
const saved = new Map<string, { site: SiteFacts; at: number }>();
const running = new Map<string, { job: Promise<SiteFacts>; progress: Progress }>();

export const isReadable = (s: SiteFacts) => !s.blocked && s.statusCode !== null && s.statusCode < 400 && s.pages.length > 0;

/**
 * Reads a site, or returns the result from the last half hour, so that a buyer gets a pack about the same
 * check they saw and the site is not read twice in a row. When a site suddenly shows a protection page,
 * an older readable result is used. Results live in memory only and can be gone after a restart.
 */
export async function getSite(rawUrl: unknown, now = Date.now(), freshMs = FRESH_MS, full = false): Promise<SiteFacts> {
  // The full check of a buyer and the free check are kept apart.
  const keyOf = (url: string) => (full ? `full ${url}` : url);
  const address = parsePublicUrl(rawUrl).toString();
  const key = keyOf(address);
  const old = saved.get(key);
  if (old && now - old.at < freshMs) return old.site;
  let job = running.get(key);
  if (!job) {
    const next = { progress: { read: 0, of: 0, step: "pages" } as Progress, job: null as unknown as Promise<SiteFacts> };
    next.job = collectSite(address, full ? PAID_LIMITS : FREE_LIMITS, (p) => (next.progress = p)).finally(() => running.delete(key));
    running.set(key, (job = next));
  }
  let site = await job.job;
  // A site can stop a long check after a few pages. The buyer then gets at least what the free check read.
  const free = full ? saved.get(address) : undefined;
  if (free && now - free.at < freshMs && free.site.pages.length > site.pages.length) site = free.site;
  if (isReadable(site)) {
    // Also under the final address, because that is the one stored with the purchase.
    for (const k of new Set([key, keyOf(site.start)])) {
      saved.delete(k);
      saved.set(k, { site, at: Date.now() });
    }
    const kept = () => [...new Set([...saved.values()].map((v) => v.site))].reduce((sum, x) => sum + x.pages.length, 0);
    while (saved.size > 2 && kept() > MAX_SAVED_PAGES) saved.delete(saved.keys().next().value!);
    return site;
  }
  return old && now - old.at < FALLBACK_MS ? old.site : site;
}

/** How far the running full check of this address is. */
export const progressOf = (rawUrl: unknown): Progress => running.get(`full ${parsePublicUrl(rawUrl).toString()}`)?.progress ?? { read: 0, of: 0, step: "files" };
