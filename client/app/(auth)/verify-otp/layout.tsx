import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Verify Verification Code",
  description: "Enter the 6-digit verification code sent to your Cambium email address.",
};

export default function VerifyOtpLayout({ children }: { children: React.ReactNode }) {
  return children;
}
