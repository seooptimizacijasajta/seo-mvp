import type { SiteFacts } from "./siteAudit.js";
import { type SiteReport, problems } from "./siteChecks.js";
import { socialProfiles } from "./profiles.js";
import { WP_PLUGIN_SOURCE } from "./wpPluginSource.js";

/** The files of the WordPress plugin, with the report of this site inside. */
export function buildWpPlugin(s: SiteFacts, r: SiteReport): Record<string, string> {
  const locals = s.pages.map((p) => p.local);
  const b = locals.map((l) => l.business).find((x) => x && (x.street || x.city)) || locals.map((l) => l.business).find(Boolean) || null;
  const business = {
    type: b?.type || "",
    name: b?.name || s.orgName || "",
    phone: b?.phone || locals.flatMap((l) => l.phones)[0] || "",
    email: locals.flatMap((l) => l.emails)[0] || "",
    street: b?.street || "",
    city: b?.city || "",
    region: b?.region || "",
    postcode: b?.postalCode || "",
    country: b?.country || "",
    profiles: [...new Set([...s.sameAs, ...socialProfiles([...s.pages.flatMap((p) => p.links.map((l) => l.href)), ...s.sameAs]).map((x) => x.url)])].slice(0, 10).join("\n"),
  };
  const data = {
    host: r.host,
    checkedAt: r.checkedAt,
    score: r.score,
    pagesRead: r.pagesRead,
    problems: problems(r).map((c) => ({ id: c.id, title: c.title, detail: c.detail, fix: c.fix, where: (c.where || []).slice(0, 50) })),
    broken: s.brokenLinks.filter((l) => !l.isExternal && (l.statusCode === 404 || l.statusCode === 410)).slice(0, 80).map((l) => ({ url: l.targetUrl, from: l.sourceUrl })),
    business,
  };
  // Text from the audited site goes into a nowdoc as one line of JSON, so it can never end the string or run as code.
  const line = JSON.stringify(data).replace(/[\u2028\u2029]/g, " ").replace(/</g, "\\u003c");
  return {
    ...WP_PLUGIN_SOURCE,
    "report.php": `<?php\n// The report of ${r.host.replace(/[^a-z0-9.-]/gi, "")}. Used on the plugin's own page only.\ndefined( 'ABSPATH' ) || exit;\n\nreturn <<<'WSFPJSON'\n${line}\nWSFPJSON;\n`,
  };
}
