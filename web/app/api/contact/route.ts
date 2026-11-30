import {NextResponse} from 'next/server';
import {normalizeWhatsApp} from '../../../lib/whatsapp';
import {updateContact,edgeError} from '../../../lib/server-auth';
export async function POST(req:Request){try{const {whatsapp,contactAcknowledged}=await req.json();const phone=normalizeWhatsApp(whatsapp);if(!phone||contactAcknowledged!==true)return NextResponse.json({error:'Informe o WhatsApp com código internacional e confirme a ciência sobre o acompanhamento.'},{status:400});return NextResponse.json(await updateContact(req,phone),{headers:{'Cache-Control':'no-store'}})}catch(e){const a=edgeError(e);return NextResponse.json({error:a.message},{status:a.status})}}
