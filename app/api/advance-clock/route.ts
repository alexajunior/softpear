import { NextRequest, NextResponse } from "next/server";
import { getStripe, stripeErrorResponse } from "@/lib/stripe";

const THIRTY_DAYS_SECONDS = 30 * 24 * 60 * 60; // 2,592,000 seconds

export async function POST(req: NextRequest) {
  try {
    const stripe = getStripe();
    const body = await req.json().catch(() => ({}));
    const customerId =
      typeof body?.customerId === "string" ? body.customerId.trim() : "";

    if (!customerId) {
      return NextResponse.json(
        { error: "customerId is required." },
        { status: 400 }
      );
    }

    const customer = await stripe.customers.retrieve(customerId);
    if ("deleted" in customer && customer.deleted) {
      return NextResponse.json(
        { error: "Customer has been deleted in Stripe." },
        { status: 404 }
      );
    }

    const testClockId =
      customer.metadata?.test_clock_id ||
      (typeof customer.test_clock === "string"
        ? customer.test_clock
        : customer.test_clock?.id);

    if (!testClockId) {
      return NextResponse.json(
        {
          error:
            "This customer does not have a Stripe Test Clock attached. Re-onboard with the 30-Day Billing Test Clock checked.",
        },
        { status: 400 }
      );
    }

    const clock = await stripe.testHelpers.testClocks.retrieve(testClockId);
    const newFrozenTime = clock.frozen_time + THIRTY_DAYS_SECONDS;

    const updatedClock = await stripe.testHelpers.testClocks.advance(
      testClockId,
      {
        frozen_time: newFrozenTime,
      }
    );

    return NextResponse.json({
      success: true,
      testClockId,
      previousFrozenTime: clock.frozen_time,
      newFrozenTime: updatedClock.frozen_time,
      status: updatedClock.status,
    });
  } catch (err) {
    return stripeErrorResponse(err);
  }
}
