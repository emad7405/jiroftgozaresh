// generic harness: node h.js "<url>" "<js to eval after load>" [waitms]
const {JSDOM,VirtualConsole}=require('jsdom');const fs=require('fs');
const html=fs.readFileSync(process.env.HTML||require('path').join(__dirname,'..','index.html'),'utf8');
const news=fs.readFileSync(process.env.NEWS||__dirname+'/real.json','utf8');
const url=process.argv[2],code=process.argv[3]||'',wait=+process.argv[4]||2500;
const vc=new VirtualConsole();vc.on('jsdomError',e=>{if(/Could not load script|Not implemented: (HTMLCanvas|window.print)|Could not parse CSS/.test(e.message))return;console.log('ERR',e.message.slice(0,300),(e.detail&&e.detail.stack||'').split('\n').slice(0,3).join(' | '))});vc.on('error',e=>console.log('CERR',e));
const log=[];
const dom=new JSDOM(html,{url,runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc,beforeParse(w){
 if(process.env.PASS)w.sessionStorage.setItem('jg-pass',process.env.PASS),w.sessionStorage.setItem('jg-user','emad');
 w.matchMedia=()=>({matches:false,addEventListener(){},addListener(){}});w.HTMLDialogElement.prototype.showModal=function(){this.open=true;this.setAttribute('open','')};w.HTMLDialogElement.prototype.close=function(){this.open=false;this.removeAttribute('open');this.dispatchEvent(new w.Event('close'))};w.scrollTo=()=>{};w.alert=m=>console.log('ALERT',m);w.confirm=m=>{console.log('CONFIRM',m);return true};w.prompt=()=>{};w.print=()=>console.log('PRINT');
 w.IntersectionObserver=class{observe(){}unobserve(){}disconnect(){}};w.createImageBitmap=async()=>({width:100,height:80,close(){}});
 w.HTMLCanvasElement.prototype.getContext=()=>({drawImage(){},fillRect(){},measureText:()=>({width:10})});w.HTMLCanvasElement.prototype.toDataURL=()=>'data:image/webp;base64,AAAA';
 w.__posts=[];
 w.fetch=async(u,o={})=>{u=String(u);const body=o.body?JSON.parse(o.body):null;if(o.method==='POST')w.__posts.push({u,body});
  let j;if(u.startsWith('data:'))return {blob:async()=>({})};
  if(u.includes('/api/news'))j=JSON.parse(w.__news||news);else if(u.includes('/api/site'))j=JSON.parse(fs.readFileSync(__dirname+'/site.json','utf8'));
  else if(u.includes('/api/publish')){const it=body.items.map(p=>{const q={...p};if(String(q.pic).startsWith('data:'))q.pic='/api/img/new-pic-1234';if(String(q.thumb).startsWith('data:'))q.thumb='/api/img/new-thumb-123';return q});w.__news=JSON.stringify(it);j={ok:true,items:it}}
  else if(u.includes('/api/admin'))j=body.action==='stats'?{total:5,today:2,week:[{day:'2026-12-29',n:2}],top:[],adreqs:0,pending:0}:body.action==='pending'?[{cid:1,id:'x',name:'a',text:'سلام',at:'2026-12-29T10:00:00Z'}]:body.action==='storage'?{count:3,bytes:300000,limit:1073741824}:body.action==='adreqs'?[]:body.action==='export'?{format:'jiroftgozaresh-data-1',db:{views:[],comments:[],votes:[],adreqs:[]},news:[],site:{}}:body.action==='collect'?{t:1,sources:[],items:[]}:{ok:true};
  else if(u.includes('/api/setup'))j=o.method==='POST'?{ok:true}:{setup:false};
  else if(u.includes('/api/weather'))j={current:{temperature_2m:12,relative_humidity_2m:40,weather_code:1,wind_speed_10m:5},daily:{temperature_2m_max:[18],temperature_2m_min:[6]}};
  else if(u.includes('/api/comments'))j=[{cid:1,name:'علی',text:'نظر خوب',at:'2026-12-29T10:00:00Z'}];
  else if(u.includes('/api/counts'))j={views:{},comments:{}};else if(u.includes('/api/top'))j=[];else if(u.includes('/api/results'))j={0:2,1:1};else if(u.includes('/api/vote'))j={ok:true,results:{0:3}};else if(u.includes('/api/comment'))j={ok:true};else j={ok:true};
  return {ok:true,status:200,headers:{get:()=>'application/json'},json:async()=>j,text:async()=>JSON.stringify(j)}}}});
const W=dom.window,d=W.document;W.addEventListener('error',e=>console.log('WERR',e.message));
setTimeout(async()=>{try{const r=await W.eval('(async()=>{'+code+'})()');if(r!==undefined)console.log(typeof r==='string'?r:JSON.stringify(r,null,0))}catch(e){console.log('EVALERR',e.message,e.stack.split('\n').slice(0,3).join('|'))}setTimeout(()=>process.exit(0),+process.env.TAIL||200)},wait);
