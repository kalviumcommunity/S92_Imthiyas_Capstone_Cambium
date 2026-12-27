import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "System Status",
  description:
    "Check operational status and service availability for Cambium Research.",
  robots: {
    index: false,
    follow: true,
  },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
