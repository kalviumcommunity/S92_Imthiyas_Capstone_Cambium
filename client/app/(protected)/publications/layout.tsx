import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Publications",
  description:
    "Browse indexed scientific manuscripts, journal articles, and preprints with DOI links and citation records.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
