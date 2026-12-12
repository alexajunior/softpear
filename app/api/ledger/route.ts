import { NextRequest, NextResponse } from "next/server";
import { getStripe, stripeErrorResponse } from "@/lib/stripe";

export async function GET(req: NextRequest) {
  try {
    const stripe = getStripe();
    const customerId = req.nextUrl.searchParams.get("customerId")?.trim();

    if (!customerId) {
      return NextResponse.json(
        { error: "Query parameter customerId is required." },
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
        : customer.test_clock?.id) ||
      null;

    const [
      subscriptions,
      creditGrants,
      creditBalanceSummary,
      upcomingInvoice,
      balanceTransactions,
      invoices,
      testClock,
    ] = await Promise.all([
      stripe.subscriptions.list({
        customer: customerId,
        status: "all",
        limit: 10,
      }),
      stripe.billing.creditGrants.list({
        customer: customerId,
        limit: 20,
      }),
      stripe.billing.creditBalanceSummaries
        .retrieve({
          customer: customerId,
          filter: {
            type: "applicability_scope",
            applicability_scope: {
              price_type: "metered",
            },
          },
        })
        .catch(() => null),
      stripe.invoices
        .createPreview({
          customer: customerId,
        })
        .catch(() => null),
      stripe.customers.listBalanceTransactions(customerId, {
        limit: 15,
      }),
      stripe.invoices.list({
        customer: customerId,
        limit: 5,
      }),
      testClockId
        ? stripe.testHelpers.testClocks
            .retrieve(testClockId)
            .catch(() => null)
        : Promise.resolve(null),
    ]);

    return NextResponse.json({
      customer: {
        id: customer.id,
        name: customer.name,
        email: customer.email,
        description: customer.description,
        balance: customer.balance,
        currency: customer.currency || "usd",
        metadata: customer.metadata,
        test_clock_id: testClockId,
      },
      subscriptions: subscriptions.data,
      creditGrants: creditGrants.data,
      creditBalanceSummary,
      upcomingInvoice,
      balanceTransactions: balanceTransactions.data,
      invoices: invoices.data,
      testClock,
    });
  } catch (err) {
    return stripeErrorResponse(err);
  }
}
