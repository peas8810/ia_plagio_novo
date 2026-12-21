const stop=new Set('para como sobre entre pelos pelas porque quando neste nesta foram este esta isso esse essa mais muito também sendo seus suas dos das uma uns umas que com por não são cada após antes mesmo ainda apenas durante através segundo assim outros outras todos todas estudos estudo análise resultados objetivo objetivos método métodos metodologia pesquisa artigo artigos revista referências referência conclusão conclusões introdução resumo palavras chave dados trabalho trabalhos presente realizado realizada brasil the and for with from this that were have has are of in to is these those using used based study studies research results analysis methods method paper journal abstract keywords introduction conclusion findings data between through their there which such also more than into about after before during'.split(' '));
export function researchQuery(text){
 const body=String(text).split(/^\s*(?:referências(?: bibliográficas)?|references|bibliografía)\s*$/imu)[0].slice(0,100000);
 const head=body.split(/\r?\n/).slice(0,25).join('\n');
 const explicit=head.match(/(?:palavras[\s-]*chave|keywords|palabras[\s-]*clave)\s*[:–-]\s*([^\n]{3,160})/iu)?.[1]||'';
 const words=s=>Array.from(s.normalize('NFKC').toLowerCase().matchAll(/\p{L}{4,}/gu),x=>x[0]).filter(w=>!stop.has(w));
 const scores=new Map(),add=(w,n)=>scores.set(w,(scores.get(w)||0)+n);
 // Balance four regions so one repetitive paragraph cannot dominate a manuscript.
 const terms=words(body),chunk=Math.max(1,Math.ceil(terms.length/4));
 for(let i=0;i<terms.length;i+=chunk){
  const counts=new Map();for(const w of terms.slice(i,i+chunk))counts.set(w,(counts.get(w)||0)+1);
  for(const [w,n] of counts)add(w,Math.min(4,n)+3);
 }
 for(const w of new Set(words(head.slice(0,2000))))add(w,4);
 for(const w of new Set(words(explicit)))add(w,25);
 return [...scores].sort((a,b)=>b[1]-a[1]).slice(0,5).map(x=>x[0]).join(' ').slice(0,180);
}
