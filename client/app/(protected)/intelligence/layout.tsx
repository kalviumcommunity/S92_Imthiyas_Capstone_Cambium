import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Research Intelligence",
  description:
    "Review emerging research topics, funding signals, and citation trends from external scholarly indexes.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
