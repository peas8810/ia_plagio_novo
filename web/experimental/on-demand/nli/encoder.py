"""Verified local NLI cross-encoder; two orders, no silent truncation."""
import hashlib,json
from pathlib import Path
import numpy as np
import onnxruntime as ort
from tokenizers import Tokenizer
MANIFEST=json.loads(Path(__file__).with_name("model_manifest.json").read_text())
LABELS=MANIFEST["labels"]
MAX_PAIRS=96
def verify_model(directory,manifest=MANIFEST):
    root=Path(directory).resolve(strict=True)
    if not root.is_dir():raise ValueError("model directory required")
    for item in manifest["files"]:
        path=root/item["name"]
        if not path.is_file() or path.stat().st_size!=item["size"]:raise ValueError("model size mismatch")
        with path.open("rb") as f:
            if hashlib.file_digest(f,"sha256").hexdigest()!=item["sha256"]:raise ValueError("model hash mismatch")
    return root

class NLIEncoder:
    def __init__(self,directory,threads=4,manifest=MANIFEST):
        root=verify_model(directory,manifest)
        if manifest["labels"]!=LABELS:raise ValueError("unexpected label map")
        self.max_tokens=manifest["max_tokens"]
        opt=ort.SessionOptions();opt.intra_op_num_threads=max(1,min(8,int(threads)));opt.inter_op_num_threads=1;opt.log_severity_level=3
        self.session=ort.InferenceSession(str(root/"model.onnx"),sess_options=opt,providers=["CPUExecutionProvider"])
        self.input_names={x.name for x in self.session.get_inputs()}
        if not {"input_ids","attention_mask"}<=self.input_names or not self.input_names<= {"input_ids","attention_mask","token_type_ids"}:raise ValueError("unexpected inputs")
        self.tokenizer=Tokenizer.from_file(str(root/"tokenizer.json"))
        self.tokenizer.no_truncation();self.tokenizer.no_padding()
        self.pad=self.tokenizer.token_to_id("[PAD]")
        if self.pad is None:self.pad=self.tokenizer.token_to_id("<pad>")
        if self.pad is None:raise ValueError("padding token missing")
    def compare(self,pairs,batch_size=8):
        if not isinstance(pairs,list) or not 1<=len(pairs)<=MAX_PAIRS or any(not isinstance(p,list) or len(p)!=2 or any(not isinstance(t,str) or not t.strip() or len(t)>4000 for t in p) for p in pairs):raise ValueError("invalid pairs")
        if not 1<=batch_size<=16:raise ValueError("invalid batch")
        results=[{"status":"too_long"} for _ in pairs];items=[]
        for i,(a,b) in enumerate(pairs):
            fw=self.tokenizer.encode(a,b);rv=self.tokenizer.encode(b,a)
            if max(len(fw.ids),len(rv.ids))>self.max_tokens:continue
            results[i]={"status":"ok","forward":None,"reverse":None}
            items.extend([(i,"forward",fw),(i,"reverse",rv)])
        # Sort by length to reduce padding. Restore original pair/direction order.
        items.sort(key=lambda x:len(x[2].ids))
        for i in range(0,len(items),batch_size):
            batch=items[i:i+batch_size];length=max(len(x[2].ids) for x in batch)
            padded=lambda a,value:a+[value]*(length-len(a))
            feed={"input_ids":np.asarray([padded(e.ids,self.pad) for _,_,e in batch],dtype=np.int64),
                  "attention_mask":np.asarray([padded(e.attention_mask,0) for _,_,e in batch],dtype=np.int64)}
            if "token_type_ids" in self.input_names:feed["token_type_ids"]=np.asarray([padded(e.type_ids,0) for _,_,e in batch],dtype=np.int64)
            logits=self.session.run(None,feed)[0]
            if logits.shape!=(len(batch),3) or not np.isfinite(logits).all():raise ValueError("invalid model output")
            logits=logits.astype(np.float64);p=np.exp(logits-logits.max(axis=1,keepdims=True));p/=p.sum(axis=1,keepdims=True)
            for (idx,direction,_),row in zip(batch,p):results[idx][direction]={label:float(x) for label,x in zip(LABELS,row)}
        return results

def review(row):
    """Conservative, uncalibrated agreement rule; never plagiarism classification."""
    if row["status"]!="ok":return "inconclusive"
    def decide(d):
        ranked=sorted(d,key=d.get,reverse=True)
        return ranked[0] if d[ranked[0]]-d[ranked[1]]>=.15 else None
    a,b=decide(row["forward"]),decide(row["reverse"])
    if a!=b or a is None:return "inconclusive"
    return {"entailment":"possible_equivalence","neutral":"neutral_relation","contradiction":"possible_contradiction"}[a]
