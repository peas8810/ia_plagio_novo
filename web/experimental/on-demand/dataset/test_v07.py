import pathlib, unittest, json
import ai_consensus as ai
from audit_train import audit, synthetic
from document_controls import controls
from diagnose_pending import route
from retrieval_neural import cases
from calibrate_ollama import select
from integrity_fusion import readiness,conservative_result
ROOT=pathlib.Path('v02/dataset')
class V07(unittest.TestCase):
 @classmethod
 def setUpClass(cls):cls.rows,cls.data,cls.s,cls.p=audit(ROOT)
 def test_complete_inventory(self):
  self.assertEqual(len(self.rows),3000);self.assertEqual(len({x['pair_id'] for x in self.rows}),3000)
  self.assertEqual(sum(x['status']=='reproduced_fictional_control' for x in self.rows),1296)
 def test_holdout(self):
  self.assertEqual(sum(x['evaluation_only'] for x in self.rows),214)
  ids={r['pair_id'] for x in self.data.values() for r in x};self.assertFalse(any(r['pair_id'] in ids for r in self.rows if r['evaluation_only']))
 def test_no_weak_label_for_real_nonliteral(self):
  self.assertTrue(all(r['weak_label'] is None for r in self.rows if r['status'] in ('requires_semantic_review','verified_literal_containment')))
 def test_tampered_control(self):
  p=next(x for x in self.p.values() if x['generation_method']=='templated_fictional_semantic_candidate')
  a,b=self.s[p['source_a']],self.s[p['source_b']];self.assertIsNotNone(synthetic(a,b));self.assertIsNone(synthetic(a,{**b,'text':b['text']+' adulterado'}))
 def test_calibration_balanced(self):
  r=select(self.s,self.p);self.assertEqual(len(r),12);self.assertEqual(len(set(x['proposed_label'] for x in r)),6);self.assertTrue(all(x['split']=='validation' for x in r))
 def test_routing_abstains_equivalence(self):
  self.assertIsNone(route({},'equivalent',1));self.assertIsNone(route({},'neutral',.94));self.assertEqual(route({},'neutral',.96),'neutral')
 def test_document_controls(self):
  rows=controls();_,r=readiness(rows);self.assertTrue(r['ready']);self.assertEqual(len(rows),432)
  self.assertTrue(all(x['synthetic'] for x in rows))
 def test_conservative_missing_source(self):
  row=next(r for r in controls() if not r['source_sentences']);self.assertEqual(conservative_result(row['features'],'evidence_supported'),'insufficient_evidence')
 def test_retrieval_partition(self):
  train=cases(self.s,'train');val=cases(self.s,'validation')
  self.assertFalse({r[k] for r in train for k in ('family_a','family_b')}&{r[k] for r in val for k in ('family_a','family_b')})
if __name__=='__main__':unittest.main()
