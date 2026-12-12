"use client";

import {
  Activity,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Clock3,
  CreditCard,
  DollarSign,
  FileText,
  Loader2,
  Play,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Terminal,
  Zap,
  X,
} from "lucide-react";
import { Toaster } from "sonner";
import { COMMIT, PRICE_PER_CHART, shortDate, useSoftpear } from "@/lib/useSoftpear";

const ruleState = (chart: ReturnType<typeof useSoftpear>["charts"][number], key: "icd" | "cpt" | "pii" | "sla") => {
  if (chart.status === "validating") return "checking";
  const value = chart.rules[key];
  if (value === undefined) return "pending";
  return value ? "pass" : "fail";
};

function RuleBadge({ label, state }: { label: string; state: string }) {
  return (
    <span
      data-state={state}
      className="inline-flex items-center gap-1 rounded-full bg-white/55 px-2 py-1 text-[11px] font-medium text-slate-500 data-[state=checking]:animate-pulse data-[state=checking]:bg-blue-100 data-[state=checking]:text-blue-700 data-[state=pass]:bg-emerald-100/80 data-[state=pass]:text-emerald-700 data-[state=fail]:bg-red-100/80 data-[state=fail]:text-red-700"
    >
      {state === "pass" && <Check className="size-3" strokeWidth={3} />}
      {state === "fail" && <X className="size-3" strokeWidth={3} />}
      {label}
    </span>
  );
}

export default function CommandCenter() {
  const sp = useSoftpear();
  const creditPct = sp.creditGrant ? (sp.creditRemaining / COMMIT) * 100 : 0;
  const scrollTo = (id: string) =>
    document.getElementById(id)?.scrollIntoView({
      behavior: "smooth",
      block: "center",
    });
  const stepActions = [
    () => {
      scrollTo("buyer-onboarding");
      sp.onboard();
    },
    () => {
      scrollTo(sp.hasCustomer ? "clinical-batch" : "buyer-onboarding");
      sp.runBatch();
    },
    () => {
      scrollTo(sp.hasCustomer ? "sla-enforcement" : "buyer-onboarding");
      sp.simulateSla();
    },
    () => {
      scrollTo(sp.hasCustomer ? "billing-simulator" : "buyer-onboarding");
      sp.advanceClock();
    },
  ];

  return (
    <main className="relative min-h-screen overflow-x-hidden bg-background text-foreground">
      <div className="pointer-events-none fixed inset-0" aria-hidden="true">
        <div className="absolute -top-52 -left-40 size-[720px] rounded-full bg-primary/25 blur-[150px]" />
        <div className="absolute top-10 right-[-12%] size-[680px] rounded-full bg-[color-mix(in_srgb,var(--primary)_38%,var(--destructive))] opacity-20 blur-[150px]" />
        <div className="absolute bottom-[-20%] left-[20%] size-[760px] rounded-full bg-success/20 blur-[160px]" />
        <div className="absolute bottom-[8%] right-[4%] size-[520px] rounded-full bg-[color-mix(in_srgb,var(--primary)_55%,var(--success))] opacity-25 blur-[140px]" />
      </div>

      <header className="sticky top-0 z-40 border-b border-white/70 bg-white/55 backdrop-blur-2xl backdrop-saturate-150">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between px-5 md:px-10">
          <div className="flex items-center gap-3">
            <div className="flex size-9 items-center justify-center rounded-lg bg-foreground text-white shadow-sm">
              <ShieldCheck className="size-[19px]" strokeWidth={2.25} />
            </div>
            <span className="text-[17px] font-semibold tracking-tight">Softpear</span>
            <span className="hidden text-sm text-slate-500 md:inline">Trust Command Center</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="hidden items-center gap-2 rounded-full bg-emerald-100/80 px-3 py-1.5 text-xs font-medium text-emerald-700 lg:inline-flex">
              <span className="size-1.5 rounded-full bg-emerald-600" />
              Zero-Trust AI Billing Firewall
            </span>
            <span className="inline-flex items-center gap-2 rounded-full border border-white/80 bg-white/55 px-3 py-1.5 text-xs font-medium text-slate-700">
              <Activity className="size-3.5 text-slate-500" />
              <span className="hidden sm:inline">{sp.customerName}</span>
              <span className="sm:hidden">Softpear</span>
            </span>
          </div>
        </div>
      </header>

      <div className="relative mx-auto max-w-[1440px] px-5 pb-16 md:px-10">
        <section className="grid grid-cols-1 gap-8 pb-12 pt-16 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-7">
            <p className="text-sm font-medium text-primary">Trust Command Center</p>
            <h1 className="mt-4 max-w-4xl text-5xl leading-[1.04] font-bold tracking-[-0.04em] md:text-[76px]">
              Bill only for charts
              <br />
              <span className="text-slate-500">that pass the firewall.</span>
            </h1>
            <p className="mt-6 max-w-2xl text-[17px] leading-7 text-slate-600">
              In simple terms: Softpear checks AI outputs before billing. Valid work is metered; incorrect, sensitive, or
              late results are blocked. Buyers can set a spend limit and track every charge through Stripe.
            </p>
            <ol className="mt-8 flex flex-wrap gap-2">
              {["Onboard buyer", "Run clinical batch", "SLA rebate", "Advance 30 days"].map((label, index) => (
                <li
                  key={label}
                  className="flex"
                >
                  <button
                    type="button"
                    onClick={stepActions[index]}
                    data-done={sp.steps[index]}
                    className="group inline-flex cursor-pointer items-center gap-2 rounded-full border border-white/80 bg-white/55 py-1.5 pl-1.5 pr-4 text-sm font-medium text-slate-500 shadow-sm backdrop-blur-xl transition hover:-translate-y-0.5 hover:bg-white/80 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary data-[done=true]:text-slate-950"
                  >
                    <span className="flex size-6 items-center justify-center rounded-full bg-slate-200/70 text-xs font-semibold group-data-[done=true]:bg-emerald-600 group-data-[done=true]:text-white">
                      {sp.steps[index] ? <Check className="size-3.5" strokeWidth={3} /> : index + 1}
                    </span>
                    {label}
                  </button>
                </li>
              ))}
            </ol>
          </div>

          <div className="lg:col-span-5">
            <div id="buyer-onboarding" className="scroll-mt-24 rounded-[24px] border border-white/80 bg-card p-6 shadow-[inset_0_1px_0_white,0_40px_80px_-30px_rgba(51,65,85,0.35)] backdrop-blur-2xl">
              <div className="flex items-start justify-between">
                <div>
                  <h2 className="text-sm font-medium text-slate-500">Billing profile</h2>
                  <p className={`mt-1 text-[22px] font-semibold tracking-tight ${sp.hasCustomer ? "text-slate-950" : "text-slate-400"}`}>
                    {sp.hasCustomer ? sp.customerName : "Add your details"}
                  </p>
                  {sp.hasCustomer && <p className="mt-1 text-sm text-slate-500">{sp.customerEmail}{sp.customerPhone ? ` · ${sp.customerPhone}` : ""}</p>}
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-200/70 px-3 py-1.5 text-xs font-medium text-slate-500">
                  <span className={`size-1.5 rounded-full ${sp.hasCustomer ? "bg-emerald-500" : "bg-slate-400"}`} />
                  {sp.hasCustomer ? "Onboarded" : "Ready"}
                </span>
              </div>

              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                <label className="block text-sm font-medium sm:col-span-2" htmlFor="buyer-name">
                  Name or business name
                  <input
                    id="buyer-name"
                    autoComplete="name"
                    value={sp.customerNameInput}
                    onChange={(e) => sp.setCustomerNameInput(e.target.value)}
                    placeholder="Your name or company"
                    required
                    className="mt-2 min-h-[42px] w-full rounded-xl border border-white/80 bg-white/55 px-4 text-[15px] font-normal outline-none focus:ring-2 focus:ring-primary"
                  />
                </label>
                <label className="block text-sm font-medium" htmlFor="buyer-email">
                  Email address
                  <input
                    id="buyer-email"
                    type="email"
                    autoComplete="email"
                    value={sp.customerEmailInput}
                    onChange={(e) => sp.setCustomerEmailInput(e.target.value)}
                    placeholder="you@company.com"
                    required
                    className="mt-2 min-h-[42px] w-full rounded-xl border border-white/80 bg-white/55 px-4 text-[15px] font-normal outline-none focus:ring-2 focus:ring-primary"
                  />
                </label>
                <label className="block text-sm font-medium" htmlFor="buyer-phone">
                  Contact phone <span className="font-normal text-slate-500">(optional)</span>
                  <input
                    id="buyer-phone"
                    type="tel"
                    autoComplete="tel"
                    value={sp.customerPhoneInput}
                    onChange={(e) => sp.setCustomerPhoneInput(e.target.value)}
                    placeholder="+1 555 123 4567"
                    className="mt-2 min-h-[42px] w-full rounded-xl border border-white/80 bg-white/55 px-4 text-[15px] font-normal outline-none focus:ring-2 focus:ring-primary"
                  />
                </label>
              </div>

              <label className="mt-3 flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-slate-900/10 bg-white/35 px-4 py-3">
                <span>
                  <span className="block text-sm font-medium">Attach 30-day billing test clock</span>
                  <span className="text-xs text-slate-500">{sp.hasClock ? `Test clock · ${shortDate(sp.clockDate)}` : "Applied when the buyer is onboarded"}</span>
                </span>
                <input type="checkbox" checked={sp.attachClock} onChange={(e) => sp.setAttachClock(e.target.checked)} className="peer sr-only" />
                <span className={`relative h-[26px] w-[44px] shrink-0 rounded-full transition-colors ${sp.attachClock ? "bg-emerald-600" : "bg-slate-300"}`}>
                  <span className={`absolute top-[3px] left-[3px] size-5 rounded-full bg-white shadow-sm transition-transform ${sp.attachClock ? "translate-x-[18px]" : "translate-x-0"}`} />
                </span>
              </label>

              <button type="button" onClick={sp.onboard} disabled={sp.onboarding} className="mt-5 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-primary px-5 text-[15px] font-medium text-white shadow-sm transition hover:-translate-y-px disabled:opacity-60">
                {sp.onboarding ? <Loader2 className="size-4 animate-spin" /> : <CreditCard className="size-4" />}
                {sp.onboarding ? "Opening secure checkout…" : "Continue to Stripe Checkout"}
                {!sp.onboarding && <ArrowUpRight className="size-4" />}
              </button>
              <p className="mt-2 text-center text-xs text-slate-500">$500.00 prepaid credit charged securely at checkout and added to your balance after payment.</p>
              <p className="mt-2 text-center text-xs text-slate-500">Sandbox demo with sample charts only. Do not enter real patient information.</p>
            </div>
          </div>
        </section>

        <section className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-4">
          {[
            { title: "Prepaid credit jar", value: `$${sp.creditRemaining.toFixed(2)}`, note: `of $${sp.creditGrant.toFixed(2)} Stripe credit grant`, icon: DollarSign, tone: "text-slate-950", extra: "progress" },
            { title: "Verified & metered charts", value: String(sp.periodMetered), note: `charts at $${PRICE_PER_CHART.toFixed(2)} each this period`, icon: ShieldCheck, tone: "text-emerald-700", extra: "" },
            { title: "Blocked hallucinations", value: String(sp.blockedTotal), note: "$0.00 billed for failed ICD-10 / HIPAA PII charts", icon: ShieldAlert, tone: "text-red-600", extra: "" },
            { title: "Net upcoming invoice", value: `$${sp.net.toFixed(2)}`, note: "due at period end", icon: FileText, tone: "text-slate-950", extra: "" },
          ].map(({ title, value, note, icon: Icon, tone, extra }) => (
            <article key={title} className="flex min-h-44 flex-col rounded-[24px] border border-white/80 bg-card p-6 shadow-[inset_0_1px_0_white,0_24px_60px_-28px_rgba(51,65,85,0.4)] backdrop-blur-2xl">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-medium text-slate-500">{title}</h3>
                <span className="flex size-8 items-center justify-center rounded-full bg-white/55 text-slate-600"><Icon className="size-4" /></span>
              </div>
              <p className={`mt-4 text-[40px] leading-none font-semibold tracking-tight tabular-nums ${tone}`}>{value}</p>
              <p className="mt-3 text-sm text-slate-500">{note}</p>
              {extra === "progress" && <div className="mt-auto h-1.5 overflow-hidden rounded-full bg-slate-300/60"><div className="h-full rounded-full bg-primary transition-all" style={{ width: `${creditPct}%` }} /></div>}
            </article>
          ))}
        </section>

        <div className="mb-5 mt-12 flex items-end justify-between">
          <h2 className="text-[40px] leading-tight font-bold tracking-tight">Live pipeline</h2>
          <p className="hidden text-sm text-slate-500 md:block">Stripe sandbox · all amounts in USD</p>
        </div>

        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <section id="clinical-batch" className="scroll-mt-24 overflow-hidden rounded-[24px] border border-white/80 bg-card shadow-[inset_0_1px_0_white,0_24px_60px_-28px_rgba(51,65,85,0.4)] backdrop-blur-2xl xl:col-span-8">
            <div className="flex flex-wrap items-start justify-between gap-4 p-6">
              <div className="flex gap-4">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-slate-950 text-white"><Terminal className="size-5" /></span>
                <div><h2 className="text-[22px] font-semibold tracking-tight">AI pipeline & compliance firewall</h2><p className="mt-1 text-sm text-slate-500">Every chart passes 4 hard-coded rules before Stripe Meter ingestion.</p></div>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-100/80 px-3 py-1.5 text-xs font-medium text-blue-700"><Sparkles className="size-3.5" />{sp.aiMode}</span>
            </div>
            <div className="mx-6 flex flex-wrap items-end justify-between gap-5 rounded-xl border border-slate-900/10 bg-white/30 p-4">
              <div>
                <label htmlFor="spend-cap" className="text-sm font-medium">Hard spend cap (USD)</label>
                <div className="relative mt-2"><span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500">$</span><input id="spend-cap" type="number" step="0.01" min="0" value={sp.spendCap} onChange={(e) => sp.setSpendCap(e.target.value)} disabled={sp.running} className="min-h-[42px] w-44 rounded-xl border border-white/80 bg-white/55 pl-8 pr-4 text-[17px] outline-none" /></div>
                <p className="mt-1 text-xs text-slate-500">Tip: set to <button type="button" onClick={() => sp.setSpendCap("0.60")} className="font-semibold text-primary underline">0.60</button> to test a mid-batch halt.</p>
              </div>
              <div className="flex flex-col items-end">
                <button type="button" onClick={() => { if (!sp.hasCustomer) scrollTo("buyer-onboarding"); sp.runBatch(); }} disabled={sp.running} className="flex min-h-[44px] items-center gap-2 rounded-full bg-primary px-6 text-sm font-medium text-white transition hover:-translate-y-px hover:shadow-md disabled:cursor-wait disabled:opacity-60">
                  {sp.running ? <Loader2 className="size-4 animate-spin" /> : <Play className="size-4 fill-current" />}
                  {sp.running ? "Validating batch…" : "Run 6-Chart Clinical Batch"}
                </button>
                {!sp.hasCustomer && <p className="mt-1 text-xs text-slate-500">Complete buyer onboarding first</p>}
              </div>
            </div>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[820px] border-collapse text-left">
                <thead><tr className="border-b border-slate-900/10"><th className="px-6 py-3 text-xs font-medium text-slate-500">Chart / diagnosis</th><th className="px-4 py-3 text-xs font-medium text-slate-500">Codes</th><th className="px-4 py-3 text-xs font-medium text-slate-500">Firewall rules</th><th className="px-4 py-3 text-xs font-medium text-slate-500">Stripe meter event</th><th className="px-6 py-3 text-right text-xs font-medium text-slate-500">Billed</th></tr></thead>
                <tbody>
                  {sp.charts.map((chart) => (
                    <tr key={chart.id} data-status={chart.status} className="border-b border-slate-900/10 last:border-0 data-[status=validating]:bg-blue-100/30">
                      <td className="px-6 py-4 align-top"><p className="text-sm font-semibold">{chart.id}</p><p className="mt-1 text-xs text-slate-500">{chart.diagnosis}</p></td>
                      <td className="px-4 py-4 align-top"><p className="text-xs"><span className="text-slate-500">ICD </span>{chart.icd}</p><p className="mt-1 text-xs"><span className="text-slate-500">CPT </span>{chart.cpt}</p></td>
                      <td className="px-4 py-4 align-top"><div className="flex max-w-[300px] flex-wrap gap-1.5"><RuleBadge label="ICD-10" state={ruleState(chart, "icd")} /><RuleBadge label="CPT" state={ruleState(chart, "cpt")} /><RuleBadge label="HIPAA PII" state={ruleState(chart, "pii")} /><RuleBadge label={`SLA <5s · ${chart.slaMs}ms`} state={ruleState(chart, "sla")} /></div></td>
                      <td className="px-4 py-4 align-top"><p className={`max-w-[220px] text-xs ${chart.reason ? "font-medium text-red-600" : "text-slate-500"}`}>{chart.eventId || chart.reason || "—"}</p></td>
                      <td className="px-6 py-4 text-right align-top"><span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${chart.status === "metered" ? "bg-emerald-100/80 text-emerald-700" : chart.status === "blocked" ? "bg-red-100/80 text-red-700" : chart.status === "halted" ? "bg-amber-100 text-slate-800" : "bg-slate-200/70 text-slate-600"}`}>{chart.status === "metered" ? "$0.20" : chart.status === "blocked" ? "$0.00" : chart.status === "validating" ? "Checking" : chart.status === "halted" ? "Halted" : chart.status === "invoiced" ? "Invoiced" : "Ready"}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <div className="flex flex-col gap-6 xl:col-span-4">
            <section id="sla-enforcement" className="scroll-mt-24 rounded-[24px] border border-white/80 bg-card p-6 shadow-[inset_0_1px_0_white,0_24px_60px_-28px_rgba(51,65,85,0.4)] backdrop-blur-2xl">
              <div className="flex gap-4"><span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-slate-800"><Zap className="size-5" /></span><div><h2 className="text-[21px] font-semibold tracking-tight">Unbreakable SLA enforcement</h2><p className="mt-1 text-sm text-slate-500">Issue instant Stripe Customer Balance rebates.</p></div></div>
              <button type="button" onClick={() => { if (!sp.hasCustomer) scrollTo("buyer-onboarding"); sp.simulateSla(); }} disabled={sp.slaBusy} className="mt-5 flex min-h-[42px] w-full items-center justify-center gap-2 rounded-full border border-slate-900/10 bg-white/45 text-sm font-medium transition hover:bg-white/80 disabled:cursor-wait disabled:opacity-60">{sp.slaBusy && <Loader2 className="size-4 animate-spin" />}Simulate SLA Breach Rebate (−$2.00)</button>
              <div className="mt-4 rounded-xl border border-slate-900/10 bg-white/30 p-4"><div className="flex justify-between"><h3 className="text-xs font-medium text-slate-500">Stripe balance transactions</h3><p className="text-xs font-semibold text-blue-700">${sp.slaBalance.toFixed(2)}</p></div>{sp.slaTxns.length === 0 ? <p className="py-5 text-center text-sm text-slate-500">No SLA balance transactions yet.</p> : <ul className="mt-2 max-h-44 divide-y divide-slate-900/10 overflow-y-auto">{sp.slaTxns.map((tx) => <li key={tx.id} className="flex justify-between py-2"><div><p className="max-w-[220px] truncate text-sm font-medium">{tx.description}</p><p className="text-xs text-slate-500">{tx.id}</p></div><p className="text-sm font-semibold text-emerald-700">${tx.amount.toFixed(2)}</p></li>)}</ul>}</div>
            </section>

            <section className="rounded-[24px] border border-white/80 bg-card p-6 shadow-[inset_0_1px_0_white,0_24px_60px_-28px_rgba(51,65,85,0.4)] backdrop-blur-2xl">
              <div className="flex items-start justify-between gap-3"><div className="flex gap-4"><span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-blue-100 text-blue-700"><FileText className="size-5" /></span><div><h2 className="text-[21px] font-semibold tracking-tight">Upcoming invoice</h2><p className="mt-1 text-sm text-slate-500">Live Stripe invoice preview</p></div></div><button type="button" onClick={sp.refreshLedger} disabled={sp.refreshing} aria-label="Refresh Stripe ledger" className="flex size-10 shrink-0 items-center justify-center rounded-full border border-slate-900/10 bg-white/45 transition hover:bg-white/80 disabled:cursor-wait disabled:opacity-60"><RefreshCw className={`size-4 ${sp.refreshing ? "animate-spin" : ""}`} /></button></div>
              {sp.hasCustomer ? <div className="mt-4"><div className="flex justify-between py-2"><span className="text-sm">Verified clinical charts</span><span className="text-sm font-medium">${sp.usage.toFixed(2)}</span></div><div className="flex justify-between py-2 text-sm text-slate-500"><span>Prepaid credit grant</span><span>-${sp.creditApplied.toFixed(2)}</span></div><div className="flex justify-between border-t border-slate-900/10 pt-3"><span className="text-sm font-semibold">Amount due</span><span className="text-[28px] font-semibold tracking-tight">${sp.net.toFixed(2)}</span></div></div> : <p className="mt-4 rounded-xl border border-slate-900/10 bg-white/30 p-4 text-center text-sm text-slate-500">Complete buyer onboarding to inspect the invoice.</p>}
            </section>

            <section id="billing-simulator" className="scroll-mt-24 rounded-[24px] border border-white/80 bg-card p-6 shadow-[inset_0_1px_0_white,0_24px_60px_-28px_rgba(51,65,85,0.4)] backdrop-blur-2xl">
              <div className="flex gap-4"><span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700"><Clock3 className="size-5" /></span><div><h2 className="text-[21px] font-semibold tracking-tight">30-day billing simulator</h2><p className="mt-1 text-sm text-slate-500">Time-travel the Stripe Test Clock.</p></div></div>
              <div className="mt-4 flex items-center justify-between rounded-xl border border-slate-900/10 bg-white/30 px-4 py-3"><p className="text-xs text-slate-500">Test clock</p><p className="text-sm font-medium">{sp.hasClock ? shortDate(sp.clockDate) : sp.hasCustomer ? "Not attached" : "—"}</p></div>
              <button type="button" onClick={() => { if (!sp.hasCustomer) scrollTo("buyer-onboarding"); sp.advanceClock(); }} disabled={sp.advancing} className="mt-2 flex min-h-[42px] w-full items-center justify-center gap-2 rounded-full border border-slate-900/10 bg-white/45 text-sm font-medium transition hover:bg-white/80 disabled:cursor-wait disabled:opacity-60">{sp.advancing && <Loader2 className="size-4 animate-spin" />}{sp.advancing ? "Advancing clock…" : "Advance Test Clock +30 Days"}</button>
              <h3 className="mt-5 text-xs font-medium text-slate-500">Finalized invoice history</h3>
              {sp.invoices.length === 0 ? <p className="mt-2 rounded-xl border border-slate-900/10 bg-white/30 p-4 text-center text-sm text-slate-500">No finalized invoices yet.</p> : <ul className="mt-2 flex flex-col gap-2">{sp.invoices.map((inv) => <li key={inv.id} className="flex items-center justify-between rounded-xl border border-slate-900/10 bg-white/30 px-4 py-3"><div><p className="text-sm font-semibold">{inv.number}</p><p className="text-xs text-slate-500">{shortDate(inv.created)} · {inv.status}</p></div><div className="text-right"><p className="text-sm font-semibold">${inv.total.toFixed(2)}</p><span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700"><CheckCircle2 className="size-3" />{inv.status}</span></div></li>)}</ul>}
            </section>
          </div>
        </div>
      </div>

      <footer className="relative border-t border-white/70 bg-white/30 py-6 backdrop-blur-xl"><p className="text-center text-xs text-slate-500">Softpear · Zero-trust usage billing firewall · Deterministic demo engine</p></footer>
      <Toaster position="top-center" />
    </main>
  );
}
