const NETWORKS: [string, RegExp][] = [
  ["Facebook", /^(?:[a-z-]+\.)?(?:facebook|fb)\.com$/],
  ["Instagram", /^(?:www\.)?instagram\.com$/],
  ["LinkedIn", /^(?:[a-z]+\.)?linkedin\.com$/],
  ["YouTube", /^(?:www\.|m\.)?youtube\.com$/],
  ["TikTok", /^(?:www\.)?tiktok\.com$/],
  ["X", /^(?:www\.|mobile\.)?(?:x|twitter)\.com$/],
  ["Pinterest", /^(?:[a-z]+\.)?pinterest\.[a-z.]+$/],
  ["Threads", /^(?:www\.)?threads\.(?:net|com)$/],
];
// Share buttons, single posts, embedded players and login pages are not profiles.
const NOT_PROFILE = /^\/(?:sharer?|share|sharing|intent|dialog|plugins|tr|login|signup|hashtag|search|explore|watch|embed|shorts|playlist|results|p|reel|pin|home|privacy|policy|policies|legal|help|terms)(?:[/.?]|$)|\/(?:status|posts|sharearticle|create|video)(?:\/|$)/i;

/** Social profiles that the site links to, one for each network. */
export function socialProfiles(hrefs: string[]): { network: string; url: string }[] {
  const found = new Map<string, string>();
  for (const href of hrefs) {
    try {
      const u = new URL(href);
      const network = NETWORKS.find(([, host]) => host.test(u.hostname.toLowerCase()))?.[0];
      const numbered = /^\/profile\.php$/i.test(u.pathname) && u.searchParams.has("id");
      if (network && !found.has(network) && (numbered || (u.pathname.length > 1 && !NOT_PROFILE.test(u.pathname)))) found.set(network, href);
    } catch {
      // not an address
    }
  }
  return [...found].map(([network, url]) => ({ network, url }));
}

/** A link that opens one place on Google, such as a Business Profile. A plain map search does not count. */
export function googleListing(hrefs: string[]): string | null {
  return hrefs.find((h) => /^https?:\/\/(?:maps\.app\.goo\.gl|goo\.gl\/maps|g\.page|g\.co\/kgs|share\.google)\/|^https?:\/\/(?:www\.|maps\.)?google\.[a-z.]+\/maps(?:\/place\/|.*[?&](?:cid|query_place_id)=)|^https?:\/\/maps\.google\.[a-z.]+\/.*[?&]cid=/i.test(h)) || null;
}

/** Opens Google Maps with the name of the business, so that the owner can look for the profile. */
export const mapsSearch = (name: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(name)}`;
