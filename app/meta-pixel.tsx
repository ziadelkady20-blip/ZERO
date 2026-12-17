"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

declare global {
  interface Window {
    fbq?: (...args: unknown[]) => void;
  }
}

export default function MetaPixel() {
  const pathname = usePathname();
  const previousPath = useRef<string | null>(null);

  useEffect(() => {
    if (previousPath.current === null) {
      previousPath.current = pathname;
      return;
    }

    if (previousPath.current !== pathname) {
      window.fbq?.("track", "PageView");
      previousPath.current = pathname;
    }
  }, [pathname]);

  return null;
}

type Item = { productId: string; bundleId?: string; quantity: number };

export function trackStoreEvent(
  event: "ViewContent" | "AddToCart" | "InitiateCheckout" | "Purchase",
  items: Item[],
  value: number
) {
  try {
    if (!items.length || !Number.isFinite(value) || value < 0) return;
    const contents = items.map(item => ({
      id: item.bundleId || item.productId, quantity: item.quantity
    }));
    window.fbq?.("track", event, {
      currency: "EGP", value, content_type: "product",
      content_ids: contents.map(item => item.id),
      contents, num_items: contents.reduce((n, item) => n + item.quantity, 0)
    });
  } catch {
    // Analytics must never interrupt a cart update or order confirmation.
  }
}
