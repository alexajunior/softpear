import { NextRequest, NextResponse } from "next/server";
import { getCustomerIdFromRequest } from "@/lib/customer-session";

export async function GET(req: NextRequest) {
  return NextResponse.json(
    { hasCustomer: Boolean(getCustomerIdFromRequest(req)) },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}
