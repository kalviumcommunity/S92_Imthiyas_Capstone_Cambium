"use client";

import React from "react";
import Link from "next/link";
import CambiumLogo from "@/components/CambiumLogo";

export default function Footer() {
  const cols = [
    {
      heading: "Product",
      links: [
        { label: "Discover", href: "/discover" },
        { label: "Opportunities", href: "/opportunities" },
        { label: "Workspace", href: "/workspace" },
        { label: "Portfolio", href: "/portfolio" },
      ],
    },
    {
      heading: "Research",
      links: [
        { label: "Publications", href: "/publications" },
        { label: "Constellation Graph", href: "/graph" },
        { label: "Agentic Reader", href: "/agent-reader" },
        { label: "Institutions & SSO", href: "/institution-sso" },
      ],
    },
    {
      heading: "Company",
      links: [
        { label: "About", href: "/about" },
        { label: "Careers", href: "/careers" },
        { label: "Contact", href: "/contact" },
        { label: "Pricing", href: "/pricing" },
      ],
    },
    {
      heading: "Resources",
      links: [
        { label: "Help Center (sign in)", href: "/help" },
        { label: "Changelog", href: "/changelog" },
        { label: "System Status", href: "/status" },
      ],
    },
  ];

  return (
    <footer className="w-full bg-[#FAF7F0] dark:bg-[#0E140F] border-t border-[#E4DCCB] dark:border-[#233327] px-6 sm:px-12 lg:px-20 pt-16 pb-10 transition-colors duration-200">
      <div className="max-w-7xl mx-auto">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-10 lg:gap-12 mb-14">
          {/* Brand */}
          <div className="space-y-3">
            <CambiumLogo size="md" href="/" />
            <p className="font-sans text-xs text-[#62685E] dark:text-[#A3B899] leading-relaxed max-w-[220px]">
              The Enterprise Research Operating System.
            </p>
          </div>

          {/* Link columns */}
          {cols.map(({ heading, links }) => (
            <div key={heading} className="space-y-4">
              <div className="font-mono text-xs font-bold tracking-[0.08em] text-[#3E6248] dark:text-[#4ADE80] uppercase">
                {heading}
              </div>
              <div className="flex flex-col gap-2.5">
                {links.map((link) => (
                  <Link
                    key={link.label}
                    href={link.href}
                    className="font-sans text-xs text-[#62685E] dark:text-[#A3B899] hover:text-[#3E6248] dark:hover:text-[#4ADE80] transition-colors no-underline"
                  >
                    {link.label}
                  </Link>
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* Bottom bar */}
        <div className="flex flex-col sm:flex-row justify-between items-center pt-6 border-t border-[#E4DCCB] dark:border-[#233327] flex-wrap gap-4">
          <span className="font-mono text-xs text-[#62685E] dark:text-[#A3B899]">
            © 2026 Cambium Research. All rights reserved.
          </span>
          <div className="flex flex-wrap items-center gap-6">
            {[
              { label: "Terms of Service", href: "/terms" },
              { label: "Privacy Policy", href: "/privacy" },
              { label: "AI Disclaimer", href: "/disclaimer" },
              { label: "Help & Security", href: "/help" },
            ].map(({ label, href }) => (
              <Link
                key={label}
                href={href}
                className="font-sans text-xs text-[#62685E] dark:text-[#A3B899] hover:text-[#3E6248] dark:hover:text-[#4ADE80] transition-colors no-underline"
              >
                {label}
              </Link>
            ))}
          </div>
        </div>
      </div>
    </footer>
  );
}
