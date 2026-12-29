import unittest
import integrity_fusion as f
class Tests(unittest.TestCase):
 def test_empty_gate(self):
  _,r=f.readiness([]);self.assertFalse(r['ready']);self.assertFalse(r['production_authorized'])
 def test_missing_sources_abstain(self):
  row={k:.8 for k in f.FEATURES};row['source_verification_rate']=0
  self.assertEqual(f.conservative_result(row,'evidence_supported'),'insufficient_evidence')
 def test_pair_labels_rejected(self):
  r={'case_id':'a','family_id':'f','split':'train','label':'evidence_supported','label_origin':'machine_model_consensus','features':{k:.5 for k in f.FEATURES}}
  with self.assertRaises(ValueError):f.readiness([r])
 def test_leakage(self):
  r={'case_id':'a','family_id':'f','split':'train','label':'evidence_supported','label_origin':'objective_document_control','features':{k:.5 for k in f.FEATURES}}
  with self.assertRaises(ValueError):f.readiness([r,{**r,'case_id':'b','split':'validation'}])
if __name__=='__main__':unittest.main()
