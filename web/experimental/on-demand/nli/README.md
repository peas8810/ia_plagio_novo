# PlagIA neural stage 2 — bidirectional NLI cross-encoder (experimental)
28 Dec 2026. Real inference, pinned actual model files, no new database, external manuscript API or GPU. **NOT validated for production.** This is a pretrained second network, not a model trained from scratch by PlagIA. First network E5 retrieves and ranks candidate texts; second network compares both texts jointly. The existing literal comparator is independent and remains unchanged. NLI scores do not prove copying, truth, independence, originality, or misconduct.

## Model and privacy
Default lab adapter: MoritzLaurer/mDeBERTa-v3-base-mnli-xnli, official quantized ONNX artifacts (355,010,529 bytes), MIT model-card license, revision and artifact hashes pinned in model_manifest.json. Alternative evaluated: multilingual-MiniLMv2-L6-mnli-xnli, official FP32 ONNX (445,209,870 bytes), separate manifest. See model cards: https://huggingface.co/MoritzLaurer/mDeBERTa-v3-base-mnli-xnli and https://huggingface.co/MoritzLaurer/multilingual-MiniLMv2-L6-mnli-xnli . Both use class order entailment, neutral, contradiction. Two forward passes per text pair (A->B and B->A). Fixed uncalibrated 0.15 top-score margin plus agreement in both directions; otherwise inconclusive. Reject >512 tokens per pair instead of silently truncating. No inference network access needed; local subprocess only. Explicit provisioning downloads *model files*, not manuscript data. Weights are not committed.

Only after successful E5 inference, at most eight candidates are selected by cosine independently of the literal comparator. One sampled window per candidate is sent to the second local network; the response contains DOI, sampled positions, directions, class signals, explicit abstention and coverage. Malformed response, unavailable worker or no embedding => no NLI finding. Never change similarity percentage on the basis of NLI. The partial source scope is kept. Consent for external search remains unchanged.

## Reproduce
From web, use the Python 3.12 venv established for phase 3 (requirements in neural/requirements.lock.txt):
```sh
/private/plagia-neural-venv/bin/python experimental/on-demand/nli/fetch_model.py /private/models/mdeberta-nli
/private/plagia-neural-venv/bin/python experimental/on-demand/nli/fetch_model.py /private/models/minilm-nli --minilm
/private/plagia-neural-venv/bin/python experimental/on-demand/nli/benchmark.py /private/models/mdeberta-nli
/private/plagia-neural-venv/bin/python experimental/on-demand/nli/benchmark.py /private/models/minilm-nli --minilm
/private/plagia-neural-venv/bin/python experimental/on-demand/nli/sentence_probe.py /private/models/mdeberta-nli
PLAGIA_TEST_MODEL_DIR=/private/models/e5 PLAGIA_TEST_NLI_DIR=/private/models/mdeberta-nli PLAGIA_TEST_PYTHON=/private/plagia-neural-venv/bin/python npm test
```
Experimental CLI: add `--nli-model-dir /private/models/mdeberta-nli` alongside the phase 3 `--model-dir` and `--python` flags. No external calls unless exact approved terms are supplied. MiniLM is benchmark-only, not automatically substituted. Actual worker is Node + local Python, not Cloudflare/Supabase Edge. No production changes, no public endpoint.

## Results — interpretation matters
90 authored pairs, 180 directional passes per model, same fixed controls. The 12-item categories and six asymmetric controls are small, **not population accuracy** or independent validation. Both models were assessed on the same benchmark, so selecting a default using these results is exploratory. The mDeBERTa default remains only a lab baseline, not a release decision.

| Expected category | mDeBERTa | MiniLM |
|---|---:|---:|
| Exact same text, equivalence signal | 5/12 | 12/12 |
| Portuguese paraphrase, equivalence signal | 0/12 | 1/12 |
| English translation, equivalence signal | 11/12 | 12/12 |
| Spanish translation, equivalence signal | 12/12 | 11/12 |
| Contradiction, contradiction signal | 6/12 | 7/12 |
| Contradiction incorrectly marked possible equivalence | 2/12 | 2/12 |
| Same-topic negative, false equivalence | 0/12 | 0/12 |
| Unrelated negative, false equivalence | 0/12 | 1/12 |
| Six asymmetric controls | all inconclusive | all inconclusive |

mDeBERTa: 4.254s load, 10.085s inference for 90 pairs (180 directions), peak process RSS 754 MiB. MiniLM: 4.494s load, 3.143s inference, peak RSS 833.4 MiB. Not end-to-end latency. First-sentence exploratory probe: mDeBERTa still 0/12 Portuguese paraphrase equivalence. The two real previously licensed article controls each retained 101/101 exact matching words through both neural stages even though their sampled NLI windows were neutral. This demonstrates why NLI must never veto literal evidence.

## Release blockers and recommendation
Do not use either variant for an automatic plagiarism classification. Both failed Portuguese paraphrase controls and produced dangerous equivalence signals on contradictory claims. Two neural networks are sufficient for now: retrieval and a second joint comparison. Develop the second network further with editorially reviewed multilingual scientific pair labels, including numeric/negation changes, domain-specific paraphrases, translations, partial entailment, citations and hard negatives. Split by article family/journal/time to avoid leakage. Tune/fine-tune only on training/validation; hold out independent tests. Measure precision, recall, abstention, contradiction false-equivalence, source coverage, latency and cost. Only after this, consider a third learned classifier calibrated on independent human-reviewed evidence. Do not use client documents for training without a separate lawful authorization. No GPU/purchase necessary for current CPU pilot; training resources will depend on dataset/benchmark.
