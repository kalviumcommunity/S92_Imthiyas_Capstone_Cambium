import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Peer Review",
  description:
    "Organize structured manuscript evaluations and peer-review notes aligned with COPE ethical guidelines.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
