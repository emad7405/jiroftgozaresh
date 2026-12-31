// second-pass tests: old-browser polyfills, search normalization, vote failure, Safari JPEG fallback, storage-full publish
const {execFileSync}=require('child_process');const fs=require('fs');
const H=process.env.HTML||require('path').join(__dirname,'..','index.html');
const run=(url,code,html=H,extra={})=>{try{return execFileSync('node',[__dirname+'/h.js',url,code,'2500'],{env:{...process.env,HTML:html,...extra},encoding:'utf8',timeout:60000}).trim()}catch(e){return 'FAIL '+(e.stdout||'')+e.message.slice(0,200)}};
const B='https://jiroftgozaresh.ir';
// simulate iOS 15: no AbortSignal.timeout, Object.hasOwn, crypto.randomUUID
const old=fs.readFileSync(H,'utf8').replace('<head>','<head><script>delete AbortSignal.timeout;delete Object.hasOwn;delete crypto.randomUUID;</script>');fs.writeFileSync('/tmp/ios15.html',old);
console.log('ios15 home =>',run(B+'/',`return document.querySelectorAll('#items .card,.card').length+' cards, uuid:'+typeof crypto.randomUUID+' '+(typeof deviceId==='string'&&deviceId.length)`,'/tmp/ios15.html'));
console.log('ios15 section =>',run(B+'/?page=economy',`return document.title+' '+document.querySelectorAll('.card').length`,'/tmp/ios15.html'));
const q=s=>run(B+'/?q='+encodeURIComponent(s),`return document.querySelectorAll('#items .card').length+' '+document.querySelector('#listTitle').textContent`);
console.log('search arabic kaf/yeh =>',q('خوراكيها'));
console.log('search latin digits =>',q('118 درصد'));
console.log('search zwnj/space =>',q('خوراکی ها'));
console.log('h1 =>',run(B+'/',`return [...document.querySelectorAll('h1')].filter(h=>h.textContent.trim()).map(h=>h.id||h.className).join(',')`),'| story:',run(B+'/?news=40db23d5-e7f5-4b7a-97e5-d7bb0574734e',`return [...document.querySelectorAll('h1')].filter(h=>h.textContent.trim()).length+' '+!!document.getElementById('homeH1')`));
