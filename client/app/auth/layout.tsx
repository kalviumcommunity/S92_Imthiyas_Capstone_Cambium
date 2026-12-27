import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Authentication",
  description:
    "Authentication portal for researchers accessing Cambium Research.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
