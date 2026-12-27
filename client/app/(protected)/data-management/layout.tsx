import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Data Management",
  description:
    "Organize data-sharing plans, uploaded files, and dataset metadata in one workspace.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
