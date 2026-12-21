# Discovery Engine v1 — controlled release
This patch maintains the five-term disclosure limit and does not call embedding/LLM APIs.
- Primary query: 5 providers × 20 records; focused subsets: at most Crossref and Europe PMC × 10 each. At most 7 concurrent discovery requests and 120 retrieved records before DOI deduplication. Existing max 3 Europe PMC open-access excerpts retained. RRF is rank fusion, not a semantic score.
- Public source results use a per-runtime in-memory bounded cache (4 MB / 64 entries, 5-minute TTL), keyed by hashes of query and provider; in-flight identical requests coalesce. Failures are not cached. No manuscript storage or persistent cache; no full text cache. Runtime instances do not share cache.
- OpenAlex uses the existing unauthenticated path; it may rate-limit or deny requests. No credentials or metered APIs are enabled by this patch. Free-key configuration is a separate future step with quota control.
- DataCite retrieves DOI metadata and abstracts when present; metadata-only works are not compared. No new dependency, paid service, database migration or GPU.

## Deployment gate: synchronize preview and report
Current Supabase PlagIA function `plagia-api` independently calls `searchWorks` when saving a report. Do not merge/deploy this web change on its own.
1. Back up the current deployed function and record its version; preserve all receipt, payment, report, WhatsApp and auth files and JWT verification.
2. In a staging/test function, add the **identical** `web/database/edge/discovery-engine.mjs` as `discovery-engine.mjs`; replace ONLY `discover.ts` with the checked-in `web/database/edge/discover.ts`:
   ```ts
   import {createDiscoveryEngine} from './discovery-engine.mjs';
   export const searchWorks=createDiscoveryEngine();
   ```
3. Verify both implementations use exactly the same engine source. Test provider success, partial failure, rate limit, empty result, duplicate DOI, metadata only, previously paid report download, and a new unpublished test manuscript through save/report flow. Verify that fresh retrieval can still yield differences over time (not a fixed corpus snapshot).
4. Coordinate Edge + web deployment and monitor; roll back both versions on regressions. Do not alter existing stored reports or payment state. No production schema change.
5. Future stages: OpenAIRE and Brazilian repositories after licensing/endpoint checks; persistent cache/index with RLS and quotas; embedding opt-in, token budgets and quality benchmark.
