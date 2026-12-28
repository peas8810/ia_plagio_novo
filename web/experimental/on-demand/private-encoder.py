"""Private worker. No downloads, remote inference, or logging of input."""
import json, os, sys
os.environ["HF_HUB_OFFLINE"]="1"
os.environ["TRANSFORMERS_OFFLINE"]="1"
os.environ["TOKENIZERS_PARALLELISM"]="false"
os.environ["HF_HUB_DISABLE_TELEMETRY"]="1"
def main():
    from neural.encoder import E5Encoder
    # Bound bytes before decoding, even when called outside the Node wrapper.
    raw=sys.stdin.buffer.read(16_000_001)
    if len(raw)>16_000_000:raise ValueError("input limit")
    texts=json.loads(raw)
    model=E5Encoder(os.environ["PLAGIA_MODEL_DIR"])
    json.dump(model.encode(texts).tolist(),sys.stdout,allow_nan=False,separators=(",",":"))
if __name__=="__main__":
    try: main()
    except Exception:
        print("private encoder unavailable",file=sys.stderr)
        sys.exit(1)
