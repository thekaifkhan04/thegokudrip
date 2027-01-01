"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, Lock, RefreshCw, ShieldCheck, Truck, X } from "lucide-react";
import { useStore } from "@/store/store-context";
import { checkoutAddressSchema } from "@/lib/validations/schemas";
import { formatINR } from "@/lib/utils/format";
import { isValidObjectId } from "@/lib/utils/object-id";
import type { PublicSiteSettings } from "@/lib/services/storefront";
import type { z } from "zod";

type AddressFormValues = z.infer<typeof checkoutAddressSchema>;

interface ServerQuote {
  subtotal: number;
  shippingCharge: number;
  discountAmount: number;
  taxAmount: number;
  totalAmount: number;
  couponCode: string | null;
  couponMessage?: string;
}

interface PendingCheckoutSession {
  orderId: string;
  orderNumber: string;
  token: string;
  variantIds: string[];
  paymentStatus?: string;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
      on?: (event: string, callback: (resp: unknown) => void) => void;
    };
  }
}

const DRAFT_STORAGE_KEY = "tgd_checkout_draft";
const IDEMPOTENCY_STORAGE_KEY = "tgd_checkout_idempotency";
const PENDING_CHECKOUT_KEY = "tgd_pending_checkout";
const RAZORPAY_SCRIPT_SRC = "https://checkout.razorpay.com/v1/checkout.js";

let sharedRazorpaySdkPromise: Promise<boolean> | null = null;
let sharedRazorpaySdkLoadMs: number | null = null;

function createCheckoutAttemptId(): string {
  return `att_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function ensureRazorpayPreconnect() {
  if (typeof document === "undefined") return;
  for (const href of ["https://checkout.razorpay.com", "https://api.razorpay.com"]) {
    if (!document.head.querySelector(`link[rel="preconnect"][href="${href}"]`)) {
      const link = document.createElement("link");
      link.rel = "preconnect";
      link.href = href;
      link.crossOrigin = "anonymous";
      document.head.appendChild(link);
    }
  }
}

function loadRazorpayScriptSingleton(timeoutMs = 8000): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(false);
  if (window.Razorpay) {
    if (sharedRazorpaySdkLoadMs === null) sharedRazorpaySdkLoadMs = 0;
    return Promise.resolve(true);
  }
  if (sharedRazorpaySdkPromise) return sharedRazorpaySdkPromise;

  ensureRazorpayPreconnect();
  const sdkStartMs = performance.now();

  sharedRazorpaySdkPromise = new Promise<boolean>((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${RAZORPAY_SCRIPT_SRC}"]`,
    );
    if (existing) {
      if (existing.dataset.loaded === "1" && window.Razorpay) {
        sharedRazorpaySdkLoadMs = Math.round(performance.now() - sdkStartMs);
        resolve(true);
        return;
      }
      if (existing.dataset.failed === "1") {
        existing.remove();
      } else {
        let settled = false;
        const done = (ok: boolean) => {
          if (settled) return;
          settled = true;
          window.clearTimeout(timer);
          if (ok) {
            sharedRazorpaySdkLoadMs = Math.round(performance.now() - sdkStartMs);
          } else {
            sharedRazorpaySdkPromise = null;
          }
          resolve(ok);
        };
        const timer = window.setTimeout(() => done(Boolean(window.Razorpay)), timeoutMs);
        existing.addEventListener(
          "load",
          () => {
            existing.dataset.loaded = "1";
            done(Boolean(window.Razorpay));
          },
          { once: true },
        );
        existing.addEventListener(
          "error",
          () => {
            existing.dataset.failed = "1";
            done(false);
          },
          { once: true },
        );
        return;
      }
    }

    const script = document.createElement("script");
    script.src = RAZORPAY_SCRIPT_SRC;
    script.async = true;
    script.crossOrigin = "anonymous";
    let settled = false;
    const done = (ok: boolean) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      if (ok) {
        sharedRazorpaySdkLoadMs = Math.round(performance.now() - sdkStartMs);
      } else {
        sharedRazorpaySdkPromise = null;
      }
      resolve(ok);
    };
    const timer = window.setTimeout(() => {
      if (!window.Razorpay) {
        script.dataset.failed = "1";
      }
      done(Boolean(window.Razorpay));
    }, timeoutMs);
    script.onload = () => {
      script.dataset.loaded = "1";
      done(Boolean(window.Razorpay));
    };
    script.onerror = () => {
      script.dataset.failed = "1";
      done(false);
    };
    document.head.appendChild(script);
  });

  return sharedRazorpaySdkPromise;
}

function getOrCreateCheckoutIdempotencyKey(fingerprint: string, forceRotate = false): string {
  try {
    if (!forceRotate) {
      const raw = window.sessionStorage.getItem(IDEMPOTENCY_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { key?: string; fingerprint?: string };
        if (parsed.key && parsed.fingerprint === fingerprint) {
          return parsed.key;
        }
      }
    }
    const nextKey = `chk_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    window.sessionStorage.setItem(
      IDEMPOTENCY_STORAGE_KEY,
      JSON.stringify({ key: nextKey, fingerprint }),
    );
    return nextKey;
  } catch {
    return `chk_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  }
}

export default function CheckoutClient({ settings }: { settings: PublicSiteSettings }) {
  const router = useRouter();
  const {
    cart,
    couponCode,
    setCouponCode,
    removePurchasedItems,
    notify,
    isReconcilingCart,
  } = useStore();
  const hasPreviewItems = cart.some(
    (i) => !isValidObjectId(i.productId) || !isValidObjectId(i.variantId),
  );

  const [paymentMethod, setPaymentMethod] = useState<"RAZORPAY" | "COD">(
    settings.razorpayEnabled ? "RAZORPAY" : settings.codEnabled ? "COD" : "RAZORPAY",
  );
  const [couponInput, setCouponInput] = useState(couponCode);
  const [notes, setNotes] = useState("");
  const [quote, setQuote] = useState<ServerQuote | null>(null);
  const [quoteError, setQuoteError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [paymentStage, setPaymentStage] = useState<
    "idle" | "creating" | "gateway_open" | "verifying" | "redirecting" | "attention"
  >("idle");
  const [checkoutBanner, setCheckoutBanner] = useState<{
    tone: "error" | "info";
    message: string;
    attemptId?: string;
    pendingOrderNumber?: string;
    pendingToken?: string;
  } | null>(null);
  const [sdkReady, setSdkReady] = useState(false);
  const [verifyingSlowHint, setVerifyingSlowHint] = useState(false);
  const [redirectingOrder, setRedirectingOrder] = useState<string | null>(null);
  const submitLockRef = useRef(false);

  // Proactively preconnect and preload Razorpay Checkout SDK when checkout page opens
  useEffect(() => {
    if (!settings.razorpayEnabled) return;
    let active = true;
    loadRazorpayScriptSingleton(8000).then((ok) => {
      if (active) setSdkReady(ok);
    });
    return () => {
      active = false;
    };
  }, [settings.razorpayEnabled]);

  useEffect(() => {
    if (paymentStage !== "verifying") {
      Promise.resolve().then(() => setVerifyingSlowHint(false));
      return;
    }
    const timer = window.setTimeout(() => setVerifyingSlowHint(true), 4000);
    return () => window.clearTimeout(timer);
  }, [paymentStage]);

  const cartFingerprint = useMemo(() => {
    const itemsKey = cart
      .map((i) => `${i.productId}:${i.variantId}:${i.quantity}`)
      .sort()
      .join("|");
    return `${paymentMethod}::${couponCode || ""}::${itemsKey}`;
  }, [cart, couponCode, paymentMethod]);

  const {
    register,
    handleSubmit,
    setValue,
    getValues,
    formState: { errors },
  } = useForm<AddressFormValues>({
    resolver: zodResolver(checkoutAddressSchema),
    defaultValues: {
      fullName: "",
      email: "",
      phone: "",
      houseNumber: "",
      street: "",
      landmark: "",
      city: "",
      state: "",
      pinCode: "",
    },
  });

  // Restore saved checkout draft first, then fill signed-in profile defaults if empty
  useEffect(() => {
    let active = true;
    let restoredFields: Partial<AddressFormValues> = {};
    try {
      const rawDraft = window.sessionStorage.getItem(DRAFT_STORAGE_KEY);
      if (rawDraft) {
        const draft = JSON.parse(rawDraft) as Partial<AddressFormValues> & { notes?: string };
        restoredFields = draft;
        const fieldKeys: (keyof AddressFormValues)[] = [
          "fullName",
          "email",
          "phone",
          "houseNumber",
          "street",
          "landmark",
          "city",
          "state",
          "pinCode",
        ];
        for (const k of fieldKeys) {
          const val = draft[k];
          if (typeof val === "string" && val.trim()) {
            setValue(k, val);
          }
        }
        if (typeof draft.notes === "string" && draft.notes) {
          Promise.resolve().then(() => {
            if (active) setNotes(draft.notes || "");
          });
        }
      }
    } catch {
      // ignore invalid sessionStorage
    }

    fetch("/api/auth/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((me) => {
        if (!active || !me?.user) return null;
        return fetch("/api/account/profile").then((r) => (r.ok ? r.json() : null));
      })
      .then((data) => {
        if (!active || !data) return;
        if (data?.user) {
          if (!restoredFields.fullName && data.user.name) setValue("fullName", data.user.name);
          if (!restoredFields.email && data.user.email) setValue("email", data.user.email);
          if (!restoredFields.phone && data.user.phone) setValue("phone", data.user.phone);
        }
        const def = data?.addresses?.[0];
        if (def) {
          if (!restoredFields.houseNumber && def.houseNumber) setValue("houseNumber", def.houseNumber);
          if (!restoredFields.street && def.street) setValue("street", def.street);
          if (!restoredFields.landmark && def.landmark) setValue("landmark", def.landmark);
          if (!restoredFields.city && def.city) setValue("city", def.city);
          if (!restoredFields.state && def.state) setValue("state", def.state);
          if (!restoredFields.pinCode && def.pinCode) setValue("pinCode", def.pinCode);
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [setValue]);

  // Persist form draft across refreshes and failed attempts
  const saveDraft = (values: AddressFormValues, nextNotes: string) => {
    try {
      window.sessionStorage.setItem(
        DRAFT_STORAGE_KEY,
        JSON.stringify({ ...values, notes: nextNotes }),
      );
    } catch {
      // ignore quota errors
    }
  };

  // Check if an interrupted pending Razorpay order exists on reload
  useEffect(() => {
    let active = true;
    try {
      const pendingRaw = window.sessionStorage.getItem(PENDING_CHECKOUT_KEY);
      if (!pendingRaw) return;
      const pending = JSON.parse(pendingRaw) as PendingCheckoutSession;
      if (!pending?.orderNumber) return;

      const qs = new URLSearchParams({
        orderNumber: pending.orderNumber,
        reconcile: "1",
        ...(pending.token ? { token: pending.token } : {}),
      });
      fetch(`/api/checkout/orders/status?${qs.toString()}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (!active || !data?.ok || !data.order) return;
          if (data.order.paymentStatus === "CAPTURED") {
            removePurchasedItems(
              Array.isArray(data.order.items)
                ? data.order.items.map((it: { variantId: string }) => it.variantId)
                : pending.variantIds,
            );
            window.sessionStorage.removeItem(PENDING_CHECKOUT_KEY);
            window.sessionStorage.removeItem(IDEMPOTENCY_STORAGE_KEY);
            setRedirectingOrder(data.order.orderNumber);
            router.replace(
              `/checkout/success?orderNumber=${encodeURIComponent(data.order.orderNumber)}`,
            );
          } else if (
            ["INITIATED", "AUTHORIZED"].includes(data.order.paymentStatus) &&
            data.order.fulfillmentStatus !== "CANCELLED"
          ) {
            setCheckoutBanner({
              tone: "info",
              message: `Pending payment found for order ${data.order.orderNumber}. Click "Pay & Place Order" to retry, or check if Razorpay already confirmed it.`,
              pendingOrderNumber: data.order.orderNumber,
              pendingToken: pending.token,
            });
          } else if (data.order.paymentStatus === "FAILED") {
            setCheckoutBanner({
              tone: "error",
              message:
                data.order.failureReason ||
                "Your previous payment attempt did not succeed. Your bag is intact — review your details and retry.",
              pendingOrderNumber: data.order.orderNumber,
              pendingToken: pending.token,
            });
          }
        })
        .catch(() => {});
    } catch {
      // ignore
    }
    return () => {
      active = false;
    };
  }, [removePurchasedItems, router]);

  const refreshQuote = async (code: string) => {
    if (cart.length === 0 || isReconcilingCart) return;
    if (hasPreviewItems) {
      setQuote(null);
      setQuoteError(
        "Offline preview mode: live totals and coupons require an active database connection.",
      );
      return;
    }
    setQuoteError("");
    try {
      const res = await fetch("/api/checkout/quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          couponCode: code || null,
          items: cart.map((i) => ({
            productId: i.productId,
            variantId: i.variantId,
            quantity: i.quantity,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setQuoteError(data.error || "Unable to verify order totals.");
        setQuote(null);
      } else {
        setQuote(data.quote);
      }
    } catch {
      setQuoteError("Could not connect to server to verify pricing.");
    }
  };

  useEffect(() => {
    let active = true;
    if (cart.length === 0 || isReconcilingCart) {
      return () => {
        active = false;
      };
    }

    if (hasPreviewItems) {
      Promise.resolve().then(() => {
        if (active) {
          setQuote(null);
          setQuoteError(
            "Offline preview mode: live totals and coupons require an active database connection.",
          );
        }
      });
      return () => {
        active = false;
      };
    }

    fetch("/api/checkout/quote", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        couponCode: couponCode || null,
        items: cart.map((i) => ({
          productId: i.productId,
          variantId: i.variantId,
          quantity: i.quantity,
        })),
      }),
    })
      .then(async (res) => ({ ok: res.ok, data: await res.json() }))
      .then(({ ok, data }) => {
        if (!active) return;
        if (!ok) {
          setQuoteError(data.error || "Unable to verify order totals.");
          setQuote(null);
        } else {
          setQuoteError("");
          setQuote(data.quote);
        }
      })
      .catch(() => {
        if (active) setQuoteError("Could not connect to server to verify pricing.");
      });

    return () => {
      active = false;
    };
  }, [cart, couponCode, isReconcilingCart, hasPreviewItems]);

  const loadRazorpayScript = async (): Promise<boolean> => {
    if (sdkReady && window.Razorpay) return true;
    const first = await loadRazorpayScriptSingleton(8000);
    if (first && window.Razorpay) {
      setSdkReady(true);
      return true;
    }
    // Single clean retry if network temporarily failed
    sharedRazorpaySdkPromise = null;
    const retry = await loadRazorpayScriptSingleton(8000);
    if (retry && window.Razorpay) {
      setSdkReady(true);
      return true;
    }
    setSdkReady(false);
    return false;
  };

  const reportClientGatewayDiagnostic = (params: {
    attemptId: string;
    orderNumber: string;
    token: string;
    diagnosticCode: string;
    stage: string;
    reason: string;
  }) => {
    fetch("/api/checkout/orders/status", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Checkout-Attempt-Id": params.attemptId,
      },
      body: JSON.stringify({
        orderNumber: params.orderNumber,
        token: params.token,
        action: "LOG_GATEWAY_CLIENT_FAILURE",
        attemptId: params.attemptId,
        diagnosticCode: params.diagnosticCode,
        stage: params.stage,
        reason: params.reason,
      }),
    }).catch(() => {});
  };

  const onSubmit = async (address: AddressFormValues) => {
    if (submitLockRef.current || submitting) return;
    if (cart.length === 0) {
      notify("Your cart is empty.", "error");
      return;
    }
    if (hasPreviewItems) {
      notify("Cannot place order in offline preview mode.", "error");
      return;
    }

    // Preserve mobile autofilled form values across refreshes and retries
    saveDraft(address, notes);

    submitLockRef.current = true;
    setSubmitting(true);
    setPaymentStage("creating");
    setCheckoutBanner(null);

    const attemptId = createCheckoutAttemptId();
    const clickStartMs = performance.now();
    const sdkAlreadyReady = Boolean(sdkReady && window.Razorpay);
    const effectiveCoupon = couponInput.trim().toUpperCase() || couponCode || undefined;
    if (effectiveCoupon && effectiveCoupon !== couponCode) {
      setCouponCode(effectiveCoupon);
    }

    const idempotencyKey = getOrCreateCheckoutIdempotencyKey(cartFingerprint);
    const purchasedVariantIds = cart.map((i) => i.variantId);

    // Run SDK ensure in parallel with order creation when SDK wasn't preloaded yet
    const sdkEnsurePromise =
      paymentMethod === "RAZORPAY" ? loadRazorpayScript() : Promise.resolve(true);

    try {
      const orderApiStartMs = performance.now();
      const res = await fetch("/api/checkout/orders", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": idempotencyKey,
          "X-Checkout-Attempt-Id": attemptId,
        },
        body: JSON.stringify({
          address,
          paymentMethod,
          couponCode: effectiveCoupon,
          notes,
          items: cart.map((i) => ({
            productId: i.productId,
            variantId: i.variantId,
            quantity: i.quantity,
          })),
        }),
      });
      const data = await res.json();
      const createOrderApiMs = Math.round(performance.now() - orderApiStartMs);
      if (!res.ok) {
        const respAttemptId =
          (typeof data?.details?.attemptId === "string" && data.details.attemptId) || attemptId;
        const releasedStock = Boolean(data?.details?.releasedStock);
        if (releasedStock || res.status >= 500) {
          getOrCreateCheckoutIdempotencyKey(cartFingerprint, true);
        }
        const errMessage = data.error || "Could not create order. Please verify your details and try again.";
        notify(errMessage, "error");
        setCheckoutBanner({
          tone: "error",
          attemptId: respAttemptId,
          message: errMessage,
        });
        setPaymentStage("attention");
        setSubmitting(false);
        submitLockRef.current = false;
        return;
      }

      const orderNumber: string = data.order.orderNumber;
      const orderId: string = data.order.id;
      const orderToken: string = data.orderAccessToken || "";

      // If this idempotent order was already paid, redirect straight to verified success receipt
      if (data.alreadyPaid) {
        setPaymentStage("redirecting");
        setRedirectingOrder(orderNumber);
        removePurchasedItems(purchasedVariantIds);
        try {
          window.sessionStorage.removeItem(PENDING_CHECKOUT_KEY);
          window.sessionStorage.removeItem(IDEMPOTENCY_STORAGE_KEY);
          window.sessionStorage.removeItem(DRAFT_STORAGE_KEY);
        } catch {}
        router.replace(`/checkout/success?orderNumber=${encodeURIComponent(orderNumber)}`);
        return;
      }

      if (paymentMethod === "COD") {
        setPaymentStage("redirecting");
        setRedirectingOrder(orderNumber);
        removePurchasedItems(purchasedVariantIds);
        try {
          window.sessionStorage.removeItem(PENDING_CHECKOUT_KEY);
          window.sessionStorage.removeItem(IDEMPOTENCY_STORAGE_KEY);
          window.sessionStorage.removeItem(DRAFT_STORAGE_KEY);
        } catch {}
        router.replace(`/checkout/success?orderNumber=${encodeURIComponent(orderNumber)}`);
        return;
      }

      if (data.razorpay?.providerOrderId) {
        try {
          window.sessionStorage.setItem(
            PENDING_CHECKOUT_KEY,
            JSON.stringify({
              orderId,
              orderNumber,
              token: orderToken,
              variantIds: purchasedVariantIds,
            } satisfies PendingCheckoutSession),
          );
        } catch {}

        const publicKeyId =
          typeof data.razorpay.publicKeyId === "string" ? data.razorpay.publicKeyId.trim() : "";
        const amountInPaise = Number(data.razorpay.amountInPaise);
        const currency = String(data.razorpay.currency || "").toUpperCase();

        if (
          !publicKeyId ||
          !Number.isSafeInteger(amountInPaise) ||
          amountInPaise < 100 ||
          currency !== "INR"
        ) {
          reportClientGatewayDiagnostic({
            attemptId,
            orderNumber,
            token: orderToken,
            diagnosticCode: !publicKeyId ? "MISSING_PUBLIC_KEY" : "INVALID_GATEWAY_RESPONSE",
            stage: "pre_open_validation",
            reason: `Invalid gateway payload returned for order ${orderNumber}`,
          });
          notify("Payment gateway response is incomplete. Please retry checkout.", "error");
          setCheckoutBanner({
            tone: "error",
            attemptId,
            message:
              "Payment gateway configuration could not be verified on checkout. Your bag is preserved — please retry.",
            pendingOrderNumber: orderNumber,
            pendingToken: orderToken,
          });
          setPaymentStage("attention");
          setSubmitting(false);
          submitLockRef.current = false;
          return;
        }

        const sdkWaitStartMs = performance.now();
        const loaded = await sdkEnsurePromise;
        const sdkWaitMs = sdkAlreadyReady ? 0 : Math.round(performance.now() - sdkWaitStartMs);
        if (!loaded || !window.Razorpay) {
          reportClientGatewayDiagnostic({
            attemptId,
            orderNumber,
            token: orderToken,
            diagnosticCode: "SDK_LOAD_FAILED",
            stage: "sdk_load",
            reason: "checkout.razorpay.com/v1/checkout.js failed to load or define window.Razorpay",
          });
          notify("Unable to load Razorpay Checkout SDK. Please check your connection and retry.", "error");
          setCheckoutBanner({
            tone: "error",
            attemptId,
            message: `Unable to load Razorpay Checkout for order ${orderNumber}. Your bag and order slot are preserved — tap Retry Payment.`,
            pendingOrderNumber: orderNumber,
            pendingToken: orderToken,
          });
          setPaymentStage("attention");
          setSubmitting(false);
          submitLockRef.current = false;
          return;
        }

        setPaymentStage("gateway_open");
        const rzp = new window.Razorpay({
          key: publicKeyId,
          amount: amountInPaise,
          currency: "INR",
          name: settings.brandName,
          description: `Order ${orderNumber}`,
          order_id: data.razorpay.providerOrderId,
          prefill: {
            name: address.fullName,
            email: address.email,
            contact: address.phone,
          },
          notes: {
            orderNumber,
            orderId,
            attemptId,
          },
          theme: { color: "#07111F" },
          handler: async (response: {
            razorpay_order_id: string;
            razorpay_payment_id: string;
            razorpay_signature: string;
          }) => {
            setPaymentStage("verifying");
            const verifyStartMs = performance.now();
            try {
              const verifyRes = await fetch("/api/payments/razorpay/verify", {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                  "X-Checkout-Attempt-Id": attemptId,
                },
                body: JSON.stringify({
                  orderId,
                  ...response,
                }),
              });
              const verifyData = await verifyRes.json();
              const verifyApiMs = Math.round(performance.now() - verifyStartMs);

              if (verifyRes.status === 202 || verifyData?.pendingCapture) {
                setPaymentStage("redirecting");
                router.replace(
                  `/checkout/pending?orderNumber=${encodeURIComponent(orderNumber)}&token=${encodeURIComponent(orderToken)}`,
                );
                return;
              }

              if (!verifyRes.ok) {
                const errMsg = verifyData.error || "Payment verification failed.";
                notify(errMsg, "error");
                setPaymentStage("attention");
                setSubmitting(false);
                submitLockRef.current = false;
                router.replace(
                  `/checkout/failed?orderNumber=${encodeURIComponent(orderNumber)}&reason=${encodeURIComponent(errMsg)}`,
                );
                return;
              }

              console.info("[checkout/perf] verify", {
                attemptId,
                orderNumber,
                verifyApiMs,
                serverVerifyPerf: verifyData.perf ?? null,
              });

              setPaymentStage("redirecting");
              setRedirectingOrder(orderNumber);
              removePurchasedItems(
                Array.isArray(verifyData.cartClearedVariantIds)
                  ? verifyData.cartClearedVariantIds
                  : purchasedVariantIds,
              );
              try {
                window.sessionStorage.removeItem(PENDING_CHECKOUT_KEY);
                window.sessionStorage.removeItem(IDEMPOTENCY_STORAGE_KEY);
                window.sessionStorage.removeItem(DRAFT_STORAGE_KEY);
              } catch {}
              router.replace(`/checkout/success?orderNumber=${encodeURIComponent(orderNumber)}`);
            } catch {
              // Network drop during callback verification -> safely reconcile on /checkout/pending
              setPaymentStage("redirecting");
              router.replace(
                `/checkout/pending?orderNumber=${encodeURIComponent(orderNumber)}&token=${encodeURIComponent(orderToken)}`,
              );
            }
          },
          modal: {
            ondismiss: () => {
              setSubmitting(false);
              submitLockRef.current = false;
              setPaymentStage("attention");
              setCheckoutBanner({
                tone: "info",
                attemptId,
                message: `Payment window closed for order ${orderNumber}. Tap Retry Payment, or check status if you already approved the payment in your UPI app.`,
                pendingOrderNumber: orderNumber,
                pendingToken: orderToken,
              });
            },
          },
        });

        if (typeof rzp.on === "function") {
          rzp.on("payment.failed", (resp: unknown) => {
            const errObj =
              resp && typeof resp === "object" && "error" in resp
                ? (resp as {
                    error?: {
                      description?: string;
                      metadata?: { payment_id?: string };
                    };
                  }).error
                : undefined;
            const reason =
              errObj?.description || "Payment was declined by your bank or card issuer.";
            const failedPaymentId = errObj?.metadata?.payment_id;

            fetch("/api/checkout/orders/status", {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                "X-Checkout-Attempt-Id": attemptId,
              },
              body: JSON.stringify({
                orderNumber,
                token: orderToken,
                action: "MARK_FAILED",
                providerPaymentId: failedPaymentId,
                reason,
              }),
            }).catch(() => {});

            setSubmitting(false);
            submitLockRef.current = false;
            setPaymentStage("attention");
            setCheckoutBanner({
              tone: "error",
              attemptId,
              message: `${reason} Your bag is preserved — you can retry payment anytime.`,
              pendingOrderNumber: orderNumber,
              pendingToken: orderToken,
            });
            notify(reason, "error");
          });
        }

        try {
          rzp.open();
          console.info("[checkout/perf] init", {
            attemptId,
            orderNumber,
            sdkPreloaded: sdkAlreadyReady,
            sdkBackgroundLoadMs: sharedRazorpaySdkLoadMs,
            sdkWaitMs,
            createOrderApiMs,
            serverOrderPerf: data.perf ?? null,
            clickToModalMs: Math.round(performance.now() - clickStartMs),
          });
        } catch {
          reportClientGatewayDiagnostic({
            attemptId,
            orderNumber,
            token: orderToken,
            diagnosticCode: "MODAL_INIT_FAILED",
            stage: "rzp_open",
            reason: "window.Razorpay.open() threw while launching modal",
          });
          setSubmitting(false);
          submitLockRef.current = false;
          setPaymentStage("attention");
          setCheckoutBanner({
            tone: "error",
            attemptId,
            message: `Could not open Razorpay Checkout for order ${orderNumber}. Please tap Retry Payment.`,
            pendingOrderNumber: orderNumber,
            pendingToken: orderToken,
          });
          notify("Could not open Razorpay payment modal. Please retry.", "error");
        }
      } else {
        reportClientGatewayDiagnostic({
          attemptId,
          orderNumber,
          token: orderToken,
          diagnosticCode: "INVALID_GATEWAY_RESPONSE",
          stage: "missing_provider_order_id",
          reason: "Order created without razorpay.providerOrderId",
        });
        setSubmitting(false);
        submitLockRef.current = false;
        setPaymentStage("attention");
        setCheckoutBanner({
          tone: "error",
          attemptId,
          message: "Payment order reference was not returned. Please retry payment.",
        });
      }
    } catch {
      notify("Unexpected network error during checkout.", "error");
      setCheckoutBanner({
        tone: "error",
        attemptId,
        message: "Network interruption while contacting the server. Your bag is preserved — please retry.",
      });
      setPaymentStage("attention");
      setSubmitting(false);
      submitLockRef.current = false;
    }
  };

  if (redirectingOrder) {
    return (
      <div className="bg-[#F5F8FC] min-h-[70vh] flex items-center justify-center px-4 py-20">
        <div className="max-w-lg w-full bg-white border border-[#E4EAF2] p-10 sm:p-14 text-center space-y-5">
          <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#7D8795]">
            Order Confirmed
          </p>
          <h1 className="tgd-display-page">Preparing Confirmation</h1>
          <p className="text-sm text-[#7D8795]">
            Order <strong className="text-[#07111F]">{redirectingOrder}</strong> has been confirmed. Redirecting to your receipt...
          </p>
          <Link
            href={`/checkout/success?orderNumber=${encodeURIComponent(redirectingOrder)}`}
            className="inline-block tgd-btn-primary px-8 py-3.5 text-xs uppercase tracking-[0.16em]"
          >
            View Confirmation
          </Link>
        </div>
      </div>
    );
  }

  if (cart.length === 0) {
    return (
      <div className="bg-[#F5F8FC] min-h-[70vh] flex items-center justify-center px-4 py-20">
        <div className="max-w-lg w-full bg-white border border-[#E4EAF2] border-t-2 border-t-[#07111F] p-10 sm:p-14 text-center space-y-5">
          <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#7D8795]">
            Checkout
          </p>
          <h1 className="tgd-display-page">Your Checkout Bag Is Empty</h1>
          <p className="text-sm text-[#7D8795]">
            Add items from the store before proceeding to checkout.
          </p>
          <Link href="/shop" className="inline-block tgd-btn-primary px-8 py-3.5 text-xs uppercase tracking-[0.16em]">
            Shop Streetwear
          </Link>
        </div>
      </div>
    );
  }

  const submitLabel =
    paymentStage === "creating"
      ? "Preparing secure payment..."
      : paymentStage === "gateway_open"
        ? "Complete Payment in Razorpay..."
        : paymentStage === "verifying"
          ? "Verifying Payment..."
          : paymentMethod === "COD"
            ? "Place Order (Cash on Delivery)"
            : "Pay & Place Order";

  return (
    <div className="bg-[#F5F8FC] min-h-screen py-10 sm:py-14 px-4 sm:px-6 lg:px-10">
      <div className="max-w-6xl mx-auto space-y-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#E4EAF2] pb-6">
          <div>
            <Link
              href="/cart"
              className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-[#7D8795] hover:text-[#07111F] transition-colors mb-3"
            >
              ← Back to Bag
            </Link>
            <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#7D8795]">
              Secure Checkout
            </p>
            <h1 className="tgd-display-page mt-1.5">
              Complete Your Order
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[10px] font-bold uppercase tracking-[0.14em] text-[#7D8795]">
            <span className="rounded-none bg-white border border-[#07111F] px-3 py-1.5 text-[#07111F]">
              01 Details
            </span>
            <span>→</span>
            <span className="rounded-none bg-white border border-[#E4EAF2] px-3 py-1.5 text-[#07111F]">
              02 Shipping
            </span>
            <span>→</span>
            <span className="rounded-none bg-white border border-[#E4EAF2] px-3 py-1.5 text-[#07111F]">
              03 Payment
            </span>
          </div>
        </div>

        {checkoutBanner && (
          <div
            role="alert"
            className={`rounded-none border p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
              checkoutBanner.tone === "error"
                ? "bg-red-50 border-red-200 text-red-900"
                : "bg-white border-[#07111F] text-[#07111F]"
            }`}
          >
            <div className="flex items-start gap-3 text-xs sm:text-sm">
              <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
              <div className="space-y-1">
                <p>{checkoutBanner.message}</p>
                {checkoutBanner.attemptId && (
                  <p className="text-[11px] opacity-75">
                    Attempt reference: {checkoutBanner.attemptId}
                  </p>
                )}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={submitting || isReconcilingCart}
                onClick={() => {
                  void handleSubmit(onSubmit)();
                }}
                className="tgd-btn-primary px-4 py-2 text-[11px] whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                Retry Payment
              </button>
              {checkoutBanner.pendingOrderNumber && (
                <Link
                  href={`/checkout/pending?orderNumber=${encodeURIComponent(checkoutBanner.pendingOrderNumber)}${
                    checkoutBanner.pendingToken
                      ? `&token=${encodeURIComponent(checkoutBanner.pendingToken)}`
                      : ""
                  }`}
                  className="tgd-btn-secondary px-4 py-2 text-[11px] whitespace-nowrap text-center"
                >
                  Check Payment Status
                </Link>
              )}
            </div>
          </div>
        )}

        <form
          onChange={() => saveDraft(getValues(), notes)}
          onSubmit={(e) => {
            void handleSubmit(onSubmit)(e);
          }}
          className="grid grid-cols-1 lg:grid-cols-12 gap-8"
        >
          {/* LEFT */}
          <div className="lg:col-span-7 space-y-6">
            <div className="rounded-none bg-white border border-[#E4EAF2] border-t-2 border-t-[#07111F] p-6 sm:p-8 space-y-5">
              <div className="flex items-center justify-between border-b border-[#E4EAF2] pb-3.5">
                <h2 className="font-display text-xs font-bold uppercase tracking-[0.14em] text-[#07111F]">
                  01 / Customer Details
                </h2>
                <span className="text-[10px] uppercase tracking-[0.14em] text-[#7D8795]">
                  Required *
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold uppercase tracking-[0.12em] text-[#07111F] mb-2">Full Name *</label>
                  <input
                    {...register("fullName")}
                    className="tgd-input w-full px-3.5 py-2.5 text-sm"
                    placeholder="Your full name"
                  />
                  {errors.fullName && (
                    <p className="text-xs text-red-600 mt-1">{errors.fullName.message}</p>
                  )}
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-[0.12em] text-[#07111F] mb-2">Email Address *</label>
                  <input
                    type="email"
                    {...register("email")}
                    className="tgd-input w-full px-3.5 py-2.5 text-sm"
                    placeholder="you@example.com"
                  />
                  {errors.email && (
                    <p className="text-xs text-red-600 mt-1">{errors.email.message}</p>
                  )}
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-[0.12em] text-[#07111F] mb-2">Mobile Number (India) *</label>
                  <input
                    type="tel"
                    {...register("phone")}
                    className="tgd-input w-full px-3.5 py-2.5 text-sm"
                    placeholder="10-digit mobile number"
                  />
                  {errors.phone && (
                    <p className="text-xs text-red-600 mt-1">{errors.phone.message}</p>
                  )}
                </div>
              </div>
            </div>

            <div className="rounded-none bg-white border border-[#E4EAF2] p-6 sm:p-8 space-y-5">
              <div className="flex items-center justify-between border-b border-[#E4EAF2] pb-3.5">
                <h2 className="font-display text-xs font-bold uppercase tracking-[0.14em] text-[#07111F]">
                  02 / Shipping Address
                </h2>
                <span className="text-[10px] uppercase tracking-[0.14em] text-[#7D8795]">
                  Domestic Delivery
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-[0.12em] text-[#07111F] mb-2">House / Flat No. *</label>
                  <input {...register("houseNumber")} className="tgd-input w-full px-3.5 py-2.5 text-sm" />
                  {errors.houseNumber && (
                    <p className="text-xs text-red-600 mt-1">{errors.houseNumber.message}</p>
                  )}
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-[0.12em] text-[#07111F] mb-2">PIN Code *</label>
                  <input
                    {...register("pinCode")}
                    maxLength={6}
                    className="tgd-input w-full px-3.5 py-2.5 text-sm"
                    placeholder="6-digit PIN"
                  />
                  {errors.pinCode && (
                    <p className="text-xs text-red-600 mt-1">{errors.pinCode.message}</p>
                  )}
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold uppercase tracking-[0.12em] text-[#07111F] mb-2">Street / Locality *</label>
                  <input {...register("street")} className="tgd-input w-full px-3.5 py-2.5 text-sm" />
                  {errors.street && (
                    <p className="text-xs text-red-600 mt-1">{errors.street.message}</p>
                  )}
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold uppercase tracking-[0.12em] text-[#07111F] mb-2">Landmark (Optional)</label>
                  <input {...register("landmark")} className="tgd-input w-full px-3.5 py-2.5 text-sm" />
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-[0.12em] text-[#07111F] mb-2">City *</label>
                  <input {...register("city")} className="tgd-input w-full px-3.5 py-2.5 text-sm" />
                  {errors.city && (
                    <p className="text-xs text-red-600 mt-1">{errors.city.message}</p>
                  )}
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-[0.12em] text-[#07111F] mb-2">State *</label>
                  <input {...register("state")} className="tgd-input w-full px-3.5 py-2.5 text-sm" />
                  {errors.state && (
                    <p className="text-xs text-red-600 mt-1">{errors.state.message}</p>
                  )}
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold uppercase tracking-[0.12em] text-[#07111F] mb-2">Delivery Note (Optional)</label>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => {
                      const nextNotes = e.target.value;
                      setNotes(nextNotes);
                      saveDraft(getValues(), nextNotes);
                    }}
                    placeholder="Instructions for courier partner"
                    className="tgd-input w-full px-3.5 py-2.5 text-sm"
                  />
                </div>
              </div>
            </div>

            <div className="rounded-none bg-white border border-[#E4EAF2] p-6 sm:p-8 space-y-5">
              <div className="flex items-center justify-between border-b border-[#E4EAF2] pb-3.5">
                <h2 className="font-display text-xs font-bold uppercase tracking-[0.14em] text-[#07111F]">
                  03 / Payment Method
                </h2>
                <span className="text-[10px] uppercase tracking-[0.14em] text-[#7D8795]">
                  256-Bit Encrypted
                </span>
              </div>

              <div className="space-y-3">
                <label
                  className={`flex items-start gap-3.5 p-4 rounded-none border cursor-pointer transition-colors ${
                    paymentMethod === "RAZORPAY"
                      ? "border-[#07111F] bg-[#F5F8FC]"
                      : "border-[#E4EAF2] bg-white hover:border-[#07111F]/40"
                  }`}
                >
                  <input
                    type="radio"
                    name="paymentMethod"
                    checked={paymentMethod === "RAZORPAY"}
                    onChange={() => setPaymentMethod("RAZORPAY")}
                    className="mt-1 accent-[#07111F]"
                  />
                  <div className="flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-sm text-[#07111F]">
                        Online Payment (Razorpay — UPI, Cards, NetBanking)
                      </span>
                      <span
                        className={`rounded-none text-[10px] font-bold uppercase tracking-[0.12em] px-2.5 py-0.5 ${
                          settings.razorpayEnabled
                            ? "bg-[#07111F] text-white"
                            : "bg-[#F4F4F5] text-[#7D8795] border border-[#E4EAF2]"
                        }`}
                      >
                        {settings.razorpayEnabled
                          ? `Active (${settings.razorpayMode})`
                          : "Pending Activation"}
                      </span>
                    </div>
                    <p className="text-xs text-[#7D8795] mt-1">
                      {settings.razorpayEnabled
                        ? "Pay securely via Razorpay Checkout with server-side HMAC verification."
                        : "Razorpay gateway credentials have not been activated on the server yet."}
                    </p>
                  </div>
                </label>

                {settings.codEnabled && (
                  <label
                    className={`flex items-start gap-3.5 p-4 rounded-none border cursor-pointer transition-colors ${
                      paymentMethod === "COD"
                        ? "border-[#07111F] bg-[#F5F8FC]"
                        : "border-[#E4EAF2] bg-white hover:border-[#07111F]/40"
                    }`}
                  >
                    <input
                      type="radio"
                      name="paymentMethod"
                      checked={paymentMethod === "COD"}
                      onChange={() => setPaymentMethod("COD")}
                      className="mt-1 accent-[#07111F]"
                    />
                    <div>
                      <span className="font-semibold text-sm text-[#07111F]">Cash on Delivery (COD)</span>
                      <p className="text-xs text-[#7D8795] mt-1">
                        Pay in cash or UPI upon delivery at your doorstep.
                      </p>
                    </div>
                  </label>
                )}
              </div>

              {!settings.razorpayEnabled && !settings.codEnabled && (
                <div className="rounded-none bg-[#F5F8FC] border border-[#E4EAF2] p-4 text-xs text-[#07111F]">
                  Checkout is currently in pre-launch mode: neither Razorpay API keys nor Cash on Delivery are enabled yet.
                </div>
              )}
            </div>
          </div>

          {/* RIGHT: Sticky Order Summary */}
          <div className="lg:col-span-5">
            <div className="rounded-none bg-white border border-[#E4EAF2] border-t-2 border-t-[#07111F] p-6 sm:p-8 space-y-5 sticky top-24">
              <div className="flex items-center justify-between border-b border-[#E4EAF2] pb-3.5">
                <h2 className="font-display text-xs font-bold uppercase tracking-[0.14em] text-[#07111F]">
                  Order Summary ({cart.reduce((a, b) => a + b.quantity, 0)})
                </h2>
                <Lock className="w-4 h-4 text-[#07111F]" />
              </div>

              <div className="divide-y divide-[#E4EAF2]">
                {cart.map((item) => (
                  <div key={item.variantId} className="py-4 first:pt-1 last:pb-1 flex items-start gap-3.5">
                    <div className="relative w-14 h-[72px] rounded-none bg-[#F4F4F5] border border-[#E4EAF2] overflow-hidden flex-shrink-0">
                      {item.image && (
                        <Image src={item.image} alt={item.name} fill sizes="56px" className="object-cover" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0 pt-0.5">
                      <p className="text-xs font-semibold text-[#07111F] leading-snug line-clamp-2">
                        {item.name}
                      </p>
                      <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-[#7D8795] mt-1">
                        Size {item.size} · {item.quantity} × {formatINR(item.price)}
                      </p>
                    </div>
                    <p className="text-xs font-bold text-[#07111F] tabular-nums pt-0.5">
                      {formatINR(item.price * item.quantity)}
                    </p>
                  </div>
                ))}
              </div>

              <div className="flex gap-2 pt-1">
                <div className="relative flex-1">
                  <input
                    type="text"
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                    placeholder="Promo / Coupon code"
                    className="tgd-input w-full px-3 py-2 pr-8 text-xs uppercase font-semibold"
                  />
                  {(couponInput || couponCode) && (
                    <button
                      type="button"
                      aria-label="Clear coupon"
                      onClick={() => {
                        setCouponInput("");
                        setCouponCode("");
                        refreshQuote("");
                      }}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-[#7D8795] hover:text-[#07111F]"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const cleaned = couponInput.trim().toUpperCase();
                    setCouponCode(cleaned);
                    refreshQuote(cleaned);
                  }}
                  className="tgd-btn-secondary px-5 text-[11px] font-bold uppercase tracking-[0.14em]"
                >
                  Apply
                </button>
              </div>
              {quote?.couponMessage && (
                <p className="text-xs text-[#07111F] font-semibold bg-[#F5F8FC] border border-[#E4EAF2] px-3 py-2">
                  {quote.couponMessage}
                </p>
              )}
              {quoteError && <p className="text-xs text-red-600">{quoteError}</p>}

              <div className="border-t border-[#E4EAF2] pt-4 space-y-2.5 text-sm">
                <div className="flex justify-between">
                  <span className="text-[#7D8795]">Subtotal</span>
                  <span className="font-medium text-[#07111F] tabular-nums">
                    {formatINR(
                      quote?.subtotal ?? cart.reduce((acc, i) => acc + i.price * i.quantity, 0),
                    )}
                  </span>
                </div>
                {quote && quote.discountAmount > 0 && (
                  <div className="flex justify-between text-[#07111F] font-medium">
                    <span>Discount</span>
                    <span className="tabular-nums">-{formatINR(quote.discountAmount)}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-[#7D8795]">Shipping</span>
                  <span className="font-medium text-[#07111F]">
                    {quote
                      ? quote.shippingCharge === 0
                        ? "FREE"
                        : formatINR(quote.shippingCharge)
                      : settings.shippingCharge <= 0
                        ? "FREE"
                        : formatINR(settings.shippingCharge)}
                  </span>
                </div>
                {quote && quote.taxAmount > 0 && (
                  <div className="flex justify-between">
                    <span className="text-[#7D8795]">Taxes</span>
                    <span className="font-medium text-[#07111F] tabular-nums">{formatINR(quote.taxAmount)}</span>
                  </div>
                )}
                <div className="flex justify-between border-t border-[#E4EAF2] pt-3.5 font-bold text-lg text-[#07111F]">
                  <span className="font-display text-xs uppercase tracking-[0.14em] self-center">Final Total</span>
                  <span className="tabular-nums">
                    {formatINR(
                      quote?.totalAmount ??
                        cart.reduce((acc, i) => acc + i.price * i.quantity, 0),
                    )}
                  </span>
                </div>
              </div>

              <button
                type="submit"
                disabled={
                  submitting ||
                  isReconcilingCart ||
                  (paymentMethod === "RAZORPAY" && !settings.razorpayEnabled) ||
                  (paymentMethod === "COD" && !settings.codEnabled)
                }
                className="w-full min-h-[52px] tgd-btn-primary py-4 text-xs font-bold uppercase tracking-[0.18em] disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {submitting && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                <span>{submitLabel}</span>
              </button>

              {paymentStage === "verifying" && verifyingSlowHint && (
                <p className="text-[11px] text-[#07111F] bg-[#F5F8FC] border border-[#E4EAF2] px-3 py-2 text-center">
                  Checking payment confirmation with your bank &amp; Razorpay. Please wait — do not refresh or pay again.
                </p>
              )}

              <div className="space-y-2.5 text-[11px] text-[#7D8795] pt-2 border-t border-[#E4EAF2]">
                <p className="flex items-center gap-2">
                  <Truck className="w-3.5 h-3.5 text-[#07111F] flex-shrink-0" />
                  {settings.estimatedDeliveryDays
                    ? `Estimated delivery: ${settings.estimatedDeliveryDays}`
                    : "Standard domestic courier delivery across India."}
                </p>
                <p className="flex items-start gap-2">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#07111F] flex-shrink-0 mt-0.5" />
                  <span>
                    By placing an order, you agree to our{" "}
                    <Link href="/terms-and-conditions" className="underline hover:text-[#07111F]">
                      Terms
                    </Link>
                    ,{" "}
                    <Link href="/shipping-policy" className="underline hover:text-[#07111F]">
                      Shipping
                    </Link>
                    ,{" "}
                    <Link href="/return-policy" className="underline hover:text-[#07111F]">
                      Return
                    </Link>{" "}
                    &amp;{" "}
                    <Link href="/privacy-policy" className="underline hover:text-[#07111F]">
                      Privacy
                    </Link>{" "}
                    policies.
                  </span>
                </p>
              </div>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
