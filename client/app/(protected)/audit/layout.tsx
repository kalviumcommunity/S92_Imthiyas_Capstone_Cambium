import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Audit Log",
  description:
    "Review hash-chained audit logs, sign-in events, and workspace role permissions.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
