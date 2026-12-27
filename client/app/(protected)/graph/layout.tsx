import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Citation Graph",
  description:
    "Explore citation networks, co-authorship links, and topic connections visualized in your knowledge graph.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
