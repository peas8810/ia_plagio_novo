import {NextResponse} from 'next/server';import {edge,edgeError} from '../../../lib/server-auth';
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'no-store'}});
export async function GET(req:Request){try{return reply(await edge(req,'history'))}catch(e){const a=edgeError(e);return reply({error:a.message},a.status)}}
export async function POST(req:Request){try{return reply(await edge(req,'save',await req.json()))}catch(e){const a=edgeError(e);return reply({error:a.message},a.status)}}