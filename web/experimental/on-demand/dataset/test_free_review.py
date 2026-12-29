import json,pathlib,os,unittest
import numpy as np
from free_review import load,features,decision,clean,weights
ROOT=pathlib.Path(os.environ.get('PLAGIA_V02_DATASET',pathlib.Path(__file__).resolve().parent.parent/'v02'/'dataset'))
class FreeTests(unittest.TestCase):
 def test_identifier_mask(self):self.assertEqual(clean('INCREASE-01'),clean('RANKING-04'))
 def test_abstain(self):self.assertIsNone(decision(np.array([.9,.05,.05]),np.array([.05,.9,.05]),['entailment','neutral','contradiction'],['entailment','neutral','contradiction']))
 def test_low_confidence(self):self.assertIsNone(decision(np.array([.6,.3,.1]),np.array([.9,.05,.05]),['entailment','neutral','contradiction'],['entailment','neutral','contradiction']))
 def test_symmetric_features(self):
  a={'a':'Não foram observados 20 resultados.','b':'Foram observados 20 resultados.','lang_a':'pt','lang_b':'pt'}
  b={'a':a['b'],'b':a['a'],'lang_a':'pt','lang_b':'pt'}
  np.testing.assert_array_equal(features([a]),features([b]))
 @unittest.skipUnless((ROOT/'manifest.json').exists(),'private dataset needed')
 def test_data_partition(self):
  d,c=load(ROOT);self.assertTrue(all(x['split']!='holdout' for x in d['train']+d['validation']+c))
  tr={f for r in d['train'] for f in (r['family_a'],r['family_b'])};va={f for r in d['validation'] for f in (r['family_a'],r['family_b'])}
  self.assertFalse(tr&va);self.assertEqual(len(d['train'])+len(d['validation'])+len(c),2786)
  self.assertTrue(all(x['synthetic'] or x['label_origin']=='verified_exact_text' for x in d['train']+d['validation']))
  w=weights(d['train']);self.assertTrue(np.isfinite(w).all());self.assertAlmostEqual(float(w.sum()),len(d['train']))
if __name__=='__main__':unittest.main()
