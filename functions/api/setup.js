import {json,makeHash,guardedPassword,LOCKED,slow,readBody,sha,ipOf} from '../_lib.js';
// First-time password (needs the one-time SETUP_CODE) or change password (needs current password).
export async function onRequestPost({env,request}){
  let b;try{b=await readBody(request,4000)}catch{return json({error:'bad request'},400)}
  const next=typeof b.newPassword==='string'?b.newPassword:'';if(next.length<8||next.length>300)return json({error:'رمز باید دست‌کم ۸ نویسه باشد.'},400);
  const state=await guardedPassword(env,request,b.password);
  if(state==='locked')return json({error:LOCKED},429);
  if(state==='setup'){const d=env.SITEDB?env.SITEDB.get(env.SITEDB.idFromName('main')):null,k=await sha('pw|'+ipOf(request));
    if(d&&await d.failsLocked(k))return json({error:LOCKED},429);
    if(!env.SETUP_CODE||b.code!==env.SETUP_CODE){if(d)await d.failAdd(k);await slow();return json({error:'کد راه‌اندازی درست نیست.'},403)}}
  else if(state!==true)return json({error:'رمز فعلی درست نیست.'},403);
  await env.NEWS.put('admin',JSON.stringify(await makeHash(next)));
  return json({ok:true});
}
export async function onRequestGet({env}){return json({setup:!(await env.NEWS.get('admin'))})}
