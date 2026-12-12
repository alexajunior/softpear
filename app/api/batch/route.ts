import { NextRequest, NextResponse } from "next/server";
import {
  DEMO_CLINICAL_CHARTS,
  evaluateComplianceFirewall,
  EvaluatedChart,
  UNIT_PRICE_CENTS,
} from "@/lib/firewall";
import {
  ensureMeterAndPrice,
  getStripe,
  stripeErrorResponse,
} from "@/lib/stripe";
import { getCustomerIdFromRequest } from "@/lib/customer-session";

export async function POST(req: NextRequest) {
  try {
    const stripe = getStripe();
    const body = await req.json().catch(() => ({}));
    const customerId = getCustomerIdFromRequest(req);
    const batchId =
      typeof body?.batchId === "string" ? body.batchId.trim() : "";

    if (!customerId) {
      return NextResponse.json(
        { error: "Complete buyer onboarding before running a batch." },
        { status: 401 }
      );
    }

    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(batchId)) {
      return NextResponse.json(
        {
          error: "A valid batchId is required to meter verified charts.",
        },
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

    const [subscriptions, creditGrants, creditBalanceSummary] =
      await Promise.all([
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
          }),
      ]);

    const activeSubscription = subscriptions.data.find((subscription) =>
      ["active", "trialing"].includes(subscription.status)
    );
    if (!activeSubscription) {
      return NextResponse.json(
        {
          error:
            "No active subscription found. Complete Stripe Checkout before running a batch.",
          code: "INACTIVE_SUBSCRIPTION",
        },
        { status: 409 }
      );
    }

    const activeGrant = creditGrants.data.find(
      (grant) =>
        !grant.voided_at && grant.metadata?.softpear_grant === "initial_500"
    );
    if (!activeGrant) {
      return NextResponse.json(
        {
          error:
            "No prepaid $500 credit grant found. Provision the buyer credit grant before running a batch.",
          code: "MISSING_CREDIT_GRANT",
        },
        { status: 409 }
      );
    }

    const availableCreditCents =
      creditBalanceSummary?.balances?.[0]?.available_balance?.monetary
        ?.value;
    if (
      typeof availableCreditCents !== "number" ||
      !Number.isFinite(availableCreditCents) ||
      availableCreditCents < 0
    ) {
      return NextResponse.json(
        {
          error:
            "The remaining prepaid credit balance could not be verified. No charts were metered; refresh the ledger and retry.",
          code: "CREDIT_BALANCE_UNAVAILABLE",
        },
        { status: 503 }
      );
    }
    if (
      availableCreditCents < UNIT_PRICE_CENTS
    ) {
      return NextResponse.json(
        {
          error:
            "Pre-Flight Gate halted the batch because the remaining prepaid credit balance is below $0.20.",
          code: "INSUFFICIENT_CREDIT",
          availableCreditCents,
        },
        { status: 409 }
      );
    }

    const rawCap = Number(body?.spendCapUsd ?? 500);
    const spendCapUsd = Number.isFinite(rawCap) && rawCap >= 0 ? rawCap : 500;
    const spendCapCents = Math.round(spendCapUsd * 100);

    const aiMode = "Deterministic Demo Engine";

    const { meterEventName } = await ensureMeterAndPrice(stripe);

    let cumulativeBilledCents = 0;
    let haltedByCap = false;
    const results: EvaluatedChart[] = [];
    const creditLimitCents = availableCreditCents;

    for (const chart of DEMO_CLINICAL_CHARTS) {
      const { rules, passed, blockReason } = evaluateComplianceFirewall(chart);

      if (!passed) {
        results.push({
          chart_id: chart.chart_id,
          diagnosis: chart.diagnosis,
          icd10_code: chart.icd10_code,
          cpt_code: chart.cpt_code,
          pii_redacted: chart.pii_redacted,
          latency_ms: chart.latency_ms,
          rules,
          passed: false,
          status: "BLOCKED",
          block_reason: blockReason,
          meter_event_id: null,
          billed_cents: 0,
          saved_cents: UNIT_PRICE_CENTS,
        });
        continue;
      }

      // Pre-Flight Spend Cap Gate check before calling Stripe Meter Events
      if (
        cumulativeBilledCents + UNIT_PRICE_CENTS > spendCapCents ||
        cumulativeBilledCents + UNIT_PRICE_CENTS > creditLimitCents
      ) {
        haltedByCap = true;
        const reason =
          cumulativeBilledCents + UNIT_PRICE_CENTS > creditLimitCents
            ? "Pre-Flight Gate: Remaining prepaid credit balance insufficient"
            : `Pre-Flight Gate: $${spendCapUsd.toFixed(
                2
              )} Spend Cap Reached`;
        results.push({
          chart_id: chart.chart_id,
          diagnosis: chart.diagnosis,
          icd10_code: chart.icd10_code,
          cpt_code: chart.cpt_code,
          pii_redacted: chart.pii_redacted,
          latency_ms: chart.latency_ms,
          rules,
          passed: true,
          status: "HALTED_BUDGET_CAP",
          block_reason: reason,
          meter_event_id: null,
          billed_cents: 0,
          saved_cents: UNIT_PRICE_CENTS,
        });
        continue;
      }

      const identifier = `sp_${batchId}_${chart.chart_id}`;
      const meterEvent = await stripe.billing.meterEvents.create({
        event_name: meterEventName,
        payload: {
          stripe_customer_id: customerId,
          value: "1",
        },
        identifier,
      });

      cumulativeBilledCents += UNIT_PRICE_CENTS;

      results.push({
        chart_id: chart.chart_id,
        diagnosis: chart.diagnosis,
        icd10_code: chart.icd10_code,
        cpt_code: chart.cpt_code,
        pii_redacted: chart.pii_redacted,
        latency_ms: chart.latency_ms,
        rules,
        passed: true,
        status: "VERIFIED",
        block_reason: null,
        meter_event_id: meterEvent.identifier,
        billed_cents: UNIT_PRICE_CENTS,
        saved_cents: 0,
      });
    }

    const verifiedCount = results.filter((r) => r.status === "VERIFIED").length;
    const blockedCount = results.filter((r) => r.status === "BLOCKED").length;
    const haltedCount = results.filter(
      (r) => r.status === "HALTED_BUDGET_CAP"
    ).length;

    return NextResponse.json({
      success: true,
      aiMode,
      spendCapUsd,
      haltedByCap,
      summary: {
        totalCharts: results.length,
        verifiedCount,
        blockedCount,
        haltedCount,
        totalBilledCents: cumulativeBilledCents,
        totalSavedCents: blockedCount * UNIT_PRICE_CENTS,
      },
      results,
    });
  } catch (err) {
    return stripeErrorResponse(err);
  }
}
