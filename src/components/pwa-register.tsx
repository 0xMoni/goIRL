"use client";

import { useEffect } from "react";

export function PwaRegister() {
  useEffect(() => {
    // Only in production: in dev the cache-first asset strategy serves stale
    // chunks and hides your edits.
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // Service worker registration failed — non-critical, ignore silently
      });
    }
  }, []);

  return null;
}
