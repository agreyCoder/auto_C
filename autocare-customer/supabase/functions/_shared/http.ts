export const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
export function json(body: unknown, status=200) { return new Response(JSON.stringify(body),{status,headers:{...cors,'Content-Type':'application/json'}}); }
export function secret(name:string){const value=Deno.env.get(name);if(!value)throw Error(`Server configuration missing: ${name}`);return value;}
export function secureURL(value:string){const url=new URL(value);if(url.protocol!=='https:')throw Error('HTTPS required');return url.toString();}
