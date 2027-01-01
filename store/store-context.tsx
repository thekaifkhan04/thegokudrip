"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { MotionConfig } from "motion/react";
import { isValidObjectId } from "@/lib/utils/object-id";

export interface CartBagItem {
  productId: string;
  variantId: string;
  name: string;
  slug: string;
  image: string | null;
  size: string;
  color: string;
  price: number;
  compareAtPrice?: number | null;
  quantity: number;
  maxStock: number;
}

interface ToastMessage {
  id: string;
  text: string;
  tone?: "default" | "success" | "error";
}

interface StoreContextValue {
  cart: CartBagItem[];
  wishlistIds: string[];
  recentlyViewed: string[];
  isCartOpen: boolean;
  isSearchOpen: boolean;
  couponCode: string;
  cartCount: number;
  cartSubtotal: number;
  isReconcilingCart: boolean;
  setIsCartOpen: (open: boolean) => void;
  setIsSearchOpen: (open: boolean) => void;
  setCouponCode: (code: string) => void;
  addToCart: (item: CartBagItem, openDrawer?: boolean) => void;
  updateQuantity: (variantId: string, quantity: number) => void;
  removeFromCart: (variantId: string) => void;
  removePurchasedItems: (variantIds: string[]) => void;
  clearCart: () => void;
  toggleWishlist: (productId: string, productName?: string) => void;
  isWishlisted: (productId: string) => boolean;
  recordRecentlyViewed: (slug: string) => void;
  notify: (text: string, tone?: "default" | "success" | "error") => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);

const CART_STORAGE_KEY = "tgd_cart_v1";
const WISHLIST_STORAGE_KEY = "tgd_wishlist_v1";
const RECENT_STORAGE_KEY = "tgd_recent_v1";

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [cart, setCart] = useState<CartBagItem[]>([]);
  const [wishlistIds, setWishlistIds] = useState<string[]>([]);
  const [recentlyViewed, setRecentlyViewed] = useState<string[]>([]);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [couponCode, setCouponCode] = useState("");
  const [hydrated, setHydrated] = useState(false);
  const [isReconcilingCart, setIsReconcilingCart] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const attemptedPreviewKeyRef = useRef<string>("");

  const notify = useCallback(
    (text: string, tone: "default" | "success" | "error" = "default") => {
      const id = Math.random().toString(36).slice(2);
      setToasts((prev) => [...prev, { id, text, tone }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3200);
    },
    [],
  );

  // Hydrate from localStorage and sync from server cart/wishlist if available
  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      try {
        const rawCart = localStorage.getItem(CART_STORAGE_KEY);
        if (rawCart) {
          const parsedCart: CartBagItem[] = JSON.parse(rawCart);
          setCart(parsedCart);
          if (
            parsedCart.some(
              (item) => !isValidObjectId(item.productId) || !isValidObjectId(item.variantId),
            )
          ) {
            setIsReconcilingCart(true);
          }
        }
        const rawWishlist = localStorage.getItem(WISHLIST_STORAGE_KEY);
        if (rawWishlist) setWishlistIds(JSON.parse(rawWishlist));
        const rawRecent = localStorage.getItem(RECENT_STORAGE_KEY);
        if (rawRecent) setRecentlyViewed(JSON.parse(rawRecent));
      } catch {
        // ignore invalid localStorage
      }
      setHydrated(true);
    });

    // Fetch DB-persisted wishlist only once per session on storefront pages (skip /admin and /checkout)
    const curPath = typeof window !== "undefined" ? window.location.pathname : "";
    const skipWishlist =
      curPath.startsWith("/admin") ||
      curPath.startsWith("/checkout") ||
      (typeof window !== "undefined" && window.sessionStorage.getItem("tgd_wishlist_synced") === "1");

    if (!skipWishlist) {
      fetch("/api/wishlist")
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (typeof window !== "undefined") {
            window.sessionStorage.setItem("tgd_wishlist_synced", "1");
          }
          if (active && data?.ok && Array.isArray(data.productIds) && data.productIds.length > 0) {
            setWishlistIds((prev) => Array.from(new Set([...prev, ...data.productIds])));
          }
        })
        .catch(() => {});
    }

    // Reconcile any interrupted checkout (e.g. browser closed during Razorpay UPI/3DS)
    try {
      const pendingRaw = window.sessionStorage.getItem("tgd_pending_checkout");
      if (pendingRaw) {
        const pending = JSON.parse(pendingRaw) as {
          orderNumber?: string;
          token?: string;
          variantIds?: string[];
        };
        if (pending?.orderNumber) {
          const qs = new URLSearchParams({
            orderNumber: pending.orderNumber,
            reconcile: "1",
            ...(pending.token ? { token: pending.token } : {}),
          });
          fetch(`/api/checkout/orders/status?${qs.toString()}`)
            .then((r) => (r.ok ? r.json() : null))
            .then((data) => {
              if (!active || !data?.ok || !data.order) return;
              const paid =
                data.order.paymentStatus === "CAPTURED" ||
                (data.order.paymentMethod === "COD" &&
                  data.order.fulfillmentStatus !== "CANCELLED");
              if (paid) {
                const purchasedIds = Array.isArray(data.order.items)
                  ? data.order.items.map((it: { variantId: string }) => it.variantId)
                  : pending.variantIds || [];
                const purchasedSet = new Set(purchasedIds);
                setCart((prev) => {
                  const remaining = prev.filter((item) => !purchasedSet.has(item.variantId));
                  if (remaining.length === 0) setCouponCode("");
                  return remaining;
                });
                window.sessionStorage.removeItem("tgd_pending_checkout");
                window.sessionStorage.removeItem("tgd_checkout_idempotency");
              } else if (
                data.order.paymentStatus === "FAILED" ||
                data.order.fulfillmentStatus === "CANCELLED"
              ) {
                window.sessionStorage.removeItem("tgd_pending_checkout");
              }
            })
            .catch(() => {});
        }
      }
    } catch {
      // ignore invalid sessionStorage
    }

    return () => {
      active = false;
    };
  }, []);

  // Reconcile preview or stale non-ObjectId cart items against the live catalog
  useEffect(() => {
    if (!hydrated) return;

    const previewItems = cart.filter(
      (i) => !isValidObjectId(i.productId) || !isValidObjectId(i.variantId),
    );
    if (previewItems.length === 0) {
      attemptedPreviewKeyRef.current = "";
      Promise.resolve().then(() => setIsReconcilingCart(false));
      return;
    }

    const previewKey = previewItems
      .map((i) => `${i.productId}:${i.variantId}:${i.quantity}`)
      .join("|");
    if (attemptedPreviewKeyRef.current === previewKey) {
      Promise.resolve().then(() => setIsReconcilingCart(false));
      return;
    }

    attemptedPreviewKeyRef.current = previewKey;
    let active = true;
    Promise.resolve().then(() => {
      if (active) setIsReconcilingCart(true);
    });

    fetch("/api/cart/reconcile", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        items: cart.map((i) => ({
          productId: i.productId,
          variantId: i.variantId,
          name: i.name,
          slug: i.slug,
          size: i.size,
          color: i.color,
          quantity: i.quantity,
        })),
      }),
    })
      .then(async (res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data?.ok || !Array.isArray(data.items)) return;
        setCart(data.items);
        if (Array.isArray(data.removedNames) && data.removedNames.length > 0) {
          notify(
            `Removed unavailable item(s) from bag: ${data.removedNames.join(", ")}`,
            "error",
          );
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setIsReconcilingCart(false);
      });

    return () => {
      active = false;
    };
  }, [cart, hydrated, notify]);

  // Persist cart changes locally + to backend
  useEffect(() => {
    if (!hydrated || isReconcilingCart) return;
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // ignore quota errors
    }

    const controller = new AbortController();
    fetch("/api/cart", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        couponCode: couponCode || null,
        items: cart.map((i) => ({
          productId: i.productId,
          variantId: i.variantId,
          quantity: i.quantity,
        })),
      }),
    }).catch(() => {});

    return () => controller.abort();
  }, [cart, couponCode, hydrated, isReconcilingCart]);

  // Persist wishlist changes
  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(WISHLIST_STORAGE_KEY, JSON.stringify(wishlistIds));
    } catch {
      // ignore
    }

    fetch("/api/wishlist", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ productIds: wishlistIds }),
    }).catch(() => {});
  }, [wishlistIds, hydrated]);

  const addToCart = useCallback(
    (item: CartBagItem, openDrawer = true) => {
      setCart((prev) => {
        const existing = prev.find((p) => p.variantId === item.variantId);
        if (existing) {
          const nextQty = Math.min(item.maxStock, existing.quantity + item.quantity);
          return prev.map((p) =>
            p.variantId === item.variantId ? { ...p, quantity: nextQty } : p,
          );
        }
        return [...prev, { ...item, quantity: Math.min(item.maxStock, item.quantity) }];
      });
      notify(`Added ${item.name} (${item.size}) to bag`, "success");
      if (openDrawer) setIsCartOpen(true);
    },
    [notify],
  );

  const updateQuantity = useCallback((variantId: string, quantity: number) => {
    setCart((prev) => {
      if (quantity <= 0) return prev.filter((p) => p.variantId !== variantId);
      return prev.map((p) =>
        p.variantId === variantId
          ? { ...p, quantity: Math.min(p.maxStock, Math.max(1, quantity)) }
          : p,
      );
    });
  }, []);

  const removeFromCart = useCallback((variantId: string) => {
    setCart((prev) => prev.filter((p) => p.variantId !== variantId));
  }, []);

  const removePurchasedItems = useCallback((variantIds: string[]) => {
    if (!variantIds.length) return;
    const purchasedSet = new Set(variantIds);
    setCart((prev) => {
      const remaining = prev.filter((p) => !purchasedSet.has(p.variantId));
      if (remaining.length === 0) {
        setCouponCode("");
      }
      return remaining;
    });
  }, []);

  const clearCart = useCallback(() => {
    setCart([]);
    setCouponCode("");
  }, []);

  const toggleWishlist = useCallback(
    (productId: string, productName?: string) => {
      setWishlistIds((prev) => {
        const exists = prev.includes(productId);
        const next = exists ? prev.filter((id) => id !== productId) : [...prev, productId];
        notify(
          exists
            ? `Removed${productName ? ` ${productName}` : ""} from wishlist`
            : `Saved${productName ? ` ${productName}` : ""} to wishlist`,
          "default",
        );
        return next;
      });
    },
    [notify],
  );

  const isWishlisted = useCallback(
    (productId: string) => wishlistIds.includes(productId),
    [wishlistIds],
  );

  const recordRecentlyViewed = useCallback((slug: string) => {
    setRecentlyViewed((prev) => {
      const next = [slug, ...prev.filter((s) => s !== slug)].slice(0, 8);
      try {
        localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const cartCount = useMemo(
    () => cart.reduce((acc, item) => acc + item.quantity, 0),
    [cart],
  );

  const cartSubtotal = useMemo(
    () => cart.reduce((acc, item) => acc + item.price * item.quantity, 0),
    [cart],
  );

  const value: StoreContextValue = {
    cart,
    wishlistIds,
    recentlyViewed,
    isCartOpen,
    isSearchOpen,
    couponCode,
    cartCount,
    cartSubtotal,
    isReconcilingCart,
    setIsCartOpen,
    setIsSearchOpen,
    setCouponCode,
    addToCart,
    updateQuantity,
    removeFromCart,
    removePurchasedItems,
    clearCart,
    toggleWishlist,
    isWishlisted,
    recordRecentlyViewed,
    notify,
  };

  return (
    <MotionConfig reducedMotion="user">
      <StoreContext.Provider value={value}>
        {children}
        {/* Toast Stack */}
        <div
          aria-live="polite"
          className="fixed bottom-5 left-5 z-[60] flex flex-col gap-2 pointer-events-none max-w-sm"
        >
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`pointer-events-auto px-4 py-3 text-xs font-medium tracking-wide rounded-none shadow-2xl border ${
                t.tone === "error"
                  ? "bg-black text-white border-red-500/80 border-l-2 border-l-red-500"
                  : t.tone === "success"
                    ? "bg-[#07111F] text-white border-white/20 border-l-2 border-l-white"
                    : "bg-[#07111F] text-white border-white/15"
              }`}
            >
              {t.text}
            </div>
          ))}
        </div>
      </StoreContext.Provider>
    </MotionConfig>
  );
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) {
    throw new Error("useStore must be used inside StoreProvider");
  }
  return ctx;
}
