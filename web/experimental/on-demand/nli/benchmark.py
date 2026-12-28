"""Authored control set; descriptive results, not production accuracy."""
import argparse,json,time,resource,collections
from pathlib import Path
from encoder import NLIEncoder,review,MANIFEST
p=argparse.ArgumentParser();p.add_argument("model");p.add_argument("--output");p.add_argument("--minilm",action="store_true");a=p.parse_args()
root=Path(__file__).parent
manifest=json.loads((root/"model_manifest_minilm.json").read_text()) if a.minilm else MANIFEST
cases=json.loads((root.parent/"neural/benchmark_cases.json").read_text())
extra=json.loads((root/"benchmark_pairs.json").read_text())
rows=[]
for i,c in enumerate(cases):
    for kind in ("exact","paraphrase","en","es"):
        rows.append((c["id"],kind,[c["source"],c["source"] if kind=="exact" else c[kind]],"equivalence"))
    rows.append((c["id"],"same_topic",[c["source"],c["hard"]],"non_equivalence"))
    rows.append((c["id"],"unrelated",[c["source"],cases[(i+5)%len(cases)]["source"]],"non_equivalence"))
for kind,pairs in extra.items():
    for i,pair in enumerate(pairs):rows.append((str(i+1),kind,pair,"contradiction" if kind=="contradictions" else "non_equivalence"))
t=time.perf_counter();enc=NLIEncoder(a.model,manifest=manifest);load=time.perf_counter()-t;t=time.perf_counter();pred=enc.compare([r[2] for r in rows]);elapsed=time.perf_counter()-t
summary={};details=[]
for (id_,kind,_,expected),out in zip(rows,pred):
    relation=review(out);counts=summary.setdefault(kind,collections.Counter());counts["n"]+=1;counts[relation]+=1
    if expected=="equivalence":counts["desired_signal"]+=relation=="possible_equivalence"
    elif expected=="contradiction":counts["desired_signal"]+=relation=="possible_contradiction"
    else:counts["desired_signal"]+=relation!="possible_equivalence" and relation!="inconclusive";counts["false_equivalence_signal"]+=relation=="possible_equivalence"
    details.append({"id":id_,"kind":kind,"expected":expected,"relation":relation,**out})
result={"model":manifest["repository"],"revision":manifest["revision"],"device":"CPU","pairs":len(rows),"directions":len(rows)*2,"load_seconds":round(load,3),"inference_seconds":round(elapsed,3),"peak_rss_mib":round(resource.getrusage(resource.RUSAGE_SELF).ru_maxrss/1024,1),"summary":summary,"details":details,"limitations":"Small authored controls; two-direction argmax agreement with fixed 0.15 score margin, not calibrated. Neutral is not evidence of independence or originality."}
s=json.dumps(result,ensure_ascii=False,indent=2);print(s)
if a.output:Path(a.output).write_text(s+"\n")
