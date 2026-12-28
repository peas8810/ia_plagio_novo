import collections,csv,json,os,pathlib,tempfile,unittest
import build,review,blind_review,expand_v02
BASE=pathlib.Path(os.environ.get('PLAGIA_V01_DATASET',pathlib.Path(__file__).resolve().parent.parent/'v01'/'dataset'))
@unittest.skipUnless((BASE/'manifest.json').exists(),'private v0.1 fixture required')
class V02Tests(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  cls.temp=tempfile.TemporaryDirectory();cls.root=pathlib.Path(cls.temp.name);cls.out=cls.root/'v02'
  cls.m=expand_v02.expand(BASE,cls.out);cls.s,cls.p=review.read_inputs(cls.out);cls.old_s,cls.old_p=review.read_inputs(BASE)
 @classmethod
 def tearDownClass(cls):cls.temp.cleanup()
 def test_count(self):self.assertEqual((self.m['pairs'],self.m['added_pairs']),(3000,1446))
 def test_prior_records_unchanged(self):
  self.assertTrue(all(self.s[k]==v for k,v in self.old_s.items()));self.assertTrue(all(self.p[k]==v for k,v in self.old_p.items()))
 def test_frozen_holdout(self):self.assertEqual({k:v for k,v in self.p.items() if v['split']=='holdout'},{k:v for k,v in self.old_p.items() if v['split']=='holdout'})
 def test_templates_disjoint(self):
  families=collections.defaultdict(set)
  for s in self.s.values():
   if 'template_family' in s:families[s['template_family']].add(s['split'])
  self.assertEqual(len(families),6);self.assertTrue(all(len(v)==1 and 'holdout' not in v for v in families.values()))
 def test_license_and_leakage(self):self.assertTrue(all(v==0 for v in build.validate(self.s,self.p).values()))
 def test_real_excerpts(self):
  new=[s for k,s in self.s.items() if k not in self.old_s and s['origin']=='licensed_abstract_excerpt']
  self.assertTrue(all(s['text'] in self.old_s[s['derivative_of']]['text'] and s['license']==self.old_s[s['derivative_of']]['license'] for s in new))
 def test_gate_pending(self):self.assertEqual(review.approved(self.out,self.out/'review_queue.csv',set(),'train')[0],[])
 def test_determinism(self):
  other=self.root/'rebuild';m=expand_v02.expand(BASE,other);self.assertEqual(m['file_sha256'],self.m['file_sha256'])
 def test_blind_batch_and_merge(self):
  batch=self.root/'batch';self.assertEqual(blind_review.create(self.out,batch,'train',240),240)
  a=blind_review.readcsv(batch/'reviewer_A.csv');b=blind_review.readcsv(batch/'reviewer_B.csv')
  self.assertNotIn('proposed_label',a[0]);self.assertNotEqual([r['pair_id'] for r in a],[r['pair_id'] for r in b]);self.assertEqual({r['pair_id'] for r in a},{r['pair_id'] for r in b})
  out=self.root/'merged.csv';r=blind_review.merge(self.out,batch/'batch.json',batch/'reviewer_A.csv',batch/'reviewer_B.csv',['fixture-1','fixture-2'],['fixture-1','fixture-2'],out);self.assertEqual(r['agreement_eligible'],0)
  self.assertEqual(review.approved(self.out,out,{'fixture-1','fixture-2'},'train')[0],[])
  a[0]['text_a']='tampered';blind_review.writecsv(batch/'reviewer_A.csv',blind_review.FIELDS,a)
  with self.assertRaises(ValueError):blind_review.merge(self.out,batch/'batch.json',batch/'reviewer_A.csv',batch/'reviewer_B.csv',['fixture-1','fixture-2'],['fixture-1','fixture-2'],self.root/'invalid.csv')
 def test_blind_agreement_fixture(self):
  batch=self.root/'positive-fixture';blind_review.create(self.out,batch,'train',10)
  a=blind_review.readcsv(batch/'reviewer_A.csv');b=blind_review.readcsv(batch/'reviewer_B.csv')
  i=a[0]['pair_id'];a[0]['label']='paraphrase';next(r for r in b if r['pair_id']==i)['label']='paraphrase'
  blind_review.writecsv(batch/'reviewer_A.csv',blind_review.FIELDS,a);blind_review.writecsv(batch/'reviewer_B.csv',blind_review.FIELDS,b)
  out=self.root/'positive-fixture.csv'
  with self.assertRaises(ValueError):blind_review.merge(self.out,batch/'batch.json',batch/'reviewer_A.csv',batch/'reviewer_B.csv',['fixture-1','fixture-1'],['fixture-1'],out)
  r=blind_review.merge(self.out,batch/'batch.json',batch/'reviewer_A.csv',batch/'reviewer_B.csv',['fixture-1','fixture-2'],['fixture-1','fixture-2'],out)
  self.assertEqual(r['agreement_eligible'],1)
  self.assertEqual(len(review.approved(self.out,out,{'fixture-1','fixture-2'},'train')[0]),1)
if __name__=='__main__':unittest.main()
