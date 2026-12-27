import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Document Reader",
  description:
    "Read scholarly papers with margin annotations, formula viewing, and source-linked notes in Cambium Research.",
  robots: {
    index: false,
    follow: true,
  },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
