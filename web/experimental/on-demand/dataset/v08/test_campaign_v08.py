import pathlib, sqlite3, tempfile, unittest
import ai_consensus as ai
from audit_train import audit
from calibration_checks import setup,summary
from campaign import export
from train_refinements import authored_controls
ROOT=pathlib.Path('v02/dataset')
class Tests(unittest.TestCase):
 @classmethod
 def setUpClass(cls):cls.ledger,cls.data,cls.s,cls.p=audit(ROOT);cls.eligible=[r for r in cls.ledger if r['status']=='requires_semantic_review']
 def test_inventory(self):
  self.assertEqual(len(self.eligible),1209);self.assertEqual(sum(r['split']=='holdout' for r in self.eligible),157)
 def test_export_never_promotes(self):
  with tempfile.TemporaryDirectory() as t:
   d=sqlite3.connect(':memory:');d.execute('create table votes(pair_id text,model text,code text,secs real)')
   r=self.eligible[0]
   for model in ['qwen3:4b','granite3.3:8b']:d.execute('insert into votes values(?,?,?,?)',(r['pair_id'],model,'E',1.))
   x=export(d,self.eligible,{},pathlib.Path(t));self.assertEqual(x['paired'],1);self.assertFalse(x['complete']);self.assertFalse(x['production_authorized'])
   text=(pathlib.Path(t)/'ledger.jsonl').read_text();self.assertNotIn('"distillation_candidate": true',text)
 def test_calibration_not_holdout(self):
  with tempfile.TemporaryDirectory() as t:
   d,rows=setup(ROOT,pathlib.Path(t)/'c.sqlite',self.s,self.p,{'a':'test'})
   self.assertEqual(len(rows),60);self.assertTrue(all(r['split']=='validation' for r in rows))
   report=summary(d,rows,pathlib.Path(t)/'report.json',{})
   self.assertFalse(report['exploratory_quality_gate']);self.assertFalse(report['distillation_authorized'])
 def test_verified_authored_controls(self):
  r=authored_controls(self.s,self.p,pathlib.Path('v01/tools/controls.json'));self.assertEqual(len(r),54);self.assertEqual(sum(x['split']=='train' for x in r),42);self.assertFalse(any(x['split']=='holdout' for x in r))
 def test_model_digest_mismatch(self):
  with tempfile.TemporaryDirectory() as t:
   p=pathlib.Path(t)/'c.sqlite';d,_=setup(ROOT,p,self.s,self.p,{'a':'one'});d.close()
   with self.assertRaises(ValueError):setup(ROOT,p,self.s,self.p,{'a':'two'})
if __name__=='__main__': unittest.main()
