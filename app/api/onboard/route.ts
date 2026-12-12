import { NextRequest, NextResponse } from "next/server";
import {
  ensureMeterAndPrice,
  getStripe,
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
        : "Apex Health RCM";
    const email =
      typeof body?.email === "string" && body.email.trim()
        ? body.email.trim()
        : undefined;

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
      description: "Apex Health RCM • Dallas, TX",
      ...(email ? { email } : {}),
      ...(testClockId ? { test_clock: testClockId } : {}),
      metadata: {
        status: "pending_checkout",
        test_clock_id: testClockId ?? "",
        org: customerName,
        city: "Dallas, TX",
      },
    });

    const origin =
      req.headers.get("origin") ||
      process.env.NEXT_PUBLIC_APP_URL ||
      "http://localhost:3000";

    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      customer: customer.id,
      line_items: [{ price: priceId }],
      success_url: `${origin}/?checkout=success&customerId=${encodeURIComponent(
        customer.id
      )}&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/?checkout=cancelled&customerId=${encodeURIComponent(
        customer.id
      )}`,
      metadata: {
        customer_id: customer.id,
        test_clock_id: testClockId ?? "",
      },
    });

    return NextResponse.json({
      url: session.url,
      sessionId: session.id,
      customerId: customer.id,
      testClockId,
    });
  } catch (err) {
    return stripeErrorResponse(err);
  }
}
