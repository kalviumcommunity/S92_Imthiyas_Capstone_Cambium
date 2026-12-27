import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Document Reader",
  description:
    "Review manuscripts with source-linked summaries and methodology notes.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
