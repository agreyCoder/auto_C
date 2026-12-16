import {createClient} from 'npm:@supabase/supabase-js@2.117.2';
import {json,secret} from '../_shared/http.ts';
Deno.serve(async req=>{
 if(req.method!=='POST')return json({error:'POST required'},405);
 try{
  if(req.headers.get('Authorization')!==`Bearer ${secret('CUSTOMER_DISPATCH_SECRET')}`)return json({error:'Trusted scheduler required'},401);
  const db=createClient(secret('SUPABASE_URL'),secret('SUPABASE_SERVICE_ROLE_KEY'),{auth:{persistSession:false}});
  const {error:reminderError}=await db.rpc('ac_customer_reminders');if(reminderError)throw reminderError;
  const {data:jobs,error}=await db.rpc('ac_customer_claim_push',{p_limit:50});if(error)throw error;
  let sent=0,failed=0;
  for(const n of jobs){try{
   const {data:settings,error:sError}=await db.from('ac_customer_settings').select('push_enabled').eq('user_id',n.recipient_id).maybeSingle();if(sError)throw sError;
   const {data:tokens,error:tError}=await db.from('ac_customer_push_tokens').select('token').eq('user_id',n.recipient_id);if(tError)throw tError;
   if(settings?.push_enabled&&tokens?.length){
    const headers:Record<string,string>={'Content-Type':'application/json'};const expoKey=Deno.env.get('EXPO_PUSH_ACCESS_TOKEN');if(expoKey)headers.Authorization=`Bearer ${expoKey}`;
    const response=await fetch('https://exp.host/--/api/v2/push/send',{method:'POST',headers,body:JSON.stringify(tokens.map(t=>({to:t.token,title:n.title,body:n.body,data:{notification_id:n.id},sound:'default'}))),signal:AbortSignal.timeout(15000)});
    if(!response.ok)throw Error('Push service unavailable');const tickets=await response.json();if(tickets.errors?.length||tickets.data?.some((t:{status:string})=>t.status==='error'))throw Error('Push service rejected one or more tokens');
   }
   const {error:saveError}=await db.from('ac_customer_push_outbox').update({status:'sent',last_error:null}).eq('notification_id',n.id);if(saveError)throw saveError;sent++;
  }catch{await db.from('ac_customer_push_outbox').update({status:'failed',last_error:'Delivery failed; retry scheduled (maximum 5 attempts)'}).eq('notification_id',n.id);failed++;}}
  return json({processed:jobs.length,sent,failed});
 }catch{return json({error:'Dispatch failed; check scheduler configuration'},500);}
});
