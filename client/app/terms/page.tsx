import React, { Suspense } from "react";
import type { Metadata } from "next";
import { LegalViewer } from "@/components/legal/LegalViewer";

export const metadata: Metadata = {
  title: "Terms of Service",
  description:
    "Review the terms and conditions governing account access, collaborative research tools, and institutional plans on Cambium Research.",
  robots: {
    index: false,
    follow: true,
  },
};

export default function TermsPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#FAF7F0]" />}>
      <LegalViewer initialTab="terms" />
    </Suspense>
  );
}
