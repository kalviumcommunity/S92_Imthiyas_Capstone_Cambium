import React, { Suspense } from "react";
import type { Metadata } from "next";
import { LegalViewer } from "@/components/legal/LegalViewer";

export const metadata: Metadata = {
  title: "Scholarly Disclaimer",
  description:
    "Review operational disclosures, source verification notes, and AI methodology limitations across Cambium Research tools.",
  robots: {
    index: false,
    follow: true,
  },
};

export default function DisclaimerPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#FAF7F0]" />}>
      <LegalViewer initialTab="disclaimer" />
    </Suspense>
  );
}
