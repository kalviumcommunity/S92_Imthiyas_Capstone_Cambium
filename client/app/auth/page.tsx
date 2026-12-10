"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

/**
 * Legacy /auth route consolidated cleanly into /sign-in so Cambium maintains a single canonical auth gateway.
 */
export default function LegacyAuthRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace("/sign-in");
  }, [router]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#FAF7F0] dark:bg-[#0E140F] text-[#202920] dark:text-[#EDEAE2] font-sans p-6">
      <p className="text-sm text-[#62685E] dark:text-[#A3B899]">
        Redirecting to{" "}
        <Link href="/sign-in" className="text-[#3E6248] dark:text-[#4ADE80] underline font-medium">
          Cambium Sign In
        </Link>
        …
      </p>
    </div>
  );
}
