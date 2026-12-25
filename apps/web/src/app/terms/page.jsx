import { SITE } from "../../lib/site";

export const metadata = { title: "Terms of Service", description: "Terms for the free page audit and the paid SEO Fix Pack by Web SEO Solutions.", alternates: { canonical: "/terms" } };

export default function Terms() {
  return (
    <main className="wrap doc">
      <h1>Terms of Service</h1>
      <p>Last updated: {SITE.updated}</p>
      <h2>Who provides the service</h2>
      <p>{SITE.name} is operated by {SITE.owner}, {SITE.address}. Contact: <a href={`mailto:${SITE.email}`}>{SITE.email}</a>.</p>
      <h2>What the service does</h2>
      <p>The free audit checks one public web page and some of the links on it. The SEO Fix Pack is a ZIP file with suggestions and draft files for one website, made automatically from its public content.</p>
      <h2>Your responsibility</h2>
      <ul>
        <li>Check only websites that you own or are allowed to check.</li>
        <li>Do not use the service to overload, attack or probe other websites.</li>
        <li>Review the files and back up your site before you publish anything.</li>
      </ul>
      <h2>Price and payment</h2>
      <p>The SEO Fix Pack costs $29 as a one-time payment. Tax may apply and is shown at checkout. Our order process is conducted by our online reseller Paddle.com. Paddle.com is the Merchant of Record for all our orders, handles order-related inquiries and processes returns.</p>
      <h2>Delivery</h2>
      <p>The ZIP file downloads in your browser after the payment is confirmed. The transaction ID lets you download it again. Each new download is made from the current state of the website, so the content can change. Keep a copy of the file.</p>
      <h2>Use of the files</h2>
      <p>You may use and change the files for the website you bought them for, including for a client. You may not resell the pack as your own automated service.</p>
      <h2>No promise of rankings</h2>
      <p>Search engines decide on their own what they show. We do not promise any position, traffic or income. Automatic checks can miss problems or report something that is not a problem.</p>
      <h2>Liability</h2>
      <p>To the extent the law allows, our total liability for a purchase is limited to the amount you paid for it. Nothing in these terms limits rights that you have as a consumer under mandatory law.</p>
      <h2>Refunds</h2>
      <p>See the <a href="/refunds">refund policy</a>.</p>
      <h2>Changes and law</h2>
      <p>We may update these terms. The version published when you buy applies to that purchase. The law of the Republic of Serbia applies, without taking away the protection of mandatory consumer law in your country.</p>
    </main>
  );
}
