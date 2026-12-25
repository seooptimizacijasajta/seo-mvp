import { SITE } from "../lib/site";
export default function sitemap() {
  return ["/", "/pricing", "/sample-report", "/terms", "/privacy", "/refunds"].map((path) => ({ url: SITE.url + path, lastModified: "2026-12-25" }));
}
