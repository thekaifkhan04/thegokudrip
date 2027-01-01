# Razorpay Integration Guide — THE GOKU DRIP

This application implements a server-side `PaymentProvider` abstraction (`lib/payments/provider.ts` and `lib/payments/razorpay.ts`) so Razorpay can be activated without modifying storefront or checkout UI components.

## 1. Where to Enter Razorpay Credentials

Add these server-only environment variables in `.env` (for local development) or your Vercel Project Environment Variables (for production):

```env
RAZORPAY_ENABLED=true
RAZORPAY_MODE=test
RAZORPAY_KEY_ID=rzp_test_xxxxxxxxxxxxx
RAZORPAY_KEY_SECRET=xxxxxxxxxxxxxxxxxxxxxx
RAZORPAY_WEBHOOK_SECRET=xxxxxxxxxxxxxxxxxxxxxx
```

- **Never** expose `RAZORPAY_KEY_SECRET` or `RAZORPAY_WEBHOOK_SECRET` with a `NEXT_PUBLIC_` prefix.
- In `live` mode (`RAZORPAY_MODE=live`), `RazorpayPaymentProvider.isEnabled()` requires a real `rzp_live_` key ID and secret.

## 2. Payment Verification & Webhook Endpoints

| Purpose | Route |
|---|---|
| Create order & initiate Razorpay order | `POST /api/checkout/orders` |
| Verify payment signature (HMAC-SHA256 + API fallback) | `POST /api/payments/razorpay/verify` |
| Reconcile & poll order payment status | `GET / POST /api/checkout/orders/status` |
| Razorpay webhook listener (raw body HMAC) | `POST /api/payments/razorpay/webhook` |

### Webhook Setup in Razorpay Dashboard

1. Open Razorpay Dashboard → **Developers → Webhooks**.
2. Set Webhook URL to: `https://thegokudrip.com/api/payments/razorpay/webhook`
3. Set a strong Webhook Secret and copy it to `RAZORPAY_WEBHOOK_SECRET`.
4. Subscribe to events: `payment.authorized`, `payment.captured`, `order.paid`, `payment.failed`, `refund.processed`, `refund.failed`.

## 3. Merchant Verification Checklist

Before submitting `https://www.thegokudrip.com` for Razorpay merchant review, open `/admin` → **Overview & Checklist** and **Homepage & Settings** to fill in:
- Legal Business Name
- Registered Business Address
- Official Support Email & Phone
- Support Hours
- Governing Law & Jurisdiction
- Return Window (Days) & Refund Timeline
- Processing & Delivery Estimates
- Effective Dates on all 6 Policy Pages (`/return-policy`, `/refund-policy`, `/cancellation-policy`, `/shipping-policy`, `/privacy-policy`, `/terms-and-conditions`)
