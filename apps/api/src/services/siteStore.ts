import { type SiteFacts, collectSite } from "./siteAudit.js";
import { parsePublicUrl } from "./auditChecks.js";

const FRESH_MS = 30 * 60 * 1000;
const FALLBACK_MS = 24 * 60 * 60 * 1000;
/** For a buyer who has just changed the site and wants to see the difference. */
export const RECHECK_MS = 60 * 1000;
const MAX_SITES = 60;
const saved = new Map<string, { site: SiteFacts; at: number }>();
const running = new Map<string, Promise<SiteFacts>>();

export const isReadable = (s: SiteFacts) => !s.blocked && s.statusCode !== null && s.statusCode < 400 && s.pages.length > 0;

/**
 * Reads a site, or returns the result from the last half hour, so that a buyer gets a pack about the same
 * check they saw and the site is not read twice in a row. When a site suddenly shows a protection page,
 * an older readable result is used. Results live in memory only and can be gone after a restart.
 */
export async function getSite(rawUrl: unknown, now = Date.now(), freshMs = FRESH_MS): Promise<SiteFacts> {
  const key = parsePublicUrl(rawUrl).toString();
  const old = saved.get(key);
  if (old && now - old.at < freshMs) return old.site;
  let job = running.get(key);
  if (!job) {
    job = collectSite(key).finally(() => running.delete(key));
    running.set(key, job);
  }
  const site = await job;
  if (isReadable(site)) {
    // Also under the final address, because that is the one stored with the purchase.
    for (const k of new Set([key, site.start])) {
      saved.delete(k);
      saved.set(k, { site, at: Date.now() });
    }
    while (saved.size > MAX_SITES) saved.delete(saved.keys().next().value!);
    return site;
  }
  return old && now - old.at < FALLBACK_MS ? old.site : site;
}
