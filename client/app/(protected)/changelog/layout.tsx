import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Changelog",
  description:
    "Follow the latest platform releases, search updates, and collaborative workspace improvements shipped to Cambium Research.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
