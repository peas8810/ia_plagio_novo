"""Private local cross-encoder worker. No model download, no manuscript logs."""
import json,os,sys
os.environ["HF_HUB_OFFLINE"]="1";os.environ["TRANSFORMERS_OFFLINE"]="1";os.environ["TOKENIZERS_PARALLELISM"]="false"
def main():
    from encoder import NLIEncoder
    raw=sys.stdin.buffer.read(4_000_001)
    if len(raw)>4_000_000:raise ValueError("input limit")
    pairs=json.loads(raw)
    nli=NLIEncoder(os.environ["PLAGIA_NLI_MODEL_DIR"])
    json.dump(nli.compare(pairs),sys.stdout,allow_nan=False,separators=(",",":"))
if __name__=="__main__":
    try:main()
    except Exception:
        print("private NLI worker unavailable",file=sys.stderr);sys.exit(1)
