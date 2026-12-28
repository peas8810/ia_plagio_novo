# PlagIA — private document corpus (phase 2)
Additive migration only. The existing public API, analysis pipeline, billing and frontend are unchanged. No corpus schema is exposed to the Data API; only the trusted server role can read/search, and only the administrator can ingest. Do not put credentials, PDFs, JSONL or signed storage URLs in Git.
 
## Reproduce
- Python >=3.11, Poppler (pdfinfo/pdftotext); Node >=20.
- `python -m unittest -v`; `npm ci`; `node verify.mjs` (isolated PGlite database).
- `python catalog.py --output /private/catalog.jsonl --from-date 2026-12-01` gets the first OAI-PMH page in each UJN journal; explicit, individual CC BY 4.0/CC0 only. Abstracts are stored in the catalog, not the full-text index.
- `python collect.py --output /private/pilot.jsonl --per-journal 3 --pmc 2` obtains authorized PDFs and PMC JATS bodies. Limits apply per source; stops on HTTP 429/503, verifies DOI and individual license, validates PDF identity/size, does not store a signed URL. No automatic retry or paid API. Only the verified UJN R2 host and matching article path can be followed for a PDF. Use the publisher-supported bulk export or authenticated operator export (not bypasses) if public download is unavailable.
- `node verify.mjs /private/pilot.jsonl` imports actual collected documents into ephemeral database; no production connectivity.
- Administrator: apply versioned migration; for catalog use parameterized JSON array insertion into explicit listed columns of `plagia_corpus.catalog` with ON CONFLICT(doi) DO NOTHING; for fulltext invoke `select plagia_corpus.ingest_document($1::jsonb)` with one JSON record per transaction. `seed_historical.sql` is optional for this project's existing PMC OAI history; validates body hash and license before copying, does not make up missing journal metadata or original raw hash.
- Check counts, RLS, privileges, hashes, and search; no automatic production integration. Full-text search is lexical candidate retrieval, not plagiarism verdict. The corpus is not a training dataset. No embeddings / vector index or OCR are added in phase 2. Catalog abstracts are independent of fulltext so later ingestion of the same DOI is supported.
- All records need source attribution in future report use. Review incompatible/ambiguous rights separately before indexing; free access is not permission to redistribute. Do not harvest customer documents.
 
## Pilot results
Four UJN OAI catalogs: 152 licensed records, incomplete coverage (first page only, datestamp filter). PDF download attempts were blocked by redirects/storage HTTP 404 and HTTP 429; no UJN full text claimed. Two new Europe PMC JATS body texts successfully validated and nine pre-existing PMC OAI bodies eligible; historical texts lack preserved journal name and raw XML hash. No scheduled collection or changes to the production matching engine.
