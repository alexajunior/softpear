# Softpear

Softpear is a zero-trust usage-billing firewall demo for AI services. It checks
sample clinical coding outputs against deterministic ICD-10, CPT, PII, and
latency rules before sending verified usage to Stripe. Failed outputs are not
metered, spend limits can stop a batch, and an SLA breach can issue a Stripe
customer-balance credit.