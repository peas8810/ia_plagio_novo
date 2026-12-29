#!/usr/bin/env bash
# Run on a dedicated private host, not the production web server.
set -euo pipefail
: "${DATASET:?point to the verified v0.2/dataset}"
: "${CHECKPOINT:?private SQLite checkpoint (reuse to resume)}"
: "${OUTPUT:?new private output directory}"
export OLLAMA_HOST=127.0.0.1:11434 OLLAMA_NO_CLOUD=1 OLLAMA_MAX_LOADED_MODELS=1 OLLAMA_NUM_PARALLEL=1
export OPENBLAS_NUM_THREADS=1
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
if curl -fsS --max-time 2 http://127.0.0.1:11434/api/version >/dev/null 2>&1; then echo "Stop the existing Ollama instance first.";exit 2;fi
ollama serve > "${CHECKPOINT}.server.log" 2>&1 & server=$!
trap 'kill "$server" 2>/dev/null || true' EXIT
for i in $(seq 1 30);do if curl -fsS --max-time 2 http://127.0.0.1:11434/api/version >/dev/null;then break;fi;sleep 1;done
ollama pull qwen3:4b
ollama pull granite3.3:8b
# Full diagnostic campaign explicitly enabled; no promotion of labels.
python "$HERE/review_pending.py" --dataset "$DATASET" --db "$CHECKPOINT" --out "$OUTPUT" --split "${SPLIT:-train}" --limit "${LIMIT:-8}"
