# PlagIA On-Demand — isolated neural prototype (phase 3)
The design prioritizes live scientific search and a small optional institutional corpus, not a giant copy of the internet. No production route, DB migration, configuration, UI, payment flow or deployment is changed. No paid API or GPU is enabled.

## Flow
1. Extract text using the existing application before passing it to this module.
2. Suggest <=5 search terms locally. The operator must review the exact terms; without explicit approval there is no external request. Do not send the whole manuscript, customer identifiers, private titles or undisclosed phrases to external search services.
3. In parallel, use existing discovery engine and optionally an internal corpus adapter. External discovery still uses the providers' text/metadata query APIs; they do not accept our local document vectors.
4. Optionally recover at most three open PMC JATS bodies on demand (fixed endpoint, DOI match, explicit CC BY 4.0/CC0, size/time limits). Never present abstract-only or unavailable sources as full text. Raw documents and vectors are not persisted by this prototype.
5. Calculate bounded per-document/per-source vectors from 1–4 sampled windows. The default signed 512-dimensional lexical hashing is a deterministic baseline, **not neural embeddings** and not a paraphrase detector. The actual offline E5 model now generates normalized 384-dimensional neural vectors; failure or malformed responses trigger the explicit lexical fallback.
6. Rank by eight-token literal seed first and vector cosine second, then run existing literal/near-literal comparison against retrieved texts within the two-million-character budget. No vector threshold discards otherwise eligible evidence; explicitly report limits and absent coverage. Similarity coverage is not a plagiarism verdict. Citation handling and paraphrase calibration remain future validation tasks.
7. Return source DOI, scope, provenance when available, evidence, provider failures and coverage. Candidate vector scores are priorities, not percentage of plagiarism. The neural review returns sampled word positions separately, without an automatic finding.

## Run (Node >=20)
From web:
- `node --test tests/on-demand-shadow.test.mjs`
- `npm test`
- `node experimental/on-demand/run.mjs --file /private/manuscript.txt --suggest-only`
- Review keywords, then `node experimental/on-demand/run.mjs --file /private/manuscript.txt --query "water treatment adsorption heavy metals"` (only approved keywords sent to discovery).
- Real neural encoder: see [neural/README.md](neural/README.md) for provisioning, offline CPU inference, tests and benchmark. Only use a private worker. Model downloads are a separate explicit step; runtime does not need network. Treat process output as sensitive.
- A future private-corpus adapter may read from `plagia_corpus` through a trusted server; it is not activated or connected in this prototype. The database is not enlarged. The existing provider's short-lived cache keeps only source results, not full manuscripts.

## Tests and limitations
10 original shadow tests (consent, dedup, scope, candidate ranking, fallback, unavailable vs zero match, deterministic vectors, private model failure, budget, PMC license/identity). Two independently collected licensed Europe PMC JATS bodies were also compared against exact extracts: 101/101 normalized words each; this is a literal positive control, not an accuracy benchmark. Live scientific search with synthetic manuscript and approved public keywords returned 124 references, 104 with comparable abstracts, 20 metadata-only; six providers responded successfully, Crossref and SciELO via Crossref did not. No full body was returned by that initial discovery search. In phase 3 actual neural inference was executed successfully, including an end-to-end controlled pipeline test. See the neural README for the measured scores; the controls are not representative of production accuracy.

## Release gate
Before a real rollout, benchmark against labeled literal, paraphrase, translation, bibliography/citation, and independent topic matches; evaluate fulltext availability, recall@k/precision, false positives, latency and cost, consent and data retention. Run preview/report in coordinated shadow mode: existing Next web and Supabase paid report calculate independently, so do not change one alone. No merge/deploy until staging and paid-report flow tests pass. 

Live body retrieval follow-up: both bounded adapter attempts returned unavailable; a separate HTTP 200 diagnostic on PMC13842612 successfully parsed the real JATS body and verified its DOI/CC BY 4.0 license. This establishes parser behavior, not reliable live retrieval. Provider timeouts must remain visible; do not turn missing full text into a false originality claim.

## Phase 4 — second network
An optional offline bidirectional cross-encoder now runs after successful E5 inference, bounded to eight candidate window pairs. See [nli/README.md](nli/README.md). Real model tests exposed major Portuguese-paraphrase and contradiction errors. NLI is an experimental review aid, not a plagiarism decision; it never modifies literal match coverage. Both production routes remain untouched.
