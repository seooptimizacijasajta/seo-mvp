import { SITE } from "../lib/site";

export const ORGANIZATION = {
  "@type": "Organization",
  "@id": `${SITE.portfolio}#org`,
  name: "Web SEO Solutions",
  url: SITE.portfolio,
  logo: `${SITE.url}/icon-512.png`,
  email: SITE.email,
  sameAs: ["https://www.linkedin.com/in/branislavgrujic"],
};

export function JsonLd({ data }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />;
}

export function PageSchema({ path, name, description, extra = [] }) {
  const url = SITE.url + path;
  return (
    <JsonLd
      data={{
        "@context": "https://schema.org",
        "@graph": [
          { "@type": "WebPage", "@id": `${url}#page`, url, name, description, inLanguage: "en", publisher: { "@id": ORGANIZATION["@id"] } },
          {
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: "Home", item: `${SITE.url}/` },
              { "@type": "ListItem", position: 2, name, item: url },
            ],
          },
          ORGANIZATION,
          ...extra,
        ],
      }}
    />
  );
}
