// region removal + separators + video field (jsdom)
const {execFileSync}=require('child_process');
const run=(url,code,env={})=>{try{return execFileSync('node',[__dirname+'/h.js',url,code,'2500'],{env:{...process.env,PASS:'emad\u0001Abcdef1234',TAIL:'300',...env},encoding:'utf8',timeout:60000}).trim()}catch(e){return 'FAIL '+(e.stdout||'')+e.message.slice(0,200)}};
const B='https://jiroftgozaresh.ir';
console.log('editor region =>',run(B+'/?admin=1',`const $=s=>document.querySelector(s),wait=ms=>new Promise(r=>setTimeout(r,ms)),o={};
 o.regionField=!!$('#region');o.vidPanel=!!$('#vidUpload');
 const src=window.eval('source'),p=src.find(x=>x.region)||src[0];o.origRegion=p.region;
 window.eval('openEdit')(p);await wait(50);$('#editor').requestSubmit($('#editor button[value=publish]'));await wait(400);
 let pl=JSON.parse($('#payload').value);o.keptRegion=pl.find(x=>x.id===p.id).region;o.metaHasDot=$('#meta').textContent.includes('·');$('#review').close();
 window.eval('openEdit')();await wait(50);$('#title').value='خبر تازه عنبرآباد';$('#body').value='متن';$('#cat').value='اجتماعی';
 $('#vfile').value='/api/vid/v0123456789abcdef0123';$('#editor').requestSubmit($('#editor button[value=publish]'));await wait(400);
 pl=JSON.parse($('#payload').value);const n=pl[0];o.newTitle=n.title;o.newHasRegion='region' in n;o.newVfile=n.vfile;
 const d=JSON.parse(localStorage.getItem('jg-device-drafts-3')||'[]');o.draftVfile=d[0]&&d[0].vfile;o.draftBytes=JSON.stringify(d).length;return o`));
const noDot=`const t=[...document.querySelectorAll('body *')].filter(e=>!e.closest('script,style,dialog,[hidden]')&&e.childNodes.length).flatMap(e=>[...e.childNodes].filter(n=>n.nodeType===3).map(n=>n.textContent)).join(' ');return {dots:(t.match(/·/g)||[]).length,regionShown:/جنوب کرمان\\s*$/.test(document.querySelector('.card .mt')?.textContent||'')}`;
console.log('home separators =>',run(B+'/',noDot));
const id=JSON.parse(require('fs').readFileSync(__dirname+'/real.json','utf8'))[0].id;
console.log('story meta =>',run(B+'/?news='+id,`const em=document.querySelector('#story .ahead em');return {text:em.textContent,seps:em.querySelectorAll('.msep').length,hasRegion:/جنوب کرمان|عنبرآباد/.test(em.textContent.split('،')[0])}`));
console.log('anbarabad page =>',run(B+'/?page=anbarabad',`return document.querySelectorAll('#items .card,#lead .card').length+' / '+document.querySelector('#sectionTop small').textContent`));
console.log('jiroft page =>',run(B+'/?page=jiroft',`return document.querySelector('#sectionTop small').textContent`));
