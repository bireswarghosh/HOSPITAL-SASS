# AI diagnosis

## Contract

The engine produces the §16 structured shape:

```json
{
  "severity": "high",
  "category": "query",
  "title": "Monthly revenue",
  "summary": "…",
  "observations": [],
  "evidence": [],
  "possible_causes": [],
  "confidence": "medium",
  "recommended_actions": [],
  "affected_components": [],
  "requires_human_action": true
}
```

Severity: `info|low|medium|high|critical`. Confidence:
`low|medium|high`. `possible_causes` are ranked by evidence strength and
labelled `confirmed_evidence | strong_correlation | possible | speculation`.
If evidence is insufficient the verdict is *"Insufficient telemetry to
determine the root cause."* and the engine says so rather than inventing
queries, endpoints, deployments or infrastructure events.

## Deterministic core (`src/lib/monitoring/diagnosis.ts`)

1. Per hospital: compare current activity rate and error rate to rolling
   baselines (stored metrics). Compute % change.
2. Database-wide: compare commit/rollback/connection/active-query deltas to
   baselines and absolute thresholds.
3. Correlate signals co-occurring in the window (activity spike + database
   commit spike + login-failure rise) into one incident with multiple
   evidence bullets.
4. Pick severity from the strongest signal; attach an explanation.
5. Recommend manual investigation steps naming only the actual signals.

## Optional LLM hook (`src/lib/monitoring/llm.ts`)

- Off unless `ai_analysis_enabled` in settings **and** an AI provider is ready.
  Providers are configured in the Platform **Settings → AI providers** screen
  (`ai_provider` table, free-tier OpenAI-compatible connectors). The collector
  uses the most recently updated *enabled* provider with a saved key — or
  falls back to `MONITORING_LLM_API_KEY` / `_BASE_URL` / `_MODEL` env vars.
  Keys are AES-256-GCM encrypted at rest (`src/lib/ai/crypto.ts`) and never
  returned to the browser.
- Invoked once per **newly created** incident (repeats just bump
  `occurrence_count` and keep the first refinement). Connection status per
  provider is maintained by the Settings "Test connection" action
  (`GET /models`, read-only).
- Input: the **sanitized** deterministic diagnosis only (numeric metrics,
  labels) — never credentials, never PHI, never raw SQL, never
  `activity_log` contents.
- Output: a refined `summary` stored in `monitoring_incident.ai_summary`; the
  deterministic payload stays authoritative.
- Failures are swallowed; the deterministic summary stands.

## Read-only guarantee

The diagnosis step only computes; it performs no mutations except writing to
`monitoring_incident`. Every rendered panel appends the read-only notice.