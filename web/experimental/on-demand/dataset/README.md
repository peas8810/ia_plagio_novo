# PlagIA scientific integrity dataset — private pilot v0.1

Experimental, offline, no production wiring. Candidate labels are NOT ground truth or findings of misconduct. Exact controls only attest identical text.
Build with Python 3 (standard library), UJN OAI XML snapshots and a verified catalog with CC BY 4.0/CC0 rights:
```sh
python build.py --snapshots private/snapshots --catalog private/catalog.jsonl --derivatives private/derivatives.json --out private/v0.1
python review.py --dataset private/v0.1 --review-csv private/v0.1/review_queue.csv
```
The second command exits 2 if there are no approvals; this is expected. Only authenticated, authorized human editors should edit their own review columns. A trusted operator combines independent reviews and supplies their authorized IDs in a private JSON list to `--reviewers`; the CLI validates identities against that list but does not authenticate people itself. Two distinct authorized reviewers must agree; otherwise exclude or adjudicate. Use `--out private/train.jsonl` only after agreement. Never use the holdout partition to fit or select models. No dataset manuscripts, source text or private reviews should be checked into Git.

### Review rubric
- verbatim: substantively identical text, accounting for formatting.
- paraphrase: equivalent substantive propositions in the same language.
- translation: equivalent propositions across languages.
- contradiction: materially incompatible assertions under the same scope, quantities or conditions.
- partial_entailment: subset of propositions supported, without full equivalence.
- same_topic: related subject, no equivalent specific proposition.
- independent: unrelated content.
- uncertain / exclude: ambiguity, insufficient context, licensing issue, mixed relationship, unsuitable example.
Reviewers must read both texts, preserve negation, units, population, comparison and uncertainty, and not infer that similarity is plagiarism. Do not judge actual misconduct. Publisher multilingual abstracts are only candidate parallels; different DOI is NOT proof of independence. Synthetic examples are explicitly not real research results. Record notes for ambiguities. Maintain source attribution and licenses with all derivatives. Separate reviews by article family; exact/near duplicate detection is heuristic and cross-language family leakage remains possible. Before fine-tuning, resolve residual duplicates, balance classes and languages, and establish a representative independently adjudicated holdout. This pilot overrepresents exact matches and publisher parallel abstracts.
