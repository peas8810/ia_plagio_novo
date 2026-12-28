"""Illustrative CPU load test: 416 repeated authored windows. No network."""
import argparse,json,time,resource
from pathlib import Path
from encoder import E5Encoder
p=argparse.ArgumentParser();p.add_argument("model");a=p.parse_args()
cases=json.loads(Path(__file__).with_name("benchmark_cases.json").read_text())
texts=[" ".join([cases[i%len(cases)]["source"],cases[(i+1)%len(cases)]["paraphrase"],cases[(i+2)%len(cases)]["en"]]) for i in range(416)]
s=time.perf_counter();m=E5Encoder(a.model);load=time.perf_counter()-s;t=time.perf_counter();x=m.encode(texts);elapsed=time.perf_counter()-t
print(json.dumps({"windows":len(texts),"dimensions":x.shape[1],"min_words":min(len(t.split()) for t in texts),"max_words":max(len(t.split()) for t in texts),"load_seconds":round(load,3),"encode_seconds":round(elapsed,3),"peak_rss_mib":round(resource.getrusage(resource.RUSAGE_SELF).ru_maxrss/1024,1)},indent=2))
