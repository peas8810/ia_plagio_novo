"""Offline E5 model: pinned artifacts, CPU-only, symmetric similarity."""
import hashlib
import json
import os
from pathlib import Path
import numpy as np
import onnxruntime as ort
from tokenizers import Tokenizer

MANIFEST=json.loads(Path(__file__).with_name("model_manifest.json").read_text())
MAX_BATCH=724
def verify_model(directory):
    root=Path(directory).resolve(strict=True)
    if not root.is_dir(): raise ValueError("model directory required")
    for item in MANIFEST["files"]:
        p=root/item["name"]
        if not p.is_file() or p.stat().st_size != item["size"]: raise ValueError("model size mismatch")
        with p.open("rb") as f:
            if hashlib.file_digest(f,"sha256").hexdigest()!=item["sha256"]: raise ValueError("model SHA256 mismatch")
    return root

class E5Encoder:
    def __init__(self,directory,threads=4):
        root=verify_model(directory)
        opt=ort.SessionOptions()
        opt.intra_op_num_threads=max(1,min(8,int(threads)))
        opt.inter_op_num_threads=1
        opt.log_severity_level=3
        self.session=ort.InferenceSession(str(root/"model.onnx"),sess_options=opt,providers=["CPUExecutionProvider"])
        self.tokenizer=Tokenizer.from_file(str(root/"tokenizer.json"))
        pad=self.tokenizer.token_to_id("<pad>")
        if pad is None: raise ValueError("tokenizer padding unavailable")
        self.tokenizer.enable_truncation(max_length=MANIFEST["max_tokens"])
        self.tokenizer.enable_padding(pad_id=pad,pad_token="<pad>")
        self.input_names={x.name for x in self.session.get_inputs()}
        if not {"input_ids","attention_mask"} <= self.input_names: raise ValueError("incompatible model inputs")
    def encode(self,texts,batch_size=12):
        if not isinstance(texts,list) or not 1<=len(texts)<=MAX_BATCH or any(not isinstance(t,str) or not t.strip() or len(t)>4000 for t in texts): raise ValueError("invalid texts")
        if not isinstance(batch_size,int) or not 1<=batch_size<=32: raise ValueError("invalid batch size")
        parts=[]
        for i in range(0,len(texts),batch_size):
            # Symmetric similarity: E5 recommends query: prefix on both sides.
            enc=self.tokenizer.encode_batch(["query: "+t for t in texts[i:i+batch_size]])
            ids=np.asarray([e.ids for e in enc],dtype=np.int64)
            mask=np.asarray([e.attention_mask for e in enc],dtype=np.int64)
            feed={"input_ids":ids,"attention_mask":mask}
            if "token_type_ids" in self.input_names:feed["token_type_ids"]=np.asarray([e.type_ids for e in enc],dtype=np.int64)
            if set(feed)!=self.input_names:raise ValueError("unexpected model input")
            hidden=self.session.run(None,feed)[0]
            if hidden.ndim!=3 or hidden.shape[:2]!=ids.shape or hidden.shape[2]!=MANIFEST["dimension"]:raise ValueError("unexpected model output")
            # Attention-masked mean pooling, then L2 normalization (no padding contribution).
            m=mask[...,None].astype(np.float32)
            pooled=(hidden*m).sum(axis=1)/np.maximum(m.sum(axis=1),1)
            norms=np.linalg.norm(pooled,axis=1,keepdims=True)
            if np.any(norms<=0) or not np.all(np.isfinite(norms)):raise ValueError("invalid vectors")
            parts.append((pooled/norms).astype(np.float32))
        out=np.concatenate(parts,axis=0)
        if not np.all(np.isfinite(out)):raise ValueError("nonfinite vector")
        return out
