import { PageSchema } from "../../components/PageSchema";
import { SITE } from "../../lib/site";

const title = "Privacy Policy";
const description = "What data the Web SEO Solutions audit tool uses, why, and who processes it.";

export const metadata = {
  title,
  description,
  alternates: { canonical: "/privacy" },
  openGraph: { type: "website", siteName: SITE.name, title, description, url: "/privacy", images: [{ url: "/og.jpg", width: 1200, height: 630, alt: SITE.name }] },
};

export default function Privacy() {
  return (
    <main className="wrap doc">
      <h1>Privacy Policy</h1>
      <p>Last updated: {SITE.updated}</p>
      <h2>Who is responsible</h2>
      <p>The data controller is {SITE.owner}, {SITE.address}. Contact: <a href={`mailto:${SITE.email}`}>{SITE.email}</a>.</p>
      <h2>What we use</h2>
      <ul>
        <li><strong>The website address you enter,</strong> here or by pressing the check button in our WordPress plugin. We use it to run the check. The result stays in the memory of our server for up to a day, so that you can buy and download the pack for the same check. We do not keep a database of checked websites.</li>
        <li><strong>Technical server logs.</strong> Our hosting provider can record the IP address, time, browser and requested address. We also count checks per IP address for up to an hour, in memory, to limit overuse.</li>
        <li><strong>Purchase data.</strong> Paddle collects your email, country and payment data at checkout. We never see your full card number. We can see the order, the email and the website it was bought for.</li>
        <li><strong>Transaction ID in your browser.</strong> After a purchase, your browser stores the transaction ID, the website name and the first result, so you can download the pack again and compare later checks. You can remove them with “Remove from this browser”.</li>
      </ul>
      <h2>Cookies and tracking</h2>
      <p>We do not use analytics or advertising cookies. The Paddle payment window loads when you start a purchase, and Paddle and its payment partners can then use cookies needed for payment and fraud prevention.</p>
      <h2>Why we may use this data</h2>
      <ul>
        <li>To run the check you asked for and deliver your purchase: performance of a contract.</li>
        <li>To limit overuse, prevent fraud and keep the service secure: our legitimate interest.</li>
        <li>To keep accounting records and answer authorities: legal obligation.</li>
      </ul>
      <h2>Who processes it</h2>
      <ul>
        <li>Vercel, for hosting. Data can be processed in the United States.</li>
        <li>Paddle, as the seller of record for payments. See the <a href="https://www.paddle.com/legal/privacy">Paddle privacy policy</a>.</li>
        <li>Professional advisers, such as an accountant, and authorities where the law requires it.</li>
      </ul>
      <p>Where data leaves your country, we rely on the transfer safeguards in the terms of these providers, such as standard contractual clauses.</p>
      <h2>Security</h2>
      <p>Connections are encrypted, and access to order data is limited to the operator.</p>
      <h2>How long</h2>
      <p>Server logs are kept for the period set by the hosting provider. Order records are kept as long as the law requires. Messages you send us are kept as long as needed to answer you.</p>
      <h2>Your rights</h2>
      <p>You can ask for access, correction, deletion, restriction or portability of your data, and you can object to its use. Write to us at the address above. You can also complain to the data protection authority in your country.</p>
      <PageSchema path="/privacy" name={title} description={description} />
    </main>
  );
}
