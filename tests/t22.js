const {execFileSync}=require('child_process');
const code=`const $=s=>document.querySelector(s),wait=ms=>new Promise(r=>setTimeout(r,ms)),o={};
document.querySelector('[data-tool="stats"]').click();await wait(50);o.toolsOpen=$('#tools').open;o.passHidden=$('#toolPass').closest('label').hidden;
$('#loadStats').click();await wait(200);o.stats=$('#statsBox').textContent.slice(0,120);o.store=$('#storeBox').textContent;
document.querySelector('#tools [data-t="comments"]').click();$('#loadPend').click();await wait(200);o.pend=$('#pendBox').textContent.slice(0,60);
document.querySelector('#tools [data-t="site"]').click();await wait(200);const f=$('#siteForm');f.elements.about.value='درباره تست';f.elements.prices.value='خرما | ۸۵۰۰۰ | تومان';$('#addAd').click();f.requestSubmit();await wait(200);
const sp=window.__posts.find(p=>p.u.includes('/api/site'));o.sitePost=sp&&JSON.stringify(sp.body.site).slice(0,160);o.tmsg=$('#tmsg').textContent;
document.querySelector('#tools [data-t="collect"]').click();await wait(200);o.col=$('#colBox').textContent.slice(0,60);
document.querySelector('#tools [data-t="adreqs"]').click();await wait(200);o.adr=$('#adrBox').textContent.slice(0,60);
$('#tools').close();
// cred change
openCred();$('#credOld').value='Abcdef1234';$('#credUser').value='Emad2';$('#credPass').value='Newpass12345';$('#credPass2').value='Newpass12345';$('#credF').requestSubmit();await wait(200);
const cp=window.__posts.find(p=>p.u.includes('/api/setup'));o.cred=$('#credMsg').textContent+' '+JSON.stringify(cp&&cp.body).replace(/\\\\u0001/g,'|');o.sessUser=sessionStorage.getItem('jg-user');
// new story with uploaded photo + gallery
openEdit();await wait(30);const file=new File([new Uint8Array([1,2,3])],'a.jpg',{type:'image/jpeg'});
const up=$('#upload');Object.defineProperty(up,'files',{value:[file],configurable:true});up.dispatchEvent(new Event('change'));await wait(100);
const gu=$('#galUpload');Object.defineProperty(gu,'files',{value:[file,file],configurable:true});gu.dispatchEvent(new Event('change'));await wait(100);
o.galCount=$('#galCount').textContent;$('#title').value='خبر عکس‌دار';$('#body').value='متن';$('#cat').value='اقتصادی';
$('#editor').requestSubmit($('#editor button[value=publish]'));await wait(300);$('#goLive').click();await wait(600);
const pp=window.__posts.filter(p=>p.u.includes('publish')).pop();const it=pp.body.items[0];o.pub={title:it.title,pic:it.pic.slice(0,22),thumb:(it.thumb||'').slice(0,22),gal:JSON.parse(it.gallery).length,pw:pp.body.password.replace(/\\u0001/,'|')};
o.afterPub={edit:window.eval('edit&&edit.pic'),picPath:window.eval('picPath'),liveMsg:$('#liveMsg').textContent};
return o`;
console.log(execFileSync('node',[__dirname+'/h.js','https://jiroftgozaresh.ir/?admin=1',code,'2500'],{env:{...process.env,PASS:'emad\u0001Abcdef1234'},encoding:'utf8',timeout:100000}));
