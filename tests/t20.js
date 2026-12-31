// editor flows: edit existing story w/ uploaded photo keeps photo/thumb/date/position; delete keeps open draft; no duplicate after publish
const {execFileSync}=require('child_process');
const run=(url,code,env={})=>execFileSync('node',[__dirname+'/h.js',url,code,'2500'],{env:{...process.env,PASS:'emad\u0001Abcdef1234',TAIL:'300',...env},encoding:'utf8',timeout:100000});
const code=`
const $=s=>document.querySelector(s),out={};
const wait=ms=>new Promise(r=>setTimeout(r,ms));
out.manager=$('#manager').open;
// open published list, edit story with photo (index 0)
document.querySelector('[data-view="public"]').click();await wait(50);
const src=window.eval('source');const p0=src[0];out.p0pic=p0.pic;out.p0thumb=p0.thumb;
window.eval('openEdit')(p0);await wait(50);
out.picField=$('#pic').value;out.picDisabled=$('#pic').disabled;out.preview=$('#picPreview').getAttribute('src');
out.valid=$('#editor').checkValidity();
$('#title').value=p0.title+' (ویرایش)';$('#title').dispatchEvent(new Event('input',{bubbles:true}));
$('#editor').requestSubmit($('#editor button[value=publish]'));await wait(400);
out.reviewOpen=$('#review').open;
const payload=JSON.parse($('#payload').value);const e=payload.find(x=>x.id===p0.id);
out.idx=payload.indexOf(e);out.keepPic=e.pic===p0.pic;out.keepThumb=e.thumb===p0.thumb;out.keepStamp=e.stamp===p0.stamp;out.updated=!!e.updated;out.len=payload.length+'/'+src.length;
$('#goLive').click();await wait(800);
out.liveMsg=$('#liveMsg').textContent;out.postedCount=window.__posts.filter(x=>x.u.includes('publish')).length;
out.afterEditId=window.eval('edit&&edit.id')===p0.id;out.draftsAfter=JSON.parse(localStorage.getItem('jg-device-drafts-3')||'[]').length;
// publish again -> must update same story (no duplicate)
$('#editor').requestSubmit($('#editor button[value=publish]'));await wait(400);
const pl2=JSON.parse($('#payload').value);out.noDup=pl2.filter(x=>x.title===p0.title+' (ویرایش)').length===1&&pl2.length===src.length;
$('#review').close();
// new draft open, then delete a different published story: draft must survive
window.eval('openEdit')();await wait(30);$('#title').value='پیش‌نویس باز';$('#body').value='متن';$('#body').dispatchEvent(new Event('input',{bubbles:true}));window.eval('save')();
const dcount=JSON.parse(localStorage.getItem('jg-device-drafts-3')).length;
document.querySelector('[data-view="public"]').click();await wait(50);
const rows=[...document.querySelectorAll('#rows article')];const delBtn=[...rows[rows.length-1].querySelectorAll('button')].find(b=>b.textContent==='حذف');delBtn.click();await wait(400);
out.delReview=$('#meta').textContent.slice(0,20);$('#goLive').click();await wait(800);
out.delMsg=$('#liveMsg').textContent;out.draftKept=JSON.parse(localStorage.getItem('jg-device-drafts-3')).length===dcount;
out.afterDel=window.eval('source').length;
// draft restore
document.querySelector('[data-view="draft"]').click();await wait(50);const dr=[...document.querySelectorAll('#rows article')][0];[...dr.querySelectorAll('button')].find(b=>b.textContent==='ویرایش').click();await wait(50);
out.restored=$('#title').value;
return out`;
console.log(run('https://jiroftgozaresh.ir/?admin=1',code));
