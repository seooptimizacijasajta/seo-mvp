import { Findings, Sheet } from "../../components/ReportView";
import sample from "../../data/sample.json";
import { dateOf } from "../../lib/report";
import { PageSchema } from "../../components/PageSchema";
import { SITE } from "../../lib/site";

const description = `A full SEO report on ${sample.host}, one of our own websites, exactly as the tool wrote it.`;

export const metadata = {
  title: "Sample SEO Report",
  description,
  alternates: { canonical: "/sample-report" },
  openGraph: { type: "website", siteName: SITE.name, title: "Sample SEO report", description, url: "/sample-report", images: [{ url: "/og.jpg", width: 1200, height: 630, alt: SITE.name }] },
};

export default function SampleReport() {
  return (
    <main className="wrap result sample">
      <h1>Sample SEO report</h1>
      <p className="intro">This is the full report on {sample.host}, one of our own websites, from {dateOf(sample.checkedAt)}. It includes the problems the tool found on our site. A buyer also gets the files for the website.</p>
      <div className="offer-go">
        <a className="buy" href="/sample-seo-report.pdf">Open the sample as PDF</a>
        <a href="/">Check my own site</a>
      </div>
      <h2 className="report-of">Report for {sample.host}</h2>
      <Sheet report={sample} />
      <Findings report={sample} />
      <PageSchema path="/sample-report" name="Sample SEO report" description={description} />
    </main>
  );
}
