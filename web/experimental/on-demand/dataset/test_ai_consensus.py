import json,tempfile,pathlib,unittest,os
import ai_consensus as ai,prepare_distillation as d
ROOT=pathlib.Path(os.environ.get('PLAGIA_V02_DATASET',pathlib.Path(__file__).resolve().parent.parent/'v02'/'dataset'))
class Tests(unittest.TestCase):
 a='A amostra atingiu 20 unidades.';b='O resultado da amostra foi 20 unidades.'
 def row(self,label,quote1,quote2):return {'label':label,'quote_a':quote1,'quote_b':quote2,'note':'fixture'}
 def test_agreement(self):
  a=self.row('paraphrase','20 unidades','20 unidades');self.assertTrue(ai.combine(a,a,self.a,self.b,'m1','m2')['distillation_candidate'])
 def test_distinct(self):
  a=self.row('paraphrase','20 unidades','20 unidades')
  with self.assertRaises(ValueError):ai.combine(a,a,self.a,self.b,'m1','m1')
 def test_dissent(self):
  a=self.row('paraphrase','20 unidades','20 unidades');b=self.row('same_topic','20 unidades','20 unidades')
  r=ai.combine(a,b,self.a,self.b,'m1','m2',('m3',a));self.assertFalse(r['distillation_candidate']);self.assertEqual(r['third_opinion'],'paraphrase')
 def test_unsupported_quote(self):
  a=self.row('paraphrase','fabricado','20 unidades')
  with self.assertRaises(ValueError):ai.combine(a,a,self.a,self.b,'m1','m2')
 def test_exact_guard(self):
  a=self.row('verbatim','20 unidades','20 unidades');self.assertFalse(ai.combine(a,a,self.a,self.b,'m1','m2')['distillation_candidate'])
 def test_no_remote(self):
  with self.assertRaises(ValueError):ai.request_local('https://example.com','/api/tags')
 @unittest.skipUnless((ROOT/'manifest.json').exists(),'private dataset required')
 def test_literal_data(self):
  rows=ai.mechanical(ROOT);self.assertEqual(len(rows),363);self.assertTrue(all(r['split']!='holdout' and not r['human_approved'] for r in rows))
  with tempfile.TemporaryDirectory() as td:
   p=pathlib.Path(td)/'ledger.jsonl';ai.write(p,rows);_,r=d.prepare(ROOT,[p]);self.assertFalse(r['ready_for_experimental_distillation']);self.assertEqual(r['eligible'],363)
   rows[0]['split']='holdout';q=pathlib.Path(td)/'wrong.jsonl';ai.write(q,rows)
   with self.assertRaises(ValueError):d.prepare(ROOT,[q])
if __name__=='__main__':unittest.main()
