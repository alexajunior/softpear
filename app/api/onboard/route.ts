import { NextRequest, NextResponse } from "next/server";
import {
  ensureMeterAndPrice,
  getStripe,
  PREPAID_GRANT_CENTS,
  stripeErrorResponse,
} from "@/lib/stripe";

export async function POST(req: NextRequest) {
  try {
    const stripe = getStripe();
    const body = await req.json().catch(() => ({}));
    const attachTestClock = body?.attachTestClock !== false;
    const customerName =
      typeof body?.customerName === "string" && body.customerName.trim()
        ? body.customerName.trim()
        : "";
    const email =
      typeof body?.email === "string" && body.email.trim()
        ? body.email.trim().toLowerCase()
        : "";
    const phone =
      typeof body?.phone === "string" && body.phone.trim()
        ? body.phone.trim()
        : undefined;

    if (!customerName || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        { error: "Enter a buyer or business name and a valid email address." },
        { status: 400 }
      );
    }

    if (phone && !/^\+?[0-9\s().-]{7,20}$/.test(phone)) {
      return NextResponse.json(
        { error: "Enter a valid contact phone number." },
        { status: 400 }
      );
    }

    const { priceId } = await ensureMeterAndPrice(stripe);

    let testClockId: string | null = null;
    if (attachTestClock) {
      const clock = await stripe.testHelpers.testClocks.create({
        frozen_time: Math.floor(Date.now() / 1000),
        name: "Softpear 30-Day Billing Clock",
      });
      testClockId = clock.id;
    }

    const customer = await stripe.customers.create({
      name: customerName,
      description: "Softpear AI usage billing buyer",
      email,
      ...(phone ? { phone } : {}),
      ...(testClockId ? { test_clock: testClockId } : {}),
      metadata: {
        status: "pending_checkout",
        test_clock_id: testClockId ?? "",
        org: customerName,
        city: "Dallas, TX",
      },
    });

    const configuredAppUrl = process.env.NEXT_PUBLIC_APP_URL?.trim();
    const vercelUrl = process.env.VERCEL_URL
      ? `https://${process.env.VERCEL_URL}`
      : undefined;
    const checkoutOrigin =
      configuredAppUrl ||
      vercelUrl ||
      (process.env.NODE_ENV === "development" ? req.nextUrl.origin : undefined);

    if (!checkoutOrigin) {
      return NextResponse.json(
        { error: "Set NEXT_PUBLIC_APP_URL before creating Checkout sessions." },
        { status: 503 }
      );
    }

    const parsedOrigin = new URL(checkoutOrigin);
    if (
      parsedOrigin.protocol !== "https:" &&
      process.env.NODE_ENV !== "development"
    ) {
      return NextResponse.json(
        { error: "Checkout redirects must use HTTPS in production." },
        { status: 503 }
      );
    }
    const origin = parsedOrigin.origin;

    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      customer: customer.id,
      line_items: [
        { price: priceId },
        {
          price_data: {
            currency: "usd",
            unit_amount: PREPAID_GRANT_CENTS,
            product_data: {
              name: "Softpear $500 Prepaid AI Credit Commit",
              description:
                "Prepaid usage credit for verified clinical AI charts.",
            },
          },
        },
      ],
      success_url: `${origin}/?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/?checkout=cancelled`,
      metadata: {
        customer_id: customer.id,
        test_clock_id: testClockId ?? "",
      },
    });

    return NextResponse.json({
      url: session.url,
    });
  } catch (err) {
    return stripeErrorResponse(err);
  }
}
