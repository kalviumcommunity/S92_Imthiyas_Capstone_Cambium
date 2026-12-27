import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Upload Files",
  description:
    "Upload scientific PDFs, research datasets, and publications to extract text and index content into your workspace.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
