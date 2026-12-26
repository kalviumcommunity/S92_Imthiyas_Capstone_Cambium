import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Observability",
  description:
    "Monitor product analytics, engineering health, AI observability, and institutional usage metrics on Cambium Research.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
