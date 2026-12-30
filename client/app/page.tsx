import type { Metadata } from "next";
import HomePageClient from "./HomePageClient";

const siteUrl = (
  process.env.NEXT_PUBLIC_SITE_URL || "https://cambium-research.vercel.app"
).replace(/\/+$/, "");

const HOMEPAGE_DESCRIPTION =
  "Discover scholarly literature, research opportunities, academic connections, and research workflows in one connected environment.";

export const metadata: Metadata = {
  alternates: {
    canonical: siteUrl,
  },
};

const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      "@id": `${siteUrl}/#website`,
      url: siteUrl,
      name: "Cambium Research",
      description: HOMEPAGE_DESCRIPTION,
      publisher: {
        "@id": `${siteUrl}/#organization`,
      },
      inLanguage: "en-US",
    },
    {
      "@type": "Organization",
      "@id": `${siteUrl}/#organization`,
      name: "Cambium Research",
      url: siteUrl,
      logo: `${siteUrl}/public_logo/cambium-icon-192.png`,
      sameAs: ["https://github.com/shaikimthiyas/cambium-research"],
      description: HOMEPAGE_DESCRIPTION,
    },
  ],
};

export default function Page() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
      <HomePageClient />
    </>
  );
}
