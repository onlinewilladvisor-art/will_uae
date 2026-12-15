"use client";

import { useEffect, useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { trackPageView } from "@/lib/analytics";

/**
 * Fires Meta Pixel PageView on subsequent client-side route or ?step= changes.
 * Skips the initial mount because the base code in layout.tsx already fires PageView.
 * Guarded against React StrictMode double-invocation in development.
 */
export function MetaPixelRouteTracker() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const lastUrlRef = useRef<string | null>(null);

  const search = searchParams?.toString() || "";
  const currentUrl = search ? `${pathname}?${search}` : pathname;

  useEffect(() => {
    if (lastUrlRef.current === null) {
      lastUrlRef.current = currentUrl;
      return;
    }
    if (lastUrlRef.current === currentUrl) {
      return;
    }
    lastUrlRef.current = currentUrl;
    trackPageView();
  }, [currentUrl]);

  return null;
}

