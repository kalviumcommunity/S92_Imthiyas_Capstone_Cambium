import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Community",
  description:
    "Join cross-disciplinary scholarly discussions, open preprint reviews, and collaborative working groups on Cambium Research.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
