import type { Metadata } from "next";

const ABOUT_DESCRIPTION =
  "Learn how Cambium Research connects scholarly literature, research opportunities, and collaborative workspaces for modern scholarship.";

export const metadata: Metadata = {
  title: "About",
  description: ABOUT_DESCRIPTION,
  alternates: {
    canonical: "/about",
  },
  robots: {
    index: true,
    follow: true,
  },
  openGraph: {
    type: "website",
    title: "About · Cambium Research",
    description: ABOUT_DESCRIPTION,
    url: "/about",
    images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: "About Cambium Research" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "About · Cambium Research",
    description: ABOUT_DESCRIPTION,
    images: ["/opengraph-image"],
  },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
