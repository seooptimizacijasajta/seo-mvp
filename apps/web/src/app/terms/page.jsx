import { PageSchema } from "../../components/PageSchema";
import { SITE } from "../../lib/site";

const title = "Terms of Service";
const description = "Terms for the free website check and the paid SEO Fix Pack by Web SEO Solutions.";

export const metadata = {
  title,
  description,
  alternates: { canonical: "/terms" },
  openGraph: { type: "website", siteName: SITE.name, title, description, url: "/terms", images: [{ url: "/og.jpg", width: 1200, height: 630, alt: SITE.name }] },
};

export default function Terms() {
  return (
    <main className="wrap doc">
      <h1>Terms of Service</h1>
      <p>Last updated: {SITE.updated}</p>
      <h2>Who provides the service</h2>
      <p>{SITE.name} is operated by {SITE.owner}, {SITE.address}. Contact: <a href={`mailto:${SITE.email}`}>{SITE.email}</a>. When you use the service, you enter into an agreement with this operator and accept these terms.</p>
      <h2>What the service does</h2>
      <p>The free check reads up to 25 public pages of a website and some of the links on them. For the SEO Fix Pack we read up to 200 public pages. How many can be read depends on the size and speed of the website. The SEO Fix Pack is a ZIP file with a full report, suggestions and draft files for one website, made automatically from its public content. It includes a WordPress plugin with the results for that website.</p>
      <h2>Your responsibility</h2>
      <ul>
        <li>Check only websites that you own or are allowed to check.</li>
        <li>Do not use the service for anything unlawful, for fraud or spam, or to violate the rights of others.</li>
        <li>Do not overload, attack or probe this service or other websites, and do not get around its limits.</li>
        <li>Review the files and back up your site before you publish anything or install the plugin.</li>
      </ul>
      <h2>Price and payment</h2>
      <p>The SEO Fix Pack costs $29 as a one-time payment. Tax may apply and is shown at checkout. Our order process is conducted by our online reseller Paddle.com. Paddle.com is the Merchant of Record for all our orders, handles order-related inquiries and processes returns. The <a href="https://www.paddle.com/legal/buyer-terms">Paddle Buyer Terms</a> apply to the payment.</p>
      <h2>Delivery</h2>
      <p>The ZIP file downloads in your browser after the payment is confirmed. The transaction ID lets you download it again for 30 days after the purchase. Within the same 30 days you can also check the same website again. A new download can be made from a new check of the website, so the content can change. Keep a copy of the file.</p>
      <h2>Use of the files</h2>
      <p>You may use and change the files for the website you bought them for, including for a client. You may not resell the pack as your own automated service. The code of the WordPress plugin is licensed under the GNU General Public License, version 2 or later, and that license applies to it instead.</p>
      <h2>Ownership</h2>
      <p>The service, its design and its code belong to us or our licensors. You get the right to use the files described above, not ownership of the service.</p>
      <h2>Limits and suspension</h2>
      <p>We limit the number of free checks. We can suspend access after a serious or repeated breach of these terms, non-payment, or a security or fraud risk.</p>
      <h2>Availability</h2>
      <p>We do not promise that the service will always be available or free of errors.</p>
      <h2>No promise of rankings</h2>
      <p>Search engines decide on their own what they show. We do not promise any position, traffic or income. Automatic checks can miss problems or report something that is not a problem.</p>
      <h2>Liability</h2>
      <p>To the extent the law allows, our total liability for a purchase is limited to the amount you paid for it. Nothing in these terms limits rights that you have as a consumer under mandatory law.</p>
      <h2>Refunds</h2>
      <p>See the <a href="/refunds">refund policy</a>.</p>
      <h2>Changes and law</h2>
      <p>We may update these terms. The version published when you buy applies to that purchase. The law of the Republic of Serbia applies, without taking away the protection of mandatory consumer law in your country.</p>
      <PageSchema path="/terms" name={title} description={description} />
    </main>
  );
}
