import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Billing",
  description:
    "View plan tiers and preview billing settings for your Cambium Research workspace.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
