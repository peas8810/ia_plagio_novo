"""Exploratory first-sentence comparison; NOT independent holdout."""
import argparse,json,re,collections,time
from pathlib import Path
from encoder import NLIEncoder,review
p=argparse.ArgumentParser();p.add_argument("model");a=p.parse_args()
cases=json.loads((Path(__file__).parent.parent/"neural/benchmark_cases.json").read_text())
def first(s):return re.split(r"(?<=[.!?])\s+",s)[0]
pairs=[];kinds=[]
for c in cases:
    for k in ["source","paraphrase","en","es","hard"]:
        pairs.append([first(c["source"]),first(c[k])]);kinds.append(k)
m=NLIEncoder(a.model);t=time.perf_counter();rows=m.compare(pairs);elapsed=time.perf_counter()-t
counts={}
for k,row in zip(kinds,rows):counts.setdefault(k,collections.Counter())[review(row)]+=1
print(json.dumps({"summary":counts,"seconds":elapsed},indent=2))
