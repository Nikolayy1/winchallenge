export async function roomRequest(config,body,session,fetcher=fetch){
 if(!config.url||!config.key)throw new Error('Multiplayer is not connected yet. Follow the Supabase setup in the README, or try the local demo.');
 if(!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(config.url))throw new Error('Set VITE_SUPABASE_URL to your https://PROJECT.supabase.co URL.');
 const r=await fetcher(config.url.replace(/\/$/,'')+'/rest/v1/rpc/wq_room',{
  method:'POST',headers:{'Content-Type':'application/json',apikey:config.key},
  body:JSON.stringify({payload:body||{action:'read',code:session?.code},session_token:session?.token||''})
 });
 let result;try{result=await r.json()}catch{throw new Error('The multiplayer service returned an invalid response. Please try again.')}
 if(!r.ok)throw new Error(result.message||result.error||'Could not connect to multiplayer.');
 return result;
}
export function roomLink(href,code){const url=new URL(href);url.search='';url.hash='';url.searchParams.set('code',code);return url.href}
