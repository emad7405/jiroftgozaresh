import {json,makeHash,checkPassword,slow,readBody} from '../_lib.js';
// First-time password (needs the one-time SETUP_CODE) or change password (needs current password).
export async function onRequestPost({env,request}){
  let b;try{b=await readBody(request,4000)}catch{return json({error:'bad request'},400)}
  const next=String(b.newPassword||'');if(next.length<8)return json({error:'رمز باید دست‌کم ۸ نویسه باشد.'},400);
  const state=await checkPassword(env,b.password);
  if(state==='setup'){if(!env.SETUP_CODE||b.code!==env.SETUP_CODE){await slow();return json({error:'کد راه‌اندازی درست نیست.'},403)}}
  else if(state!==true){await slow();return json({error:'رمز فعلی درست نیست.'},403)}
  await env.NEWS.put('admin',JSON.stringify(await makeHash(next)));
  return json({ok:true});
}
export async function onRequestGet({env}){return json({setup:!(await env.NEWS.get('admin'))})}
