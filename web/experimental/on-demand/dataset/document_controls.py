"""Fictional document retrieval controls for fusion smoke-training, not real editorial validation."""
import argparse, hashlib, json, pathlib, random, re, collections
import numpy as np
import integrity_fusion as fusion
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity
TOPICS=['absorção','condutividade','viscosidade','morfologia','rendimento','luminescência','densidade','temperatura','acidez','porosidade','estabilidade','permeabilidade','elasticidade','turbidez','resistência','concentração','dureza','volatilidade','umidade','pressão','difusão','solubilidade','atividade','rugosidade']
def text(topic,identifier,num,variant):
 return f'No controle fictício {identifier}, {topic} apresentou {num} unidades no protocolo {variant}.'
def build_case(topic,fam,split,k,kind,rng):
 id=f'{fam}-{k:03d}';n=rng.randint(20,100);t=[text(topic,id,n+i,chr(65+i)) for i in range(5)]
 independent=[text(topic,id+'-ind',n+11+i,chr(70+i)) for i in range(5)]
 decoy=[text(topic,id+'-decoy',n+21+i,chr(75+i)) for i in range(5)]
 # Query is actual sentence collection; source availability is controlled by construction.
 if kind=='evidence_supported':
  doc=t[:rng.randint(2,5)]+independent[:rng.randint(0,2)];corpus=t+decoy;complete=True
 elif kind=='insufficient_evidence':
  doc=t[:rng.randint(2,5)]+independent[:1];corpus=decoy if k%2 else [];complete=False
 else:
  doc=independent;corpus=t+decoy;complete=True
 if not corpus:
  features=dict.fromkeys(fusion.FEATURES,0.0);features['nli_abstention_rate']=1.0
 else:
  vec=TfidfVectorizer(analyzer='char',ngram_range=(3,5)).fit(doc+corpus)
  sim=cosine_similarity(vec.transform(doc),vec.transform(corpus));top=sim.max(axis=1)
  exact=np.array([d in corpus for d in doc]);candidate=top>=.42
  # No simulated neural NLI votes. Exact-only is an objective proxy and non-exact abstain.
  features={'literal_coverage':float(exact.mean()),'semantic_candidate_coverage':float(candidate.mean()),'retrieval_coverage':float(candidate.mean()),'source_verification_rate':float(exact.sum()/max(1,candidate.sum())),'nli_equivalence_rate':float(exact.mean()),'nli_contradiction_rate':0.,'nli_abstention_rate':float((~exact).mean()),'citation_context_coverage':0.}
  # Incomplete corpus yields zero verified-source rate but do not encode completeness directly.
 return {'case_id':id,'family_id':fam,'split':split,'label':kind,'label_origin':'objective_document_control','features':features,'synthetic':True,'corpus_complete':complete,'document_sentences':doc,'source_sentences':corpus}
def controls():
 rng=random.Random(79);rows=[]
 for i,topic in enumerate(TOPICS):
  split='train' if i<16 else 'validation';fam=f'fictional-fusion-{i:02d}'
  for k in range(18):
   rows.append(build_case(topic,fam,split,k,fusion.LABELS[k%3],rng))
 return rows
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('--out',type=pathlib.Path,required=True);a=p.parse_args()
 rows=controls();report=fusion.train(rows,a.out);report['limitations']=['All cases fictional, not real document evidence.','Features measured on constructed documents; exact match is the only equivalence proxy.','Missing-source and unsupported cases can be observationally indistinguishable.','No release authorization.']
 (a.out/'report.json').write_text(json.dumps(report,indent=2)+'\n')
 with (a.out/'controls.jsonl').open('w') as f:
  for r in rows:f.write(json.dumps(r,ensure_ascii=False)+'\n')
 print(json.dumps(report,indent=2))
