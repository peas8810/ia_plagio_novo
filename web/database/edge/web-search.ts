// External web retrieval: public search terms only; never send the manuscript.
// No arbitrary URL fetching by our server. Raw extraction is performed by the provider.
export async function searchPublicWeb(query:string,key:string,fetcher:typeof fetch=fetch){
 const endpoint='https://api.tavily.com/search';
 if(!key||query.trim().length<3||query.length>180)return {works:[],providers:[{name:'Tavily Web',status:'unavailable'}]};
 try{
  const res=await fetcher(endpoint,{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({query:query.trim(),search_depth:'basic',max_results:12,include_raw_content:'text',include_answer:false,auto_parameters:false}),signal:AbortSignal.timeout(18000)});
  if(!res.ok)throw Error('provider unavailable');
  const data=await res.json();if(!Array.isArray(data.results))throw Error('invalid response');
  const seen=new Set<string>();const works=[];
  for(const item of data.results.slice(0,12)){
   if(!item||typeof item.url!=='string')continue;let link:URL;try{link=new URL(item.url)}catch{continue}
   if(!['https:','http:'].includes(link.protocol)||link.username||link.password)continue;link.hash='';const url=link.href;if(seen.has(url))continue;seen.add(url);
   const raw=typeof item.raw_content==='string'?item.raw_content.trim():'';
   // Snippets and AI answers are never used as full-text evidence.
   works.push({doi:'WEB:'+url,title:typeof item.title==='string'?item.title.slice(0,500):link.hostname,journal:link.hostname,year:null,abstract:raw.slice(0,100000),url,provider:'Tavily Web',textScope:'web_extracted' as const,downloadStatus:raw.length>=40?'extracted':'no_text',truncated:raw.length>100000});
  }
  return {works,providers:[{name:'Tavily Web',status:'ok'}]};
 }catch{return {works:[],providers:[{name:'Tavily Web',status:'unavailable'}]}}
}
