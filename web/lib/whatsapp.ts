export function normalizeWhatsApp(value:unknown):string|null{
 if(typeof value!=='string'||value.length>40)return null;
 const s=value.trim();if(!/^\+[0-9\s().-]+$/.test(s))return null;
 const phone='+'+s.slice(1).replace(/\D/g,'');return /^\+[1-9][0-9]{7,14}$/.test(phone)?phone:null;
}
