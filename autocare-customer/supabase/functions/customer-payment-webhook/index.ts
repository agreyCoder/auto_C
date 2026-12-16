import {createClient} from 'npm:@supabase/supabase-js@2.117.2';
import {json,secret} from '../_shared/http.ts';
Deno.serve(async req=>{
 if(req.method!=='POST')return json({error:'POST required'},405);
 try{
  const raw=await req.text();if(raw.length>16384)return json({error:'Payload too large'},413);
  const stamp=req.headers.get('x-autocare-timestamp')??'',signature=req.headers.get('x-autocare-signature')??'';
  if(!/^\d{10}$/.test(stamp)||Math.abs(Date.now()/1000-Number(stamp))>300||! /^[a-f0-9]{64}$/.test(signature))return json({error:'Invalid signature'},401);
  const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret('PAYMENT_WEBHOOK_SECRET')),{name:'HMAC',hash:'SHA-256'},false,['verify']);
  const bytes=Uint8Array.from(signature.match(/../g)!,x=>parseInt(x,16));
  if(!await crypto.subtle.verify('HMAC',key,bytes,new TextEncoder().encode(`${stamp}.${raw}`)))return json({error:'Invalid signature'},401);
  const p=JSON.parse(raw);if(!Number.isSafeInteger(p.amount_minor)||p.amount_minor<0||!['verified','failed','refunded'].includes(p.status)||typeof p.reference!=='string')return json({error:'Invalid receipt'},400);
  const admin=createClient(secret('SUPABASE_URL'),secret('SUPABASE_SERVICE_ROLE_KEY'),{auth:{persistSession:false}});
  const {error}=await admin.rpc('ac_customer_gateway_receipt',{p_intent:p.intent_id,p_amount:p.amount_minor,p_currency:p.currency,p_reference:p.reference,p_status:p.status});
  if(error)return json({error:'Receipt does not match a confirmed invoice'},409);return json({received:true});
 }catch{return json({error:'Webhook could not be processed'},500);}
});
