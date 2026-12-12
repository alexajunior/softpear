import { NextRequest, NextResponse } from "next/server";
import { getStripe, stripeErrorResponse } from "@/lib/stripe";
import { getCustomerIdFromRequest } from "@/lib/customer-session";

export async function POST(req: NextRequest) {
  try {
    const stripe = getStripe();
    const body = await req.json().catch(() => ({}));
    const customerId = getCustomerIdFromRequest(req);
    const reason =
      typeof body?.reason === "string" && body.reason.trim()
        ? body.reason.trim()
        : undefined;

    if (!customerId) {
      return NextResponse.json(
        { error: "Complete buyer onboarding before issuing an SLA rebate." },
        { status: 401 }
      );
    }

    const tx = await stripe.customers.createBalanceTransaction(customerId, {
      amount: -200,
      currency: "usd",
      description: reason || "sp_Automated SLA Breach Rebate",
    });

    return NextResponse.json({
      success: true,
      transactionId: tx.id,
      amountCents: -200,
      description: tx.description,
      created: tx.created,
    });
  } catch (err) {
    return stripeErrorResponse(err);
  }
}
