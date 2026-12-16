// Provider-neutral adapter. Use only with a gateway implementing PAYMENT_ADAPTER.md.
import {createClient} from 'npm:@supabase/supabase-js@2.117.2';
import {cors,json,secret,secureURL} from '../_shared/http.ts';
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response(null,{headers:cors});
 if(req.method!=='POST')return json({error:'POST required'},405);
 try{
  const authorization=req.headers.get('Authorization');if(!authorization?.startsWith('Bearer '))return json({error:'Authentication required'},401);
  const url=secret('SUPABASE_URL'),key=secret('SUPABASE_ANON_KEY');
  const user=createClient(url,key,{global:{headers:{Authorization:authorization}},auth:{persistSession:false}});
  const {data:auth,error:authError}=await user.auth.getUser();if(authError||!auth.user)return json({error:'Invalid session'},401);
  const gateway=secureURL(secret('PAYMENT_GATEWAY_URL')),gatewayKey=secret('PAYMENT_GATEWAY_TOKEN');
  const body=await req.json();
  const {data:intent,error}=await user.rpc('ac_customer_payment_start',{p_kind:body.kind,p_target:body.target_id,p_key:body.request_key,p_mode:'gateway'});if(error)return json({error:error.message},400);
  if(intent.status!=='created')return json({intent});
  const response=await fetch(gateway,{method:'POST',headers:{'Authorization':`Bearer ${gatewayKey}`,'Content-Type':'application/json','Idempotency-Key':intent.id},body:JSON.stringify({intent_id:intent.id,amount_minor:intent.amount_minor,currency:intent.currency,callback_url:`${url}/functions/v1/customer-payment-webhook`}),signal:AbortSignal.timeout(20000)});
  if(!response.ok)return json({error:'Checkout could not start. Retry with the same request.'},502);
  const receipt=await response.json();const checkout=secureURL(receipt.checkout_url);if(typeof receipt.reference!=='string'||receipt.reference.length<3||receipt.reference.length>200)throw Error('Invalid gateway reference');
  const allowed=secret('PAYMENT_CHECKOUT_HOSTS').split(',').map(s=>s.trim());if(!allowed.includes(new URL(checkout).hostname))throw Error('Checkout host is not configured');
  const admin=createClient(url,secret('SUPABASE_SERVICE_ROLE_KEY'),{auth:{persistSession:false}});
  const {data:updated,error:saveError}=await admin.from('ac_customer_payment_intents').update({gateway_reference:receipt.reference,checkout_url:checkout,status:'pending'}).eq('id',intent.id).eq('status','created').select('*').maybeSingle();if(saveError)throw saveError;
  if(updated)return json({intent:updated});const {data:current,error:readError}=await admin.from('ac_customer_payment_intents').select('*').eq('id',intent.id).single();if(readError)throw readError;return json({intent:current});
 }catch{return json({error:'Payment could not start. Check the server adapter configuration and retry.'},500);}
});
