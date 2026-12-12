"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { DEMO_CLINICAL_CHARTS, EvaluatedChart } from "@/lib/firewall";

export const PRICE_PER_CHART = 0.2;
export const COMMIT = 500;

export type RuleKey = "icd" | "cpt" | "pii" | "sla";
export type ChartStatus =
  | "ready"
  | "validating"
  | "metered"
  | "blocked"
  | "halted"
  | "invoiced";

export interface Chart {
  id: string;
  diagnosis: string;
  icd: string;
  cpt: string;
  slaMs: number;
  status: ChartStatus;
  rules: Partial<Record<RuleKey, boolean>>;
  eventId?: string;
  reason?: string;
}

export interface SlaTxn {
  id: string;
  amount: number;
  at: Date;
  description: string;
}

export interface Invoice {
  id: string;
  number: string;
  status: string;
  created: Date;
  total: number;
  hostedUrl?: string | null;
}

export interface UpcomingInvoiceLine {
  id: string;
  description: string;
  quantity: number;
  amount: number;
}

interface StripeLedgerPayload {
  customer: {
    name: string | null;
    email: string | null;
    phone: string | null;
    balance: number;
    has_test_clock: boolean;
  };
  creditGrants: Array<{
    voided_at: number | null;
    amount: { monetary?: { value: number } };
  }>;
  creditBalanceSummary: {
    balances?: Array<{
      available_balance?: { monetary?: { value: number } };
    }>;
  } | null;
  upcomingInvoice: {
    total: number;
    lines?: {
      data: Array<{
        id: string;
        description: string | null;
        quantity: number | null;
        amount: number;
      }>;
    };
  } | null;
  balanceTransactions: Array<{
    id: string;
    amount: number;
    description: string | null;
    created: number;
    type: string;
  }>;
  invoices: Array<{
    id: string;
    number: string | null;
    status: string | null;
    total: number;
    created: number;
    hosted_invoice_url?: string | null;
  }>;
  testClock: {
    frozen_time: number;
    status: string;
  } | null;
}

const seedCharts = (): Chart[] =>
  DEMO_CLINICAL_CHARTS.map((c) => ({
    id: c.chart_id,
    diagnosis: c.diagnosis,
    icd: c.icd10_code,
    cpt: c.cpt_code,
    slaMs: c.latency_ms,
    status: "ready",
    rules: {},
  }));

export const usd = (n: number) =>
  n.toLocaleString("en-US", { style: "currency", currency: "USD" });

export const shortDate = (d: Date) =>
  d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

export function useSoftpear() {
  const searchParams = useSearchParams();
  const initializedRef = useRef(false);

  const [hasCustomer, setHasCustomer] = useState(false);
  const [customerNameInput, setCustomerNameInput] = useState("");
  const [customerEmailInput, setCustomerEmailInput] = useState("");
  const [customerPhoneInput, setCustomerPhoneInput] = useState("");
  const [customerName, setCustomerName] = useState("Softpear demo");
  const [customerEmail, setCustomerEmail] = useState<string | null>(null);
  const [customerPhone, setCustomerPhone] = useState<string | null>(null);
  const [attachClock, setAttachClock] = useState(true);
  const [hasClock, setHasClock] = useState(false);
  const [clockDate, setClockDate] = useState<Date>(() => new Date());
  const [clockStatus, setClockStatus] = useState<string | null>(null);

  const [onboarding, setOnboarding] = useState(false);
  const [charts, setCharts] = useState<Chart[]>(seedCharts);
  const [spendCap, setSpendCap] = useState("500.00");
  const [aiMode, setAiMode] = useState("Deterministic Demo Engine");
  const [running, setRunning] = useState(false);
  const [hasRun, setHasRun] = useState(false);

  const [periodMetered, setPeriodMetered] = useState(0);
  const [blockedTotal, setBlockedTotal] = useState(0);
  const [creditGrant, setCreditGrant] = useState(0);
  const [creditRemaining, setCreditRemaining] = useState(0);
  const [slaBalance, setSlaBalance] = useState(0);
  const [slaTxns, setSlaTxns] = useState<SlaTxn[]>([]);
  const [slaBusy, setSlaBusy] = useState(false);

  const [upcomingTotal, setUpcomingTotal] = useState<number | null>(null);
  const [upcomingLines, setUpcomingLines] = useState<UpcomingInvoiceLine[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshedAt, setRefreshedAt] = useState<Date | null>(null);
  const [advancing, setAdvancing] = useState(false);
  const [missingStripeKey, setMissingStripeKey] = useState<string | null>(null);
  const batchIdRef = useRef<string | null>(null);

  const fetchLedger = useCallback(async (silent = false) => {
    setRefreshing(true);
    try {
      const res = await fetch("/api/ledger", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 401) {
          setHasCustomer(false);
          if (!silent) {
            toast.info("Complete buyer onboarding to view the Stripe ledger.");
          }
          return false;
        }
        if (data?.code === "MISSING_STRIPE_KEY") {
          setMissingStripeKey(data.error);
          toast.error("Stripe API Key Missing", { description: data.error });
        } else {
          toast.error("Stripe Ledger Error", {
            description: data.error || "Unable to retrieve Stripe ledger.",
          });
        }
        return false;
      }

      setMissingStripeKey(null);
      setHasCustomer(true);
      const ledger = data as StripeLedgerPayload;

      if (ledger.customer?.name) {
        setCustomerName(ledger.customer.name);
      }
      setCustomerEmail(ledger.customer?.email ?? null);
      setCustomerPhone(ledger.customer?.phone ?? null);

      setHasClock(Boolean(ledger.customer?.has_test_clock));
      if (ledger.testClock?.frozen_time) {
        setClockDate(new Date(ledger.testClock.frozen_time * 1000));
        setClockStatus(ledger.testClock.status);
      } else {
        setClockStatus(null);
      }

      const activeGrants =
        ledger.creditGrants?.filter((g) => !g.voided_at) ?? [];
      const grantDollars =
        activeGrants.reduce(
          (sum, g) => sum + (g.amount?.monetary?.value ?? 0),
          0
        ) / 100;
      const availableCents =
        ledger.creditBalanceSummary?.balances?.[0]?.available_balance?.monetary
          ?.value;
      const remainingDollars =
        typeof availableCents === "number" ? availableCents / 100 : 0;

      setCreditGrant(grantDollars);
      setCreditRemaining(activeGrants.length > 0 ? remainingDollars : 0);

      setSlaBalance((ledger.customer?.balance ?? 0) / 100);
      setSlaTxns(
        (ledger.balanceTransactions ?? []).map((tx) => ({
          id: tx.id,
          amount: tx.amount / 100,
          at: new Date(tx.created * 1000),
          description: tx.description || tx.type,
        }))
      );

      if (ledger.upcomingInvoice) {
        setUpcomingTotal(ledger.upcomingInvoice.total / 100);
        setUpcomingLines(
          (ledger.upcomingInvoice.lines?.data ?? []).map((line) => ({
            id: line.id,
            description: line.description || "Verified clinical charts",
            quantity: line.quantity ?? 0,
            amount: line.amount / 100,
          }))
        );
      } else {
        setUpcomingTotal(null);
        setUpcomingLines([]);
      }

      setInvoices(
        (ledger.invoices ?? []).map((inv) => ({
          id: inv.id,
          number: inv.number || inv.id,
          status: inv.status || "open",
          created: new Date(inv.created * 1000),
          total: inv.total / 100,
          hostedUrl: inv.hosted_invoice_url,
        }))
      );

      setRefreshedAt(new Date());
      return true;
    } catch (err) {
      if (!silent) {
        toast.error("Network Error", {
          description:
            err instanceof Error ? err.message : "Failed to load Stripe ledger.",
        });
      }
      return false;
    } finally {
      setRefreshing(false);
    }
  }, []);

  const restoreSession = useCallback(async () => {
    try {
      const response = await fetch("/api/session", { cache: "no-store" });
      if (!response.ok) {
        throw new Error("Unable to check the saved billing session.");
      }
      const result = (await response.json()) as { hasCustomer?: boolean };
      if (result.hasCustomer) {
        await fetchLedger(true);
      }
    } catch (err) {
      toast.error("Session restore failed", {
        description:
          err instanceof Error ? err.message : "Unable to restore the billing session.",
      });
    }
  }, [fetchLedger]);

  useEffect(() => {
    if (initializedRef.current) return;
    initializedRef.current = true;

    const checkout = searchParams.get("checkout");
    const sessionId = searchParams.get("session_id");

    if (checkout === "success" && sessionId) {
      (async () => {
        try {
          const response = await fetch("/api/onboard/confirm", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ sessionId }),
          });
          const result = await response.json();
          if (!response.ok) {
            if (response.status === 409) {
              toast.info("Payment is still processing", {
                description:
                  result.error || "Refresh this page after Stripe confirms payment.",
              });
            } else {
              toast.error("Credit grant provisioning failed", {
                description:
                  result.error ||
                  "Unable to confirm payment and provision the prepaid credit grant.",
              });
            }
            return;
          }
          toast.success("Checkout complete", {
            description:
              "Payment confirmed. Your $500.00 prepaid credit is being provisioned.",
          });
          await fetchLedger();
        } catch (err) {
          toast.error("Credit grant provisioning failed", {
            description:
              err instanceof Error
                ? err.message
                : "Unable to provision the prepaid credit grant.",
          });
        }
      })();
    } else if (checkout === "cancelled") {
      toast.warning("Stripe Checkout cancelled", {
        description: "You can retry buyer onboarding whenever you are ready.",
      });
      void Promise.resolve().then(restoreSession);
    } else if (checkout === "success") {
      toast.error("Checkout confirmation is missing", {
        description:
          "Return to Softpear and complete checkout again to confirm your payment.",
      });
    } else {
      void Promise.resolve().then(restoreSession);
    }
  }, [searchParams, fetchLedger, restoreSession]);

  const onboard = async () => {
    if (onboarding) return;
    const name = customerNameInput.trim();
    const email = customerEmailInput.trim().toLowerCase();
    const phone = customerPhoneInput.trim();
    if (!name) {
      toast.error("Enter your name or business name to continue.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      toast.error("Enter a valid email address to continue.");
      return;
    }
    setOnboarding(true);
    try {
      const res = await fetch("/api/onboard", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName: name,
          email,
          phone: phone || undefined,
          attachTestClock: attachClock,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data?.code === "MISSING_STRIPE_KEY") {
          setMissingStripeKey(data.error);
        }
        toast.error("Onboarding failed", {
          description: data.error || "Unable to create Checkout session.",
        });
        return;
      }
      if (data.url) {
        window.location.href = data.url;
      }
    } catch (err) {
      toast.error("Onboarding error", {
        description:
          err instanceof Error ? err.message : "Failed to start onboarding.",
      });
    } finally {
      setOnboarding(false);
    }
  };

  const runBatch = async () => {
    if (running) return;
    if (!hasCustomer) {
      toast.info("Complete buyer onboarding before running the clinical batch.", {
        description:
          "The batch only meters verified charts against a real Stripe customer.",
      });
      return;
    }
    const parsed = Number.parseFloat(spendCap);
    const spendCapUsd = Number.isFinite(parsed) && parsed >= 0 ? parsed : 500;
    const batchId = batchIdRef.current ?? crypto.randomUUID();
    batchIdRef.current = batchId;

    setRunning(true);
    setHasRun(true);
    setCharts((prev) => prev.map((c) => ({ ...c, status: "validating" })));

    try {
      const res = await fetch("/api/batch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ spendCapUsd, batchId }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data?.code === "MISSING_STRIPE_KEY") {
          setMissingStripeKey(data.error);
        }
        setCharts(seedCharts());
        toast.error("Batch execution failed", {
          description: data.error || "Unable to meter clinical batch.",
        });
        return;
      }

      setAiMode(data.aiMode || "Deterministic Demo Engine");
      const results = (data.results ?? []) as EvaluatedChart[];

      setCharts(
        results.map((r) => ({
          id: r.chart_id,
          diagnosis: r.diagnosis,
          icd: r.icd10_code,
          cpt: r.cpt_code,
          slaMs: r.latency_ms,
          status:
            r.status === "VERIFIED"
              ? "metered"
              : r.status === "HALTED_BUDGET_CAP"
              ? "halted"
              : "blocked",
          rules: {
            icd: r.rules.icd10,
            cpt: r.rules.cpt,
            pii: r.rules.hipaaPii,
            sla: r.rules.slaUnder5s,
          },
          eventId: r.meter_event_id ?? undefined,
          reason: r.block_reason ?? undefined,
        }))
      );

      setPeriodMetered(data.summary?.verifiedCount ?? 0);
      setBlockedTotal(data.summary?.blockedCount ?? 0);
      batchIdRef.current = null;

      if (data.haltedByCap) {
        toast.warning("Pre-Flight Gate halted the batch mid-execution", {
          description: `Hard spend cap of ${usd(spendCapUsd)} reached (${
            data.summary?.verifiedCount ?? 0
          } metered · ${data.summary?.haltedCount ?? 0} halted).`,
        });
      } else {
        toast.success("Batch complete", {
          description: `${data.summary?.verifiedCount ?? 0} metered · ${
            data.summary?.blockedCount ?? 0
          } blocked · ${usd(
            (data.summary?.totalSavedCents ?? 0) / 100
          )} saved`,
        });
      }

      await fetchLedger();
    } catch (err) {
      setCharts(seedCharts());
      toast.error("Batch error", {
        description:
          err instanceof Error ? err.message : "Failed to run clinical batch.",
      });
    } finally {
      setRunning(false);
    }
  };

  const simulateSla = async () => {
    if (slaBusy) return;
    if (!hasCustomer) {
      toast.info("Complete buyer onboarding before issuing an SLA rebate.", {
        description:
          "The $2.00 rebate is recorded as a Stripe customer balance transaction.",
      });
      return;
    }
    setSlaBusy(true);
    try {
      const res = await fetch("/api/sla/rebate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reason: "sp_Automated SLA Breach Rebate",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error("Rebate failed", {
          description: data.error || "Unable to issue SLA rebate.",
        });
        return;
      }
      toast.success("Rebate issued", {
        description: `${data.transactionId} · −$2.00 customer balance transaction`,
      });
      await fetchLedger();
    } catch (err) {
      toast.error("Rebate error", {
        description:
          err instanceof Error ? err.message : "Failed to issue SLA rebate.",
      });
    } finally {
      setSlaBusy(false);
    }
  };

  const refreshLedger = async () => {
    if (refreshing) return;
    if (!hasCustomer) {
      toast.info("Complete buyer onboarding before refreshing the ledger.");
      return;
    }
    await fetchLedger();
  };

  const advanceClock = async () => {
    if (advancing) return;
    if (!hasCustomer) {
      toast.info("Complete buyer onboarding before advancing the billing clock.");
      return;
    }
    if (!hasClock) {
      toast.info("This buyer has no Stripe Test Clock attached.", {
        description:
          "Enable the 30-day test clock when onboarding a buyer.",
      });
      return;
    }
    setAdvancing(true);
    try {
      const res = await fetch("/api/advance-clock", {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error("Clock advance failed", {
          description: data.error || "Unable to advance Stripe Test Clock.",
        });
        return;
      }

      const nextDate = new Date(data.newFrozenTime * 1000);
      setClockDate(nextDate);
      setCharts((prev) =>
        prev.map((x) =>
          x.status === "metered" ? { ...x, status: "invoiced" } : x
        )
      );

      toast.success("Test clock advanced +30 days", {
        description: `Simulated date moved to ${shortDate(
          nextDate
        )}. Finalizing Stripe invoice...`,
      });

      await fetchLedger();
      setTimeout(() => {
        fetchLedger();
      }, 3500);
    } catch (err) {
      toast.error("Clock error", {
        description:
          err instanceof Error ? err.message : "Failed to advance test clock.",
      });
    } finally {
      setAdvancing(false);
    }
  };

  const usage = periodMetered * PRICE_PER_CHART;
  const savedTotal = blockedTotal * PRICE_PER_CHART;
  const creditApplied = Math.min(usage, Math.max(0, creditRemaining));
  const afterCredit = Math.max(0, usage - creditApplied);
  const slaApplied = Math.min(afterCredit, Math.max(0, -slaBalance));
  const computedNet = Math.max(0, afterCredit - slaApplied);
  const net = upcomingTotal !== null ? upcomingTotal : computedNet;

  const steps: [boolean, boolean, boolean, boolean] = [
    hasCustomer,
    hasRun,
    slaTxns.length > 0,
    invoices.length > 0,
  ];

  return {
    hasCustomer,
    customerName,
    customerEmail,
    customerPhone,
    customerNameInput,
    setCustomerNameInput,
    customerEmailInput,
    setCustomerEmailInput,
    customerPhoneInput,
    setCustomerPhoneInput,
    attachClock,
    setAttachClock,
    hasClock,
    clockDate,
    clockStatus,
    onboarding,
    onboard,
    charts,
    spendCap,
    setSpendCap,
    aiMode,
    running,
    runBatch,
    periodMetered,
    blockedTotal,
    savedTotal,
    creditGrant,
    creditRemaining,
    usage,
    creditApplied,
    slaApplied,
    net,
    upcomingLines,
    slaBalance,
    slaTxns,
    slaBusy,
    simulateSla,
    refreshing,
    refreshedAt,
    refreshLedger,
    invoices,
    advancing,
    advanceClock,
    steps,
    missingStripeKey,
  };
}

export type Softpear = ReturnType<typeof useSoftpear>;
