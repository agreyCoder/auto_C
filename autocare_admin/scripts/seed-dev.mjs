// Development only. Keys must never be copied into browser .env variables.
import {createClient} from '@supabase/supabase-js';
if(process.env.AUTOCARE_SEED_DEV!=='I_CONFIRM_DEVELOPMENT_ONLY')throw Error('Set AUTOCARE_SEED_DEV=I_CONFIRM_DEVELOPMENT_ONLY for a disposable development project.');
const url=process.env.SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY,password=process.env.SEED_PASSWORD;
if(!url||!key||!password||password.length<12)throw Error('Provide SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and a SEED_PASSWORD of at least 12 characters.');
const root=createClient(url,key,{auth:{persistSession:false}}),ids={};
for(const role of ['admin','customer','provider']){
 const {data,error}=await root.auth.admin.createUser({email:`${role}.fixture@autocare.test`,password,email_confirm:true,user_metadata:{full_name:`Development ${role}`}});if(error)throw error;ids[role]=data.user.id;
}
let result=await root.from('platform_admins').insert({user_id:ids.admin});if(result.error)throw result.error;
const owner=createClient(url,process.env.SUPABASE_PUBLISHABLE_KEY||key,{auth:{persistSession:false}});
result=await owner.auth.signInWithPassword({email:'provider.fixture@autocare.test',password});if(result.error)throw result.error;
result=await owner.rpc('provider_register',{p_id:crypto.randomUUID(),p_name:'Development Garage',p_owner:'Development provider',p_phone:'0712345678',p_email:'provider.fixture@autocare.test',p_city:'Dar es Salaam',p_address:'Development address',p_description:'Development fixture only',p_area:'Dar es Salaam',p_capabilities:['garage','parts']});if(result.error)throw result.error;
console.log('Created development accounts and pending garage. Complete its real verification documents through the Provider app.');
