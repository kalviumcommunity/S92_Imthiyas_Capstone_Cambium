import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Schedule & Planning",
  description:
    "Coordinate reading lists, project milestones, and citation workflows in your Cambium Research workspace.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
