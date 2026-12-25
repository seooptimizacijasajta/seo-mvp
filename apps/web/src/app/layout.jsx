import "./globals.css";
import { SITE } from "../lib/site";

const title = "Technical SEO Audit: What Is Holding Your Site Back?";
const description =
  "Free website check on up to 25 pages: technical SEO, content, structure, AI search, security and local SEO. Full report and files for $29, once.";

export const metadata = {
  metadataBase: new URL(SITE.url),
  title: { default: title, template: "%s | Web SEO Solutions Audit" },
  description,
  openGraph: {
    type: "website",
    siteName: SITE.name,
    title,
    description,
    locale: "en_US",
    images: [{ url: "/og.jpg", width: 1200, height: 630, alt: "Web SEO Solutions Audit" }],
  },
  twitter: { card: "summary_large_image", images: ["/og.jpg"] },
  icons: { icon: [{ url: "/favicon.ico", sizes: "32x32" }, { url: "/favicon.svg", type: "image/svg+xml" }], apple: "/apple-touch-icon.png" },
};

export const viewport = { width: "device-width", initialScale: 1, themeColor: "#112d50" };

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        <header className="site-head">
          <div className="wrap">
            <a className="brand" href="/">
              <img src="/favicon.svg" width="30" height="30" alt="" />
              {SITE.name}
            </a>
            <nav aria-label="Main">
              <a href="/sample-report">Sample</a>
              <a href="/pricing">Pricing</a>
              <a href="/#questions">Questions</a>
              <a href={SITE.portfolio}>About us</a>
            </nav>
          </div>
        </header>
        {children}
        <footer className="site-foot">
          <div className="wrap">
            <span>
              © 2026 Web SEO Solutions
              <br />
              {SITE.address}
            </span>
            <span>
              <a href="/terms">Terms</a>
              <a href="/privacy">Privacy</a>
              <a href="/refunds">Refunds</a>
              <a href={`mailto:${SITE.email}`}>{SITE.email}</a>
            </span>
          </div>
        </footer>
      </body>
    </html>
  );
}
