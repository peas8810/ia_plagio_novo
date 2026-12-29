"""Report regression, blind campaign coverage, and reasons to block official learning."""
import argparse,collections,json,os,pathlib,sqlite3
import numpy as np,joblib
from sklearn.metrics import classification_report
from audit_train import audit,feat
from train_refinements import authored_controls
from campaign import export
from calibration_checks import setup,summary
from calibrate_ollama import LABELS
def run(root,controls,dbpath,calpath,out,prev_report,new_report,prev_model,new_model):
 rows,dat,s,p=audit(root);eligible=[r for r in rows if r['status']=='requires_semantic_review'];d=sqlite3.connect(dbpath)
 hashes=json.loads(d.execute("select value from meta where key='models'").fetchone()[0])
 out.mkdir(parents=True,exist_ok=True)
 report=export(d,eligible,hashes,out);d.close()
 cd,cr=setup(root,calpath,s,p,hashes);cal=summary(cd,cr,out/'calibration.json',hashes);cd.close()
 old=json.loads(prev_report.read_text());new=json.loads(new_report.read_text())['relation_refinement']
 extra=[r for r in authored_controls(s,p,controls) if r['split']=='validation']
 x=feat(extra);gold=[r['label'] for r in extra]
 diagnostic={}
 for name,f in [('v07',prev_model),('v08',new_model)]:
  m=joblib.load(f)['model'];pr=m.predict(x);diagnostic[name]={'n':len(gold),'correct':int(sum(a==b for a,b in zip(gold,pr))),'false_equivalence_on_contradiction':int(sum(a=='contradiction' and b=='equivalent' for a,b in zip(gold,pr)))}
 old_acc=old['classification_report']['accuracy'];new_acc=new['classification_report']['accuracy'];old_err=old['false_equivalence_on_contradiction'];new_err=new['false_equivalence_on_contradiction']
 regression=new_acc<old_acc or new_err>old_err
 result={'campaign':report,'calibration':cal,'candidate_regression':regression,'old_accuracy':old_acc,'new_accuracy':new_acc,'old_false_equivalence':old_err,'new_false_equivalence':new_err,'additional_authored_validation_diagnostic':diagnostic,'retained_experimental_model':'v07' if regression else 'v08_pending_review','official_training_authorized':False,'production_authorized':False,'reasons':['Categorical votes are diagnostic only, lack independently verified source evidence.','Neither coverage nor model agreement proves academic integrity.','The frozen holdout remains outside training.']}
 if not report['complete']:result['reasons'].append('Dual review coverage incomplete.')
 if not cal['exploratory_quality_gate']:result['reasons'].append('Expanded control gate not passed or incomplete.')
 if regression:result['reasons'].append('The candidate relation network regressed on the existing validation set.')
 tmp=out/'quality_gate.tmp';tmp.write_text(json.dumps(result,indent=2)+'\n');os.replace(tmp,out/'quality_gate.json');return result
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('--dataset',type=pathlib.Path,required=True);p.add_argument('--controls',type=pathlib.Path,required=True);p.add_argument('--db',type=pathlib.Path,required=True);p.add_argument('--calibration-db',type=pathlib.Path,required=True);p.add_argument('--out',type=pathlib.Path,required=True);p.add_argument('--previous-report',type=pathlib.Path,required=True);p.add_argument('--new-report',type=pathlib.Path,required=True);p.add_argument('--previous-model',type=pathlib.Path,required=True);p.add_argument('--new-model',type=pathlib.Path,required=True);a=p.parse_args();r=run(a.dataset,a.controls,a.db,a.calibration_db,a.out,a.previous_report,a.new_report,a.previous_model,a.new_model);print(json.dumps(r,indent=2))
