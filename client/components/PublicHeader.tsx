"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import CambiumLogo from "@/components/CambiumLogo";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { MotionProvider } from "@/components/motion/MotionProvider";
import { CAMBIUM_SPRING } from "@/lib/motion/motion-tokens";
import { AnimatePresence, m } from "framer-motion";
import { Menu, X, ArrowUpRight } from "lucide-react";

export function PublicHeader() {
  const router = useRouter();
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileMenuOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileMenuOpen]);

  const navLinks = [
    { label: "About", href: "/about" },
    { label: "Pricing", href: "/pricing" },
    { label: "Careers", href: "/careers" },
    { label: "Contact", href: "/contact" },
  ];

  return (
    <MotionProvider>
      <header
        className={`sticky top-0 z-50 w-full border-b backdrop-blur-md transition-all duration-200 ${
          scrolled
            ? "border-[#D9CEBA] dark:border-[#2C3F30] bg-[#FAF7F0]/95 dark:bg-[#0E140F]/95 shadow-xs"
            : "border-[#E4DCCB] dark:border-[#233327] bg-[#FAF7F0]/90 dark:bg-[#0E140F]/90"
        }`}
      >
        <div
          className={`max-w-7xl mx-auto px-4 sm:px-6 flex items-center justify-between transition-[height] duration-200 ${
            scrolled ? "h-14 md:h-16" : "h-14 md:h-[72px]"
          }`}
        >
          {/* Brand */}
          <CambiumLogo size="md" href="/" />

          {/* Center Desktop Navigation */}
          <nav aria-label="Public page navigation" className="hidden md:flex items-center gap-7">
            {navLinks.map(({ label, href }) => {
              const isActive = pathname === href;
              return (
                <Link
                  key={label}
                  href={href}
                  prefetch={true}
                  onMouseEnter={() => {
                    try {
                      router.prefetch(href);
                    } catch {}
                  }}
                  className={`font-sans text-[14px] font-[450] tracking-[-0.01em] transition-colors duration-150 relative py-2 px-1 inline-flex items-center min-h-[36px] no-underline ${
                    isActive
                      ? "text-[#202920] dark:text-[#EDEAE2] font-semibold"
                      : "text-[#62685E] dark:text-[#A3B899] hover:text-[#202920] dark:hover:text-[#EDEAE2]"
                  }`}
                >
                  <span>{label}</span>
                  {isActive && (
                    <m.span
                      layoutId="cambium-public-nav-pill"
                      aria-hidden="true"
                      transition={CAMBIUM_SPRING.tabIndicator}
                      className="absolute -bottom-[1px] left-0 right-0 h-[2px] rounded-full bg-[#3E6248] dark:bg-[#4ADE80]"
                    />
                  )}
                </Link>
              );
            })}
          </nav>

          {/* Action Threshold */}
          <div className="hidden md:flex items-center gap-3.5">
            <ThemeToggle />
            <Link
              href="/sign-in"
              prefetch={true}
              onMouseEnter={() => {
                try {
                  router.prefetch("/sign-in");
                } catch {}
              }}
              className="font-sans text-[14px] font-medium text-[#62685E] dark:text-[#A3B899] hover:text-[#202920] dark:hover:text-[#EDEAE2] transition-colors py-2 px-2.5 inline-flex items-center min-h-[36px] no-underline"
            >
              Sign in
            </Link>
            <Link
              href="/dashboard"
              prefetch={true}
              onMouseEnter={() => {
                try {
                  router.prefetch("/dashboard");
                } catch {}
              }}
              className="bg-[#3E6248] hover:bg-[#293E30] dark:bg-[#4ADE80] dark:hover:bg-[#22C55E] text-[#FAF7F0] dark:text-[#0E140F] px-5 py-2 rounded-full font-sans text-xs font-semibold tracking-wide uppercase shadow-sm shadow-[#3E6248]/20 transition-all duration-150 hover:-translate-y-0.5 active:scale-95 inline-flex items-center gap-1.5 min-h-[36px] text-center no-underline border border-[#66866A]/30 dark:border-[#4ADE80]/30"
            >
              <span>Enter Workspace</span>
              <ArrowUpRight size={13} />
            </Link>
          </div>

          {/* Mobile menu toggle button (44x44px target inside 56px bar) */}
          <div className="flex md:hidden items-center gap-1.5">
            <ThemeToggle variant="minimal" />
            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              aria-expanded={mobileMenuOpen}
              aria-controls="public-mobile-nav-drawer"
              className="p-2 text-[#202920] dark:text-[#EDEAE2] bg-transparent border-0 cursor-pointer min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg hover:bg-[#F2EBDD] dark:hover:bg-[#18231B] transition-colors active:scale-95"
              aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
            >
              {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>

        {/* Solid backdrop scrim behind mobile drawer */}
        <AnimatePresence>
          {mobileMenuOpen && (
            <m.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={() => setMobileMenuOpen(false)}
              aria-hidden="true"
              className="md:hidden fixed inset-0 top-14 z-40 bg-[#0E140F]/55 dark:bg-black/75 backdrop-blur-sm"
            />
          )}
        </AnimatePresence>

        {/* Animated Mobile Drawer Menu */}
        <AnimatePresence>
          {mobileMenuOpen && (
            <m.div
              id="public-mobile-nav-drawer"
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              className="md:hidden relative z-50 border-b border-[#D9CEBA] dark:border-[#2C3F30] bg-[#FAF7F0] dark:bg-[#0E140F] shadow-2xl px-6 py-5 flex flex-col gap-3"
            >
              {navLinks.map(({ label, href }) => {
                const isActive = pathname === href;
                return (
                  <Link
                    key={label}
                    href={href}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`font-sans text-base py-1.5 no-underline ${
                      isActive ? "text-[#3E6248] dark:text-[#4ADE80] font-bold" : "text-[#202920] dark:text-[#EDEAE2]"
                    }`}
                  >
                    {label}
                  </Link>
                );
              })}
              <div className="pt-4 border-t border-[#E4DCCB] dark:border-[#233327] flex flex-col gap-3">
                <Link
                  href="/sign-in"
                  onClick={() => setMobileMenuOpen(false)}
                  className="font-sans text-sm text-[#62685E] dark:text-[#A3B899] py-1 no-underline"
                >
                  Sign in
                </Link>
                <Link
                  href="/dashboard"
                  onClick={() => setMobileMenuOpen(false)}
                  className="bg-[#3E6248] dark:bg-[#4ADE80] text-[#FAF7F0] dark:text-[#0E140F] px-5 py-2.5 rounded-full font-sans text-xs font-semibold text-center no-underline active:scale-95 transition-transform"
                >
                  Enter Workspace
                </Link>
              </div>
            </m.div>
          )}
        </AnimatePresence>
      </header>
    </MotionProvider>
  );
}
