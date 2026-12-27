import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Verify Code",
  description: "Enter the 6-digit verification code sent to your Cambium email address.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function VerifyOtpLayout({ children }: { children: React.ReactNode }) {
  return children;
}
