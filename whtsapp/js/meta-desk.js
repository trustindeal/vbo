(()=>{
'use strict';
const $=id=>document.getElementById(id), desk=$('mdDesk'), nav=$('mdNav');
if(!desk)return;
const number=s=>s.replace(/\D/g,'');
const compare=new Intl.Collator('en',{numeric:true,sensitivity:'base'});
function group(phase,label){
 if(label==='Working'||phase==='working')return 'Working';
 if(phase==='cancelled')return 'Cancelled';
 if(phase==='expired')return 'Expired';
 if(phase==='test_failed'||phase==='failed')return 'Failed';
 if(phase==='identity_review'||label==='Review required')return 'Review';
 if(phase==='testing'||label==='Testing required')return 'Testing';
 return 'Pending';
}
function matches(r,q){
 return r.name.toLowerCase().includes(q.toLowerCase())||(/^[+()\d .-]+$/.test(q)&&!!number(q)&&r.phone.includes(number(q)));
}
function sorter(key){
 return (a,b)=>({name:compare.compare(a.name,b.name),reverse:compare.compare(b.name,a.name),old:a.created-b.created,new:b.created-a.created,updated:b.updated-a.updated,status:compare.compare(a.state,b.state)})[key]||b.created-a.created;
}
const views=[];
function setup(panel,list,tab){
 const tools=document.createElement('div');
 tools.className='md-tools';
 tools.innerHTML=`<div class="md-controls"><input type="search" aria-label="Search client or phone" placeholder="Search client or phone"><select aria-label="Filter status">${['Active requests','All statuses','Pending','Testing','Review','Failed','Expired','Working','Cancelled','History'].map(x=>'<option>'+x+'</option>').join('')}</select><select aria-label="Sort requests"><option value="new">Newest first</option><option value="old">Oldest first</option><option value="updated">Recently updated</option><option value="name">Client A–Z</option><option value="reverse">Client Z–A</option><option value="status">Status A–Z</option></select></div><div class="md-summary"><span role="status"></span><button type="button">Reset</button></div>`;
 const foot=document.createElement('div');
 foot.innerHTML='<div class="md-pager"><button>Previous</button><span></span><button>Next</button></div><button class="md-history"></button>';
 list.before(tools);list.after(foot);
 const q=tools.querySelector('input'),[filter,sort]=tools.querySelectorAll('select'),info=tools.querySelector('span'),[prev,next,history]=foot.querySelectorAll('button');
 let page=0,rows=[],historyOnly=false;
 const view={tab,panel,count:null};views.push(view);
 function draw(){
  const query=q.value.trim(), mode=filter.selectedIndex;
  const found=rows.filter(r=>matches(r,query));
  const archived=found.filter(r=>r.closed).length;
  const result=found.filter(r=>historyOnly?r.closed:mode===0?!r.closed:mode===1||r.state===filter.value).sort(sorter(sort.value));
  const pages=Math.max(1,Math.ceil(result.length/10));
  page=Math.min(page,pages-1);
  rows.forEach(r=>r.el.hidden=true);
  for(const r of result.slice(page*10,page*10+10)){r.el.hidden=false;list.append(r.el);}
  info.textContent=(historyOnly?'History · ':'')+(result.length?((page*10+1)+'–'+Math.min((page+1)*10,result.length)+' of '+result.length):rows.length?'No matching requests':'0 requests');
  prev.parentElement.hidden=pages===1;prev.disabled=!page;next.disabled=page>=pages-1;
  foot.querySelector('span').textContent=(page+1)+' / '+pages;
  history.hidden=!historyOnly&&(mode!==0||!archived);
  history.textContent=historyOnly?'← Active requests':'View history ('+archived+')';
 }
 function sync(){
  observer.disconnect();
  rows=Array.from(list.querySelectorAll('article')).map(el=>{
   const d=el.dataset,state=group(d.phase,el.querySelector('.ro-state').textContent);
   el.dataset.state=state;
   return {el,state,name:d.tenant||'',phone:number(d.phone||''),created:+d.created,updated:+d.updated,closed:['Working','Cancelled'].includes(state)};
  });
  view.count=rows.filter(r=>!r.closed).length;
  tab.querySelector('b').textContent=view.count;
  if(views.length===2&&views.every(v=>v.count!==null)){
   const count=views.reduce((n,v)=>n+v.count,0);
   $('mdCount').textContent=count;$('mdCount').hidden=!count;
   nav.title=count+' open onboarding requests';
  }
  draw();observer.observe(list,{childList:true});
 }
 const observer=new MutationObserver(sync);
 function update(){observer.disconnect();draw();observer.observe(list,{childList:true});}
 observer.observe(list,{childList:true});
 if(list.querySelector('article')||list.textContent.trim().startsWith('No '))sync();
 q.oninput=()=>{page=0;update()};
 filter.onchange=()=>{historyOnly=filter.value==="History";page=0;update()};
 sort.onchange=()=>{page=0;update()};
 tools.querySelector('button').onclick=()=>{q.value='';filter.selectedIndex=sort.selectedIndex=0;filter.onchange()};
 history.onclick=()=>{filter.selectedIndex=historyOnly?0:filter.options.length-1;filter.onchange();tools.scrollIntoView({block:'nearest'})};
 for(const b of [prev,next])b.onclick=()=>{page+=b===prev?-1:1;update();tools.scrollIntoView({block:'start'})};
}
setup($('nativeOnboardAdmin'),$('nativeOnboardRequests'),$('mdNative'));
setup($('reonboardAdmin'),$('reonboardRequests'),$('mdCoex'));
const title=document.querySelector('.topbar h1'),subtitle=title.nextElementSibling,old=[title.textContent,subtitle.textContent];
function route(){
 const hash=location.hash,open=['#meta-onboarding','#meta-coexistence'].includes(hash);
 document.body.classList.toggle('md-open',open);desk.hidden=!open;
 title.textContent=open?'Meta Onboarding':old[0];subtitle.textContent=open?'Manage WhatsApp connections and review client requests.':old[1];
 document.querySelectorAll('.sidebar nav a.nav-item').forEach(a=>a.classList.toggle('active',open?a===nav:a.getAttribute('href')===(hash||'admin.html')));
 views.forEach(({tab,panel},i)=>{
  const chosen=i===Number(hash==='#meta-coexistence');
  tab.setAttribute('aria-pressed',String(chosen));panel.hidden=!chosen;
 });
 if(open)window.scrollTo(0,0);
 else if(hash)document.getElementById(hash.slice(1))?.scrollIntoView();
}
$('mdNative').onclick=()=>location.hash='meta-onboarding';
$('mdCoex').onclick=()=>location.hash='meta-coexistence';
window.addEventListener('hashchange',route);route();
})();
