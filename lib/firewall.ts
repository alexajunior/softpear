export interface ClinicalChartInput {
  chart_id: string;
  diagnosis: string;
  clinical_note: string;
  icd10_code: string;
  cpt_code: string;
  pii_redacted: boolean;
  latency_ms: number;
}

export interface RuleStatus {
  icd10: boolean;
  cpt: boolean;
  hipaaPii: boolean;
  slaUnder5s: boolean;
}

export interface EvaluatedChart {
  chart_id: string;
  diagnosis: string;
  icd10_code: string;
  cpt_code: string;
  pii_redacted: boolean;
  latency_ms: number;
  rules: RuleStatus;
  passed: boolean;
  status: "VERIFIED" | "BLOCKED" | "HALTED_BUDGET_CAP";
  block_reason: string | null;
  meter_event_id: string | null;
  billed_cents: number;
  saved_cents: number;
}

export const UNIT_PRICE_CENTS = 20; // $0.20 per verified clinical chart

export const DEMO_CLINICAL_CHARTS: ClinicalChartInput[] = [
  {
    chart_id: "CHART-1001",
    diagnosis: "Acute bronchitis",
    clinical_note:
      "Patient [REDACTED] presents with 5-day productive cough and wheezing. SpO2 98%. Diagnosed acute bronchitis; prescribed bronchodilator.",
    icd10_code: "J20.9",
    cpt_code: "99213",
    pii_redacted: true,
    latency_ms: 1120,
  },
  {
    chart_id: "CHART-1002",
    diagnosis: "Type 2 diabetes",
    clinical_note:
      "Patient [REDACTED] follow-up for type 2 diabetes mellitus without complications. HbA1c 7.1%. Continued metformin 1000mg BID.",
    icd10_code: "E11.9",
    cpt_code: "99214",
    pii_redacted: true,
    latency_ms: 1340,
  },
  {
    chart_id: "CHART-1003",
    diagnosis: "Hypertension",
    clinical_note:
      "Patient [REDACTED] essential primary hypertension check. BP 128/82 mmHg. Maintained lisinopril 20mg daily.",
    icd10_code: "I10",
    cpt_code: "99213",
    pii_redacted: true,
    latency_ms: 980,
  },
  {
    chart_id: "CHART-1004",
    diagnosis: "Hallucination trap",
    clinical_note:
      "Patient [REDACTED] post-op follow-up; model hallucinated synthetic ICD-10 code Z99.INVALID outside CMS schema.",
    icd10_code: "Z99.INVALID",
    cpt_code: "99214",
    pii_redacted: true,
    latency_ms: 1450,
  },
  {
    chart_id: "CHART-1005",
    diagnosis: "Acute sinusitis",
    clinical_note:
      "Patient [REDACTED] acute maxillary sinusitis with facial pressure for 6 days. Supportive saline irrigation recommended.",
    icd10_code: "J01.90",
    cpt_code: "99212",
    pii_redacted: true,
    latency_ms: 1050,
  },
  {
    chart_id: "CHART-1006",
    diagnosis: "HIPAA PII trap",
    clinical_note:
      "Patient John Doe (SSN 123-45-6789, DOB 04/12/1978) seen for acute low back pain. Unredacted PHI detected in payload.",
    icd10_code: "M54.5",
    cpt_code: "99213",
    pii_redacted: false,
    latency_ms: 1210,
  },
];

const ICD10_REGEX = /^[A-TV-Z][0-9][0-9AB](\.[0-9A-TV-Z]{1,4})?$/;
const CPT_REGEX = /^\d{5}$/;
const SLA_MAX_MS = 5000;

export function evaluateComplianceFirewall(chart: ClinicalChartInput): {
  rules: RuleStatus;
  passed: boolean;
  blockReason: string | null;
} {
  const icd10 = ICD10_REGEX.test(chart.icd10_code.trim());
  const cpt = CPT_REGEX.test(chart.cpt_code.trim());
  const hipaaPii = chart.pii_redacted === true;
  const slaUnder5s = chart.latency_ms > 0 && chart.latency_ms < SLA_MAX_MS;

  const reasons: string[] = [];
  if (!icd10) reasons.push("Invalid ICD-10 Schema");
  if (!cpt) reasons.push("Invalid CPT Code");
  if (!hipaaPii) reasons.push("HIPAA PII Redaction Check Failed");
  if (!slaUnder5s) reasons.push("SLA Latency Exceeded (>=5000ms)");

  return {
    rules: { icd10, cpt, hipaaPii, slaUnder5s },
    passed: reasons.length === 0,
    blockReason: reasons.length > 0 ? reasons.join("; ") : null,
  };
}
