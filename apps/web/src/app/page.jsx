import { AuditFixPackPanel } from "../components/AuditFixPackPanel";
import { SITE } from "../lib/site";

export const metadata = { alternates: { canonical: "/" } };

const files = [
  ["action-plan.md", "What was found on the page and what to do, in order."],
  ["robots.txt", "Your current file with a sitemap line added if it is missing, or a new file if you have none."],
  ["sitemap.xml", "A draft with the pages linked from the checked page. Add the rest before you publish it."],
  ["schema-ld.json", "Basic structured data for the website and the page, filled in from your content."],
  ["llms.txt, ai.txt", "Optional files that describe your site to AI tools. Google does not require them."],
  ["broken-links-report.csv", "Links that returned an error, with the link text and the status code."],
];

const questions = [
  ["What does the audit check?", "One page: server response, title, description, headings, image alt text, structured data, contact links, robots.txt, sitemap and the links on the page. It is a starting point, not a review of a whole website."],
  ["What do I get for $29?", "A ZIP file for one website, made from its own content. It is a one-time payment, not a subscription, and you can download the pack again for 30 days. You add the files to your site yourself."],
  ["Will this put me first on Google?", "No tool can promise that. The pack helps you fix technical basics. Rankings also depend on your content, your competitors and links from other sites."],
  ["Why can some websites not be checked?", "Some servers block automated visits. In that case checkout does not open, so you do not pay for an empty pack."],
  ["Can you make the changes for me?", `Yes, as a separate service. Write to ${SITE.email} or on WhatsApp, ${SITE.phone}.`],
];

const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebApplication",
      "@id": `${SITE.url}/#app`,
      name: SITE.name,
      url: `${SITE.url}/`,
      applicationCategory: "BusinessApplication",
      operatingSystem: "Any",
      provider: { "@id": `${SITE.portfolio}#org` },
      offers: [
        { "@type": "Offer", name: "Page audit", price: "0", priceCurrency: "USD" },
        { "@type": "Offer", name: "SEO Fix Pack", price: "29", priceCurrency: "USD" },
      ],
    },
    { "@type": "Organization", "@id": `${SITE.portfolio}#org`, name: "Web SEO Solutions", url: SITE.portfolio, email: SITE.email },
    {
      "@type": "FAQPage",
      mainEntity: questions.map(([name, text]) => ({ "@type": "Question", name, acceptedAnswer: { "@type": "Answer", text } })),
    },
  ],
};

export default function Page() {
  return (
    <main>
      <section className="hero">
        <div className="wrap">
          <h1>Check what is holding your website back in Google search</h1>
          <p className="lead">Technical SEO is the foundation. If Google cannot read a page properly, good content is not enough. Check a page for free, and get the files to fix it for $29.</p>
          <div className="panel">
            <AuditFixPackPanel />
          </div>
        </div>
      </section>
      <section className="sec" id="fix-pack">
        <div className="wrap">
          <h2>What is in the Fix Pack</h2>
          <dl className="files">
            {files.map(([name, text]) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>{text}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>
      <section className="sec faq" id="questions">
        <div className="wrap">
          <h2>Questions</h2>
          {questions.map(([q, a]) => (
            <div key={q}>
              <h3>{q}</h3>
              <p>{a}</p>
            </div>
          ))}
        </div>
      </section>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
    </main>
  );
}
