import collections,json,os,pathlib,tempfile,unittest
import review,blind_review,review_campaign,train_nli,release_gate,predict_holdout
BASE=pathlib.Path(os.environ.get('PLAGIA_V02_DATASET',pathlib.Path(__file__).resolve().parent.parent/'v02'/'dataset'))
INITIAL=BASE.parent/'review_batch_train'
class GateUnit(unittest.TestCase):
 def test_empty_gate(self):
  r=release_gate.gate({}, {}, {});self.assertFalse(r['pilot_gate_passed']);self.assertFalse(r['production_release_authorized'])
 def test_sparse_perfect_fails(self):
  t={'a':{'target':'possible_equivalence','label':'paraphrase','pt':True,'synthetic':False}}
  r=release_gate.gate(t,{'a':'inconclusive'},{'a':'possible_equivalence'});self.assertFalse(r['pilot_gate_passed'])
 def test_wrong_predictions_rejected(self):
  with self.assertRaises(ValueError):release_gate.score({}, {'x':'possible_equivalence'})
 def test_good_fixture_improvement(self):
  t={};candidate={};baseline={}
  for k,label,signal in [('p','paraphrase','possible_equivalence'),('c','contradiction','possible_contradiction'),('n','independent','neutral_relation')]:
   for j in range(40):
    i=f'{k}-{j}';t[i]={'target':signal,'label':label,'pt':True,'synthetic':False};candidate[i]=signal;baseline[i]='inconclusive'
  r=release_gate.gate(t,baseline,candidate);self.assertTrue(r['pilot_gate_passed']);self.assertFalse(r['production_release_authorized'])
  candidate['c-0']='possible_equivalence';self.assertFalse(release_gate.gate(t,baseline,candidate)['pilot_gate_passed'])
 def test_abstention(self):
  labs=['entailment','neutral','contradiction'];self.assertEqual(predict_holdout.pair_signal([.8,.1,.1],[.8,.1,.1],labs),'possible_equivalence')
  self.assertEqual(predict_holdout.pair_signal([.8,.1,.1],[.1,.8,.1],labs),'inconclusive')
@unittest.skipUnless((BASE/'manifest.json').exists() and (INITIAL/'batch.json').exists(),'private dataset required')
class CampaignIntegration(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  cls.tmp=tempfile.TemporaryDirectory();cls.out=pathlib.Path(cls.tmp.name);cls.c=cls.out/'campaign';review_campaign.create(BASE,INITIAL,cls.c)
 @classmethod
 def tearDownClass(cls):cls.tmp.cleanup()
 def test_all_3000_unique(self):
  r=json.loads((self.c/'registry.json').read_text());ids=[i for b in r['batches'] for i in b['pair_ids']]
  self.assertEqual(len(ids),3000);self.assertEqual(len(set(ids)),3000);self.assertEqual(len(r['batches']),13)
 def test_empty_readiness(self):
  _,r=train_nli.prepare(BASE,BASE/'review_queue.csv',set());self.assertFalse(r['ready']);self.assertEqual(r['train']['eligible'],0);self.assertEqual(r['validation']['eligible'],0)
 def test_no_holdout_export(self):self.assertEqual(release_gate.truth(BASE,BASE/'review_queue.csv',set()),{})
 def test_consolidate_empty(self):
  out=self.out/'empty.csv';r=review_campaign.consolidate(BASE,self.c/'registry.json',[],[],out);self.assertEqual(r['agreed_by_split'],{})
  self.assertEqual(review.approved(BASE,out,set(),'train')[0],[])
 def test_fixture_approved_and_duplicates(self):
  b=self.c/'train-01';files=[self.out/'fixture-a.csv',self.out/'fixture-b.csv'];rows=[blind_review.readcsv(b/'reviewer_A.csv'),blind_review.readcsv(b/'reviewer_B.csv')];i=rows[0][0]['pair_id']
  for path,rr in zip(files,rows):
   next(r for r in rr if r['pair_id']==i)['label']='paraphrase';blind_review.writecsv(path,blind_review.FIELDS,rr)
  sub={'batch_id':'train-01','first':str(files[0]),'second':str(files[1]),'reviewer_ids':['fixture-A','fixture-B']}
  with self.assertRaises(ValueError):review_campaign.consolidate(BASE,self.c/'registry.json',[sub,sub],['fixture-A','fixture-B'],self.out/'bad.csv')
  r=review_campaign.consolidate(BASE,self.c/'registry.json',[sub],['fixture-A','fixture-B'],self.out/'good.csv');self.assertEqual(r['agreed_by_split'],{'train':1})
  _,report=train_nli.prepare(BASE,self.out/'good.csv',{'fixture-A','fixture-B'});self.assertFalse(report['ready'])
if __name__=='__main__':unittest.main()
