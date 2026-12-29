#!/usr/bin/env bash
# Run on a machine under your control; requires Ollama and Python 3.12.
set -euo pipefail
: "${DATASET:?Set DATASET to the extracted v0.2/dataset directory}"
: "${CHECKPOINT:?Set CHECKPOINT to a private SQLite file path}"
: "${OUTPUT:?Set OUTPUT to a fresh private output directory}"
export OLLAMA_HOST=127.0.0.1:11434 OLLAMA_NO_CLOUD=1 OLLAMA_MAX_LOADED_MODELS=1 OLLAMA_NUM_PARALLEL=1
export OLLAMA_MODELS="${OLLAMA_MODELS:-$HOME/.ollama/models}"
if curl -fsS --max-time 2 http://127.0.0.1:11434/api/version >/dev/null 2>&1; then echo "Port already in use; stop other Ollama service first."; exit 2; fi
ollama serve > "${CHECKPOINT}.server.log" 2>&1 & server=$!
trap 'kill "$server" 2>/dev/null || true' EXIT
for i in $(seq 1 30); do if curl -fsS http://127.0.0.1:11434/api/version >/dev/null; then break; fi; sleep 1; done
MODEL_A="${MODEL_A:-qwen3:4b}"
MODEL_B="${MODEL_B:-granite3.3:8b}"
ollama pull "$MODEL_A"
ollama pull "$MODEL_B"
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# First perform the small benchmark. Set FULL_CAMPAIGN=1 only after inspecting valid replies and quality. Anchor consensus remains diagnostic only.
if [[ "${FULL_CAMPAIGN:-0}" != 1 ]]; then
 python "$HERE/ollama_anchor_campaign.py" run --dataset "$DATASET" --checkpoint "$CHECKPOINT" --models "$MODEL_A" "$MODEL_B" --split train --limit 9 --batch 1
else
 for split in train validation holdout; do
  python "$HERE/ollama_anchor_campaign.py" run --dataset "$DATASET" --checkpoint "$CHECKPOINT" --models "$MODEL_A" "$MODEL_B" --split "$split" --limit 0 --batch "${BATCH_SIZE:-1}"
 done
fi
python "$HERE/ollama_anchor_campaign.py" export --dataset "$DATASET" --checkpoint "$CHECKPOINT" --out "$OUTPUT"
