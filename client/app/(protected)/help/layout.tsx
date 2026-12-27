import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Help Center",
  description:
    "Explore documentation, guides, and troubleshooting for Cambium Research workspaces, document reading, and citation tools.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
