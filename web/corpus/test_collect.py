import unittest, hashlib
from collect import *
class CollectorTests(unittest.TestCase):
 def test_license(self):
  self.assertEqual(confirmed_license([CCBY,'Copyright author']),CCBY)
  self.assertIsNone(confirmed_license([CCBY,'CC BY-NC']))
  self.assertIsNone(confirmed_license(['https://creativecommons.org/licenses/by-nc/4.0/']))
  self.assertIsNone(confirmed_license(['free access']))
 def test_unicode_chunks(self):
  t=normalized(' '.join(['ciência saúde 😀 café']*200))
  c=chunks(t)
  self.assertEqual(c[0]['start_char'],0)
  self.assertEqual(c[-1]['end_char'],len(t))
  for a in c:self.assertEqual(a['text'],t[a['start_char']:a['end_char']]);self.assertEqual(a['sha256'],sha(a['text']))
  for a,b in zip(c,c[1:]):self.assertLessEqual(b['start_char'],a['end_char'])
 def test_url(self):
  self.assertFalse(allowed_url('https://evil.test/article/view/3'))
  self.assertFalse(allowed_url('https://www.ebi.ac.uk@evil.test/'))
  self.assertIsNone(article_path('https://remunom.ojsbr.com/article/view/1?x=2'))
 def test_doi(self):
  self.assertEqual(norm_doi('https://doi.org/10.1234/ABC'),'10.1234/abc')
  self.assertEqual(norm_doi('invalid'),'')
 def test_jats(self):
  xml=f'<article><front><article-id pub-id-type="doi">10.1234/test</article-id><article-title>Example</article-title><journal-title>Journal</journal-title><contrib contrib-type="author"><name><surname>Silva</surname></name></contrib><license xmlns:xlink="http://www.w3.org/1999/xlink" xlink:href="{CCBY}">CC BY</license></front><body><p>{"texto de ciência "*100}</p><fig><p>excluded</p></fig></body></article>'.encode()
  r=jats_article(xml,{'doi':'10.1234/test','pmcid':'PMC1','pubYear':'2025'})
  self.assertNotIn('excluded',r['text']);self.assertEqual(r['license'],CCBY)
  with self.assertRaises(ValueError):jats_article(xml,{'doi':'10.1234/other','pmcid':'PMC1'})
if __name__=='__main__':unittest.main()
