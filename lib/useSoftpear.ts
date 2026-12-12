"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { DEMO_CLINICAL_CHARTS, EvaluatedChart } from "@/lib/firewall";

export const PRICE_PER_CHART = 0.2;
export const COMMIT = 500;
const STORAGE_KEY = "softpear_customer_id";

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
    id: string;
    name: string | null;
    balance: number;
    test_clock_id: string | null;
  };
  subscriptions: Array<{ id: string; status: string }>;
  creditGrants: Array<{
    id: string;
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
    id: string;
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

  const [customerId, setCustomerId] = useState<string | null>(null);
  const [customerInput, setCustomerInput] = useState("");
  const [customerName, setCustomerName] = useState("Apex Health RCM · Dallas, TX");
  const [attachClock, setAttachClock] = useState(true);
  const [clockId, setClockId] = useState<string | null>(null);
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

  const fetchLedger = useCallback(async (targetId: string) => {
    if (!targetId.trim()) return false;
    setRefreshing(true);
    try {
      const res = await fetch(
        `/api/ledger?customerId=${encodeURIComponent(targetId.trim())}`,
        { cache: "no-store" }
      );
      const data = await res.json();
      if (!res.ok) {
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
      const ledger = data as StripeLedgerPayload;

      if (ledger.customer?.name) {
        setCustomerName(`${ledger.customer.name} · Dallas, TX`);
      }

      setClockId(ledger.customer?.test_clock_id ?? null);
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
        typeof availableCents === "number" ? availableCents / 100 : grantDollars;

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
      toast.error("Network Error", {
        description:
          err instanceof Error ? err.message : "Failed to load Stripe ledger.",
      });
      return false;
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (initializedRef.current) return;
    initializedRef.current = true;

    const checkout = searchParams.get("checkout");
    const urlCustomerId = searchParams.get("customerId");
    const sessionId = searchParams.get("session_id");
    const storedId =
      typeof window !== "undefined" ? localStorage.getItem(STORAGE_KEY) : null;

    const activeId = urlCustomerId || storedId || null;
    const activateCustomer = async (id: string) => {
      if (await fetchLedger(id)) {
        setCustomerId(id);
        localStorage.setItem(STORAGE_KEY, id);
      }
    };

    if (checkout === "success" && urlCustomerId) {
      toast.success("Checkout complete", {
        description: `${urlCustomerId} · provisioning $500.00 credit grant`,
      });
      (async () => {
        try {
          const response = await fetch("/api/onboard/confirm", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              customerId: urlCustomerId,
              sessionId: sessionId || undefined,
            }),
          });
          const result = await response.json();
          if (!response.ok) {
            toast.error("Credit grant provisioning failed", {
              description:
                result.error || "Unable to provision the prepaid credit grant.",
            });
          }
        } catch (err) {
          toast.error("Credit grant provisioning failed", {
            description:
              err instanceof Error
                ? err.message
                : "Unable to provision the prepaid credit grant.",
          });
        } finally {
          await activateCustomer(urlCustomerId);
        }
      })();
    } else if (checkout === "cancelled") {
      toast.warning("Stripe Checkout cancelled", {
        description: "You can retry buyer onboarding whenever you are ready.",
      });
      if (storedId && storedId !== urlCustomerId) {
        activateCustomer(storedId);
      } else {
        localStorage.removeItem(STORAGE_KEY);
      }
    } else if (activeId) {
      activateCustomer(activeId);
    }
  }, [searchParams, fetchLedger]);

  const onboard = async () => {
    if (onboarding) return;
    setOnboarding(true);
    try {
      const res = await fetch("/api/onboard", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ attachTestClock: attachClock }),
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
      if (data.customerId && typeof window !== "undefined") {
        localStorage.setItem(STORAGE_KEY, data.customerId);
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

  const loadCustomer = async () => {
    const id = customerInput.trim();
    if (!id) {
      toast.info("Enter a Stripe customer ID to load an existing buyer.");
      return;
    }
    if (!/^cus_[A-Za-z0-9]{4,}$/.test(id)) {
      toast.error("Enter a valid Stripe customer ID", {
        description: "Customer IDs start with cus_",
      });
      return;
    }
    const ok = await fetchLedger(id);
    if (ok) {
      setCustomerId(id);
      if (typeof window !== "undefined") {
        localStorage.setItem(STORAGE_KEY, id);
      }
      setCharts(seedCharts());
      setPeriodMetered(0);
      setBlockedTotal(0);
      setHasRun(false);
      setCustomerInput("");
      toast.success("Customer loaded", { description: id });
    }
  };

  const runBatch = async () => {
    if (running) return;
    if (!customerId) {
      toast.info("Onboard or load a buyer before running the clinical batch.", {
        description:
          "The batch only meters verified charts against a real Stripe customer.",
      });
      return;
    }
    const parsed = Number.parseFloat(spendCap);
    const spendCapUsd = Number.isFinite(parsed) && parsed >= 0 ? parsed : 500;

    setRunning(true);
    setHasRun(true);
    setCharts((prev) => prev.map((c) => ({ ...c, status: "validating" })));

    try {
      const res = await fetch("/api/batch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ customerId, spendCapUsd }),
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

      await fetchLedger(customerId);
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
    if (!customerId) {
      toast.info("Onboard or load a buyer before issuing an SLA rebate.", {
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
          customerId,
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
      await fetchLedger(customerId);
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
    if (!customerId) {
      toast.info("Load a Stripe customer to refresh the live ledger.");
      return;
    }
    await fetchLedger(customerId);
  };

  const advanceClock = async () => {
    if (advancing) return;
    if (!customerId) {
      toast.info("Onboard or load a buyer before advancing the billing clock.");
      return;
    }
    if (!clockId) {
      toast.info("This buyer has no Stripe Test Clock attached.", {
        description:
          "Enable the 30-day test clock when onboarding a buyer, then load that customer.",
      });
      return;
    }
    setAdvancing(true);
    try {
      const res = await fetch("/api/advance-clock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ customerId }),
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

      await fetchLedger(customerId);
      setTimeout(() => {
        fetchLedger(customerId);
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
    !!customerId,
    hasRun,
    slaTxns.length > 0,
    invoices.length > 0,
  ];

  return {
    customerId,
    customerName,
    customerInput,
    setCustomerInput,
    attachClock,
    setAttachClock,
    clockId,
    clockDate,
    clockStatus,
    onboarding,
    onboard,
    loadCustomer,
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
