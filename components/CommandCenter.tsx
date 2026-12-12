"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  DollarSign,
  FileText,
  Info,
  Play,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Terminal,
  X,
  XCircle,
  Zap,
} from "lucide-react";
import { DEMO_CLINICAL_CHARTS, EvaluatedChart } from "@/lib/firewall";

interface StripeLedgerResponse {
  customer: {
    id: string;
    name: string | null;
    email: string | null;
    description: string | null;
    balance: number;
    currency: string;
    metadata: Record<string, string>;
    test_clock_id: string | null;
  };
  subscriptions: Array<{
    id: string;
    status: string;
    current_period_end?: number;
  }>;
  creditGrants: Array<{
    id: string;
    name: string | null;
    category: string;
    voided_at: number | null;
    amount: {
      type: string;
      monetary?: { value: number; currency: string };
    };
  }>;
  creditBalanceSummary: {
    balances?: Array<{
      available_balance?: {
        monetary?: { value: number; currency: string };
      };
      ledger_balance?: {
        monetary?: { value: number; currency: string };
      };
    }>;
  } | null;
  upcomingInvoice: {
    total: number;
    subtotal: number;
    amount_due: number;
    starting_balance?: number;
    ending_balance?: number | null;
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
    currency: string;
    description: string | null;
    created: number;
    type: string;
  }>;
  invoices: Array<{
    id: string;
    number: string | null;
    status: string | null;
    total: number;
    amount_paid: number;
    created: number;
    hosted_invoice_url?: string | null;
  }>;
  testClock: {
    id: string;
    frozen_time: number;
    status: string;
    name: string | null;
  } | null;
}

interface BannerState {
  tone: "emerald" | "amber" | "rose" | "indigo";
  title: string;
  message: string;
}

const STORAGE_KEY = "softpear_customer_id";

function formatUsdFromCents(cents: number, showSign = false): string {
  const absDollars = (Math.abs(cents) / 100).toFixed(2);
  if (cents < 0) return `-$${absDollars}`;
  if (showSign && cents > 0) return `+$${absDollars}`;
  return `$${absDollars}`;
}

function formatUnixDate(unixSeconds: number): string {
  return new Date(unixSeconds * 1000).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function formatUnixDateTime(unixSeconds: number): string {
  return new Date(unixSeconds * 1000).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function RuleBadge({ label, ok }: { label: string; ok: boolean | null }) {
  if (ok === null) {
    return (
      <span className="inline-flex items-center gap-1 rounded-md border border-slate-800 bg-slate-900/70 px-1.5 py-0.5 text-[10px] font-medium text-slate-400">
        {label}
      </span>
    );
  }
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold tracking-tight ${
        ok
          ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-400"
          : "border-rose-500/40 bg-rose-500/15 text-rose-400"
      }`}
    >
      {ok ? (
        <CheckCircle2 className="h-2.5 w-2.5" />
      ) : (
        <XCircle className="h-2.5 w-2.5" />
      )}
      {label}
    </span>
  );
}

export default function CommandCenter() {
  const searchParams = useSearchParams();

  const [customerId, setCustomerId] = useState<string>("");
  const [customerInput, setCustomerInput] = useState<string>("");
  const [attachTestClock, setAttachTestClock] = useState<boolean>(true);
  const [spendCapInput, setSpendCapInput] = useState<string>("500.00");
  const [aiMode, setAiMode] = useState<string>("Deterministic Demo Engine");

  const [ledger, setLedger] = useState<StripeLedgerResponse | null>(null);
  const [batchResults, setBatchResults] = useState<EvaluatedChart[] | null>(
    null
  );
  const [batchSummary, setBatchSummary] = useState<{
    verifiedCount: number;
    blockedCount: number;
    haltedCount: number;
    totalBilledCents: number;
    totalSavedCents: number;
  } | null>(null);

  const [loadingOnboard, setLoadingOnboard] = useState(false);
  const [loadingLedger, setLoadingLedger] = useState(false);
  const [loadingBatch, setLoadingBatch] = useState(false);
  const [loadingRebate, setLoadingRebate] = useState(false);
  const [loadingClock, setLoadingClock] = useState(false);
  const [copiedId, setCopiedId] = useState(false);
  const [banner, setBanner] = useState<BannerState | null>(null);

  const fetchLedger = useCallback(async (targetId: string) => {
    if (!targetId.trim()) return;
    setLoadingLedger(true);
    try {
      const res = await fetch(
        `/api/ledger?customerId=${encodeURIComponent(targetId.trim())}`,
        { cache: "no-store" }
      );
      const data = await res.json();
      if (!res.ok) {
        if (data?.code === "MISSING_STRIPE_KEY") {
          setBanner({
            tone: "rose",
            title: "Stripe API Key Missing",
            message:
              data.error ||
              "Add STRIPE_SECRET_KEY=sk_test_... to .env.local and restart Next.js.",
          });
        } else {
          setBanner({
            tone: "rose",
            title: "Stripe Ledger Error",
            message: data.error || "Unable to retrieve Stripe ledger.",
          });
        }
        return;
      }
      setLedger(data as StripeLedgerResponse);
    } catch (err) {
      setBanner({
        tone: "rose",
        title: "Network Error",
        message:
          err instanceof Error ? err.message : "Failed to load Stripe ledger.",
      });
    } finally {
      setLoadingLedger(false);
    }
  }, []);

  // Initialize customerId from URL params or localStorage & handle Checkout return
  useEffect(() => {
    const checkout = searchParams.get("checkout");
    const urlCustomerId = searchParams.get("customerId");
    const sessionId = searchParams.get("session_id");
    const storedId =
      typeof window !== "undefined" ? localStorage.getItem(STORAGE_KEY) : null;

    const activeId = urlCustomerId || storedId || "";
    if (activeId) {
      setCustomerId(activeId);
      setCustomerInput(activeId);
      if (typeof window !== "undefined") {
        localStorage.setItem(STORAGE_KEY, activeId);
      }
    }

    if (checkout === "success" && urlCustomerId) {
      setBanner({
        tone: "emerald",
        title: "US Buyer Onboarded via Stripe Checkout",
        message: `Subscription activated for ${urlCustomerId}. Provisioning $500.00 Prepaid Credit Grant and syncing live Stripe ledger...`,
      });
      (async () => {
        try {
          await fetch("/api/onboard/confirm", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              customerId: urlCustomerId,
              sessionId: sessionId || undefined,
            }),
          });
        } finally {
          await fetchLedger(urlCustomerId);
        }
      })();
    } else if (checkout === "cancelled") {
      setBanner({
        tone: "amber",
        title: "Stripe Checkout Cancelled",
        message:
          "Checkout was cancelled before payment method authorization. You can retry onboarding anytime.",
      });
      if (activeId) {
        fetchLedger(activeId);
      }
    } else if (activeId) {
      fetchLedger(activeId);
    }
  }, [searchParams, fetchLedger]);

  // Auto-refresh ledger every 20s while a customer is loaded
  useEffect(() => {
    if (!customerId) return;
    const timer = setInterval(() => {
      fetchLedger(customerId);
    }, 20000);
    return () => clearInterval(timer);
  }, [customerId, fetchLedger]);

  const handleOnboard = async () => {
    setLoadingOnboard(true);
    try {
      const res = await fetch("/api/onboard", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ attachTestClock }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBanner({
          tone: "rose",
          title:
            data?.code === "MISSING_STRIPE_KEY"
              ? "Stripe API Key Missing"
              : "Onboarding Failed",
          message: data.error || "Failed to initialize Stripe Checkout.",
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
      setBanner({
        tone: "rose",
        title: "Onboarding Error",
        message:
          err instanceof Error ? err.message : "Failed to start onboarding.",
      });
    } finally {
      setLoadingOnboard(false);
    }
  };

  const handleLoadCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = customerInput.trim();
    if (!trimmed) return;
    setCustomerId(trimmed);
    if (typeof window !== "undefined") {
      localStorage.setItem(STORAGE_KEY, trimmed);
    }
    setBanner(null);
    await fetchLedger(trimmed);
  };

  const handleCopyCustomerId = async () => {
    if (!customerId) return;
    await navigator.clipboard.writeText(customerId);
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 1600);
  };

  const handleRunBatch = async () => {
    if (!customerId) {
      setBanner({
        tone: "amber",
        title: "No Customer Loaded",
        message:
          "Onboard a US Buyer via Stripe Checkout or load an existing Stripe Customer ID (cus_...) first.",
      });
      return;
    }

    setLoadingBatch(true);
    try {
      const spendCapUsd = Number(spendCapInput);
      const res = await fetch("/api/batch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerId,
          spendCapUsd: Number.isFinite(spendCapUsd) ? spendCapUsd : 500,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBanner({
          tone: "rose",
          title:
            data?.code === "MISSING_STRIPE_KEY"
              ? "Stripe API Key Missing"
              : "Batch Execution Error",
          message: data.error || "Failed to execute clinical batch.",
        });
        return;
      }

      setBatchResults(data.results);
      setBatchSummary(data.summary);
      setAiMode(data.aiMode || "Deterministic Demo Engine");

      if (data.haltedByCap) {
        setBanner({
          tone: "amber",
          title: "Pre-Flight Spend Cap Gate Triggered",
          message: `Execution halted mid-batch at $${Number(
            data.spendCapUsd
          ).toFixed(2)} hard cap. ${
            data.summary.verifiedCount
          } charts metered, ${data.summary.haltedCount} halted before billing, and ${
            data.summary.blockedCount
          } hallucinations blocked.`,
        });
      } else {
        setBanner({
          tone: "emerald",
          title: "Clinical Batch Verified & Metered",
          message: `${data.summary.verifiedCount} compliant charts billed (${formatUsdFromCents(
            data.summary.totalBilledCents
          )}). ${data.summary.blockedCount} non-compliant hallucinations blocked (${formatUsdFromCents(
            data.summary.totalSavedCents
          )} saved).`,
        });
      }

      // Refresh Stripe ledger shortly after meter event ingestion
      await fetchLedger(customerId);
    } catch (err) {
      setBanner({
        tone: "rose",
        title: "Batch Error",
        message:
          err instanceof Error ? err.message : "Failed to run clinical batch.",
      });
    } finally {
      setLoadingBatch(false);
    }
  };

  const handleSlaRebate = async () => {
    if (!customerId) {
      setBanner({
        tone: "amber",
        title: "No Customer Loaded",
        message: "Onboard or load a Stripe Customer ID before issuing a rebate.",
      });
      return;
    }

    setLoadingRebate(true);
    try {
      const res = await fetch("/api/sla/rebate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerId,
          reason: "sp_Automated SLA Breach Rebate (-$2.00)",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBanner({
          tone: "rose",
          title: "SLA Rebate Failed",
          message: data.error || "Unable to issue Stripe balance transaction.",
        });
        return;
      }

      setBanner({
        tone: "indigo",
        title: "Automated SLA Rebate Issued (-$2.00)",
        message: `Stripe Customer Balance Transaction ${data.transactionId} credited -$2.00 USD toward the next invoice.`,
      });
      await fetchLedger(customerId);
    } catch (err) {
      setBanner({
        tone: "rose",
        title: "SLA Rebate Error",
        message:
          err instanceof Error ? err.message : "Failed to issue SLA rebate.",
      });
    } finally {
      setLoadingRebate(false);
    }
  };

  const handleAdvanceClock = async () => {
    if (!customerId) {
      setBanner({
        tone: "amber",
        title: "No Customer Loaded",
        message: "Onboard a customer with Test Clock enabled first.",
      });
      return;
    }

    setLoadingClock(true);
    try {
      const res = await fetch("/api/advance-clock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ customerId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBanner({
          tone: "rose",
          title: "Test Clock Advance Failed",
          message: data.error || "Could not advance Stripe Test Clock.",
        });
        return;
      }

      setBanner({
        tone: "indigo",
        title: "Test Clock Advanced +30 Days",
        message: `Simulated billing date moved to ${formatUnixDate(
          data.newFrozenTime
        )}. Stripe is finalizing the monthly invoice.`,
      });

      // Poll once immediately and again after 3s so Stripe finishes finalizing invoice
      await fetchLedger(customerId);
      setTimeout(() => {
        fetchLedger(customerId);
      }, 3500);
    } catch (err) {
      setBanner({
        tone: "rose",
        title: "Clock Advance Error",
        message:
          err instanceof Error ? err.message : "Failed to advance test clock.",
      });
    } finally {
      setLoadingClock(false);
    }
  };

  // Derived KPI metrics from live Stripe ledger + batch run
  const creditGrantInfo = useMemo(() => {
    const activeGrants =
      ledger?.creditGrants?.filter((g) => !g.voided_at) ?? [];
    const committedCents = activeGrants.reduce(
      (sum, g) => sum + (g.amount?.monetary?.value ?? 0),
      0
    );
    const availableFromSummary =
      ledger?.creditBalanceSummary?.balances?.[0]?.available_balance?.monetary
        ?.value;

    const remainingCents =
      typeof availableFromSummary === "number"
        ? availableFromSummary
        : committedCents;

    return {
      committedCents: committedCents > 0 ? committedCents : 50000,
      hasActiveGrant: activeGrants.length > 0,
      remainingCents: activeGrants.length > 0 ? remainingCents : 0,
    };
  }, [ledger]);

  const upcomingInvoiceTotalCents = ledger?.upcomingInvoice?.total ?? 0;
  const customerCreditBalanceCents = ledger?.customer?.balance ?? 0; // Negative = customer credit

  const verifiedCount = batchSummary?.verifiedCount ?? 0;
  const blockedCount = batchSummary?.blockedCount ?? 0;
  const savedCents = batchSummary?.totalSavedCents ?? 0;

  const displayedCharts = useMemo(() => {
    if (batchResults) return batchResults;
    return DEMO_CLINICAL_CHARTS.map((c) => ({
      chart_id: c.chart_id,
      diagnosis: c.diagnosis,
      icd10_code: c.icd10_code,
      cpt_code: c.cpt_code,
      pii_redacted: c.pii_redacted,
      latency_ms: c.latency_ms,
      rules: null,
      passed: null,
      status: "READY" as const,
      block_reason: null,
      meter_event_id: null,
      billed_cents: 0,
      saved_cents: 0,
    }));
  }, [batchResults]);

  const activeSubscription = ledger?.subscriptions?.find(
    (s) => s.status === "active" || s.status === "trialing"
  );

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 selection:bg-emerald-500/30 selection:text-emerald-200">
      {/* Subtle top ambient gradient */}
      <div className="pointer-events-none fixed inset-x-0 top-0 h-72 bg-gradient-to-b from-indigo-950/25 via-slate-950/0 to-transparent" />

      <div className="relative mx-auto max-w-[1440px] px-4 py-5 sm:px-6 lg:px-8">
        {/* TOP HEADER */}
        <header className="mb-6 flex flex-col gap-4 rounded-2xl border border-slate-800/80 bg-slate-900/60 p-4 backdrop-blur-xl lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-400 shadow-inner">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-lg font-bold tracking-tight text-white">
                  Softpear Trust Command Center
                </h1>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-400">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  Zero-Trust AI Billing Firewall • Cross-Border USD
                </span>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-700/80 bg-slate-800/70 px-2 py-0.5 font-medium text-slate-200">
                  <Activity className="h-3 w-3 text-indigo-400" />
                  {ledger?.customer?.name || "Apex Health RCM"} • Dallas, TX
                </span>
                {customerId ? (
                  <button
                    type="button"
                    onClick={handleCopyCustomerId}
                    className="inline-flex items-center gap-1.5 rounded-md border border-indigo-500/30 bg-indigo-500/10 px-2 py-0.5 font-mono text-[11px] text-indigo-300 transition hover:bg-indigo-500/20"
                    title="Copy Stripe Customer ID"
                  >
                    {customerId}
                    {copiedId ? (
                      <Check className="h-3 w-3 text-emerald-400" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                  </button>
                ) : (
                  <span className="text-slate-500">
                    No active Stripe customer loaded
                  </span>
                )}
                {activeSubscription && (
                  <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-400">
                    Sub: {activeSubscription.status}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
            {/* Load Customer ID Quick-Switcher */}
            <form
              onSubmit={handleLoadCustomer}
              className="flex items-center gap-1.5"
            >
              <input
                type="text"
                value={customerInput}
                onChange={(e) => setCustomerInput(e.target.value)}
                placeholder="Load Customer ID (cus_...)"
                className="w-52 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-slate-100 placeholder:text-slate-500 focus:border-indigo-400 focus:outline-none"
              />
              <button
                type="submit"
                disabled={!customerInput.trim() || loadingLedger}
                className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-200 transition hover:bg-slate-700 disabled:opacity-50"
              >
                Load
              </button>
            </form>

            {/* Test Clock Checkbox + Primary Onboarding CTA */}
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-800 bg-slate-950/70 px-2.5 py-1.5 text-xs text-slate-300 select-none">
                <input
                  type="checkbox"
                  checked={attachTestClock}
                  onChange={(e) => setAttachTestClock(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-slate-600 bg-slate-900 accent-indigo-500"
                />
                Attach 30-Day Billing Test Clock
              </label>

              <button
                type="button"
                onClick={handleOnboard}
                disabled={loadingOnboard}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-500 px-4 py-2 text-xs font-semibold text-white shadow-lg shadow-indigo-500/20 transition hover:bg-indigo-400 disabled:opacity-50"
              >
                <CreditCard className="h-4 w-4" />
                {loadingOnboard
                  ? "Creating Checkout..."
                  : "1. Onboard US Buyer (Stripe Checkout)"}
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </header>

        {/* NOTIFICATION BANNER */}
        {banner && (
          <div
            className={`mb-6 flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
              banner.tone === "emerald"
                ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-200"
                : banner.tone === "rose"
                ? "border-rose-500/40 bg-rose-500/10 text-rose-200"
                : banner.tone === "amber"
                ? "border-amber-500/40 bg-amber-500/10 text-amber-200"
                : "border-indigo-500/40 bg-indigo-500/10 text-indigo-200"
            }`}
          >
            <div className="flex items-start gap-2.5">
              {banner.tone === "emerald" ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              ) : banner.tone === "rose" ? (
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              ) : banner.tone === "amber" ? (
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              ) : (
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-indigo-400" />
              )}
              <div>
                <p className="font-semibold">{banner.title}</p>
                <p className="mt-0.5 text-xs opacity-90">{banner.message}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setBanner(null)}
              className="rounded-md p-1 opacity-70 transition hover:bg-white/10 hover:opacity-100"
              aria-label="Dismiss notification"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* 4 LIVE KPI CARDS */}
        <section className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {/* KPI 1: Prepaid Credit Jar */}
          <div className="rounded-2xl border border-slate-800/90 bg-slate-900/70 p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-400">
                Prepaid Credit Jar (Stripe Grant)
              </span>
              <span className="rounded-lg bg-indigo-500/10 p-1.5 text-indigo-400">
                <DollarSign className="h-4 w-4" />
              </span>
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="font-mono text-2xl font-bold text-white">
                {creditGrantInfo.hasActiveGrant
                  ? formatUsdFromCents(creditGrantInfo.remainingCents)
                  : "$0.00"}
              </span>
              <span className="text-xs text-slate-400">
                / {formatUsdFromCents(creditGrantInfo.committedCents)} commit
              </span>
            </div>
            <p className="mt-1.5 text-[11px] text-indigo-400">
              {creditGrantInfo.hasActiveGrant
                ? "Active Stripe Credit Grant covering metered charts"
                : "Grant auto-provisions at $500.00 on Checkout"}
            </p>
          </div>

          {/* KPI 2: Verified & Metered Charts */}
          <div className="rounded-2xl border border-slate-800/90 bg-slate-900/70 p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-400">
                Verified &amp; Metered Charts
              </span>
              <span className="rounded-lg bg-emerald-500/10 p-1.5 text-emerald-400">
                <ShieldCheck className="h-4 w-4" />
              </span>
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="font-mono text-2xl font-bold text-emerald-400">
                {verifiedCount}
              </span>
              <span className="text-xs text-slate-400">
                charts @ $0.20/chart
              </span>
            </div>
            <p className="mt-1.5 font-mono text-[11px] text-slate-400">
              Batch metered:{" "}
              <span className="text-emerald-400">
                {formatUsdFromCents(batchSummary?.totalBilledCents ?? 0)}
              </span>
            </p>
          </div>

          {/* KPI 3: Blocked Hallucinations */}
          <div className="rounded-2xl border border-slate-800/90 bg-slate-900/70 p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-400">
                Blocked Hallucinations (Saved Spend)
              </span>
              <span className="rounded-lg bg-rose-500/10 p-1.5 text-rose-400">
                <ShieldAlert className="h-4 w-4" />
              </span>
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="font-mono text-2xl font-bold text-rose-400">
                {blockedCount}
              </span>
              <span className="rounded-md bg-rose-500/10 px-1.5 py-0.5 font-mono text-xs font-semibold text-rose-300">
                {formatUsdFromCents(savedCents)} Saved
              </span>
            </div>
            <p className="mt-1.5 text-[11px] text-slate-400">
              $0.00 billed for failed ICD-10 / HIPAA PII charts
            </p>
          </div>

          {/* KPI 4: Net Upcoming Stripe Invoice */}
          <div className="rounded-2xl border border-slate-800/90 bg-slate-900/70 p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-400">
                Net Upcoming Stripe Invoice
              </span>
              <span className="rounded-lg bg-indigo-500/10 p-1.5 text-indigo-400">
                <FileText className="h-4 w-4" />
              </span>
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="font-mono text-2xl font-bold text-white">
                {formatUsdFromCents(upcomingInvoiceTotalCents)}
              </span>
              <span className="text-xs text-slate-400">upcoming</span>
            </div>
            <p className="mt-1.5 font-mono text-[11px] text-indigo-400">
              SLA Credit Balance:{" "}
              {formatUsdFromCents(customerCreditBalanceCents)}
            </p>
          </div>
        </section>

        {/* MAIN 2-COLUMN COMMAND GRID */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* LEFT COLUMN: AI PIPELINE & DETERMINISTIC COMPLIANCE FIREWALL */}
          <section className="flex flex-col rounded-2xl border border-slate-800/90 bg-slate-900/70 lg:col-span-7">
            <div className="flex flex-col gap-4 border-b border-slate-800/80 p-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <Terminal className="h-4 w-4 text-emerald-400" />
                  <h2 className="text-sm font-semibold text-white">
                    AI Pipeline &amp; Deterministic Compliance Firewall
                  </h2>
                </div>
                <p className="mt-1 text-xs text-slate-400">
                  Every chart passes 4 hard-coded rules before Stripe Meter
                  ingestion.
                </p>
              </div>

              <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-1 text-[11px] font-medium text-indigo-300">
                <Sparkles className="h-3 w-3" />
                {aiMode}
              </span>
            </div>

            {/* Controls Bar */}
            <div className="flex flex-col gap-3 border-b border-slate-800/80 bg-slate-950/40 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-2 text-xs font-medium text-slate-300">
                  <span>Hard Spend Cap ($ USD)</span>
                  <input
                    type="number"
                    step="0.10"
                    min="0"
                    value={spendCapInput}
                    onChange={(e) => setSpendCapInput(e.target.value)}
                    className="w-24 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono text-xs font-semibold text-emerald-300 focus:border-emerald-400 focus:outline-none"
                  />
                </label>
                <span className="text-[11px] text-slate-500">
                  Tip: Set to{" "}
                  <button
                    type="button"
                    onClick={() => setSpendCapInput("0.60")}
                    className="font-mono text-amber-400 underline decoration-amber-400/40 hover:text-amber-300"
                  >
                    0.60
                  </button>{" "}
                  to test mid-batch Pre-Flight Gate halt
                </span>
              </div>

              <button
                type="button"
                onClick={handleRunBatch}
                disabled={loadingBatch}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400 disabled:opacity-50"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                {loadingBatch
                  ? "Metering Batch..."
                  : "2. Run 6-Chart Clinical Batch"}
              </button>
            </div>

            {/* Firewall Audit Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800/80 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                    <th className="px-4 py-3">Chart / Diagnosis</th>
                    <th className="px-3 py-3">Codes</th>
                    <th className="px-3 py-3">Firewall Rules</th>
                    <th className="px-3 py-3">Stripe Meter Event</th>
                    <th className="px-4 py-3 text-right">Billed</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {displayedCharts.map((row) => (
                    <tr
                      key={row.chart_id}
                      className={`transition ${
                        row.status === "BLOCKED"
                          ? "bg-rose-950/15"
                          : row.status === "HALTED_BUDGET_CAP"
                          ? "bg-amber-950/15"
                          : "hover:bg-slate-800/30"
                      }`}
                    >
                      <td className="px-4 py-3 align-top">
                        <div className="font-mono font-semibold text-white">
                          {row.chart_id}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {row.diagnosis}
                        </div>
                        {row.block_reason && (
                          <div
                            className={`mt-1 text-[10px] font-semibold ${
                              row.status === "HALTED_BUDGET_CAP"
                                ? "text-amber-400"
                                : "text-rose-400"
                            }`}
                          >
                            {row.block_reason}
                          </div>
                        )}
                      </td>

                      <td className="px-3 py-3 align-top font-mono text-[11px]">
                        <div
                          className={
                            row.rules && !row.rules.icd10
                              ? "font-semibold text-rose-400"
                              : "text-slate-200"
                          }
                        >
                          ICD: {row.icd10_code}
                        </div>
                        <div className="text-slate-400">
                          CPT: {row.cpt_code}
                        </div>
                      </td>

                      <td className="px-3 py-3 align-top">
                        <div className="flex max-w-[200px] flex-wrap gap-1">
                          <RuleBadge
                            label="ICD-10"
                            ok={row.rules ? row.rules.icd10 : null}
                          />
                          <RuleBadge
                            label="CPT"
                            ok={row.rules ? row.rules.cpt : null}
                          />
                          <RuleBadge
                            label="HIPAA PII"
                            ok={row.rules ? row.rules.hipaaPii : null}
                          />
                          <RuleBadge
                            label={`SLA <5s (${row.latency_ms}ms)`}
                            ok={row.rules ? row.rules.slaUnder5s : null}
                          />
                        </div>
                      </td>

                      <td className="px-3 py-3 align-top font-mono text-[11px]">
                        {row.meter_event_id ? (
                          <span className="inline-block max-w-[165px] truncate rounded bg-indigo-500/10 px-1.5 py-0.5 text-indigo-300">
                            {row.meter_event_id}
                          </span>
                        ) : (
                          <span className="text-slate-600">—</span>
                        )}
                      </td>

                      <td className="px-4 py-3 text-right align-top font-mono">
                        {row.status === "VERIFIED" ? (
                          <span className="inline-flex items-center rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-bold text-emerald-400">
                            $0.20
                          </span>
                        ) : row.status === "BLOCKED" ? (
                          <span className="inline-flex items-center rounded-md border border-rose-500/40 bg-rose-500/15 px-2 py-0.5 text-[11px] font-bold text-rose-400">
                            $0.00 BLOCKED
                          </span>
                        ) : row.status === "HALTED_BUDGET_CAP" ? (
                          <span className="inline-flex items-center rounded-md border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[11px] font-bold text-amber-300">
                            $0.00 HALTED
                          </span>
                        ) : (
                          <span className="text-[11px] text-slate-500">
                            READY
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* RIGHT COLUMN: LIVE STRIPE FINANCIAL STATE & SLA CONTROLS */}
          <div className="flex flex-col gap-6 lg:col-span-5">
            {/* Card 1: Unbreakable SLA Enforcement */}
            <section className="rounded-2xl border border-slate-800/90 bg-slate-900/70 p-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <Zap className="h-4 w-4 text-indigo-400" />
                    <h2 className="text-sm font-semibold text-white">
                      Unbreakable SLA Enforcement
                    </h2>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-400">
                    Issues instant negative Customer Balance Transactions on
                    Stripe.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleSlaRebate}
                  disabled={loadingRebate}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-indigo-500/40 bg-indigo-500/15 px-3.5 py-2 text-xs font-semibold text-indigo-300 transition hover:bg-indigo-500/25 disabled:opacity-50"
                >
                  {loadingRebate
                    ? "Issuing Rebate..."
                    : "3. Simulate SLA Breach Rebate (-$2.00)"}
                </button>
              </div>

              <div className="mt-4 rounded-xl border border-slate-800 bg-slate-950/70 p-3">
                <div className="mb-2 flex items-center justify-between text-[11px] font-semibold text-slate-400 uppercase">
                  <span>Stripe Balance Transactions</span>
                  <span className="font-mono text-indigo-400">
                    Net Balance: {formatUsdFromCents(customerCreditBalanceCents)}
                  </span>
                </div>

                {ledger?.balanceTransactions &&
                ledger.balanceTransactions.length > 0 ? (
                  <ul className="max-h-36 space-y-1.5 overflow-y-auto pr-1">
                    {ledger.balanceTransactions.map((tx) => (
                      <li
                        key={tx.id}
                        className="flex items-center justify-between rounded-lg border border-slate-800/80 bg-slate-900/60 px-2.5 py-1.5 text-xs"
                      >
                        <div className="min-w-0 pr-2">
                          <div className="truncate font-mono text-[11px] text-indigo-300">
                            {tx.id}
                          </div>
                          <div className="truncate text-[10px] text-slate-400">
                            {tx.description || tx.type} •{" "}
                            {formatUnixDateTime(tx.created)}
                          </div>
                        </div>
                        <span
                          className={`shrink-0 font-mono text-xs font-semibold ${
                            tx.amount < 0
                              ? "text-emerald-400"
                              : "text-slate-300"
                          }`}
                        >
                          {formatUsdFromCents(tx.amount, true)}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="py-3 text-center text-xs text-slate-500">
                    No SLA balance transactions recorded yet.
                  </p>
                )}
              </div>
            </section>

            {/* Card 2: Live Stripe Upcoming Invoice Preview */}
            <section className="rounded-2xl border border-slate-800/90 bg-slate-900/70 p-5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <FileText className="h-4 w-4 text-indigo-400" />
                    <h2 className="text-sm font-semibold text-white">
                      Live Stripe Upcoming Invoice Preview
                    </h2>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-400">
                    Real-time line items from{" "}
                    <code className="font-mono text-[11px] text-indigo-300">
                      invoices.createPreview
                    </code>
                    .
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => customerId && fetchLedger(customerId)}
                  disabled={!customerId || loadingLedger}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-slate-700 disabled:opacity-50"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${
                      loadingLedger ? "animate-spin" : ""
                    }`}
                  />
                  Refresh Stripe Ledger
                </button>
              </div>

              <div className="mt-4 overflow-hidden rounded-xl border border-slate-800 bg-slate-950/70">
                {ledger?.upcomingInvoice?.lines?.data &&
                ledger.upcomingInvoice.lines.data.length > 0 ? (
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-800 text-[10px] font-semibold text-slate-400 uppercase">
                        <th className="px-3 py-2">Line Description</th>
                        <th className="px-2 py-2 text-right">Qty</th>
                        <th className="px-3 py-2 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60">
                      {ledger.upcomingInvoice.lines.data.map((line) => (
                        <tr key={line.id}>
                          <td className="px-3 py-2 text-slate-200">
                            {line.description || "Metered usage"}
                          </td>
                          <td className="px-2 py-2 text-right font-mono text-slate-400">
                            {line.quantity ?? 0}
                          </td>
                          <td className="px-3 py-2 text-right font-mono font-semibold text-indigo-300">
                            {formatUsdFromCents(line.amount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="border-t border-slate-800 bg-slate-900/60 font-semibold">
                        <td className="px-3 py-2 text-slate-300" colSpan={2}>
                          Upcoming Net Total
                        </td>
                        <td className="px-3 py-2 text-right font-mono text-white">
                          {formatUsdFromCents(ledger.upcomingInvoice.total)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                ) : (
                  <p className="px-4 py-6 text-center text-xs text-slate-500">
                    {customerId
                      ? "Upcoming invoice preview is initializing or has no pending metered lines yet."
                      : "Load or onboard a customer to inspect Stripe Upcoming Invoice Preview."}
                  </p>
                )}
              </div>
            </section>

            {/* Card 3: 30-Day Billing Simulator & Finalized Invoice History */}
            <section className="rounded-2xl border border-slate-800/90 bg-slate-900/70 p-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <Clock className="h-4 w-4 text-emerald-400" />
                    <h2 className="text-sm font-semibold text-white">
                      30-Day Billing Simulator
                    </h2>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-400">
                    {ledger?.testClock ? (
                      <>
                        Simulated date:{" "}
                        <span className="font-mono text-emerald-400">
                          {formatUnixDate(ledger.testClock.frozen_time)}
                        </span>{" "}
                        ({ledger.testClock.status})
                      </>
                    ) : (
                      "Time-travel Stripe Test Clock +30 days to finalize invoices."
                    )}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleAdvanceClock}
                  disabled={loadingClock}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3.5 py-2 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/25 disabled:opacity-50"
                >
                  <Clock className="h-3.5 w-3.5" />
                  {loadingClock
                    ? "Advancing Clock..."
                    : "4. Advance Test Clock +30 Days"}
                </button>
              </div>

              <div className="mt-4 rounded-xl border border-slate-800 bg-slate-950/70 p-3">
                <div className="mb-2 text-[11px] font-semibold text-slate-400 uppercase">
                  Finalized Invoice History
                </div>

                {ledger?.invoices && ledger.invoices.length > 0 ? (
                  <ul className="space-y-1.5">
                    {ledger.invoices.map((inv) => {
                      const badgeStyle =
                        inv.status === "paid"
                          ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-400"
                          : inv.status === "open"
                          ? "border-amber-500/30 bg-amber-500/10 text-amber-300"
                          : "border-slate-700 bg-slate-800 text-slate-300";

                      return (
                        <li
                          key={inv.id}
                          className="flex items-center justify-between rounded-lg border border-slate-800/80 bg-slate-900/60 px-3 py-2 text-xs"
                        >
                          <div className="min-w-0 pr-2">
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-medium text-slate-200">
                                {inv.number || inv.id}
                              </span>
                              <span
                                className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase ${badgeStyle}`}
                              >
                                {inv.status || "unknown"}
                              </span>
                            </div>
                            <div className="mt-0.5 text-[10px] text-slate-400">
                              {formatUnixDateTime(inv.created)}
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-semibold text-white">
                              {formatUsdFromCents(inv.total)}
                            </span>
                            {inv.hosted_invoice_url && (
                              <a
                                href={inv.hosted_invoice_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-indigo-400 hover:text-indigo-300"
                                title="Open Stripe Hosted Invoice"
                              >
                                <ArrowUpRight className="h-3.5 w-3.5" />
                              </a>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="py-3 text-center text-xs text-slate-500">
                    No finalized invoices yet. Advance the Test Clock +30 days
                    after metering charts.
                  </p>
                )}
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
