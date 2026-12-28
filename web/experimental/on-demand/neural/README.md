# PlagIA neural encoder — phase 3, experimental
2026-12-28. Actual neural CPU inference was executed. The model uses pretrained multilingual E5-small weights released by intfloat (MIT model-card license), not a model trained by PlagIA. Source: https://huggingface.co/intfloat/multilingual-e5-small ; fixed revision and hashes in model_manifest.json. Both official tokenizer and INT8 model verified (135,429,554 bytes total). The quantized variant targets AVX512 VNNI CPUs; other CPUs need a separately validated artifact. This implementation is not deployed.

## Provision and run
From web, use Python 3.12 and a private model directory:
```sh
python3 -m venv /private/plagia-neural-venv
/private/plagia-neural-venv/bin/pip install -r experimental/on-demand/neural/requirements.lock.txt
/private/plagia-neural-venv/bin/python experimental/on-demand/neural/fetch_model.py /private/models/e5
PLAGIA_TEST_MODEL_DIR=/private/models/e5 PLAGIA_TEST_PYTHON=/private/plagia-neural-venv/bin/python npm test
/private/plagia-neural-venv/bin/python experimental/on-demand/neural/benchmark.py /private/models/e5
node experimental/on-demand/neural/benchmark_lexical.mjs
/private/plagia-neural-venv/bin/python experimental/on-demand/neural/scale.py /private/models/e5
```
The CLI `run.mjs` accepts `--model-dir /private/models/e5 --python /private/plagia-neural-venv/bin/python`. For external discovery, explicitly opt in using the reviewed five search terms; the whole manuscript is only provided to the local worker. Worker accepts JSON array of strings via stdin and outputs JSON vectors to stdout. It masks padding, mean pools, L2 normalizes, checks dimensions and uses query: on both sides for symmetric comparisons. The pinned SHA256 checks run before inference. It does not download weights or call external services. CPU threads bounded; no GPU requirement. Process-per-analysis proof of concept, not a persistent serving architecture. Use a private worker with network denied at deployment.
 
Optional container recipe (NOT built or tested; Docker unavailable in local environment), from web:
```sh
docker build -t plagia-neural:pilot -f experimental/on-demand/neural/Dockerfile experimental/on-demand
printf '["Texto de controle em português"]' | docker run --rm -i --network none --read-only --cap-drop ALL --security-opt no-new-privileges -v /private/models/e5:/models:ro plagia-neural:pilot
```
Model files must be readable by UID 10001. Do not expose port or send production credentials. Model provisioning requires a download; no model weights, customer text or private source bodies in Git. Pin the base image digest and review packages before any deployment.

## Measured results
12 authored control groups, 24 candidate texts, 36 queries (12 paraphrases, 12 EN, 12 ES) against the fixed candidate list. Top-1: neural 31/36, lexical 11/36. Top-3: neural 36/36, lexical 17/36. This is a small constructed retrieval test, **not real-world detection accuracy**, and not a trained calibration threshold. Hard-negative related documents and contradictory statements can have high cosine; three contradiction controls averaged ~0.984. Exact text encoded in different padded batches averaged ~0.998; dynamic quantization can introduce small variation. Never interpret cosine as percent copied. The actual existing literal comparator remains authoritative for matching words; semantic review is a distinct investigation aid.
 
Scale test: 416 windows (79–90 whitespace-separated words), CPU, 384 dims, 3.536 s model load + 7.052 s encoding; peak RSS ~549 MiB. This is an illustrative local measurement; no external calls, not end-to-end analysis latency or a throughput SLA. See benchmark_results.json for the complete recorded results. 114 tests passed locally, including the actual model through the Node on-demand pipeline (no skips) and fallback/zero vector/window tests. No production release, no DB changes, no paid API, no GPU rented.
 
## Before release
1. Validate representative Portuguese/English/Spanish papers, citations, paraphrases, translated copies, contradictions and independent same-topic papers with editor-reviewed labels and disjoint holdout sets.
2. Improve long-document sampling and measure missed passages. Current model samples at most 4 windows per document/source and truncates tokens at 512; not every passage gets a neural comparison. Exact comparator remains separate.
3. Evaluate a second-stage cross-encoder or entailment model, then calibrate against labels (not an arbitrary cosine threshold). No neural plagiarism verdict or automatic accusation.
4. Stage and synchronize preview and paid-report calculation; ensure availability fallback and consent. Compare real latency/cost. Preserve existing production until staging/real report tests pass.

Two previously collected licensed Europe PMC articles were tested offline through the actual model + existing comparator: DOI 10.1002/glia.70293 and 10.1111/cob.70129 each recovered 101/101 normalized words and ranked the originating source first with literal priority. These are exact-copy positive controls, not a test of generalization. Full body retrieval over the network is still subject to source availability.
