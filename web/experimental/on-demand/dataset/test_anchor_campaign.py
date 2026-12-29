import unittest,json
from unittest.mock import patch
import ollama_anchor_campaign as c
class Tests(unittest.TestCase):
 def test_chunks_exact(self):
  txt='A'*181+'á'*180;self.assertEqual(''.join(c.chunks(txt)),txt)
 def test_anchor_is_extracted_not_reconstructed(self):
  s={'a':{'text':'Amostra 20 unidades.','language':'pt'},'b':{'text':'Amostra 10 unidades.','language':'pt'}}
  x={'pair_id':'i','source_a':'a','source_b':'b','proposed_label':'secret'}
  def mock(base,path,data):
   p=json.loads(data['messages'][1]['content']);self.assertNotIn('proposed_label',p)
   return {'model':'model','done':True,'done_reason':'stop','message':{'content':json.dumps({'id':'P1','label':'contradiction','evidence_a':1,'evidence_b':1})}}
  with patch('ai_consensus.request_local',side_effect=mock):r,_=c.infer_batch('local','model',[x],s,'A')
  self.assertEqual(r['i'][0]['quote_a'],s['a']['text']);self.assertEqual(r['i'][1],'ok')
 def test_out_of_range(self):
  s={'a':{'text':'Amostra 20 unidades.','language':'pt'},'b':{'text':'Amostra 10 unidades.','language':'pt'}}
  x={'pair_id':'i','source_a':'a','source_b':'b'}
  raw={'model':'model','done':True,'done_reason':'stop','message':{'content':json.dumps({'id':'P1','label':'contradiction','evidence_a':99,'evidence_b':1})}}
  with patch('ai_consensus.request_local',return_value=raw):r,_=c.infer_batch('local','model',[x],s,'A')
  self.assertEqual(r['i'][1],'invalid')
if __name__=='__main__':unittest.main()
