'use strict';
const el=id=>document.getElementById(id);
let mode='login',challenge='',busy=false,timer;
const base='https://app5.vbo.co.in/auth/';
async function api(path,data={}){
  const r=await fetch(base+path,{method:'POST',credentials:'include',redirect:'error',cache:'no-store',
    headers:{'Content-Type':'application/json','X-VCOM':'1'},body:JSON.stringify(data),signal:AbortSignal.timeout(20000)});
  const result=await r.json();
  if(!r.ok) throw new Error(result.message||'Request failed. Try again.');
  return result;
}
function link(text,handler){
  const b=document.createElement('button');b.type='button';b.textContent=text;
  b.onclick=()=>{if(!busy)handler()};el('links').append(b);return b;
}
function render(next,msg=''){
  clearInterval(timer);mode=next;challenge='';
  el("desk").replaceChildren();el("desk").hidden=next!=="active";document.querySelector(".card").hidden=next==="active";
  const login=mode==='login',active=mode==='active',offline=mode==='offline';
  document.body.dataset.state=offline?'error':'online';
  el('status').textContent=offline?'Unavailable':active?'Signed in':'Server online';
  el('fields').hidden=offline||active;
  el('heading').textContent=({login:'Sign in',register:'Create account',reset:'Reset password',active:'Welcome to V COM',offline:'Connection unavailable'})[mode];
  el('links').replaceChildren();el('message').textContent=msg;
  el('password').value=el('code').value='';
  if(offline){link('Try again',start);return}
  if(active){link('Sign out',()=>run(async()=>{await api('logout');render('login','Signed out.')}));return}
  el('phone').readOnly=false;
  el('pass').hidden=!login;el('verify').hidden=true;
  el('phoneLabel').textContent=login?'Registered mobile number (+91)':'WhatsApp mobile number (+91)';
  el('phone').autocomplete=login?'username':'tel-national';
  el('password').required=login;el('password').minLength=login?1:15;
  el('password').autocomplete=login?'current-password':'new-password';
  el('passlabel').textContent=login?'Password':'New password · 15+ characters';
  el('code').required=false;el('go').textContent=login?'Sign in':'Send WhatsApp code';
  if(login){link('Create account',()=>render('register'));link('Forgot password?',()=>render('reset'))}
  else {link('Back to sign in',()=>render('login'));el('message').textContent='Request a code on your WhatsApp number.'}
}
async function run(fn){
  if(busy)return;
  busy=true;el('go').disabled=true;
  try{await fn()}catch(e){el('message').textContent=e instanceof TypeError||e.name==='TimeoutError'?'Could not confirm the request. Check your connection.':e.message}
  finally{busy=false;el('go').disabled=false}
}
async function sendCode(){
  const phone=el('phone').value;el('phone').readOnly=true;
  let r;
  try{r=await api(mode+'-code',{phone})}catch(e){if(!challenge)el('phone').readOnly=false;throw e}
  challenge=r.challenge;el('message').textContent=r.message;
  el('verify').hidden=el('pass').hidden=false;
  el('code').required=el('password').required=true;el('code').value='';el('code').focus();
  el('go').textContent=mode==='reset'?'Reset password':'Create account';
  el('links').replaceChildren();link('Start over',()=>render(mode));
  const b=link('Resend code',()=>run(sendCode));b.disabled=true;
  let seconds=60;clearInterval(timer);
  timer=setInterval(()=>{seconds--;b.textContent=seconds?'Resend in '+seconds+'s':'Resend code';if(!seconds){clearInterval(timer);b.disabled=false}},1000);
}
async function session(){
  const r=await api('session');
  if(r.uid){render('active');await showDesk();}
  else render('login');
  return r.uid;
}
async function start(){try{await session()}catch{render('offline','Unable to reach the sign-in service.')}}
el('fields').onsubmit=e=>{
  e.preventDefault();
  run(async()=>{
    const password=el('password').value;
    const phone=el('phone').value.trim().replace(/[ \t-]/g,'');
    if(!/^(?:\+?91)?[6-9][0-9]{9}$/.test(phone)){
      el('message').textContent='Enter a valid 10-digit mobile number.';el('phone').focus();return;
    }
    el('phone').value=phone.slice(-10);
    if(mode==='login'){
      await api('login',{phone:el('phone').value,password});
      if(!await session())el('message').textContent='Allow cookies for V COM and try again.';
    }else if(!challenge)await sendCode();
    else{
      const r=await api(mode,{challenge,phone:el('phone').value,code:el('code').value,password});
      render('login',mode==='reset'?'Password updated. Sign in with your new password.':'Account created. Sign in with your mobile number and password.');
    }
  });
};
const desk=el('desk');
function add(parent,tag,text,cls){
  const n=document.createElement(tag);n.textContent=text||'';if(cls)n.className=cls;parent.append(n);return n;
}
function alertDesk(text){
  if(el('notice'))el('notice').textContent=text;
  else el('message').textContent=text;
}
let working=false;
async function task(fn){
  if(working)return;working=true;desk.setAttribute('aria-busy','true');
  try{await fn()}catch(e){alertDesk(e.name==='Error'?e.message:'Connection interrupted. Refresh before retrying.')}
  finally{working=false;desk.removeAttribute('aria-busy')}
}
function btn(parent,label,fn,cls='soft'){
  const b=add(parent,'button',label,cls);b.type='button';b.onclick=()=>task(fn);return b;
}
async function org(action,data={},retry=true){
  if(['grant','client','record'].includes(action)&&!data.nonce)data.nonce=crypto.randomUUID();
  const r=await fetch('https://app5.vbo.co.in/org/'+action,{method:'POST',credentials:'include',redirect:'error',cache:'no-store',headers:{'Content-Type':'application/json','X-VCOM':'1'},body:JSON.stringify(data),signal:AbortSignal.timeout(15000)});
  if(r.status===401){render('login','Session expired. Please sign in.');throw Error('Session expired. Please sign in.')}
  const d=await r.json();
  if(r.status===428&&retry){
    await verifyOwner(d.enrolled);
    return org(action,data,false);
  }
  if(!r.ok)throw Error(d.message||'Refresh to try again.');return d;
}
function shell(title,sub,home=false){
  document.title=title+' | V COM';desk.replaceChildren();
  const top=add(desk,'div','','row');
  btn(top,home?'Refresh':'← All organisations',()=>showDesk(),'plain');
  btn(top,'Sign out',async()=>{await api('logout');render('login','Signed out.');document.title='Sign in | V COM'},'plain');
  const hero=add(desk,'header');
  add(hero,'small','V COM   /   WORKSPACES');add(hero,'h1',title);add(hero,'p',sub);
  const note=add(desk,'p','','note');note.id='notice';note.setAttribute('role','status');
  return add(desk,'div','','inside');
}
function entry(root,label,placeholder,submit,fn,tel=false){
  const form=add(root,'form');const l=add(form,'label',label);
  const input=add(l,'input');input.placeholder=placeholder;input.type=tel?'tel':'text';input.required=true;input.maxLength=tel?18:100;
  add(form,'button',submit,'primary').type='submit';
  form.onsubmit=e=>{e.preventDefault();task(()=>fn(input.value.trim()))};
}
async function showDesk(msg=''){
  const box=shell('Your organisations','Open a workspace or get started with a new one.',true);
  const choices=add(box,'div','','choices');
  const data=await org('list');
  btn(choices,'＋ Create organisation',()=>{
    const b=shell('Create organisation','You’ll be the owner and can invite team members.');
    entry(b,'Organisation name','Business or practice name','Create organisation',async name=>{
      const d=await org('create',{name});await openOrg(d.org,d.message);
    });
  },'primary');
  btn(choices,'Join organisation'+(data.invites.length?' ('+data.invites.length+')':''),()=>invitations());
  if(data.orgs.length){
    add(box,'h2','My workspaces');
    for(const o of data.orgs){
      const row=add(box,'div','','row line');const t=add(row,'div');
      add(t,'strong',o.name);add(t,'small',o.role);btn(row,'Open →',()=>openOrg(o.id));
    }
  }else add(box,'p','No organisations yet. Create your own or check your invitations.','hint');
  alertDesk(msg);
}
async function invitations(){
  const box=shell('Join organisation','Only accept invitations from owners you recognise.');
  const data=await org('list');
  if(!data.invites.length)add(box,'p','No pending invitations. Ask the owner to invite your registered mobile number.','hint');
  for(const i of data.invites){
    const row=add(box,'div','','row line');const t=add(row,'div');
    add(t,'strong',i.name);add(t,'small','Owner •••• '+i.owner+' · Expires '+dateOf(i.expires));
    const buttons=add(row,'div','','choices');
    btn(buttons,'Decline',async()=>{if(confirm('Decline this invitation?'))await showDesk((await org('decline',{item:i.item})).message)});
    btn(buttons,'Join',async()=>{const d=await org('accept',{item:i.item});await openOrg(d.org,d.message)},'primary');
  }
}
const dateOf=t=>new Date(t*1000).toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'});
function modal(title,build){
  return new Promise((resolve,reject)=>{
    const dlg=add(document.body,'dialog','','vc-modal');
    const form=add(dlg,'form');add(form,'h2',title);
    const finish=(v)=>{dlg.close();dlg.remove();resolve(v)};
    const cancel=()=>{dlg.close();dlg.remove();reject(Error('Cancelled.'))};
    dlg.oncancel=e=>{e.preventDefault();cancel()};
    const [label,read]=build(form);
    const actions=add(form,'div','','choices');
    add(actions,'button',label,'primary').type='submit';
    const back=add(actions,'button','Cancel','soft');back.type='button';back.onclick=cancel;
    form.onsubmit=e=>{e.preventDefault();finish(read())};
    dlg.showModal();
  });
}
function field(f,title,type='text',value=''){
  const input=add(add(f,'label',title),'input');input.type=type;input.value=value;input.required=true;input.maxLength=type==='password'?128:100;return input;
}
function select(f,title,values,current){
  const sel=add(add(f,'label',title),'select');
  for(const [id,label] of values)add(sel,'option',label).value=id;
  if(values.some(v=>v[0]===current))sel.value=current;return sel;
}
async function verifyOwner(enrolled){
  if(!window.PublicKeyCredential?.parseCreationOptionsFromJSON)throw Error('Use a current Chrome or Edge browser with passkey support.');
  const details=await modal(enrolled?'Verify owner access':'Set up owner security',f=>{
    add(f,'p',enrolled?'Verify with your passkey. Use recovery only if you lost it.':'Confirm your current password, then save a passkey on your phone or a trusted device. Keep the recovery code safe.');
    let area=f;
    if(enrolled){area=add(f,'details');add(area,'summary','Replace a lost passkey')}
    const pwd=field(area,'Current password','password');pwd.autocomplete='current-password';pwd.required=!enrolled;
    const recovery=enrolled?field(area,'Recovery code'):null;
    if(recovery){recovery.required=false;recovery.autocomplete='off'}
    return ['Continue',()=>({password:pwd.value,recovery:recovery?.value.trim()||''})];
  });
  const q=await org('proof',details,false);
  let credential;
  try{
    const pk=PublicKeyCredential;
    credential=q.enroll?await navigator.credentials.create({publicKey:pk.parseCreationOptionsFromJSON(q.options)}):await navigator.credentials.get({publicKey:pk.parseRequestOptionsFromJSON(q.options)});
  }catch{throw Error('Passkey verification did not finish. Retry on a trusted device.')}
  const result=await org('verify',{credential:credential.toJSON()},false);
  if(result.backup)await modal('Save your recovery code',f=>{
    add(f,'p','Save this private code in your password manager. It is shown once and is needed if you lose your passkey.');
    add(f,'code',result.backup);return ['I saved it',()=>true];
  });
}
const accessModules=['Tasks','Notes','Profile'];
const roles=['Manager','Employee','Client','Partner'];
const modules=['Tasks','Notes'];
const actions=['View','Create','Edit','Delete'];
function memberLabel(u){return '•••• '+u.last4+' · '+u.item.slice(-5)}
async function access(id,d,u){
  if(!d.clients.length)throw Error('Add a client first in the Clients tab.');
  const change=await modal('Manage access · '+memberLabel(u),f=>{
    const client=select(f,'Client',d.clients.map(x=>[x.id,x.name]));
    const role=select(f,'Role for this client',[['','No access'],...roles.map(x=>[x,x])]);
    const note=add(f,'p');const grid=add(f,'div','','matrix');
    const sets={};
    function update(){
      note.textContent=({'':'This removes permissions for the selected client.',Employee:'Only tasks assigned to this employee or created by them.',Client:'Only link the person whose own records these are. One linked client per account in this workspace.',Manager:'Can assign permitted tasks to this client’s employees.',Partner:'Only the selected modules for this client.'})[role.value];
      grid.replaceChildren();add(grid,'span');for(const a of actions)add(grid,'b',a);
      const r=d.rules.find(x=>x.client===client.value&&x.member===u.item&&x.role===role.value);
      for(const m of accessModules){
        sets[m]={};add(grid,'strong',m);
        for(const a of actions){
          const box=add(grid,'input');box.type='checkbox';box.setAttribute('aria-label',a+' '+m);
          box.disabled=(m==='Profile'&&!['View','Edit'].includes(a))||!role.value||(role.value==='Employee'&&m!=='Tasks');
          box.checked=!!r?.rights[m]?.includes(a);sets[m][a]=box;
          box.onchange=()=>{if(a==='View'&&!box.checked)Object.values(sets[m]).forEach(x=>x.checked=false);if(box.checked)sets[m].View.checked=true};
        }
      }
    }
    client.onchange=()=>{role.value=d.rules.find(x=>x.member===u.item&&x.client===client.value)?.role||'';update()};
    role.onchange=update;client.onchange();
    return ['Save access',()=>({org:id,item:u.item,client:client.value,role:role.value,
      rev:d.rules.find(x=>x.member===u.item&&x.client===client.value)?.rev||0,
      rights:Object.fromEntries(accessModules.map(m=>[m,actions.filter(a=>sets[m][a].checked&&!sets[m][a].disabled)]))})];
  });
  if(change.role&&!Object.values(change.rights).flat().length)throw Error('Select View for at least one module.');
  await org('grant',change);await openOrg(id,'Access updated.','Team');
}
async function openOrg(id,msg='',page='Overview',selected=''){
  const d=await org('open',{org:id});
  const owner=d.role==='Owner';
  const b=shell(d.name,owner?'Owner dashboard':'Member dashboard');
  const tabs=add(b,'nav','','tabs');
  for(const label of ['Overview','Clients',...(owner?['Team']:[])])btn(tabs,label,()=>openOrg(id,'',label),page===label?'primary':'soft');
  const reload=(text)=>openOrg(id,text,page,selected);
  if(page==='Overview'){
    const cards=add(b,'div','','metrics');
    for(const [k,v] of [['Clients',d.clients.length],...modules.map(m=>[m,d.records.filter(x=>x.module===m).length]),...(owner?[['People',1+d.people.filter(x=>x.joined).length]]:[])]){
      const card=add(cards,'div');add(card,'small',k);add(card,'strong',String(v));
    }
    if(owner&&!d.clients.length)btn(b,'＋ Add your first client',()=>openOrg(id,'','Clients'),'primary');
    if(owner&&d.people.some(u=>u.joined&&!d.rules.some(r=>r.member===u.item))){
      add(b,'p','Some members have no client access yet.','hint');btn(b,'Manage access →',()=>openOrg(id,'','Team'));
    }
    add(b,'h2','Client workspaces');
  }
  if(page==='Team'){
    add(b,'h2','Invite a member');
    add(b,'p','Invitations appear in V COM for 7 days. You decide client access after they join.','hint');
    entry(b,'WhatsApp mobile number','10-digit number','Invite',async phone=>{
      if(confirm('Invite '+phone+' to '+d.name+'?'))await reload((await org('invite',{org:id,phone})).message);
    },true);
    add(b,'h2','People & invitations');
    const me=add(b,'div','','row line');add(me,'strong','You');add(me,'small','Owner');
    for(const u of d.people){
      const row=add(b,'div','','row line');const info=add(row,'div');
      add(info,'strong',memberLabel(u));
      const current=d.rules.filter(r=>r.member===u.item);
      add(info,'small',u.joined?current.map(r=>d.clients.find(k=>k.id===r.client)?.name+' · '+r.role).join(', ')||'No client access':'Pending · '+dateOf(u.expires));
      const ops=add(row,'div','','choices');
      if(u.joined)btn(ops,'Manage access',()=>access(id,d,u));
      const label=u.joined?'Remove':'Cancel invitation';
      btn(ops,label,async()=>{if(confirm(label+' for '+memberLabel(u)+'?'))await reload((await org('revoke',{org:id,item:u.item})).message)},'danger');
    }
  }else if(!selected){
    if(page==='Clients'&&owner)entry(b,'Client name','Business or individual','Add client',async name=>{await org('client',{org:id,name});await reload('Client added.')});
    if(!d.clients.length)add(b,'p',owner?'No clients yet.':'Ask the owner to assign you a client.','hint');
    for(const c of d.clients){
      const row=add(b,'div','','row line');const info=add(row,'div');
      add(info,'strong',c.name);add(info,'small',c.role+' · '+accessModules.filter(m=>c.rights[m]?.includes('View')).join(' & '));
      btn(row,'Open →',()=>openOrg(id,'','Clients',c.id));
    }
  }else{
    const c=d.clients.find(x=>x.id===selected);
    if(!c)return openOrg(id,'Client access changed.','Clients');
    add(b,'h2',c.name+' · '+c.role);
    if(c.rights.Profile?.includes('View'))profileSection(b,id,c);
    for(const module of modules){
      const rights=c.rights[module]||[];if(!rights.includes('View'))continue;
      const head=add(b,'div','','row section');add(head,'h3',module);
      const edit=async(operation,item={})=>{
        const data={org:id,client:c.id,module,operation,item:item.id||'',rev:item.rev||0};
        if(operation==='Delete'){if(!confirm('Delete “'+item.title+'”?'))return}
        else Object.assign(data,await modal(operation+' · '+module,f=>{
          const title=field(f,module==='Tasks'?'Task':'Note','text',item.title);
          const staff=module==='Tasks'&&['Owner','Manager'].includes(c.role)?select(f,'Assign to',[['','Unassigned'],...d.staff.filter(x=>x.client===c.id).map(x=>[x.item,memberLabel(x)])],item.staff):null;
          return ['Save',()=>({name:title.value,staff:staff?.value||''})];
        }));
        await org('record',data);await reload('Saved.');
      };
      if(rights.includes('Create'))btn(head,'＋ Add',()=>edit('Create'));
      const items=d.records.filter(x=>x.client===c.id&&x.module===module);
      if(!items.length)add(b,'small','No entries yet.');
      for(const item of items){
        const row=add(b,'div','','row line');const info=add(row,'div');add(info,'strong',item.title);
        const assignee=d.staff.find(x=>x.item===item.staff&&x.client===c.id);
        if(assignee)add(info,'small','Assigned to '+memberLabel(assignee));
        const ops=add(row,'div','','choices');
        for(const a of ['Edit','Delete'])if(rights.includes(a))btn(ops,a,()=>edit(a,item),a==='Delete'?'danger':'soft');
      }
    }
  }
  alertDesk(msg);
}
window.addEventListener('pageshow',e=>{if(e.persisted)start()});
start();

function profileSection(parent,id,client){
  const panel=add(parent,'section','','master');
  const head=add(panel,'div','','row');
  add(head,'h3','Client profile');
  const body=add(panel,'div');
  const toggle=btn(head,'Open profile',async()=>{
    if(body.childElementCount){
      if(dirty&&!confirm('Discard unsaved changes?'))return;
      close();return;
    }
    const result=await org('profile',{org:id,client:client.id,operation:'View'});
    show(result);
  });
  let dirty=false;
  function close(){dirty=false;body.replaceChildren();toggle.textContent='Open profile'}
  function show({profile,rev,updated,editable}){
    toggle.textContent='Close profile';
    add(body,'small',updated?'Updated '+dateOf(updated)+(editable?'':' · Read only'):'Profile not filled yet.');
    if(!editable&&!updated)return;
    const form=add(body,'form','','profileForm');form.autocomplete='off';
    const inputs={};
    function group(title,rows){
      const section=add(form,'section');add(section,'h4',title);
      const grid=add(section,'div','','profileGrid');
      for(const [key,label,limit,type='text'] of rows){
        const wrap=add(grid,'label',label);
        const value=profile[key]||(!rev&&key==='legal'?client.name:'');
        if(!editable){add(wrap,'strong',value||'—');continue}
        let input;
        if(Array.isArray(limit)){
          input=add(wrap,'select');
          for(const v of ['',...limit])add(input,'option',v||'Select').value=v;
        }else{
          input=add(wrap,'input');input.type=type;input.maxLength=limit;
          if(key==='legal')input.required=true;
          if(key==='address')wrap.className='wide';
        }
        input.name=key;input.value=value;inputs[key]=input;
      }
    }
    group('Business details',[['legal','Legal name *',120],['trade','Trade name',120],['entity','Business type',['Individual','Proprietorship','Partnership','LLP','Company','Trust','HUF','Other']],['period','Review frequency',['Monthly','Quarterly','Annual']],['address','Business address',300]]);
    group('Tax details',[['pan','PAN',10],['gstin','Primary GSTIN',15]]);
    add(form,'small','Format checks only. Registration status is not verified.');
    group('Primary contact',[['contact','Contact person',80],['mobile','Mobile (+91)',18,'tel'],['email','Email',160,'email'],['preferred','Preferred contact',['Mobile','WhatsApp','Email']]]);
    if(!editable)return;
    form.oninput=()=>{dirty=true};
    const status=add(form,'p','','profileStatus');status.setAttribute('role','status');
    const save=add(form,'button','Save profile','primary');save.type='submit';
    form.onsubmit=e=>{
      e.preventDefault();
      task(async()=>{
        save.disabled=true;status.textContent='Saving…';
        try{
          await org('profile',{org:id,client:client.id,operation:'Edit',nonce:crypto.randomUUID(),rev,profile:Object.fromEntries(new FormData(form))});
          close();toggle.textContent='View saved profile';
          body.replaceChildren();alertDesk('Client profile saved.');panel.scrollIntoView({block:'center'});
        }catch(err){status.textContent=err.message||'Refresh to check the result.'}
        finally{save.disabled=false}
      });
    };
  }
}
