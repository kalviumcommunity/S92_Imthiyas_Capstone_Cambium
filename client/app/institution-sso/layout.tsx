import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Institutional SSO",
  description:
    "Access the institutional SAML 2.0 single sign-on portal for university faculty and researchers on Cambium Research.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
