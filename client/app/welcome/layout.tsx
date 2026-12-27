import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Welcome",
  description:
    "Get started with Cambium Research. Set up your researcher profile, pick focus areas, and begin exploring literature and opportunities.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
