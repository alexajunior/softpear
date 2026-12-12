import { NextRequest, NextResponse } from "next/server";
import {
  ensurePrepaidCreditGrant,
  getStripe,
  stripeErrorResponse,
} from "@/lib/stripe";

export async function POST(req: NextRequest) {
  try {
    const stripe = getStripe();
    const body = await req.json().catch(() => ({}));
    const customerId =
      typeof body?.customerId === "string" ? body.customerId.trim() : "";
    const sessionId =
      typeof body?.sessionId === "string" ? body.sessionId.trim() : undefined;

    if (!customerId) {
      return NextResponse.json(
        { error: "customerId is required." },
        { status: 400 }
      );
    }

    const result = await ensurePrepaidCreditGrant(stripe, customerId, sessionId);

    return NextResponse.json({
      success: true,
      created: result.created,
      pending: result.pending,
      grantId: result.grant?.id ?? null,
    });
  } catch (err) {
    return stripeErrorResponse(err);
  }
}
