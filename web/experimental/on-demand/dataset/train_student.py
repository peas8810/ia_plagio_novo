"""Prepare or train experimental distilled NLI student from audited machine ledgers."""
import argparse,collections,json,pathlib
import prepare_distillation as pd
import train_nli
def readiness(root,ledgers):
 rows,report=pd.prepare(root,ledgers);data={'train':[],'validation':[]}
 for r in rows:
  data[r['split']].append(dict(pair_id=r['pair_id'],a=r['text_a'],b=r['text_b'],label=r['label'],family_a=r['family_a'],family_b=r['family_b'],original_label=r['source_label'],synthetic=r['synthetic']))
 train_report={split:{**report[split]} for split in ('train','validation')}
 train_report.update(ready=report['ready_for_experimental_distillation'],policy='machine_pseudolabel_experimental_only',production_authorized=False)
 return data,train_report
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('--dataset',type=pathlib.Path,required=True);p.add_argument('--ledgers',nargs='+',type=pathlib.Path,required=True);p.add_argument('--checkpoint',type=pathlib.Path);p.add_argument('--checkpoint-manifest',type=pathlib.Path);p.add_argument('--out',type=pathlib.Path);p.add_argument('--epochs',type=int,default=1);p.add_argument('--batch-size',type=int,default=2)
 a=p.parse_args();data,report=readiness(a.dataset,a.ledgers);print(json.dumps(report,indent=2))
 if not report['ready']:raise SystemExit(2)
 if a.out:
  if not a.checkpoint or not a.checkpoint_manifest:p.error('trainable checkpoint and verified manifest required')
  train_nli.run(data,report,a.checkpoint,a.checkpoint_manifest,a.out,a.epochs,a.batch_size,'cpu')
