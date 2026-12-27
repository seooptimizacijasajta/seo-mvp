import { AuditTool } from "../components/AuditTool";
import { JsonLd, ORGANIZATION } from "../components/PageSchema";
import { Sheet } from "../components/ReportView";
import checks from "../data/checks.json";
import sample from "../data/sample.json";
import { FIX_PACK_FILES } from "../lib/files";
import { dateOf } from "../lib/report";
import { SITE } from "../lib/site";

export const metadata = { alternates: { canonical: "/" } };

const total = checks.reduce((sum, g) => sum + g.checks.length, 0);

const questions = [
  ["What does the check read?", `The free check reads up to 25 public pages, starting with the address you enter, and up to 80 more links on them. The Fix Pack reads up to 200 pages and up to 300 more links. Both run ${total} checks in six areas. The score can change a little when more pages are read.`],
  ["What is free and what costs $29?", "Free: the score, the result of every check, and the three main problems explained. The Fix Pack for $29 explains all problems, names the pages concerned, and adds the PDF report, the plan, the AI fix file and the website files. For 30 days you can check the site again and see what is fixed. It is a one-time payment for one website."],
  ["Is there a plugin for WordPress?", "Yes, it is part of the Fix Pack at no extra cost. It is made from your report. Nothing changes until you turn a fix on, and you can turn each one off again. It works next to Yoast SEO, Rank Math and similar plugins and leaves titles and descriptions to them. It needs WordPress 6.0 and PHP 7.4 or newer. Some work stays with you, such as writing texts."],
  ["What is the AI fix file?", "A text file with your problems and clear instructions. You give it to ChatGPT, Claude or Cursor, and the assistant goes through the fixes with you, one at a time. You need your own account with that assistant."],
  ["Can I see whether my changes worked?", "Yes. After a purchase, use “Check again and compare” in the same browser. You see the old and new score, what is fixed and what is left. It works for 30 days for the website you bought the pack for."],
  ["Do you grade the quality of my content?", "Not as a whole, because no software can say how good a text is for your customers. The check looks at things that can be measured: repeated texts, pages that compete with each other, very long sentences and long texts without subheadings."],
  ["Will this put me first on Google?", "No tool can promise that. The pack helps you fix technical basics. Rankings also depend on your content, your competitors and links from other sites."],
  ["Do you check my Google listing and social profiles?", "We check whether your site links to them. Nobody can see from outside whether a Google listing is verified, so the pack gives you a ready search link and the steps to claim and verify it."],
  ["Do you check whether ChatGPT mentions my business?", "No. We check whether AI search tools are allowed to read your site and can understand it. Whether they mention you is their decision, and it changes from answer to answer."],
  ["Why can some websites not be checked?", "Some servers show a security page to automated visitors. We do not go around it. You cannot buy a pack for a site that we could not read."],
  ["Can you make the changes for me?", `Yes, as a separate service with its own quote. It is not part of the Fix Pack and is not sold through Paddle. Write to ${SITE.email} or on WhatsApp, ${SITE.phone}.`],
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
        { "@type": "Offer", name: "Website check", price: "0", priceCurrency: "USD" },
        { "@type": "Offer", name: "SEO Fix Pack", price: "29", priceCurrency: "USD" },
      ],
    },
    ORGANIZATION,
    { "@type": "FAQPage", mainEntity: questions.map(([name, text]) => ({ "@type": "Question", name, acceptedAnswer: { "@type": "Answer", text } })) },
  ],
};

export default function Page() {
  return (
    <main>
      <AuditTool
        sample={
          <figure>
            <Sheet report={sample} />
            <figcaption>
              A real report on {sample.host}, one of our own sites, from {dateOf(sample.checkedAt)}. <a href="/sample-report">Open the full sample</a>
            </figcaption>
          </figure>
        }
      />

      <section className="sec" id="checks">
        <div className="wrap">
          <h2>What the {total} checks cover</h2>
          <div className="areas">
            {checks.map((g) => (
              <div key={g.id} className={g.id}>
                <h3>{g.name} <span>{g.checks.length}</span></h3>
                <ul>{g.checks.map((c) => <li key={c}>{c}</li>)}</ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="sec" id="fix-pack">
        <div className="wrap">
          <h2>What you get for $29</h2>
          <p className="intro">One ZIP file for one website, made from its own pages. You see your score and main problems before you decide. <a href="/sample-report">See a full sample</a></p>
          <div className="pack">
            <a href="/sample-seo-report.pdf"><img src="/sample-report-pages.webp" width="760" height="1010" loading="lazy" alt="Two pages of the sample PDF report: the score with five areas, and the list of problems with fixes" /></a>
            <dl className="files stacked">
              {FIX_PACK_FILES.map(([name, text]) => (
                <div key={name}><dt>{name}</dt><dd>{text}</dd></div>
              ))}
            </dl>
          </div>
        </div>
      </section>

      <section className="sec" id="wordpress">
        <div className="wrap">
          <h2>Includes a plugin for WordPress sites</h2>
          <p className="intro">It comes with the Fix Pack and already knows what your report found. Install it, press one button for the recommended fixes, then add your own titles, descriptions, image texts and business details.</p>
          <figure className="shot">
            <img src="/wordpress-plugin.webp" width="1280" height="760" loading="lazy" alt="The SEO Fix Pack page in WordPress: the score, a button that turns on 10 recommended fixes, and a list of fixes marked as found in the report" />
            <figcaption>The plugin on our test site.</figcaption>
          </figure>
        </div>
      </section>

      <section className="sec">
        <div className="wrap maker">
          <div>
            <h2>Made by someone who does this for a living</h2>
            <p>Branislav Grujić has worked in SEO for 22 years, for companies in Belgrade and Melbourne and on his own sites.</p>
            <p><a href={SITE.portfolio}>See the live projects</a> or <a href="https://www.linkedin.com/in/branislavgrujic">his LinkedIn profile</a>.</p>
          </div>
          <ul>
            <li><b>No account</b>Enter an address and read the result.</li>
            <li><b>No subscription</b>One payment for one website, with new checks for 30 days.</li>
            <li><b>No invented numbers</b>Every finding comes from a page you can open.</li>
          </ul>
        </div>
      </section>

      <section className="sec faq" id="questions">
        <div className="wrap">
          <h2>Questions</h2>
          {questions.map(([q, a]) => (
            <div key={q}><h3>{q}</h3><p>{a}</p></div>
          ))}
        </div>
      </section>
      <JsonLd data={jsonLd} />
    </main>
  );
}
