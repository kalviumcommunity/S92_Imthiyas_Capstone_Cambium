"use client";

import React, { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

export function getInitials(name?: string | null, fallback = "SC"): string {
  const cleaned = String(name || "")
    .replace(/\s*\([^)]*\)/g, "")
    .trim();
  if (!cleaned) return fallback;
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return fallback;
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ""}${parts[parts.length - 1][0] || ""}`.toUpperCase() || fallback;
}

export function resolveSafeAvatarUrl(src?: string | null): string | null {
  if (!src || typeof src !== "string") return null;
  const trimmed = src.trim();
  if (!trimmed) return null;
  // Never allow the creator's public bio portrait to leak into authenticated user avatars
  if (/^\/profile\.png(\?|$)/i.test(trimmed)) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) return trimmed;
  return null;
}

interface UserAvatarProps {
  src?: string | null;
  name?: string | null;
  alt?: string;
  size?: "xs" | "sm" | "md" | "lg" | "xl" | "2xl";
  shape?: "circle" | "rounded";
  className?: string;
  fallbackClassName?: string;
}

const SIZE_CLASSES: Record<NonNullable<UserAvatarProps["size"]>, string> = {
  xs: "w-6 h-6 text-[10px]",
  sm: "w-8 h-8 text-xs",
  md: "w-10 h-10 text-xs",
  lg: "w-12 h-12 text-sm",
  xl: "w-20 h-20 text-xl",
  "2xl": "w-28 h-28 sm:w-32 sm:h-32 text-3xl",
};

export function UserAvatar({
  src,
  name,
  alt,
  size = "md",
  shape = "circle",
  className,
  fallbackClassName,
}: UserAvatarProps) {
  const safeUrl = resolveSafeAvatarUrl(src);
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [safeUrl]);

  const initials = getInitials(name);
  const shapeClass = shape === "circle" ? "rounded-full" : "rounded-2xl";

  return (
    <div
      className={cn(
        "relative flex shrink-0 items-center justify-center overflow-hidden bg-[#DCE6D7] dark:bg-[#233527] text-[#3E6248] dark:text-[#4ADE80] font-semibold select-none",
        SIZE_CLASSES[size],
        shapeClass,
        className,
      )}
    >
      {safeUrl && !imgError ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={safeUrl}
          alt={alt || name || "Scholar avatar"}
          className="h-full w-full object-cover object-center"
          onError={() => setImgError(true)}
          referrerPolicy="no-referrer"
        />
      ) : (
        <span className={cn("font-mono font-bold tracking-tight", fallbackClassName)}>
          {initials}
        </span>
      )}
    </div>
  );
}

export default UserAvatar;
