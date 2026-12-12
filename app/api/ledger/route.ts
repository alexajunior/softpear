import { NextRequest, NextResponse } from "next/server";
import { getStripe, stripeErrorResponse } from "@/lib/stripe";
import { getCustomerIdFromRequest } from "@/lib/customer-session";

export async function GET(req: NextRequest) {
  try {
    const stripe = getStripe();
    const customerId = getCustomerIdFromRequest(req);

    if (!customerId) {
      return NextResponse.json(
        { error: "Complete buyer onboarding before viewing the billing ledger." },
        { status: 401 }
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
      creditGrants,
      creditBalanceSummary,
      upcomingInvoice,
      balanceTransactions,
      invoices,
      testClock,
    ] = await Promise.all([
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
        }),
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

    return NextResponse.json(
      {
        customer: {
          name: customer.name,
          email: customer.email,
          phone: customer.phone,
          balance: customer.balance,
          currency: customer.currency || "usd",
          has_test_clock: Boolean(testClockId),
        },
        creditGrants: creditGrants.data.map((grant) => ({
          voided_at: grant.voided_at,
          amount: grant.amount,
        })),
        creditBalanceSummary: {
          balances: creditBalanceSummary.balances.map((balance) => ({
            available_balance: balance.available_balance,
          })),
        },
        upcomingInvoice: upcomingInvoice
          ? {
              total: upcomingInvoice.total,
              lines: {
                data: upcomingInvoice.lines.data.map((line) => ({
                  id: line.id,
                  description: line.description,
                  quantity: line.quantity,
                  amount: line.amount,
                })),
              },
            }
          : null,
        balanceTransactions: balanceTransactions.data.map((transaction) => ({
          id: transaction.id,
          amount: transaction.amount,
          description: transaction.description,
          created: transaction.created,
          type: transaction.type,
        })),
        invoices: invoices.data.map((invoice) => ({
          id: invoice.id,
          number: invoice.number,
          status: invoice.status,
          total: invoice.total,
          created: invoice.created,
          hosted_invoice_url: invoice.hosted_invoice_url,
        })),
        testClock: testClock
          ? {
              frozen_time: testClock.frozen_time,
              status: testClock.status,
            }
          : null,
      },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (err) {
    return stripeErrorResponse(err);
  }
}
