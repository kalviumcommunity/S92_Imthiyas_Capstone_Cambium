import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Compliance",
  description:
    "Track ethics and IRB protocol drafts, CRediT authorship roles, and research governance notes in your workspace.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
