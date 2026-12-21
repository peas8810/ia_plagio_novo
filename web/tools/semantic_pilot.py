"""Offline evaluation: multilingual E5-small quantized ONNX, CPU only.
Requires pre-downloaded tokenizer.json, onnx/model_quantized.onnx and optional requirements.
No document is transmitted; input is explicit public query and public metadata only.
"""
import argparse
import json
from pathlib import Path

def rrf(lexical_ids, semantic_ids):
    scores = {}
    for ordering in (lexical_ids, semantic_ids):
        for rank, item in enumerate(ordering, 1):
            scores[item] = scores.get(item, 0) + 1 / (60 + rank)
    return sorted(scores, key=lambda item: (-scores[item], item))

def lexical(query, candidates):
    import re
    import unicodedata
    def tokens(s):
        return set(re.findall(r"\w+", "".join(c for c in unicodedata.normalize("NFKD", s.lower()) if not unicodedata.combining(c))))
    q = tokens(query)
    return [i for i, _ in sorted(enumerate(candidates), key=lambda v: (-len(tokens(v[1]) & q), v[0]))]

def embeddings(model_dir, texts):
    import numpy as np
    import onnxruntime as ort
    from tokenizers import Tokenizer
    tokenizer = Tokenizer.from_file(str(model_dir / "tokenizer.json"))
    tokenizer.enable_truncation(max_length=256)
    tokenizer.enable_padding()
    opts = ort.SessionOptions()
    opts.intra_op_num_threads = 2
    opts.inter_op_num_threads = 1
    session = ort.InferenceSession(str(model_dir / "onnx/model_quantized.onnx"), sess_options=opts, providers=["CPUExecutionProvider"])
    vectors = []
    for start in range(0, len(texts), 4):
        batch = tokenizer.encode_batch(texts[start:start+4])
        ids = np.asarray([x.ids for x in batch], dtype=np.int64)
        mask = np.asarray([x.attention_mask for x in batch], dtype=np.int64)
        types = np.asarray([x.type_ids for x in batch], dtype=np.int64)
        available = {"input_ids": ids, "attention_mask": mask, "token_type_ids": types}
        inputs = {i.name: available[i.name] for i in session.get_inputs()}
        outputs = session.run(None, inputs)
        hidden = outputs[0]
        if hidden.ndim != 3 or hidden.shape[-1] != 384:
            raise ValueError("Expected E5-small 384-dimension token embeddings.")
        pooled = (hidden * mask[..., None]).sum(1) / np.maximum(mask.sum(1, keepdims=True), 1)
        vectors.extend(pooled / np.maximum(np.linalg.norm(pooled, axis=1, keepdims=True), 1e-12))
    return np.asarray(vectors)

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--model-dir", required=True, type=Path)
    parser.add_argument("--input", required=True, type=Path)
    args = parser.parse_args()
    payload = json.loads(args.input.read_text(encoding="utf-8"))
    query = payload["query"]
    candidates = payload["candidates"]
    if not isinstance(query, str) or not 3 <= len(query) <= 180 or not isinstance(candidates, list) or not 1 <= len(candidates) <= 24 or any(not isinstance(c, str) or not c.strip() or len(c) > 2000 for c in candidates):
        raise ValueError("Use one short public query and 1–24 public titles/abstract excerpts, at most 2000 characters each.")
    vectors = embeddings(args.model_dir, ["query: " + query] + ["passage: " + c for c in candidates])
    scores = vectors[1:] @ vectors[0]
    semantic = sorted(range(len(candidates)), key=lambda i: (-float(scores[i]), i))
    lex = lexical(query, candidates)
    order = rrf(lex, semantic)
    print(json.dumps({"method":"e5-small-int8-cpu + lexical RRF", "ranking":[{"index":i,"semantic_cosine":round(float(scores[i]),6)} for i in order],"warning":"Retrieval relevance only, not plagiarism percentage."}, ensure_ascii=False, indent=2))

if __name__ == "__main__":
    main()
