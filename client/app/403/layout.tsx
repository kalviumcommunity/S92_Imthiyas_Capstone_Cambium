import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Access Restricted",
  description:
    "You do not have permission to view this Cambium Research page. Contact your workspace owner if you need access.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
