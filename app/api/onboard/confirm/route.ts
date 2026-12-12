import { NextRequest, NextResponse } from "next/server";
import {
  ensurePrepaidCreditGrant,
  getStripe,
  stripeErrorResponse,
} from "@/lib/stripe";
import { setCustomerSessionCookie } from "@/lib/customer-session";

export async function POST(req: NextRequest) {
  try {
    const stripe = getStripe();
    const body = await req.json().catch(() => ({}));
    const sessionId =
      typeof body?.sessionId === "string" ? body.sessionId.trim() : undefined;

    if (!sessionId) {
      return NextResponse.json(
        { error: "A completed Checkout session is required." },
        { status: 400 }
      );
    }

    const session = await stripe.checkout.sessions.retrieve(sessionId);
    const customerId =
      typeof session.customer === "string"
        ? session.customer
        : session.customer?.id;

    if (!customerId) {
      return NextResponse.json(
        { error: "The Checkout session has no associated customer." },
        { status: 400 }
      );
    }

    const result = await ensurePrepaidCreditGrant(stripe, customerId, sessionId);
    if (result.pending) {
      return NextResponse.json(
        { error: "Stripe has not confirmed the Checkout payment yet." },
        { status: 409 }
      );
    }

    const response = NextResponse.json({
      success: true,
      created: result.created,
    });
    setCustomerSessionCookie(response, customerId);
    return response;
  } catch (err) {
    return stripeErrorResponse(err);
  }
}
