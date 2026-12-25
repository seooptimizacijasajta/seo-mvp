export interface LocalFacts {
  phones: string[];
  emails: string[];
  hasMap: boolean;
  schemaTypes: string[];
  /** Business details the page already publishes as structured data. */
  business: { type: string | null; name: string | null; phone: string | null; street: string | null; city: string | null; region: string | null; postalCode: string | null; country: string | null } | null;
}

const NOT_BUSINESS = new Set(["WebSite", "WebPage", "Person", "Event", "Place", "PostalAddress", "Product", "Offer", "JobPosting", "Article", "BlogPosting", "NewsArticle", "Residence", "House", "Apartment"]);
const GENERIC = new Set(["Organization", "Corporation", "OnlineBusiness", "OnlineStore", "NGO"]);

const text = (v: unknown): string | null => {
  const s = typeof v === "number" ? String(v) : v;
  return typeof s === "string" && s.trim() ? s.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 200) : null;
};
const first = (v: any) => (Array.isArray(v) ? v[0] : v);
const typesOf = (n: any): string[] => (Array.isArray(n?.["@type"]) ? n["@type"] : [n?.["@type"]]).filter((t: unknown) => typeof t === "string").map((t: string) => t.replace(/^https?:\/\/schema\.org\//, ""));

function decodeLink(v: string): string {
  const s = v.split("?")[0].replace(/&#0*43;|&#x0*2b;|&plus;/gi, "+").replace(/&amp;/g, "&").trim();
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

export function readLocalFacts(rawHtml: string): LocalFacts {
  const html = rawHtml.replace(/<!--[\s\S]*?-->/g, "");
  const nodes: any[] = [];
  const walk = (n: any, depth: number) => {
    if (!n || typeof n !== "object" || depth > 8 || nodes.length > 500) return;
    if (Array.isArray(n)) return n.forEach((x) => walk(x, depth + 1));
    if (n["@type"]) nodes.push(n);
    Object.values(n).forEach((x) => walk(x, depth + 1));
  };
  for (const m of html.matchAll(/<script[^>]+type\s*=\s*["']?application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      walk(JSON.parse(m[1].trim()), 0);
    } catch {
      // Broken JSON-LD on the audited page is skipped.
    }
  }

  const candidates = nodes.filter((n) => typesOf(n).some((t) => !NOT_BUSINESS.has(t)) && (n.address || typesOf(n).includes("LocalBusiness")));
  const found = candidates.find((n) => typesOf(n).some((t) => !GENERIC.has(t))) || candidates[0];
  const address = first(found?.address);

  const links = (scheme: string) =>
    Array.from(html.matchAll(new RegExp(`href\\s*=\\s*["']${scheme}:([^"']+)["']`, "gi")), (m) => decodeLink(m[1]));
  const phones = links("tel").filter((p) => /^[+\d\s().\/-]+$/.test(p)).map((p) => (p.trim().startsWith("+") ? "+" : "") + p.replace(/\D/g, "")).filter((p) => p.replace("+", "").length >= 6);
  const emails = links("mailto").map((e) => e.toLowerCase()).filter((e) => /^[^\s@<>"]+@[^\s@<>"]+\.[a-z]{2,}$/.test(e));

  return {
    phones: [...new Set(phones)].slice(0, 5),
    emails: [...new Set(emails)].slice(0, 5),
    hasMap: /(google\.[a-z.]+\/maps|maps\.google\.|goo\.gl\/maps|maps\.app\.goo\.gl|openstreetmap\.org)/i.test(html),
    schemaTypes: [...new Set(nodes.flatMap(typesOf))].slice(0, 20),
    business: found
      ? {
          type: typesOf(found).find((t) => !GENERIC.has(t)) || null,
          name: text(found.name),
          phone: text(first(found.telephone)),
          street: text(address?.streetAddress),
          city: text(address?.addressLocality),
          region: text(address?.addressRegion),
          postalCode: text(address?.postalCode),
          country: text(address?.addressCountry?.name ?? address?.addressCountry),
        }
      : null,
  };
}

export const FILL_IN = "REPLACE THIS";

/** Structured data for a local business. Nothing is guessed: unknown address fields say REPLACE THIS. */
export function buildLocalBusiness(origin: string, name: string, local: LocalFacts) {
  const b = local.business;
  const phone = b?.phone || local.phones[0];
  return {
    "@context": "https://schema.org",
    "@type": b?.type || "LocalBusiness",
    "@id": `${origin}/#business`,
    name: b?.name || name,
    url: `${origin}/`,
    ...(phone ? { telephone: phone } : {}),
    ...(local.emails[0] ? { email: local.emails[0] } : {}),
    address: {
      "@type": "PostalAddress",
      streetAddress: b?.street || `${FILL_IN}: street and number`,
      addressLocality: b?.city || `${FILL_IN}: city`,
      ...(b?.region ? { addressRegion: b.region } : {}),
      postalCode: b?.postalCode || `${FILL_IN}: postal code`,
      addressCountry: b?.country || `${FILL_IN}: two-letter country code`,
    },
  };
}

export function buildLocalPlan(targetUrl: string, title: string | null, local: LocalFacts, listing: string | null, search: string, social: { network: string; url: string }[]): string {
  const b = local.business;
  const phone = b?.phone || local.phones[0];
  const todo: string[] = [];
  if (!local.phones.length) todo.push("Add a phone number that starts a call when tapped: <a href=\"tel:+...\">. None was found on this page.");
  if (phone && !phone.startsWith("+")) todo.push(`Write the phone number with its country code. Found: ${phone}`);
  if (!local.hasMap) todo.push("Show a map or a link to your location. None was found on this page.");
  if (!b) todo.push("Add business structured data. Complete local-business.json and place it on your home or contact page.");
  else if (!b.street || !b.city) todo.push("Complete the address in the structured data that is already on the page.");
  if (b?.city && title && !title.toLowerCase().includes(b.city.toLowerCase()))
    todo.push(`Consider adding the city to the title. The address says ${b.city}, the title does not mention it.`);
  if (!b?.city) todo.push("Check that the page names the city or area you serve, in the title and in the text.");

  return [
    `# Local SEO for ${targetUrl}`,
    "",
    "Use this file if you serve customers at an address or in a certain area. Skip it if you only work online.",
    "",
    "## What was found on the page",
    `- Phone links: ${local.phones.join(", ") || "none"}`,
    `- Email links: ${local.emails.join(", ") || "none"}`,
    `- Map: ${local.hasMap ? "found" : "not found"}`,
    `- Business structured data: ${b ? `found (${b.type || "Organization"})` : "not found"}`,
    `- City in the structured data: ${b?.city || "not found"}`,
    "",
    "## What to do on the website",
    ...todo.map((x, i) => `${i + 1}. ${x}`),
    ...(todo.length ? [] : ["No problems were found in the checks above."]),
    "",
    "## How to use local-business.json",
    ...(b ? ["Your page already has business structured data. Update that block instead of adding a second one.", ""] : []),
    `1. Replace every value that says ${FILL_IN}. Do not publish the file before that.`,
    "2. Change LocalBusiness to the closest type, for example Restaurant, Dentist or HairSalon. The list is on schema.org/LocalBusiness.",
    "3. Add opening hours if you have them:",
    "",
    '   "openingHoursSpecification": [{ "@type": "OpeningHoursSpecification", "dayOfWeek": ["Monday", "Tuesday"], "opens": "09:00", "closes": "17:00" }]',
    "",
    "4. Paste it into a <script type=\"application/ld+json\"> tag. Test it at https://search.google.com/test/rich-results",
    "",
    "## Do you have a Google listing, and is it yours?",
    listing ? `Your site links to this place on Google: ${listing}` : "Your site does not link to a listing, so check it by hand:",
    `1. Open this search: ${search}`,
    "2. If your business is not there, create a free profile at https://www.google.com/business/",
    "3. If it is there and shows an option to claim it, nobody has claimed it yet. Claim it with the Google account of the business.",
    "4. Verify it. Google shows which way is available for you. Until then you may not be able to manage everything that customers see.",
    "5. Link to the listing from your contact page.",
    "",
    "## Social profiles",
    social.length ? `Found on your site: ${social.map((x) => `${x.network} (${x.url})`).join(", ")}` : "No social profiles were found on your site.",
    "",
    "- Choose the one or two networks your customers use. For most local businesses that is Facebook or Instagram.",
    "- Use the same name, address, phone and website everywhere.",
    "- Post on a pace you can keep, for example once a week: finished work, new offers, answers to questions, changes in opening hours.",
    "- Link each post to the page that fits it, not always to the start page.",
    "- Google has not confirmed social posts as a direct ranking factor. They bring visitors, reviews and people who search for your name.",
    "",
    "## Google Business Profile checklist",
    "This part is not checked automatically. Go through it yourself.",
    "",
    "- [ ] The profile is claimed and verified",
    "- [ ] The name is your real business name, without added keywords or city",
    "- [ ] The main category is the closest match for what you do",
    "- [ ] Name, address and phone match your website and other listings",
    "- [ ] Opening hours are correct, including holidays",
    "- [ ] Services or products are listed",
    "- [ ] There are recent photos of the place, the team or the work",
    "- [ ] The website link opens the right page",
    "- [ ] You ask real customers for reviews, without gifts or discounts in return",
    "- [ ] You reply to reviews, including the bad ones",
    "",
  ].join("\n");
}
