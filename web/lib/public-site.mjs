// Canonical public base path. Values come only from server configuration.
export const legacyWorkerUrl='https://plagio.peas8810.workers.dev/plagio';
export const legacyEmailUrl='https://plagia-six.vercel.app/plagio';
export function publicSiteUrl(configured, fallback=legacyWorkerUrl){
  const url=new URL(configured||fallback);
  if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash||url.pathname.replace(/\/$/,'')!=='/plagio')throw Error('INVALID_AUTH_REDIRECT');
  url.pathname='/plagio';
  return url.toString();
}
export function reportValidationUrl(publicUrl,code,lang){
  const url=new URL(publicSiteUrl(publicUrl)+'/validar');
  url.searchParams.set('codigo',String(code));
  url.searchParams.set('lang',String(lang));
  return url.toString();
}
