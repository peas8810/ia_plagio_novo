import json,pathlib,tempfile,unittest,os,sqlite3
from unittest.mock import patch
import ollama_campaign as c
ROOT=pathlib.Path(os.environ.get('PLAGIA_V02_DATASET',pathlib.Path(__file__).resolve().parent.parent/'v02'/'dataset'))
class Tests(unittest.TestCase):
 def test_checkpoint_mismatch(self):
  with tempfile.TemporaryDirectory() as td:
   p=pathlib.Path(td)/'x.sqlite';db=c.connect(p,'a',{'a':'1','b':'2'});db.close()
   with self.assertRaises(ValueError):c.connect(p,'b',{'a':'1','b':'2'})
 def test_batch_bounds(self):
  s={'a':{'text':'a'*200},'b':{'text':'b'*200}};r={'source_a':'a','source_b':'b'}
  self.assertEqual([len(x) for x in c.batches([r]*7,s,3,1800)],[3,3,1])
 def test_reverse_and_no_candidate_label(self):
  s={'a':{'text':'A oração tem 20 unidades.','language':'pt'},'b':{'text':'B tem 20 unidades.','language':'pt'}};x={'pair_id':'i','source_a':'a','source_b':'b','proposed_label':'secret'}
  def mock(base,path,data):
   payload=json.loads(data['messages'][1]['content']);self.assertEqual(payload['a'],s['b']['text']);self.assertNotIn('proposed_label',payload)
   return {'done':True,'done_reason':'stop','model':'model','message':{'content':json.dumps({'id':'P1','label':'paraphrase','quote_a':'20 unidades','quote_b':'20 unidades','note':'fixture'})}}
  with patch('ai_consensus.request_local',side_effect=mock):r,_=c.infer_batch('local','model',[x],s,'B')
  self.assertEqual(r['i'][1],'ok')
 @unittest.skipUnless((ROOT/'manifest.json').exists(),'private dataset required')
 def test_full_coverage_and_isolation(self):
  s,p=c.get_data(ROOT)
  with tempfile.TemporaryDirectory() as td:
   q=pathlib.Path(td);db=c.connect(q/'c.sqlite',c.digest_file(ROOT/'manifest.json'),{'a':'1','b':'2'});db.execute("insert into meta values ('model_order','[\"a\",\"b\"]')");db.commit();db.close()
   r=c.export(ROOT,q/'c.sqlite',q/'result');self.assertEqual(r['total_pairs'],3000)
   rows=[json.loads(x) for x in (q/'result'/'holdout.jsonl').read_text().splitlines()];self.assertEqual(len(rows),214);self.assertTrue(all(x['evaluation_only'] and not x['distillation_candidate'] for x in rows))
   self.assertEqual(sum(v for k,v in r['counts'].items() if k.endswith('verified_literal_rule')),420)
   self.assertEqual(sum(v for k,v in r['counts'].items() if k.endswith('pending_model_reviews')),2580)
if __name__=='__main__':unittest.main()
