#!/usr/bin/env bash
# A private Linux host with Ollama and Python 3.12. Never run on production.
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
: "${DATASET:?Path of extracted v0.2 dataset}"
: "${CHECKPOINT_DIR:?Private persistent directory containing review.sqlite and calibration.sqlite}"
export OLLAMA_HOST=127.0.0.1:11434 OLLAMA_NO_CLOUD=1 OLLAMA_MAX_LOADED_MODELS=1 OLLAMA_NUM_PARALLEL=1 OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1
export PYTHONPATH="$HERE:$HERE/..:${PYTHONPATH:-}"
mkdir -p "$CHECKPOINT_DIR"
if curl -fsS --max-time 2 http://127.0.0.1:11434/api/version >/dev/null 2>&1; then echo 'Stop any existing Ollama service first.';exit 2;fi
ollama serve > "$CHECKPOINT_DIR/ollama.log" 2>&1 & server=$!
trap 'kill "$server" 2>/dev/null || true' EXIT
for i in $(seq 1 30);do if curl -fsS --max-time 2 http://127.0.0.1:11434/api/version >/dev/null;then break;fi;sleep 1;done
ollama pull qwen3:4b
ollama pull granite3.3:8b
python -u "$HERE/campaign.py" --dataset "$DATASET" --db "$CHECKPOINT_DIR/review.sqlite" --out "$CHECKPOINT_DIR/results" --block-size 32
