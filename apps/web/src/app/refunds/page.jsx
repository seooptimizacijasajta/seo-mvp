import { SITE } from "../../lib/site";

export const metadata = { title: "Refund Policy", description: "Refunds for the SEO Fix Pack: 14 days from purchase.", alternates: { canonical: "/refunds" } };

export default function Refunds() {
  return (
    <main className="wrap doc">
      <h1>Refund Policy</h1>
      <p>Last updated: {SITE.updated}</p>
      <h2>14 days</h2>
      <p>If you change your mind, you can ask for a refund of the SEO Fix Pack within 14 days of the purchase.</p>
      <h2>How to ask</h2>
      <p>Go to <a href="https://paddle.net">paddle.net</a>, the support site of our reseller Paddle, or write to <a href={`mailto:${SITE.email}`}>{SITE.email}</a>. Include your transaction ID and the email you used at checkout.</p>
      <h2>What happens to the files</h2>
      <p>A refund ends your access to the pack and your licence to use its files. The transaction ID stops working when the refund is requested.</p>
      <h2>Misuse</h2>
      <p>Paddle reviews refund requests and can refuse them where there is evidence of fraud or refund abuse, such as buying and refunding again and again. See the <a href="https://www.paddle.com/legal/refund-policy">Paddle refund policy</a>.</p>
      <h2>How the money comes back</h2>
      <p>Paddle returns the money to the payment method you used. The time depends on your bank or card provider.</p>
      <h2>Problems with the download</h2>
      <p>If the file did not download or does not open, write to us first. We usually need only the transaction ID to help.</p>
      <h2>Your legal rights</h2>
      <p>This policy does not reduce any rights you have under the consumer law of your country.</p>
    </main>
  );
}
