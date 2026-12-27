import { FIX_PACK_FILES } from "../../lib/files";
import { ORGANIZATION, PageSchema } from "../../components/PageSchema";
import { SITE } from "../../lib/site";

const description = "The website check is free. The SEO Fix Pack costs $29 once, for one website, with no subscription.";

export const metadata = {
  title: "Pricing",
  description,
  alternates: { canonical: "/pricing" },
  openGraph: { type: "website", siteName: SITE.name, title: "Pricing: free check, $29 Fix Pack", description, url: "/pricing", images: [{ url: "/og.jpg", width: 1200, height: 630, alt: SITE.name }] },
};

const rows = [
  ["What you get", "Your score, the result of every check, and the three main problems explained", "All problems explained, a PDF report, an action plan, an AI fix file and the files listed below"],
  ["WordPress plugin", "No", "Included, made from your report"],
  ["Covers", "Up to 25 pages of a site", "Up to 200 pages, for one website per purchase"],
  ["Payment", "None, no account needed", "One-time, no subscription"],
  ["New checks after your changes", "Yes, with the free result", "Yes, for 30 days, with a comparison of before and after"],
  ["Delivery", "Right away", "Download when the full check is done, usually within a few minutes, available for 30 days"],
];

export default function Pricing() {
  return (
    <main className="wrap">
      <div className="price">
        <h1>Pricing</h1>
        <table>
          <thead>
            <tr><td></td><th scope="col">Website check</th><th scope="col">SEO Fix Pack</th></tr>
          </thead>
          <tbody>
            <tr><th scope="row">Price</th><td><span className="sum">Free</span></td><td><span className="sum">$29</span></td></tr>
            {rows.map(([name, free, paid]) => (
              <tr key={name}><th scope="row">{name}</th><td>{free}</td><td>{paid}</td></tr>
            ))}
          </tbody>
        </table>
        <div className="offer-go"><a className="buy" href="/">Check my site</a><a href="/sample-report">See a sample report</a></div>
      </div>
      <section className="sec">
        <h2>What is in the Fix Pack</h2>
        <dl className="files">
          {FIX_PACK_FILES.map(([name, text]) => (
            <div key={name}><dt>{name}</dt><dd>{text}</dd></div>
          ))}
        </dl>
      </section>
      <section className="sec price">
        <h2>Payment, tax and refunds</h2>
        <p className="doc-p">Prices are in US dollars. Payments are handled by our reseller Paddle, the Merchant of Record for the order. Tax may be added at checkout, depending on your country.</p>
        <p className="doc-p">You can ask for a refund within 14 days of the purchase. See the <a href="/refunds">refund policy</a> and the <a href="/terms">terms</a>.</p>
        <p className="doc-p">The Fix Pack is made by software. You add the files or the WordPress plugin to your website yourself. If you want us to make the changes, that is a separate service with its own quote, and it is not sold through Paddle. Write to <a href={`mailto:${SITE.email}`}>{SITE.email}</a>.</p>
      </section>
      <PageSchema
        path="/pricing"
        name="Pricing"
        description={description}
        extra={[
          {
            "@type": "Product",
            name: "SEO Fix Pack",
            description: "A PDF report, an action plan, an AI fix file and draft files for one website.",
            image: `${SITE.url}/og.jpg`,
            brand: { "@id": ORGANIZATION["@id"] },
            offers: { "@type": "Offer", price: "29", priceCurrency: "USD", availability: "https://schema.org/InStock", url: `${SITE.url}/pricing` },
          },
        ]}
      />
    </main>
  );
}
