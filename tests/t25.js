// backup button: posts action export with session credentials and downloads a JSON file
const {execFileSync}=require('child_process');
const code=`const $=s=>document.querySelector(s),wait=ms=>new Promise(r=>setTimeout(r,ms)),o={};
let dl=null;URL.createObjectURL=b=>{dl=b;return 'blob:x'};HTMLAnchorElement.prototype.click=function(){o.file=this.download};
document.querySelector('[data-tool="stats"]').click();await wait(50);$('#dlBackup').click();await wait(300);
const p=window.__posts.find(p=>p.body&&p.body.action==='export');o.posted=!!p;o.pw=p&&p.body.password;o.blob=dl&&dl.size;o.msg=$('#tmsg').textContent;return o`;
console.log(execFileSync('node',[__dirname+'/h.js','https://jiroftgozaresh.ir/?admin=1',code,'2500'],{env:{...process.env,PASS:'emad\u0001Abcdef1234',TAIL:'300'},encoding:'utf8',timeout:60000}));
