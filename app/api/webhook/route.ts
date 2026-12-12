import { NextRequest, NextResponse } from "next/server";
import Stripe from "stripe";
import {
  ensurePrepaidCreditGrant,
  getStripe,
  stripeErrorResponse,
} from "@/lib/stripe";

export async function POST(req: NextRequest) {
  try {
    const stripe = getStripe();
    const rawBody = await req.text();
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
    if (!webhookSecret) {
      return NextResponse.json(
        { error: "STRIPE_WEBHOOK_SECRET is required to verify webhook events." },
        { status: 503 }
      );
    }

    const sig = req.headers.get("stripe-signature");
    if (!sig) {
      return NextResponse.json(
        { error: "Missing stripe-signature header." },
        { status: 400 }
      );
    }
    const event = stripe.webhooks.constructEvent(rawBody, sig, webhookSecret);

    if (
      event.type === "checkout.session.completed" ||
      event.type === "checkout.session.async_payment_succeeded"
    ) {
      const session = event.data.object as Stripe.Checkout.Session;
      const customerId =
        typeof session.customer === "string"
          ? session.customer
          : session.customer?.id;

      if (customerId) {
        await ensurePrepaidCreditGrant(stripe, customerId, session.id);
      }
    }

    return NextResponse.json({ received: true, type: event.type });
  } catch (err) {
    return stripeErrorResponse(err);
  }
}
