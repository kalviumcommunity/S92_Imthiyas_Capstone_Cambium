import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Discover",
  description:
    "Search open papers, datasets, and citation links from OpenAlex, Europe PMC, and Crossref.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
