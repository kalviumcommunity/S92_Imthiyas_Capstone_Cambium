import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Temporary Error",
  description:
    "A temporary error occurred while processing your request. Your saved data is unaffected.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
