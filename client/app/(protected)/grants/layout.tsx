import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Grant Proposals",
  description:
    "Draft, review, and track grant proposals, milestone timelines, and team responsibilities in your Cambium workspace.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
