import Stripe from "stripe";
import { NextResponse } from "next/server";

export const METER_EVENT_NAME =
  process.env.STRIPE_METER_EVENT_NAME?.trim() || "sp_verified_chart";
export const PREPAID_GRANT_CENTS = 50000; // $500.00 Prepaid Credit Jar

export class MissingStripeKeyError extends Error {
  code = "MISSING_STRIPE_KEY" as const;

  constructor() {
    super(
      "STRIPE_SECRET_KEY is missing. Add your Stripe test secret key to .env.local and restart the server."
    );
    this.name = "MissingStripeKeyError";
  }
}

export class StripeTestKeyRequiredError extends Error {
  code = "STRIPE_TEST_KEY_REQUIRED" as const;

  constructor() {
    super(
      "Softpear is configured for safe test-mode demos only. Set STRIPE_SECRET_KEY to an sk_test_... key."
    );
    this.name = "StripeTestKeyRequiredError";
  }
}

export function getStripe(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  if (!key || key === "sk_test_your_key_here") {
    throw new MissingStripeKeyError();
  }
  if (!key.startsWith("sk_test_")) {
    throw new StripeTestKeyRequiredError();
  }
  return new Stripe(key);
}

export function stripeErrorResponse(err: unknown) {
  if (err instanceof MissingStripeKeyError) {
    return NextResponse.json(
      { error: err.message, code: err.code },
      { status: 503 }
    );
  }

  if (err instanceof StripeTestKeyRequiredError) {
    return NextResponse.json(
      { error: err.message, code: err.code },
      { status: 503 }
    );
  }

  if (err instanceof Stripe.errors.StripeError) {
    return NextResponse.json(
      {
        error: err.message,
        code: err.code || "STRIPE_ERROR",
        type: err.type,
      },
      { status: err.statusCode || 500 }
    );
  }

  const message =
    err instanceof Error ? err.message : "Unexpected server error";
  return NextResponse.json({ error: message }, { status: 500 });
}

async function ensureDefaultMeter(stripe: Stripe): Promise<Stripe.Billing.Meter> {
  const meters = await stripe.billing.meters.list({
    status: "active",
    limit: 25,
  });

  const existing = meters.data.find((m) => m.event_name === METER_EVENT_NAME);
  if (existing) return existing;

  return stripe.billing.meters.create({
    display_name: "Softpear Verified Clinical Chart",
    event_name: METER_EVENT_NAME,
    default_aggregation: { formula: "sum" },
    customer_mapping: {
      event_payload_key: "stripe_customer_id",
      type: "by_id",
    },
    value_settings: {
      event_payload_key: "value",
    },
  });
}

async function resolveMeterEventName(
  stripe: Stripe,
  price: Stripe.Price
): Promise<string> {
  const meterId = price.recurring?.meter;
  if (!meterId) return METER_EVENT_NAME;
  const meter = await stripe.billing.meters.retrieve(meterId).catch(() => null);
  return meter?.event_name || METER_EVENT_NAME;
}

export async function ensureMeterAndPrice(stripe: Stripe): Promise<{
  priceId: string;
  meterEventName: string;
}> {
  const envPriceId = process.env.STRIPE_PRICE_ID?.trim();
  const envProductId =
    process.env.STRIPE_PRODUCT_ID?.trim() ||
    (envPriceId?.startsWith("prod_") ? envPriceId : undefined);

  if (envPriceId && envPriceId.startsWith("price_")) {
    const price = await stripe.prices.retrieve(envPriceId);
    const meterEventName = await resolveMeterEventName(stripe, price);
    return { priceId: price.id, meterEventName };
  }

  if (envProductId && envProductId.startsWith("prod_")) {
    const productPrices = await stripe.prices.list({
      product: envProductId,
      active: true,
      type: "recurring",
      limit: 20,
    });

    const existingMetered = productPrices.data.find(
      (p) => p.recurring?.usage_type === "metered"
    );
    if (existingMetered) {
      const meterEventName = await resolveMeterEventName(
        stripe,
        existingMetered
      );
      return { priceId: existingMetered.id, meterEventName };
    }

    const meter = await ensureDefaultMeter(stripe);
    const createdPrice = await stripe.prices.create({
      currency: "usd",
      unit_amount: 20, // $0.20 per verified chart
      product: envProductId,
      recurring: {
        interval: "month",
        usage_type: "metered",
        meter: meter.id,
      },
      metadata: {
        app: "softpear",
        softpear_price: "sp_verified_chart_20c",
      },
    });
    return { priceId: createdPrice.id, meterEventName: meter.event_name };
  }

  const meter = await ensureDefaultMeter(stripe);

  const prices = await stripe.prices.list({
    active: true,
    type: "recurring",
    limit: 50,
  });

  let meteredPrice = prices.data.find(
    (p) =>
      p.currency === "usd" &&
      p.unit_amount === 20 &&
      p.recurring?.usage_type === "metered" &&
      (p.recurring?.meter === meter.id ||
        p.metadata?.softpear_price === "sp_verified_chart_20c")
  );

  if (!meteredPrice) {
    const product = await stripe.products.create({
      name: "Softpear Zero-Trust Clinical AI Billing",
      description:
        "Deterministic compliance-verified clinical chart extraction ($0.20 per verified chart).",
      metadata: {
        app: "softpear",
      },
    });

    meteredPrice = await stripe.prices.create({
      currency: "usd",
      unit_amount: 20, // $0.20 per verified chart
      product: product.id,
      recurring: {
        interval: "month",
        usage_type: "metered",
        meter: meter.id,
      },
      metadata: {
        app: "softpear",
        softpear_price: "sp_verified_chart_20c",
      },
    });
  }

  return {
    priceId: meteredPrice.id,
    meterEventName: meter.event_name,
  };
}

export async function ensurePrepaidCreditGrant(
  stripe: Stripe,
  customerId: string,
  sessionId?: string
) {
  if (sessionId) {
    const session = await stripe.checkout.sessions.retrieve(sessionId);
    const sessionCustomerId =
      typeof session.customer === "string"
        ? session.customer
        : session.customer?.id;

    if (sessionCustomerId && sessionCustomerId !== customerId) {
      throw new Error("Checkout session does not belong to this customer.");
    }

    if (session.status !== "complete" || session.payment_status !== "paid") {
      return { grant: null, created: false, pending: true };
    }
  }

  const existingGrants = await stripe.billing.creditGrants.list({
    customer: customerId,
    limit: 20,
  });

  const existing = existingGrants.data.find(
    (g) => g.metadata?.softpear_grant === "initial_500" && !g.voided_at
  );

  if (existing) {
    return { grant: existing, created: false, pending: false };
  }

  const customer = await stripe.customers.retrieve(customerId);
  if ("deleted" in customer && customer.deleted) {
    throw new Error("Customer has been deleted in Stripe.");
  }

  const grant = await stripe.billing.creditGrants.create(
    {
      customer: customerId,
      name: "Softpear $500.00 Prepaid AI Credit Jar",
      category: "paid",
      amount: {
        type: "monetary",
        monetary: {
          currency: "usd",
          value: PREPAID_GRANT_CENTS,
        },
      },
      applicability_config: {
        scope: {
          price_type: "metered",
        },
      },
      metadata: {
        softpear_grant: "initial_500",
      },
    },
    sessionId ? { idempotencyKey: `softpear-credit-grant-${sessionId}` } : undefined
  );

  await stripe.customers.update(customerId, {
    metadata: {
      ...customer.metadata,
      status: "active",
    },
  });

  return { grant, created: true, pending: false };
}
