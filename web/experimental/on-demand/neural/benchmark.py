"""Descriptive small authored control set, not a representative accuracy benchmark."""
import argparse,json,time,platform
from pathlib import Path
import numpy as np
from encoder import E5Encoder,MANIFEST
def main():
    p=argparse.ArgumentParser();p.add_argument("model");p.add_argument("--output");a=p.parse_args()
    cases=json.loads(Path(__file__).with_name("benchmark_cases.json").read_text())
    fields=["source","paraphrase","en","es","hard"]
    texts=[c[k] for c in cases for k in fields]
    start=time.perf_counter();enc=E5Encoder(a.model);load=time.perf_counter()-start
    t=time.perf_counter();v=enc.encode(texts);elapsed=time.perf_counter()-t
    assert v.shape==(len(texts),384) and np.allclose(np.linalg.norm(v,axis=1),1,atol=1e-5)
    repeat=enc.encode([c["source"] for c in cases]);assert np.allclose(np.linalg.norm(repeat,axis=1),1,atol=1e-5)
    source_idx=[i*5 for i in range(len(cases))];hard_idx=[i*5+4 for i in range(len(cases))]
    candidates=source_idx+hard_idx
    scores={"literal":[],"paraphrase":[],"en":[],"es":[],"hard":[],"unrelated":[],"contradictory":[]}
    details=[];top1={k:0 for k in fields[1:4]};top3=top1.copy();beat=top1.copy()
    for i,c in enumerate(cases):
        s=source_idx[i];scores["literal"].append(float(v[s]@repeat[i]));scores["hard"].append(float(v[s]@v[hard_idx[i]]));scores["unrelated"].append(float(v[s]@v[source_idx[(i+5)%len(cases)]]))
        for off,key in enumerate(fields[1:4],1):
            sims=v[candidates]@v[s+off];order=np.argsort(-sims,kind="stable");rank=int(np.where(order==i)[0][0])+1
            positive=float(sims[i]);negative=float(sims[len(cases)+i]);scores[key].append(positive)
            top1[key]+=rank==1;top3[key]+=rank<=3;beat[key]+=positive>negative
            details.append({"id":c["id"],"kind":key,"rank":rank,"positive":round(positive,6),"same_topic_negative":round(negative,6)})
    # Same meaning versus explicitly inverted outcome: expected danger, not a pass criterion.
    contradictions=[
      ("A intervenção reduziu a pressão medida no grupo experimental.","A intervenção aumentou a pressão medida no grupo experimental."),
      ("O tratamento não alterou a concentração de nitrogênio no solo.","O tratamento alterou a concentração de nitrogênio no solo."),
      ("Os módulos ventilados produziram mais energia que os módulos sem ventilação.","Os módulos ventilados produziram menos energia que os módulos sem ventilação.")]
    cv=enc.encode([x for pair in contradictions for x in pair]);scores["contradictory"]=[float(cv[i]@cv[i+1]) for i in range(0,len(cv),2)]
    report={"model":MANIFEST["repository"],"revision":MANIFEST["revision"],"variant":MANIFEST["variant"],"device":"CPU","dimension":384,"groups":len(cases),"retrieval_candidates":len(candidates),"queries":len(details),"embeddings":len(texts),"load_seconds":round(load,3),"encode_seconds":round(elapsed,3),"texts_per_second":round(len(texts)/elapsed,3),"cosine_summary":{k:{"n":len(a),"mean":round(float(np.mean(a)),6),"min":round(min(a),6),"max":round(max(a),6)} for k,a in scores.items()},"retrieval_top1":top1,"retrieval_top3":top3,"correct_source_beats_same_topic_negative":beat,"details":details,"limitations":"Authored synthetic examples, not a production accuracy estimate. Cosine is not plagiarism probability; contradictory pairs may score high."}
    out=json.dumps(report,indent=2,ensure_ascii=False);print(out)
    if a.output:Path(a.output).write_text(out+"\n")
if __name__=="__main__":main()
