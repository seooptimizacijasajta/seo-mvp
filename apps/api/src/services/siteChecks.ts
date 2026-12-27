import type { PageInfo, SiteFacts } from "./siteAudit.js";
import { FILL_IN } from "./localSeo.js";
import { likeness, wordsOf } from "./pageText.js";
import { googleListing, mapsSearch, socialProfiles } from "./profiles.js";

export type GroupId = "technical" | "structure" | "content" | "ai" | "local" | "security";
export type Status = "pass" | "warn" | "fail" | "info" | "skip";

export const GROUPS: { id: GroupId; name: string; weight: number }[] = [
  { id: "technical", name: "Technical SEO", weight: 25 },
  { id: "content", name: "Page content", weight: 25 },
  { id: "structure", name: "Site structure", weight: 15 },
  { id: "ai", name: "AI search", weight: 13 },
  { id: "security", name: "Security", weight: 12 },
  { id: "local", name: "Local SEO", weight: 10 },
];

interface Outcome {
  status: Status;
  detail: string;
  /** Pages or links the finding is about. */
  where?: string[];
}
interface Check {
  id: string;
  group: GroupId;
  title: string;
  weight: 1 | 2 | 3;
  effort: "minutes" | "an hour or two" | "longer";
  fix: string;
  run: (s: SiteFacts, live: PageInfo[]) => Outcome;
}

const ok = (detail: string): Outcome => ({ status: "pass", detail });
const skip = (detail: string): Outcome => ({ status: "skip", detail });
const n = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;
const has = (count: number, one: string, many = `${one}s`) => `${n(count, one, many)} ${count === 1 ? "has" : "have"}`;

/** Fails when more than a third of the pages have the problem, warns when fewer do. */
function onPages(live: PageInfo[], bad: PageInfo[], what: string, fine: string, show?: (p: PageInfo) => string, soft = false): Outcome {
  if (!bad.length) return ok(fine);
  return {
    status: !soft && bad.length > live.length / 3 ? "fail" : "warn",
    detail: `${bad.length} of ${n(live.length, "page")} ${bad.length === 1 ? "has" : "have"} ${what}.`,
    where: bad.map((p) => (show ? `${p.url} (${show(p)})` : p.url)),
  };
}

function duplicates(live: PageInfo[], value: (p: PageInfo) => string | null, what: string): Outcome {
  const groups = new Map<string, PageInfo[]>();
  for (const p of live) {
    const v = value(p)?.toLowerCase().trim();
    if (v) groups.set(v, [...(groups.get(v) || []), p]);
  }
  const same = [...groups.values()].filter((g) => g.length > 1);
  if (live.length < 2) return skip("Only one page was read, so there is nothing to compare.");
  if (!same.length) return ok(`Every page that was read has its own ${what}.`);
  const count = same.reduce((sum, g) => sum + g.length, 0);
  return { status: count > live.length / 3 ? "fail" : "warn", detail: `${n(count, "page")} share the same ${what} with another page.`, where: same.flatMap((g) => g.map((p) => `${p.url} (${value(p)})`)) };
}

const isLocal = (s: SiteFacts) => s.pages.some((p) => p.local.business || p.local.hasMap || p.local.phones.length > 0);
const business = (s: SiteFacts) => s.pages.map((p) => p.local.business).find((b) => b && (b.street || b.city)) || s.pages.map((p) => p.local.business).find(Boolean) || null;
const phones = (s: SiteFacts) => [...new Set(s.pages.flatMap((p) => p.local.phones))];
const digits = (v: string) => v.replace(/\D/g, "").replace(/^0+/, "").slice(-8);
const hrefs = (s: SiteFacts) => s.pages.flatMap((p) => p.links.map((l) => l.href));
const nameOf = (s: SiteFacts) => business(s)?.name || s.orgName || s.pages[0]?.facts.siteName || s.host;
const NOT_LOCAL = "No phone, map or address was found, so this is not scored. It matters only if you serve customers in a place or an area.";
const local = (run: Check["run"]): Check["run"] => (s, live) => (isLocal(s) ? run(s, live) : skip(NOT_LOCAL));

const PARTIAL = "Only part of the site was read, so this cannot be judged.";
const same = (a: string, b: string) => a.replace(/\/+$/, "") === b.replace(/\/+$/, "");
const langOf = (p: PageInfo) => (p.facts.lang || "").toLowerCase().split("-")[0];

/** Pairs of pages in the same language that pass the test. */
function pairs(live: PageInfo[], test: (a: PageInfo, b: PageInfo) => boolean): string[] {
  const out: string[] = [];
  live.forEach((a, i) => live.slice(i + 1).forEach((b) => langOf(a) === langOf(b) && test(a, b) && out.push(`${a.url} and ${b.url}`)));
  return out;
}

/** Title words that set a page apart. Words found in most titles, such as the brand, are left out. */
function topics(live: PageInfo[]): Map<PageInfo, Set<string>> {
  const words = new Map(live.map((p) => [p, new Set(wordsOf((p.facts.title || "").toLowerCase()).filter((w) => w.length > 2))]));
  const times = new Map<string, number>();
  words.forEach((set) => set.forEach((w) => times.set(w, (times.get(w) || 0) + 1)));
  return new Map([...words].map(([p, set]) => [p, new Set([...set].filter((w) => times.get(w)! <= Math.max(2, live.length * 0.4)))]));
}

const LANG_CODE = /^(x-default|[a-z]{2}(-[a-z]{4})?(-[a-z]{2})?)$/i;

function hreflangProblems(live: PageInfo[]): string[] {
  const out: string[] = [];
  for (const p of live) {
    if (!p.hreflang.length) continue;
    const wrong = p.hreflang.filter((h) => !LANG_CODE.test(h.lang) || /-uk$/i.test(h.lang)).map((h) => h.lang || "empty");
    if (wrong.length) out.push(`${p.url} (language code that search engines do not know: ${[...new Set(wrong)].join(", ")})`);
    if (p.hreflang.some((h) => !/^https?:\/\//i.test(h.href))) out.push(`${p.url} (an address without https:// and the domain)`);
    else if (!p.hreflang.some((h) => same(h.href, p.url))) out.push(`${p.url} (does not list itself)`);
    for (const h of p.hreflang) {
      const other = live.find((x) => x !== p && same(x.url, h.href));
      if (other && !other.hreflang.some((b) => same(b.href, p.url))) out.push(`${p.url} (${other.url} does not link back)`);
    }
  }
  return [...new Set(out)];
}

export const CHECKS: Check[] = [
  // Technical SEO
  { id: "https", group: "technical", title: "The site opens over HTTPS", weight: 3, effort: "an hour or two",
    fix: "Turn on an SSL certificate at your host. Most hosts offer a free one. Then send all visitors to the https address.",
    run: (s) => (s.origin.startsWith("https:") ? ok("The site uses HTTPS.") : { status: "fail", detail: "The site opens over plain HTTP. Browsers mark it as not secure." }) },
  { id: "http-redirect", group: "technical", title: "HTTP goes to HTTPS", weight: 2, effort: "minutes",
    fix: "Add a permanent (301) redirect from http to https in your hosting panel or .htaccess.",
    run: (s) => (s.httpRedirects === null ? skip("This could not be checked.") : s.httpRedirects ? ok("The http address goes to https.") : { status: "fail", detail: "The http address opens without going to https, so there are two versions of the site." }) },
  { id: "www", group: "technical", title: "One version, with or without www", weight: 2, effort: "minutes",
    fix: "Pick one version and send the other to it with a permanent (301) redirect.",
    run: (s) => (s.wwwUnified === null ? skip("There is no second version to check, or it did not answer.") : s.wwwUnified ? ok("Both versions lead to the same address.") : { status: "warn", detail: "The addresses with and without www both open on their own." }) },
  { id: "response", group: "technical", title: "The server answers quickly", weight: 2, effort: "longer",
    fix: "Turn on page caching first. If the time stays high, ask your host about the plan or the server location. One check is a snapshot, so repeat it at another time of day.",
    run: (s, live) => {
      const times = live.map((p) => p.ms).sort((a, b) => a - b);
      const mid = times[Math.floor(times.length / 2)] ?? s.ttfbMs ?? 0;
      const slow = live.filter((p) => p.ms > 1800);
      if (mid <= 800) return ok(`Half of the pages answered within ${mid} ms, measured from our server in the US.`);
      return { status: mid > 1800 ? "fail" : "warn", detail: `The middle response time was ${mid} ms, measured from our server in the US. Aim for 800 ms or less.`, where: slow.map((p) => `${p.url} (${p.ms} ms)`) };
    } },
  { id: "robots", group: "technical", title: "robots.txt exists", weight: 1, effort: "minutes",
    fix: "Upload the robots.txt file from this pack to the main folder of your site.",
    run: (s) => (s.robotsTxt ? ok("A readable robots.txt was found.") : { status: "warn", detail: "No readable robots.txt was found. Google can work without it, but you cannot give it any rules." }) },
  { id: "googlebot", group: "technical", title: "Google may read the site", weight: 3, effort: "minutes",
    fix: "Remove the Disallow rule in robots.txt that covers this address for Googlebot or for all bots.",
    run: (s) => (s.googlebotAllowed ? ok("robots.txt lets Googlebot read the start page.") : { status: "fail", detail: "robots.txt tells Googlebot not to read the start page." }) },
  { id: "noindex", group: "technical", title: "Pages are not hidden from search", weight: 3, effort: "minutes",
    fix: "Remove noindex from pages that should appear in search. Keep it on pages such as a thank-you page or a cart.",
    run: (_s, live) => {
      const bad = live.filter((p) => p.noindex);
      if (!bad.length) return ok("None of the pages that were read has a noindex tag.");
      const start = bad.includes(live[0]);
      return { status: start ? "fail" : "warn", detail: `${n(bad.length, "page")} ${bad.length === 1 ? "tells" : "tell"} search engines not to show ${bad.length === 1 ? "it" : "them"}${start ? ", including the start page" : ". This can be intended"}.`, where: bad.map((p) => p.url) };
    } },
  { id: "sitemap", group: "technical", title: "A sitemap exists", weight: 2, effort: "minutes",
    fix: "Publish a sitemap and add its address to robots.txt and Google Search Console. A draft is in sitemap.xml. If your site runs on a system such as WordPress, an SEO plugin can keep it up to date.",
    run: (s) => (s.sitemapUrls ? ok(`A sitemap with ${n(s.sitemapUrls.length, "address", "addresses")} was found at ${s.sitemapUrl}.`) : { status: "fail", detail: "No sitemap was found in robots.txt or at the usual address." }) },
  { id: "sitemap-robots", group: "technical", title: "robots.txt names the sitemap", weight: 1, effort: "minutes",
    fix: "Add a line with the sitemap address to robots.txt. The file in this pack has it.",
    run: (s) => (!s.robotsTxt || !s.sitemapUrls ? skip("This needs both a robots.txt and a sitemap.") : /^\s*sitemap\s*:/im.test(s.robotsTxt) ? ok("robots.txt points to the sitemap.") : { status: "warn", detail: "robots.txt does not mention the sitemap." }) },
  { id: "canonical", group: "technical", title: "Pages have a canonical address", weight: 2, effort: "an hour or two",
    fix: "Add <link rel=\"canonical\" href=\"...\"> with the full address of the page to the head of each page.",
    run: (_s, live) => onPages(live, live.filter((p) => !p.facts.canonical), "no canonical address", "Every page that was read has a canonical address.") },
  { id: "canonical-host", group: "technical", title: "Canonical addresses point to this site", weight: 3, effort: "minutes",
    fix: "Correct the canonical address. When it points to another site, you tell Google to show that site instead of yours.",
    run: (s, live) => {
      const withOne = live.filter((p) => p.facts.canonical);
      if (!withOne.length) return skip("No canonical address was found.");
      const bad = withOne.filter((p) => {
        try {
          return new URL(p.facts.canonical!, p.url).hostname !== new URL(s.origin).hostname;
        } catch {
          return true;
        }
      });
      return bad.length ? { status: "fail", detail: `${n(bad.length, "page")} ${bad.length === 1 ? "names" : "name"} another host as the main address.`, where: bad.map((p) => `${p.url} (${p.facts.canonical})`) } : ok("Canonical addresses use the same host as the site.");
    } },
  { id: "broken-internal", group: "technical", title: "Links inside the site work", weight: 3, effort: "an hour or two",
    fix: "Correct or remove each link in broken-links-report.csv. If a page has moved, add a permanent (301) redirect from the old address.",
    run: (s) => {
      const bad = s.brokenLinks.filter((b) => !b.isExternal);
      return bad.length ? { status: bad.length > 3 ? "fail" : "warn", detail: `${n(bad.length, "link")} to your own pages ${bad.length === 1 ? "does" : "do"} not work.`, where: bad.map((b) => `${b.targetUrl} (${b.statusCode ?? "no answer"}, linked from ${b.sourceUrl})`) } : ok("No broken links to your own pages were found.");
    } },
  { id: "broken-external", group: "technical", title: "Links to other sites work", weight: 1, effort: "minutes",
    fix: "Open each link in a browser first, because some sites block automated checks. Then correct or remove the ones that fail.",
    run: (s) => {
      const bad = s.brokenLinks.filter((b) => b.isExternal);
      return bad.length ? { status: "warn", detail: `${n(bad.length, "link")} to other sites did not open.`, where: bad.map((b) => `${b.targetUrl} (${b.statusCode ?? "no answer"}, linked from ${b.sourceUrl})`) } : ok("No broken links to other sites were found.");
    } },
  { id: "redirected", group: "technical", title: "Internal links go straight to the page", weight: 1, effort: "an hour or two",
    fix: "Update menu and text links so that they use the final address instead of one that redirects.",
    run: (s) => (s.redirectedLinks ? { status: "warn", detail: `${n(s.redirectedLinks, "internal link")} ${s.redirectedLinks === 1 ? "goes" : "go"} through a redirect first.` } : ok("The internal links that were checked do not go through redirects.")) },
  { id: "not-found", group: "technical", title: "Missing pages return a 404", weight: 2, effort: "an hour or two",
    fix: "Make the server answer with status 404 for addresses that do not exist. A custom page is fine as long as the status is 404.",
    run: (s) => (s.missingPageStatus === null ? skip("This could not be checked.") : s.missingPageStatus === 404 || s.missingPageStatus === 410 ? ok("An address that does not exist returns 404.") : { status: "warn", detail: `An address that does not exist returned status ${s.missingPageStatus}. Search engines can then index empty pages.` }) },
  { id: "server-errors", group: "technical", title: "Pages open without errors", weight: 3, effort: "an hour or two",
    fix: "Restore the page, or remove its address from the sitemap and the links, or redirect it to the closest page.",
    run: (s) => (s.badPages.length ? { status: s.badPages.length > 2 ? "fail" : "warn", detail: `${n(s.badPages.length, "page")} from your links or sitemap returned an error.`, where: s.badPages.map((b) => `${b.url} (${b.status})`) } : ok("The pages that were opened returned no errors.")) },
  { id: "viewport", group: "technical", title: "Pages are set up for phones", weight: 3, effort: "minutes",
    fix: "Add <meta name=\"viewport\" content=\"width=device-width, initial-scale=1\"> to the head of each page.",
    run: (_s, live) => onPages(live, live.filter((p) => !p.facts.hasViewport), "no viewport tag", "Every page that was read has a viewport tag.") },
  { id: "lang", group: "technical", title: "The page language is set", weight: 1, effort: "minutes",
    fix: "Add the language to the html tag, for example <html lang=\"en\">.",
    run: (_s, live) => onPages(live, live.filter((p) => !p.facts.lang), "no language set", "Every page that was read names its language.", undefined, true) },
  { id: "compression", group: "technical", title: "Pages are sent compressed", weight: 1, effort: "minutes",
    fix: "Turn on Brotli or gzip compression in your hosting panel or server settings.",
    run: (s) => (/gzip|br|zstd|deflate/i.test(s.headers["content-encoding"] || "") ? ok(`Compression is on (${s.headers["content-encoding"]}).`) : { status: "warn", detail: "The start page was sent without compression." }) },

  { id: "sitemap-clean", group: "technical", title: "The sitemap lists only pages for search", weight: 2, effort: "minutes",
    fix: "Leave out of the sitemap every page that is hidden with noindex, returns an error, or names another page as the main one. Otherwise you tell Google two different things.",
    run: (s, live) => {
      if (!s.sitemapUrls) return skip("There is no sitemap to check.");
      const listed = new Set(s.sitemapUrls.map((u) => u.replace(/\/+$/, "")));
      const inMap = (u: string) => listed.has(u.replace(/\/+$/, ""));
      const where = [
        ...live.filter((p) => inMap(p.url) && p.noindex).map((p) => `${p.url} (noindex)`),
        ...live.filter((p) => inMap(p.url) && p.facts.canonical && !same(new URL(p.facts.canonical, p.url).toString(), p.url)).map((p) => `${p.url} (names ${p.facts.canonical} as the main page)`),
        ...s.badPages.filter((b) => inMap(b.url)).map((b) => `${b.url} (${b.status})`),
      ];
      return where.length ? { status: where.length > 3 ? "fail" : "warn", detail: `${n(where.length, "address", "addresses")} in the sitemap should not be there.`, where } : ok("No conflict was found between the sitemap and the pages that were read.");
    } },
  { id: "html", group: "technical", title: "The HTML has no clear errors", weight: 1, effort: "longer",
    fix: "Go through html-errors.csv, which gives the page, line and error. Errors in the header or footer usually repeat on every page, so one correction fixes many. Confirm the result at validator.w3.org. Most of these errors do not affect rankings.",
    run: (s, live) => {
      if (!s.htmlChecked) return skip("This could not be checked.");
      const bad = live.filter((p) => p.htmlErrors > 0).sort((a, b) => b.htmlErrors - a.htmlErrors);
      return bad.length ? { status: "warn", detail: `${bad.length} of ${n(s.htmlChecked, "page")} ${bad.length === 1 ? "has" : "have"} errors in the HTML code.`, where: bad.map((p) => `${p.url} (${n(p.htmlErrors, "error")})`) } : ok("No errors were found with our HTML checker.");
    } },

  // Site structure
  { id: "permalinks", group: "structure", title: "Page addresses are easy to read", weight: 1, effort: "an hour or two",
    fix: "Use permalinks.csv as a list to decide on. Do not change an address that already brings visitors only to make it look better. When you do change one, add the matching line from redirects-301.txt on the same day.",
    run: (s) => (s.permalinks.length ? { status: "warn", detail: `${n(s.permalinks.length, "address", "addresses")} could be clearer. This is a small signal, so new pages matter more than old ones.`, where: s.permalinks.map((p) => `${p.url} (${p.reasons.join(", ")})`) } : ok("The addresses use readable words.")) },
  { id: "depth", group: "structure", title: "Important pages are close to the start page", weight: 2, effort: "an hour or two",
    fix: "Link to these pages from the menu, the start page or a category page, so that a visitor reaches them in three clicks or fewer.",
    run: (s, live) => {
      if (!s.complete) return skip(PARTIAL);
      const far = live.filter((p) => (p.depth ?? 0) > 3);
      return far.length ? { status: "warn", detail: `${n(far.length, "page")} ${far.length === 1 ? "is" : "are"} more than three clicks from the start page.`, where: far.map((p) => `${p.url} (${p.depth} clicks)`) } : ok("Every page can be reached in three clicks or fewer.");
    } },
  { id: "orphans", group: "structure", title: "Every page is linked from another page", weight: 2, effort: "an hour or two",
    fix: "Add a link to each of these pages from a related page or the menu. If a page is no longer needed, remove it from the sitemap.",
    run: (s, live) => {
      if (!s.complete) return skip(PARTIAL);
      const lost = live.filter((p) => p.depth === null);
      return lost.length ? { status: lost.length > live.length / 4 ? "fail" : "warn", detail: `${n(lost.length, "page")} ${lost.length === 1 ? "is" : "are"} in the sitemap, but no link leads to ${lost.length === 1 ? "it" : "them"}.`, where: lost.map((p) => p.url) } : ok("Links lead to every page that was read.");
    } },
  { id: "heading-order", group: "structure", title: "Headings follow an order", weight: 1, effort: "an hour or two",
    fix: "Use H2 for the main parts of the page and H3 inside them, without skipping a level. Choose the size with styles, not with the heading level.",
    run: (_s, live) => onPages(live, live.filter((p) => p.text.headings.some((h, i, all) => i > 0 && h - all[i - 1] > 1)), "a heading level that is skipped", "Heading levels are not skipped.", undefined, true) },
  { id: "generic-links", group: "structure", title: "Link texts say where they lead", weight: 1, effort: "an hour or two",
    fix: "Replace texts such as \"read more\" with the name of the page, for example \"Prices for garden fences\". Readers and Google both use this text.",
    run: (_s, live) => onPages(live, live.filter((p) => p.text.genericLinks.length > 0), "links with a text that says nothing about the target", "Links have a clear text.", (p) => `${n(p.text.genericLinks.length, "link")}, for example "${p.text.genericLinks[0]}"`, true) },
  { id: "hreflang", group: "structure", title: "Language versions are connected", weight: 2, effort: "an hour or two",
    fix: "On every language version, list all versions with hreflang, including the page itself, with full addresses. Each version has to link back to the others.",
    run: (_s, live) => {
      const languages = [...new Set(live.map(langOf).filter(Boolean))];
      if (!live.some((p) => p.hreflang.length))
        return languages.length > 1 ? { status: "warn", detail: `Pages in ${languages.length} languages were found (${languages.join(", ")}), but they are not connected with hreflang.` } : skip("The pages that were read are in one language.");
      const where = hreflangProblems(live);
      return where.length ? { status: where.length > 3 ? "fail" : "warn", detail: `${n(where.length, "problem")} ${where.length === 1 ? "was" : "were"} found in the links between language versions.`, where } : ok("No problems were found in the links between language versions.");
    } },

  // Page content
  { id: "title", group: "content", title: "Every page has a title", weight: 3, effort: "an hour or two",
    fix: "Write a title for each page. Start with what the page is about, then add the brand.",
    run: (_s, live) => onPages(live, live.filter((p) => !p.facts.title), "no title", "Every page that was read has a title.") },
  { id: "title-length", group: "content", title: "Titles have a useful length", weight: 1, effort: "an hour or two",
    fix: "Aim for about 20 to 60 characters. Google has no fixed limit, but it can cut long titles in the results.",
    run: (_s, live) => onPages(live, live.filter((p) => p.facts.title && (p.facts.title.length > 65 || p.facts.title.length < 15)), "a title that is very short or can be cut", "Title lengths look fine.", (p) => `${p.facts.title!.length} characters: ${p.facts.title}`, true) },
  { id: "title-unique", group: "content", title: "Titles are not repeated", weight: 2, effort: "an hour or two",
    fix: "Give each page its own title that says what is different about it.",
    run: (_s, live) => duplicates(live, (p) => p.facts.title, "title") },
  { id: "description", group: "content", title: "Every page has a meta description", weight: 2, effort: "an hour or two",
    fix: "Write one or two sentences that say what the visitor finds on the page. It does not raise rankings directly, but it can be the text people see in the results.",
    run: (_s, live) => onPages(live, live.filter((p) => !p.facts.description), "no meta description", "Every page that was read has a meta description.") },
  { id: "description-length", group: "content", title: "Descriptions have a useful length", weight: 1, effort: "an hour or two",
    fix: "Aim for about 70 to 160 characters and put the most important part first.",
    run: (_s, live) => onPages(live, live.filter((p) => p.facts.description && (p.facts.description.length > 170 || p.facts.description.length < 50)), "a description that is very short or can be cut", "Description lengths look fine.", (p) => `${p.facts.description!.length} characters`, true) },
  { id: "description-unique", group: "content", title: "Descriptions are not repeated", weight: 1, effort: "an hour or two",
    fix: "Write a separate description for each important page.",
    run: (_s, live) => duplicates(live, (p) => p.facts.description, "description") },
  { id: "h1", group: "content", title: "Every page has a main heading", weight: 2, effort: "an hour or two",
    fix: "Add one H1 heading that tells the visitor what the page is about.",
    run: (_s, live) => onPages(live, live.filter((p) => p.facts.h1Count === 0), "no H1 heading", "Every page that was read has an H1 heading.") },
  { id: "h1-many", group: "content", title: "There is one main heading", weight: 1, effort: "an hour or two",
    fix: "Keep one H1 for the topic of the page and change the others to H2. Google can handle more than one, but one is clearer for readers.",
    run: (_s, live) => onPages(live, live.filter((p) => p.facts.h1Count > 1), "more than one H1 heading", "No page that was read has more than one H1 heading.", (p) => `${p.facts.h1Count} headings`, true) },
  { id: "alt", group: "content", title: "Images have alternative text", weight: 2, effort: "an hour or two",
    fix: "Describe what each image shows in its alt attribute. Use an empty alt=\"\" for images that are only decoration.",
    run: (_s, live) => {
      const total = live.reduce((a, p) => a + p.facts.imagesTotal, 0);
      const missing = live.reduce((a, p) => a + p.facts.imagesMissingAlt, 0);
      if (!total) return skip("No images were found.");
      if (!missing) return ok(`All ${n(total, "image")} on the pages that were read have an alt attribute.`);
      return { status: missing > total / 3 ? "fail" : "warn", detail: `${missing} of ${n(total, "image")} have no alt attribute.`, where: live.filter((p) => p.facts.imagesMissingAlt).map((p) => `${p.url} (${p.facts.imagesMissingAlt} of ${p.facts.imagesTotal})`) };
    } },
  { id: "thin", group: "content", title: "Pages have enough text", weight: 2, effort: "longer",
    fix: "Add what a visitor needs to decide: what you offer, for whom, the price or how it is set, and answers to common questions. There is no required word count, so do not add filler.",
    run: (_s, live) => onPages(live, live.filter((p) => p.words < 120), "very little text", "The pages that were read have a fair amount of text.", (p) => n(p.words, "word")) },
  { id: "empty-links", group: "content", title: "Links have a readable name", weight: 1, effort: "an hour or two",
    fix: "Add text, an image with alt text, or an aria-label to each empty link, for example on social media icons.",
    run: (_s, live) => onPages(live, live.filter((p) => p.emptyLinks > 0), "links without any text", "All links on the pages that were read have a name.", (p) => n(p.emptyLinks, "link"), true) },
  { id: "og", group: "content", title: "Shared links show a title and image", weight: 1, effort: "an hour or two",
    fix: "Add og:title and og:image to each page. An image of 1200 by 630 pixels works well on most networks.",
    run: (_s, live) => onPages(live, live.filter((p) => !p.ogReady), "no title or image for sharing", "Every page that was read has a title and image for sharing.") },

  { id: "social", group: "content", title: "The site links to its social profiles", weight: 1, effort: "longer",
    fix: "Open a profile on the one or two networks your customers really use, fill in the same name, address and phone, link it from the footer, and post regularly. One active profile is better than five empty ones. It brings visitors and trust, but it is not a direct ranking factor that Google has confirmed.",
    run: (s) => {
      const found = socialProfiles([...hrefs(s), ...s.sameAs]);
      return found.length ? ok(`Profiles were found on ${found.map((f) => f.network).join(", ")}.`) : { status: "warn", detail: "No link to a social profile was found on the pages that were read." };
    } },
  { id: "alike", group: "content", title: "Pages differ from each other", weight: 2, effort: "longer",
    fix: "Decide what makes each page different and say it early in the text. If two pages have the same purpose, keep the better one and redirect the other to it.",
    run: (_s, live) => {
      const enough = live.filter((p) => p.text.mainWords >= 80);
      if (enough.length < 2) return skip("There are not enough pages with text to compare.");
      const where = pairs(enough, (a, b) => likeness(a.text.sketch, b.text.sketch) >= 0.7);
      return where.length ? { status: where.length > 3 ? "fail" : "warn", detail: `${n(where.length, "pair")} of pages ${where.length === 1 ? "has" : "have"} mostly the same text.`, where } : ok("The texts of the pages that were read differ.");
    } },
  { id: "same-topic", group: "content", title: "Each page has its own topic", weight: 1, effort: "longer",
    fix: "Check whether these pages answer the same question. If they do, join them or give each one a clear part of the topic, and link between them.",
    run: (_s, live) => {
      const own = topics(live);
      const where = pairs(live.filter((p) => own.get(p)!.size >= 2), (a, b) => {
        const x = own.get(a)!, y = own.get(b)!;
        const shared = [...x].filter((w) => y.has(w)).length;
        return a.facts.title !== b.facts.title && shared / (x.size + y.size - shared) >= 0.75;
      });
      return live.length < 2 ? skip("Only one page was read, so there is nothing to compare.") : where.length ? { status: "warn", detail: `${n(where.length, "pair")} of pages ${where.length === 1 ? "has" : "have"} almost the same title words and may compete for the same search.`, where } : ok("The titles point to different topics.");
    } },
  { id: "long-sentences", group: "content", title: "Sentences are easy to follow", weight: 1, effort: "longer",
    fix: "Split sentences of more than about 30 words and put one thought in each. This is a rough count, not a grade for your writing.",
    run: (_s, live) => {
      const judged = live.filter((p) => p.text.longSentences !== null);
      return judged.length ? onPages(judged, judged.filter((p) => p.text.longSentences! > 0.25), "many long sentences", "Most sentences have a comfortable length.", (p) => `${Math.round(p.text.longSentences! * 100)}% of sentences`, true) : skip("There is not enough running text to judge.");
    } },
  { id: "subheadings", group: "content", title: "Long texts have subheadings", weight: 1, effort: "an hour or two",
    fix: "Add an H2 for each part of a long text, so that readers can find what they need.",
    run: (_s, live) => onPages(live, live.filter((p) => p.text.mainWords > 500 && !p.text.headings.some((h) => h === 2 || h === 3)), "a long text without subheadings", "Long texts are divided with subheadings.", (p) => n(p.text.mainWords, "word"), true) },

  // AI search
  { id: "ai-bots", group: "ai", title: "AI search bots may read the site", weight: 3, effort: "minutes",
    fix: "Remove the rules in robots.txt that block these bots if you want to appear in their answers. A firewall can block them too.",
    run: (s) => {
      const bad = s.aiBots.filter((b) => b.use === "search" && !b.allowed);
      return bad.length ? { status: "fail", detail: `robots.txt blocks ${bad.map((b) => `${b.bot} (${b.product})`).join(", ")}.` } : ok("robots.txt allows the search bots of ChatGPT, Claude and Perplexity.");
    } },
  { id: "ai-training", group: "ai", title: "Bots that collect training data", weight: 1, effort: "minutes",
    fix: "This is your choice. Blocking Google-Extended does not change your place in Google Search.",
    run: (s) => ({ status: "info", detail: s.aiBots.filter((b) => b.use === "training").map((b) => `${b.bot}: ${b.allowed ? "allowed" : "blocked"}`).join(", ") + "." }) },
  { id: "no-js", group: "ai", title: "Text is readable without JavaScript", weight: 3, effort: "longer",
    fix: "Send the main text in the HTML from the server. Several AI crawlers do not run JavaScript, so they see an empty page.",
    run: (_s, live) => onPages(live, live.filter((p) => p.words < 40), "almost no text in the HTML", "The text is in the HTML, so tools that do not run JavaScript can read it.", (p) => n(p.words, "word")) },
  { id: "schema", group: "ai", title: "Structured data is present", weight: 2, effort: "an hour or two",
    fix: "Start with schema-ld.json from this pack. Add types that fit the page, such as Product, Article or FAQPage, only when the content is visible on the page.",
    run: (_s, live) => onPages(live, live.filter((p) => !p.facts.hasJsonLd), "no structured data", "Every page that was read has structured data.") },
  { id: "schema-valid", group: "ai", title: "Structured data can be read", weight: 2, effort: "minutes",
    fix: "Correct the JSON in the structured data. A missing comma or quote is enough to break it. Test the page at search.google.com/test/rich-results.",
    run: (_s, live) => (live.some((p) => p.facts.hasJsonLd) ? onPages(live, live.filter((p) => p.brokenJsonLd > 0), "structured data with a syntax error", "No syntax errors were found in the structured data.") : skip("There is no structured data to check.")) },
  { id: "identity", group: "ai", title: "The site says who is behind it", weight: 2, effort: "minutes",
    fix: "Add Organization, Person or LocalBusiness structured data with the name of the business. local-business.json is a starting point if you have an address.",
    run: (s) => (s.orgName ? ok(`Structured data on the start page names ${s.orgName}.`) : { status: "warn", detail: "Structured data on the start page does not name a business or a person." }) },
  { id: "same-as", group: "ai", title: "Official profiles are connected", weight: 1, effort: "minutes",
    fix: "Add the addresses of your real profiles, such as LinkedIn or Facebook, as sameAs in the same structured data.",
    run: (s) => (s.sameAs.length ? ok(`${n(s.sameAs.length, "profile")} ${s.sameAs.length === 1 ? "is" : "are"} connected in the structured data.`) : { status: "warn", detail: "The structured data does not link to any official profile." }) },
  { id: "about", group: "ai", title: "There is an about or contact page", weight: 1, effort: "an hour or two",
    fix: "Link to a page that says who runs the site and how to reach you.",
    run: (s) => (s.pages[0]?.aboutLink || s.pages[0]?.local.emails.length || s.pages[0]?.local.phones.length ? ok("The start page leads to contact details or information about the owner.") : { status: "warn", detail: "No link to an about or contact page was recognised on the start page." }) },
  { id: "questions", group: "ai", title: "Common questions are answered", weight: 1, effort: "longer",
    fix: "Collect the questions customers really ask. Use each one as a heading and answer it in the first sentence below.",
    run: (_s, live) => {
      const total = live.reduce((a, p) => a + p.questions, 0);
      return total ? ok(`${n(total, "heading")} on the pages that were read ${total === 1 ? "is a question" : "are questions"}.`) : { status: "warn", detail: "No headings written as questions were found." };
    } },
  { id: "llms", group: "ai", title: "llms.txt", weight: 1, effort: "minutes",
    fix: "Optional. A draft is in this pack. Google does not require it, and support differs between AI tools.",
    run: (s) => ({ status: "info", detail: s.llmsTxt ? "An llms.txt file was found." : "No llms.txt was found. This is optional and is not scored." }) },

  // Security
  { id: "hsts", group: "security", title: "Browsers are told to use HTTPS only", weight: 2, effort: "minutes",
    fix: "Send the header Strict-Transport-Security: max-age=31536000 once every part of the site works over HTTPS.",
    run: (s) => (s.headers["strict-transport-security"] ? ok("The Strict-Transport-Security header is set.") : { status: "warn", detail: "The Strict-Transport-Security header is missing." }) },
  { id: "nosniff", group: "security", title: "File types cannot be guessed", weight: 1, effort: "minutes",
    fix: "Send the header X-Content-Type-Options: nosniff.",
    run: (s) => (/nosniff/i.test(s.headers["x-content-type-options"] || "") ? ok("The X-Content-Type-Options header is set.") : { status: "warn", detail: "The X-Content-Type-Options header is missing." }) },
  { id: "frame", group: "security", title: "Other sites cannot frame your pages", weight: 1, effort: "minutes",
    fix: "Send the header X-Frame-Options: SAMEORIGIN, or frame-ancestors in a Content-Security-Policy. Skip it if other sites need to embed your pages.",
    run: (s) => (s.headers["x-frame-options"] || /frame-ancestors/i.test(s.headers["content-security-policy"] || "") ? ok("Framing by other sites is limited.") : { status: "warn", detail: "Any site can show your pages inside its own frame." }) },
  { id: "referrer", group: "security", title: "Referrer information is limited", weight: 1, effort: "minutes",
    fix: "Send the header Referrer-Policy: strict-origin-when-cross-origin.",
    run: (s) => (s.headers["referrer-policy"] ? ok("The Referrer-Policy header is set.") : { status: "warn", detail: "The Referrer-Policy header is missing. Modern browsers use a safe default." }) },
  { id: "csp", group: "security", title: "A content security policy is set", weight: 1, effort: "longer",
    fix: "A Content-Security-Policy limits which scripts can run. Test it in report-only mode first, because a wrong policy can break the site.",
    run: (s) => (s.headers["content-security-policy"] ? ok("A Content-Security-Policy is set.") : { status: "warn", detail: "There is no Content-Security-Policy. This is a useful extra step, not an emergency." }) },
  { id: "mixed", group: "security", title: "Secure pages load only secure files", weight: 3, effort: "an hour or two",
    fix: "Change http:// to https:// in the addresses of images, scripts and styles.",
    run: (s, live) => (!s.origin.startsWith("https:") ? skip("This applies to HTTPS sites.") : onPages(live, live.filter((p) => p.mixed > 0), "files loaded over plain HTTP", "No files loaded over plain HTTP were found.", (p) => n(p.mixed, "file"))) },
  { id: "version", group: "security", title: "Software versions are not shown", weight: 1, effort: "minutes",
    fix: "Hide the version in the Server and X-Powered-By headers in the server settings. Keep the software up to date in any case.",
    run: (s) => {
      const seen = ["server", "x-powered-by"].map((h) => s.headers[h]).filter((v) => v && /\d+\.\d+/.test(v));
      return seen.length ? { status: "warn", detail: `The server shows its software version: ${seen.join(", ").slice(0, 120)}.` } : ok("The server does not show software versions.");
    } },

  // Local SEO
  { id: "phone", group: "local", title: "The phone number can be tapped", weight: 2, effort: "minutes",
    fix: "Make the phone number a link: <a href=\"tel:+...\">.",
    run: local((s) => (phones(s).length ? ok(`Phone links were found: ${phones(s).slice(0, 3).join(", ")}.`) : { status: "fail", detail: "No phone number that starts a call was found." })) },
  { id: "phone-code", group: "local", title: "The phone number has a country code", weight: 1, effort: "minutes",
    fix: "Write the number in the link with + and the country code, so that it works from abroad.",
    run: local((s) => {
      const bad = phones(s).filter((p) => !p.startsWith("+") && !p.startsWith("00"));
      return !phones(s).length ? skip("No phone link was found.") : bad.length ? { status: "warn", detail: `Without a country code: ${bad.slice(0, 3).join(", ")}.` } : ok("Phone links use the country code.");
    }) },
  { id: "listing", group: "local", title: "The site links to its Google listing", weight: 2, effort: "an hour or two",
    fix: "Search for your business on Google Maps. If it is not there, create a free Google Business Profile at google.com/business. If it is there and shows an option to claim it, the profile has not been claimed. Claim and verify it, then link to it from your contact page. The full checklist is in local-seo.md.",
    run: local((s) => {
      const link = googleListing(hrefs(s));
      return link ? ok(`A link to a place on Google was found: ${link}. Whether the profile is verified cannot be seen from outside.`) : { status: "warn", detail: "No link to a Google listing was found on the pages that were read. You may still have one, because this check cannot see that.", where: [`Look for it here: ${mapsSearch(nameOf(s))}`] };
    }) },
  { id: "map", group: "local", title: "Visitors can find the location", weight: 1, effort: "minutes",
    fix: "Add a map or a link to your place on Google Maps to the contact page.",
    run: local((s) => (s.pages.some((p) => p.local.hasMap) ? ok("A map or a link to one was found.") : { status: "warn", detail: "No map or link to a map was found." })) },
  { id: "business-data", group: "local", title: "Google can read the business details", weight: 3, effort: "an hour or two",
    fix: `Complete local-business.json from this pack, replace every value marked ${FILL_IN}, and add it to the home or contact page.`,
    run: local((s) => (business(s) ? ok(`Business structured data was found (${business(s)!.type || "Organization"}).`) : { status: "fail", detail: "No structured data with the address of the business was found." })) },
  { id: "address", group: "local", title: "The address is complete", weight: 2, effort: "minutes",
    fix: "Fill in street, city, postal code and country in the structured data, the same way they appear on the page.",
    run: local((s) => {
      const b = business(s);
      if (!b) return skip("There is no business structured data to check.");
      const missing = [["street", b.street], ["city", b.city], ["postal code", b.postalCode], ["country", b.country]].filter(([, v]) => !v).map(([k]) => k);
      return missing.length ? { status: "warn", detail: `The structured data has no ${missing.join(", ")}.` } : ok("Street, city, postal code and country are filled in.");
    }) },
  { id: "hours", group: "local", title: "Opening hours are published", weight: 1, effort: "minutes",
    fix: "Add openingHoursSpecification to the structured data if you have fixed hours. An example is in local-seo.md.",
    run: local((s) => (s.hasHours ? ok("Opening hours were found in the structured data.") : { status: "warn", detail: "No opening hours were found in the structured data of the start page." })) },
  { id: "phone-match", group: "local", title: "The phone number is the same everywhere", weight: 2, effort: "minutes",
    fix: "Use one main number in the page, the structured data and your Google Business Profile.",
    run: local((s) => {
      const b = business(s);
      if (!b?.phone || !phones(s).length) return skip("This needs a phone link and a phone number in the structured data.");
      return phones(s).some((p) => digits(p) === digits(b.phone!)) ? ok("The number in the structured data is also on the page.") : { status: "warn", detail: `The structured data says ${b.phone}, the links say ${phones(s).slice(0, 2).join(", ")}.` };
    }) },
];

/** The heading when the check finds a problem. */
const PROBLEM: Record<string, string> = {
  "listing": "No link to a Google listing",
  "social": "No links to social profiles",
  "sitemap-clean": "The sitemap lists pages that should not be there",
  "html": "Errors in the HTML code",
  "permalinks": "Page addresses that could be clearer",
  "depth": "Pages far from the start page",
  "orphans": "Pages that no link leads to",
  "heading-order": "Heading levels are skipped",
  "generic-links": "Links that do not say where they lead",
  "hreflang": "Language versions are not connected correctly",
  "alike": "Pages with almost the same text",
  "same-topic": "Pages that may compete with each other",
  "long-sentences": "Many long sentences",
  "subheadings": "Long texts without subheadings",
  "https": "The site is not on HTTPS",
  "http-redirect": "HTTP does not go to HTTPS",
  "www": "Two versions of the site, with and without www",
  "response": "The server answers slowly",
  "robots": "robots.txt is missing",
  "googlebot": "robots.txt blocks Google",
  "noindex": "Some pages are hidden from search",
  "sitemap": "The sitemap is missing",
  "sitemap-robots": "robots.txt does not name the sitemap",
  "canonical": "Pages without a canonical address",
  "canonical-host": "Canonical addresses point to another host",
  "broken-internal": "Broken links inside the site",
  "broken-external": "Broken links to other sites",
  "redirected": "Internal links go through redirects",
  "not-found": "Missing pages do not return a 404",
  "server-errors": "Some pages return an error",
  "viewport": "Pages are not set up for phones",
  "lang": "The page language is not set",
  "compression": "Pages are sent without compression",
  "title": "Pages without a title",
  "title-length": "Titles that are too short or can be cut",
  "title-unique": "Repeated titles",
  "description": "Pages without a meta description",
  "description-length": "Descriptions that are too short or can be cut",
  "description-unique": "Repeated descriptions",
  "h1": "Pages without a main heading",
  "h1-many": "More than one main heading",
  "alt": "Images without alternative text",
  "thin": "Pages with very little text",
  "empty-links": "Links without a readable name",
  "og": "Shared links have no title or image",
  "ai-bots": "AI search bots are blocked",
  "no-js": "Text is missing without JavaScript",
  "schema": "Pages without structured data",
  "schema-valid": "Structured data has errors",
  "identity": "The site does not say who is behind it",
  "same-as": "Official profiles are not connected",
  "about": "No about or contact page was found",
  "questions": "Common questions are not answered",
  "hsts": "Browsers are not told to use HTTPS only",
  "nosniff": "File types can be guessed",
  "frame": "Other sites can frame your pages",
  "referrer": "Referrer information is not limited",
  "csp": "There is no content security policy",
  "mixed": "Secure pages load insecure files",
  "version": "Software versions are shown",
  "phone": "The phone number cannot be tapped",
  "phone-code": "The phone number has no country code",
  "map": "There is no map",
  "business-data": "Google cannot read the business details",
  "address": "The address is not complete",
  "hours": "Opening hours are missing",
  "phone-match": "Phone numbers do not match"
};

export interface CheckResult extends Outcome {
  id: string;
  group: GroupId;
  title: string;
  weight: number;
  effort: string;
  fix: string;
}
export interface SiteReport {
  targetUrl: string;
  host: string;
  checkedAt: string;
  statusCode: number | null;
  pagesRead: number;
  pagesFound: number;
  linksChecked: number;
  wordpress: boolean;
  score: number;
  groups: { id: GroupId; name: string; score: number | null }[];
  counts: { pass: number; warn: number; fail: number; info: number; skip: number };
  checks: CheckResult[];
}

const POINTS = { pass: 1, warn: 0.5, fail: 0 } as const;
const scored = (c: CheckResult): c is CheckResult & { status: keyof typeof POINTS } => c.status in POINTS;

export function buildReport(s: SiteFacts): SiteReport {
  const checks: CheckResult[] = CHECKS.map((c) => {
    const { id, group, title, weight, effort, fix } = c;
    const result = c.run(s, s.pages);
    const bad = result.status === "fail" || result.status === "warn";
    return { id, group, title: (bad && PROBLEM[id]) || title, weight, effort, fix, ...result };
  });
  const groups = GROUPS.map((g) => {
    const mine = checks.filter((c) => c.group === g.id).filter(scored);
    const total = mine.reduce((a, c) => a + c.weight, 0);
    return { id: g.id, name: g.name, score: total ? Math.round((100 * mine.reduce((a, c) => a + c.weight * POINTS[c.status], 0)) / total) : null };
  });
  const used = GROUPS.filter((g) => groups.find((x) => x.id === g.id)!.score !== null);
  const score = Math.round(used.reduce((a, g) => a + g.weight * groups.find((x) => x.id === g.id)!.score!, 0) / Math.max(1, used.reduce((a, g) => a + g.weight, 0)));
  const counts = { pass: 0, warn: 0, fail: 0, info: 0, skip: 0 };
  checks.forEach((c) => counts[c.status]++);
  return { targetUrl: s.start, host: s.host, checkedAt: s.checkedAt, statusCode: s.statusCode, pagesRead: s.pages.length, pagesFound: s.pagesFound, linksChecked: s.linksChecked, wordpress: s.wordpress, score, groups, counts, checks };
}

/** Problems first, the ones that weigh most on top. */
export const problems = (r: SiteReport) =>
  r.checks.filter((c) => c.status === "fail" || c.status === "warn").sort((a, b) => (b.status === "fail" ? 1.2 : 0.5) * b.weight - (a.status === "fail" ? 1.2 : 0.5) * a.weight);

export const FREE_PROBLEMS = 3;

/** What a visitor sees for free: every result, and the full text of the three main problems. */
export function publicReport(r: SiteReport) {
  const open = new Set(problems(r).slice(0, FREE_PROBLEMS).map((c) => c.id));
  return {
    ...r,
    checks: r.checks.map(({ fix, where, detail, effort, ...c }) =>
      open.has(c.id) ? { ...c, detail, fix, effort, where: (where || []).slice(0, 3), whereTotal: where?.length || 0 } : { ...c, ...(c.status === "pass" || c.status === "info" || c.status === "skip" ? { detail } : { locked: true, whereTotal: where?.length || 0 }) },
    ),
    top: [...open],
  };
}
