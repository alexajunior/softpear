# Softpear

Softpear is a zero-trust usage-billing firewall demo for AI services. It checks
sample clinical coding outputs against deterministic ICD-10, CPT, PII, and
latency rules before sending verified usage to Stripe. Failed outputs are not
metered, spend limits can stop a batch, and an SLA breach can issue a Stripe
customer-balance credit.

The app is a sandbox demo, not a production medical-coding service: it uses
sample charts and does not connect to a live AI pipeline or automatically
detect real-world SLA breaches. Never enter patient information.

## Run locally

1. Install dependencies with `npm install`.
2. Copy `.env.example` to `.env.local` and set `STRIPE_SECRET_KEY` to a Stripe
   **test-mode** secret key (`sk_test_...`). The app rejects live-mode keys.
3. In production, set `NEXT_PUBLIC_APP_URL` to the canonical HTTPS app URL.
   Locally, `http://localhost:3000` is inferred.
4. Set `STRIPE_WEBHOOK_SECRET` to receive verified
   `checkout.session.completed` and
   `checkout.session.async_payment_succeeded` webhook events. Unsigned webhook
   payloads are rejected.
5. Run `npm run dev` and open `http://localhost:3000`.

The onboarding flow starts a Stripe test Checkout for a $500 prepaid credit
purchase and a metered subscription. The credit grant is provisioned only after
Stripe confirms payment. Use Stripe test payment details; no real charge is
made when the configured key is in test mode.

## Public demo

The onboarding form collects a buyer or business name, email, and optional
phone for the Stripe test customer. The customer ID remains server-side and is
bound to an HTTP-only encrypted session cookie; it is not shown in the page, API
responses, browser storage, or checkout return URL.
