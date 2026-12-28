"""Append candidate pairs from a verified v0.1 snapshot; never touch frozen holdout."""
import argparse, collections, hashlib, json, pathlib, re
import build, review

# Distinct relation templates. Each scenario and every variant stays within
# the same template family. All scenarios are fictional, not reported studies.
FAMILIES = {
 'increase': ('train', [
  'No ensaio fictício {id}, o índice de absorção passou de {a} para {b} unidades após a intervenção; a medição foi repetida {n} vezes.',
  'Após a intervenção, registrou-se aumento do índice de absorção de {a} a {b} unidades no ensaio hipotético {id}, com {n} repetições.',
  'O experimento simulado {id} registrou {n} medidas repetidas: o indicador de absorção, inicialmente {a}, atingiu {b} unidades após a intervenção.',
  'In fictional trial {id}, the absorption index rose from {a} to {b} units after intervention; measurement was repeated {n} times.',
  'En el ensayo ficticio {id}, el índice de absorción pasó de {a} a {b} unidades tras la intervención; la medición se repitió {n} veces.',
  'No ensaio fictício {id}, o índice de absorção caiu de {b} para {a} unidades após a intervenção; a medição foi repetida {n} vezes.',
  'No ensaio fictício {id}, o índice de absorção permaneceu em {a} unidades após a intervenção; a medição foi repetida {n} vezes.',
  'A medição do índice de absorção foi repetida {n} vezes no ensaio hipotético {id}.',
  'No ensaio fictício {id}, também se discutiu a calibração do instrumento usado para medir absorção.']),
 'null': ('train', [
  'Na simulação {id}, os grupos A e B apresentaram a mesma média de {a} unidades para o indicador de rendimento; cada grupo continha {n} observações.',
  'A média de rendimento foi idêntica nos dois grupos da simulação {id}: {a} unidades, com {n} observações por grupo.',
  'Com {n} registros em cada um dos grupos A e B, a simulação {id} encontrou rendimento médio de {a} unidades em ambos.',
  'In simulation {id}, groups A and B had the same mean yield index of {a} units; each group contained {n} observations.',
  'En la simulación {id}, los grupos A y B presentaron la misma media de {a} unidades para el indicador de rendimiento; cada grupo contenía {n} observaciones.',
  'Na simulação {id}, a média do grupo A foi {a} e a do B foi {b} unidades; cada grupo continha {n} observações.',
  'Na simulação {id}, o grupo A apresentou média de {b} e o B de {a} unidades; cada grupo continha {n} observações.',
  'Cada um dos grupos da simulação {id} continha {n} observações.',
  'A simulação {id} também empregou um procedimento de registro das observações de rendimento.']),
 'ranking': ('train', [
  'No cenário hipotético {id}, o material X resistiu a {b} ciclos e o material Y a {a} ciclos; ambos foram avaliados pelo mesmo protocolo.',
  'Sob protocolo idêntico, X superou Y em resistência cíclica no cenário fictício {id}: {b} frente a {a} ciclos.',
  'A comparação simulada {id} submeteu os materiais ao mesmo método e obteve {a} ciclos para Y contra {b} para X.',
  'In hypothetical scenario {id}, material X withstood {b} cycles and material Y withstood {a}; both were assessed using the same protocol.',
  'En el escenario hipotético {id}, el material X resistió {b} ciclos y el Y resistió {a}; ambos se evaluaron con el mismo protocolo.',
  'No cenário hipotético {id}, o material X resistiu a {a} ciclos e o Y a {b}; ambos foram avaliados pelo mesmo protocolo.',
  'No cenário hipotético {id}, X e Y resistiram igualmente a {a} ciclos sob o mesmo protocolo.',
  'Os materiais X e Y foram avaliados pelo mesmo protocolo no cenário fictício {id}.',
  'A comparação simulada {id} descreveu também como os materiais foram acondicionados antes do teste.']),
 'condition': ('train', [
  'No estudo simulado {id}, a resposta foi detectada apenas sob a condição C, e não sob D; foram utilizados {n} registros em cada condição.',
  'Com {n} registros por condição, o estudo fictício {id} observou resposta em C, mas nenhuma em D.',
  'A detecção da resposta na simulação {id} ficou restrita a C; D não apresentou resposta, e cada condição reuniu {n} registros.',
  'In simulated study {id}, the response was detected only under condition C, not D; {n} records were used in each condition.',
  'En el estudio simulado {id}, la respuesta se detectó solo bajo la condición C, no bajo D; se utilizaron {n} registros en cada condición.',
  'No estudo simulado {id}, a resposta foi detectada apenas sob D, e não sob C; foram utilizados {n} registros em cada condição.',
  'No estudo simulado {id}, a resposta foi detectada sob C e D; foram utilizados {n} registros em cada condição.',
  'O estudo simulado {id} usou {n} registros para cada condição.',
  'O estudo simulado {id} descreveu os critérios para registrar a resposta nas duas condições.']),
 'correlation': ('validation', [
  'No conjunto fictício {id}, a correlação entre as variáveis U e V foi positiva (r=0.{a:02}); foram analisados {n} registros, sem inferência causal.',
  'A análise de {n} registros hipotéticos em {id} indicou associação positiva entre U e V (r=0.{a:02}), mas não concluiu causalidade.',
  'Sem atribuir causalidade, a simulação {id} encontrou coeficiente de correlação +0.{a:02} entre U e V a partir de {n} registros.',
  'In fictional dataset {id}, the correlation between U and V was positive (r=0.{a:02}); {n} records were analysed, without causal inference.',
  'En el conjunto ficticio {id}, la correlación entre U y V fue positiva (r=0.{a:02}); se analizaron {n} registros, sin inferencia causal.',
  'No conjunto fictício {id}, a correlação entre U e V foi negativa (r=-0.{a:02}); foram analisados {n} registros, sem inferência causal.',
  'No conjunto fictício {id}, a correlação entre U e V foi nula (r=0); foram analisados {n} registros, sem inferência causal.',
  'A análise hipotética {id} utilizou {n} registros e não fez inferência causal.',
  'O conjunto fictício {id} descreveu a codificação das variáveis U e V.']),
 'scope': ('validation', [
  'Na revisão fictícia {id}, foram incluídos somente {n} documentos do período de {y} a {z}; publicações anteriores a {y} foram excluídas.',
  'O recorte temporal da revisão hipotética {id} foi de {y} a {z}, abrangendo {n} documentos e excluindo trabalhos anteriores a {y}.',
  'A equipe simulada {id} selecionou {n} documentos publicados entre {y} e {z}, sem incluir publicações anteriores a {y}.',
  'Fictional review {id} included only {n} documents from {y} to {z}; publications before {y} were excluded.',
  'En la revisión ficticia {id}, se incluyeron solo {n} documentos del período de {y} a {z}; se excluyeron publicaciones anteriores a {y}.',
  'Na revisão fictícia {id}, foram incluídos documentos anteriores a {y} e excluídas as publicações de {y} a {z}.',
  'Na revisão fictícia {id}, nenhum dos {n} documentos incluídos foi publicado entre {y} e {z}.',
  'A revisão fictícia {id} selecionou {n} documentos.',
  'Na revisão fictícia {id}, também foram descritos os procedimentos de busca bibliográfica.'])
}
VARIANTS=[('paraphrase_candidate','pt'),('paraphrase_candidate','pt'),('translation_candidate','en'),('translation_candidate','es'),('contradiction_candidate','pt'),('contradiction_candidate','pt'),('partial_entailment_candidate','pt'),('same_topic_candidate','pt'),('independent_candidate','pt')]

def expand(root, out):
 old=json.loads((root/'manifest.json').read_text())
 if old['version']!='0.1.0' or old['pairs']!=1554:raise ValueError('unexpected base version')
 for f,h in old['file_sha256'].items():
  if hashlib.sha256((root/f).read_bytes()).hexdigest()!=h:raise ValueError('base integrity mismatch: '+f)
 sources,pairs=review.read_inputs(root);build.validate(sources,pairs)
 base_sources=sources.copy();base_pairs=pairs.copy()
 def new_source(meta,text,lang,variant):
  text=build.norm(text); sid=build.sha(meta['id']+'|'+lang+'|'+variant+'|'+text)[:32]
  row={**meta,'source_id':sid,'text':text,'language':lang,'variant':variant,'text_sha256':build.sha(text)}
  if sid in sources and sources[sid]!=row:raise ValueError('source collision')
  sources[sid]=row;return sid
 def pair(a,b,label,method):
  pid=build.sha('|'.join(sorted((a,b))))[:32]
  if pid in pairs:raise ValueError('pair collision')
  if sources[a]['split']!=sources[b]['split'] or sources[a]['split']=='holdout':raise ValueError('partition violation')
  pairs[pid]={'pair_id':pid,'source_a':a,'source_b':b,'split':sources[a]['split'],'proposed_label':label,'generation_method':method,'mechanically_verified':False,'review_status':'pending_editorial_review','training_eligible':False}
 for k,(split,templates) in FAMILIES.items():
  for i in range(24):
   tag=f'{k.upper()}-{i+1:02}';args={'id':tag,'a':12+i,'b':35+2*i,'n':30+3*i,'y':1990+i,'z':1995+i}
   meta={'id':'authored:v02:'+tag,'family_id':'template:v02:'+k,'title':'Fictional scientific control '+tag,'journal':'synthetic','authors':['PlagIA authored template (AI-generated)'],'url':None,'license':'original_synthetic_control','license_evidence':'fictional template; no real scientific result','origin':'synthetic_control','split':split,'template_family':k}
   texts=[t.format(**args) for t in templates]+[f'Em uma simulação distinta, identificada por Z-{tag}, foram catalogados {args["n"]+7} registros de horários de transporte público.']
   a=new_source(meta,texts[0],'pt','source')
   for j,((label,lang),txt) in enumerate(zip(VARIANTS,texts[1:])):
    b=new_source(meta,txt,lang,'variant-'+str(j));pair(a,b,label,'templated_fictional_semantic_candidate')
 # Actual licensed excerpts: use only existing source text and leave all semantic labels for editorial review.
 eligible=[s for s in base_sources.values() if s['origin']=='published_abstract' and s['split']!='holdout']
 for lang,quota in [('pt',90),('en',30),('es',30)]:
  chosen=0
  for s in sorted((s for s in eligible if s['language']==lang),key=lambda s:build.sha('v02|'+s['source_id'])):
   sentences=[t for t in re.split(r'(?<=[.!?])\s+',s['text']) if 85<=len(t)<=420]
   if len(sentences)<2 or len(set(sentences))<2:continue
   x,y=list(dict.fromkeys(sentences))[:2]
   meta={k:v for k,v in s.items() if k not in {'source_id','text','text_sha256','language','variant'}}
   meta.update(origin='licensed_abstract_excerpt',derivative_of=s['source_id'],modifications='verbatim extract from licensed published abstract')
   a=new_source(meta,x,lang,'v02-excerpt-1')
   if chosen%2==0:pair(s['source_id'],a,'partial_entailment_candidate','licensed_excerpt_vs_full_abstract')
   else:
    b=new_source(meta,y,lang,'v02-excerpt-2');pair(a,b,'intra_abstract_candidate','licensed_distinct_sentences_same_abstract')
   chosen+=1
   if chosen==quota:break
  if chosen!=quota:raise ValueError('insufficient valid excerpts for '+lang+': '+str(chosen))
 assert all(sources[k]==v for k,v in base_sources.items()) and all(pairs[k]==v for k,v in base_pairs.items())
 assert {k:v for k,v in pairs.items() if v['split']=='holdout'}=={k:v for k,v in base_pairs.items() if v['split']=='holdout'}
 checks=build.validate(sources,pairs)
 docs={s['id']:s for s in sources.values() if s['origin']=='published_abstract'}
 groups={s['id']:s['family_id'] for s in docs.values()}
 m=build.export(out,sources,pairs,docs,groups,old['snapshot_sha256'])
 additions=[p for k,p in pairs.items() if k not in base_pairs]
 m.update(version='0.2.0',base_version='0.1.0',base_file_sha256=old['file_sha256'],added_pairs=len(additions),new_pairs_by_method=dict(collections.Counter(p['generation_method'] for p in additions)),new_pairs_by_label=dict(collections.Counter(p['proposed_label'] for p in additions)),new_pairs_by_split=dict(collections.Counter(p['split'] for p in additions)),template_families={k:v[0] for k,v in FAMILIES.items()},holdout_preserved=True,limitations=['Template-generated scenarios are correlated, not independent scientific evidence.','Proposed labels are not human ground truth.','Cross-language semantic duplicates not fully ruled out.','No new external articles or approved labels.'])
 (out/'manifest.json').write_text(json.dumps(m,ensure_ascii=False,indent=2)+'\n')
 return m
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('--base',type=pathlib.Path,required=True);p.add_argument('--out',type=pathlib.Path,required=True);a=p.parse_args();print(json.dumps(expand(a.base,a.out),indent=2,ensure_ascii=False))
