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
    let event: Stripe.Event;

    if (webhookSecret) {
      const sig = req.headers.get("stripe-signature");
      if (!sig) {
        return NextResponse.json(
          { error: "Missing stripe-signature header." },
          { status: 400 }
        );
      }
      event = stripe.webhooks.constructEvent(rawBody, sig, webhookSecret);
    } else {
      event = JSON.parse(rawBody) as Stripe.Event;
    }

    if (event.type === "checkout.session.completed") {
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
