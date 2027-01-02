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
  el('links').replaceChildren();el('message').classList.remove('warn122');el('message').textContent=msg;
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
  busy=true;el('message').classList.remove('warn122');el('go').disabled=true;
  try{await fn()}catch(e){el('message').classList.add('warn122');el('message').textContent=e instanceof TypeError||e.name==='TimeoutError'?'Could not confirm the request. Check your connection.':e.message}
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
      el('message').classList.add('warn122');el('message').textContent='Enter a valid 10-digit mobile number.';el('phone').focus();return;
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
  if(el('notice')){
    const note=el('notice');note.textContent=text;
    note.classList.toggle('warn122',!!text&&!/saved|created|updated|posted|invited|added|successful|matched|removed|accepted|sent/i.test(text));
    if(text&&note.getBoundingClientRect().bottom<0)note.scrollIntoView({block:'nearest'})
  }
  else el('message').textContent=text;
}
let working=false;
async function task(fn){
  if(working)return;working=true;desk.setAttribute('aria-busy','true');
  try{await fn()}catch(e){if(e.message==='Cancelled.')return;alertDesk(e.name==='Error'?e.message:'Connection interrupted. Refresh before retrying.')}
  finally{working=false;desk.removeAttribute('aria-busy')}
}
function btn(parent,label,fn,cls='soft'){
  const b=add(parent,'button',label,cls);b.type='button';b.onclick=()=>task(fn);return b;
}
async function org(action,data={},retry=true){
  if(['grant','client','record'].includes(action)&&!data.nonce)data.nonce=crypto.randomUUID();
  const r=await fetch('https://app5.vbo.co.in/org/'+action,{method:'POST',credentials:'include',redirect:'error',cache:'no-store',headers:{'Content-Type':'application/json','X-VCOM':'1'},body:JSON.stringify(data),signal:AbortSignal.timeout(15000)});
  if(r.status===401){render('login','Session expired. Please sign in.');throw Error('Session expired. Please sign in.')}
  if(r.ok&&['Excel','BankExcel','GSTExcel'].includes(data.operation)&&r.headers.get('Content-Type')?.includes('spreadsheetml'))return r.blob();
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
  btn(top,'F1 · Shortcuts',shortcutGuide,'plain guideBtn');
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
    btn(buttons,'Decline',async()=>{if(await askUI('Decline this invitation?'))await showDesk((await org('decline',{item:i.item})).message)});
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
const accessModules=['Tasks','Notes','Profile','Books','Masters','Invoices','Inventory','Valuation','BRS','GST'];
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
    add(f,'small','Books · View shows financial records. Create also permits new ledgers, groups and voucher postings. Invoices View includes item details. Create also grants Books Create and Masters View. Inventory Create permits manual quantity movements. Valuation View reveals product costs and gross margins. BRS View reveals statements. BRS Create permits imports and matching. Add Books Create to post vouchers. GST View includes invoice details, client GSTIN and imported 2B data. GST Create allows importing and replacing statements.');
    const exlabel=add(f,'label','Allow Books Excel export','exportToggle');
    const ex=add(exlabel,'input');ex.type='checkbox';
    function update(){
      note.textContent=({'':'This removes permissions for the selected client.',Employee:'Only tasks assigned to this employee or created by them.',Client:'Only link the person whose own records these are. One linked client per account in this workspace.',Manager:'Can assign permitted tasks to this client’s employees.',Partner:'Only the selected modules for this client.'})[role.value];
      grid.replaceChildren();add(grid,'span');for(const a of actions)add(grid,'b',a);
      const r=d.rules.find(x=>x.client===client.value&&x.member===u.item&&x.role===role.value);
      ex.checked=!!r?.rights.Books?.includes('Export');
      for(const m of accessModules){
        sets[m]={};add(grid,'strong',m);
        for(const a of actions){
          const box=add(grid,'input');box.type='checkbox';box.setAttribute('aria-label',a+' '+m);
          box.disabled=(m==='Valuation'&&a!=='View')||(['Invoices','Inventory','BRS','GST'].includes(m)&&!['View','Create'].includes(a))||(m==='Masters'&&a==='Delete')||(m==='Books'&&!['View','Create'].includes(a))||(m==='Profile'&&!['View','Edit'].includes(a))||!role.value||(role.value==='Employee'&&m!=='Tasks');
          box.checked=!!r?.rights[m]?.includes(a);sets[m][a]=box;
          box.onchange=()=>{if(a==='View'&&!box.checked)Object.values(sets[m]).forEach(x=>x.checked=false);if(box.checked)sets[m].View.checked=true;
          if(m==='Valuation'&&box.checked){sets.Books.View.checked=true;sets.Inventory.View.checked=true}
          if(m==='BRS'&&box.checked)sets.Books.View.checked=true;
          if(!sets.Books.View.checked)Object.values(sets.BRS).forEach(x=>x.checked=false);
          if(m==='Inventory'&&box.checked)sets.Books.View.checked=true;
          if(m==='Books'&&!sets.Books.View.checked)Object.values(sets.Inventory).forEach(x=>x.checked=false);
          if(m==='GST'&&box.checked){sets.Books.View.checked=true;sets.Invoices.View.checked=true}
          if(m==='Invoices'&&box.checked){sets.Books.View.checked=true;if(a==='Create'){sets.Books.Create.checked=true;sets.Masters.View.checked=true}}
          if(m==='Books'&&!sets.Books.View.checked)sets.Invoices.View.checked=false;
          if(!sets.Books.Create.checked||!sets.Masters.View.checked)sets.Invoices.Create.checked=false;
          if(m==='Masters'&&box.checked)sets.Books.View.checked=true;
          if(m==='Books'&&!sets.Books.View.checked)Object.values(sets.Masters).forEach(el=>el.checked=false);
          if(!sets.Invoices.View.checked)Object.values(sets.GST).forEach(x=>x.checked=false);
          if(!sets.Inventory.View.checked)sets.Valuation.View.checked=false;
          syncExport()};
        }
      }
      syncExport();
    }
    function syncExport(){ex.disabled=!sets.Books.View.checked||sets.Books.View.disabled;if(ex.disabled)ex.checked=false}
    client.onchange=()=>{role.value=d.rules.find(x=>x.member===u.item&&x.client===client.value)?.role||'';update()};
    role.onchange=update;client.onchange();
    return ['Save access',()=>({org:id,item:u.item,client:client.value,role:role.value,
      rev:d.rules.find(x=>x.member===u.item&&x.client===client.value)?.rev||0,
      rights:Object.fromEntries(accessModules.map(m=>[m,actions.filter(a=>sets[m][a].checked&&!sets[m][a].disabled).concat(m==='Books'&&ex.checked&&!ex.disabled?['Export']:[])]))})];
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
      if(await askUI('Invite '+phone+' to '+d.name+'?'))await reload((await org('invite',{org:id,phone})).message);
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
      btn(ops,label,async()=>{if(await askUI(label+' for '+memberLabel(u)+'?'))await reload((await org('revoke',{org:id,item:u.item})).message)},'danger');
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
    if(c.rights.Books?.includes('View'))btn(b,'Open books',()=>books(id,c),'primary');
    if(c.rights.Profile?.includes('View'))profileSection(b,id,c);
    for(const module of modules){
      const rights=c.rights[module]||[];if(!rights.includes('View'))continue;
      const head=add(b,'div','','row section');add(head,'h3',module);
      const edit=async(operation,item={})=>{
        const data={org:id,client:c.id,module,operation,item:item.id||'',rev:item.rev||0};
        if(operation==='Delete'){if(!await askUI('Delete “'+item.title+'”?'))return}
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
      if(dirty&&!await askUI('Discard unsaved changes?'))return;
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
        save.disabled=true;status.classList.remove('warn122');status.textContent='Saving…';
        try{
          await org('profile',{org:id,client:client.id,operation:'Edit',nonce:crypto.randomUUID(),rev,profile:Object.fromEntries(new FormData(form))});
          close();toggle.textContent='View saved profile';
          body.replaceChildren();alertDesk('Client profile saved.');panel.scrollIntoView({block:'center'});
        }catch(err){status.classList.add('warn122');status.textContent=err.message||'Refresh to check the result.'}
        finally{save.disabled=false}
      });
    };
  }
}

function deviceNotice(){
  if(!matchMedia('(max-width: 760px), (pointer: coarse) and (max-width: 1100px)').matches && !navigator.userAgentData?.mobile && !/Android|iPhone|iPod|Mobile/i.test(navigator.userAgent))return;
  try{if(sessionStorage.getItem('vcom-mobile-r6'))return}catch{}
  const dlg=add(document.body,'dialog','','vc-modal deviceNote');
  dlg.setAttribute('aria-labelledby','deviceHeading');
  const hero=add(dlg,'div');add(hero,'small','V COM  /  MOBILE PREVIEW');
  add(hero,'h2','V COM is still in development').id='deviceHeading';
  const text=add(dlg,'section');
  add(text,'p','For the best layout, use a laptop or PC. On your phone, open the browser menu and select “Desktop site”.');
  const done=add(text,'button','Continue on mobile','primary');
  done.onclick=()=>dlg.close();
  dlg.onclose=()=>{try{sessionStorage.setItem('vcom-mobile-r6','1')}catch{}dlg.remove()};
  dlg.showModal();
}
deviceNotice();

function rupees(val){
  const x=BigInt(val),n=x<0n?-x:x;
  return (n/100n).toLocaleString('en-IN')+'.'+String(n%100n).padStart(2,'0');
}
const fyText=y=>'FY '+y+'–'+String(y+1).slice(-2);
const inDate=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata'}).format(new Date());
function grid(parent,labels,moneyCount=0){
  const styles=labels.map((v,i)=>i>=labels.length-moneyCount||/[₹%]/.test(v)||/^(Amount|Age|Balance|Qty|Quantity|Total|Base|Tax|Rate|IGST|CGST|SGST|Cess|Invoiced|Remaining|Return qty|Opening|Closing|Inward|Outward|Reorder at|Closing qty|Qty left|Rows|2B invoices|Documents|Version)$/.test(v)?'amount122':/^(ITC flag|ITC|RCM|IMS|POS|2B POS|Book POS|#)$/.test(v)?'center122':'text122');

  const wrap=add(parent,'div','','gridWrap'),table=add(wrap,'table'),head=add(add(table,'thead'),'tr');
  labels.forEach((x,i)=>add(head,'th',x,styles[i]).scope='col');
  const body=add(table,'tbody');
  return (values,cls='')=>{
    const tr=add(body,'tr','',cls);values.forEach((x,i)=>add(tr,'td',String(x),styles[i]));return tr;
  };
}
async function books(id,client,year,tab='Trial balance',notice='',correctId=0,route=''){
  const request=(operation,book,extra={})=>org('books',{org:id,client:client.id,operation,book,...extra});
  const d=await request('View',{fy:year});
  const owner=client.role==='Owner',can=!d.locked&&client.rights.Books.includes('Create');
  const b=shell(client.name,'Books  ·  INR  ·  '+client.role);b.classList.add('books');
  const top=add(b,'div','','row toolsNav');
  btn(top,'← Client',()=>openOrg(id,'','Clients',client.id));
  const refresh=(t=tab,msg='')=>books(id,client,d.fy,t,msg);
  btn(top,'Reload books',()=>refresh());
  const fy=d.fy;
  async function save(op,data,t){
    const payload={fy,...data};
    const result=await request(op,payload,{rev:d.rev,nonce:crypto.randomUUID()});
    try{await books(id,client,payload.fy,t,result.number?'Saved · '+result.number:'Saved.')}catch{alertDesk('Saved. Reload books for the latest data.')}
  }
  const years=add(b,'div','','row period');
  if(fy){
    const picker=select(years,'Financial year',d.years.map(y=>[String(y),fyText(y)]),String(fy));
    picker.onchange=()=>task(()=>books(id,client,Number(picker.value)));
    add(years,'strong',d.locked?'Locked':'Open');
    const op=d.locked?'Unlock':'Lock';
    if(owner)btn(years,op+' year',async()=>{if(await askUI(op+' '+fyText(fy)+' for '+client.name+'?'))await save(op,{},tab)});
  }
  if(owner)btn(years,'＋ New year',async()=>{
    const today=inDate(),start=Number(today.slice(0,4))-(today.slice(5,7)<'04'?1:0);
    const y=await modal('New financial year',f=>{
      const v=field(f,'Starting year','number',String(fy?Math.max(...d.years)+1:start));v.min=1900;v.max=2199;
      const info=add(f,'p');v.oninput=()=>{info.textContent='1 April '+v.value+' to 31 March '+(Number(v.value)+1)+'. Ledgers and balances start fresh. No automatic carry-forward.'};v.oninput();
      return ['Create year',()=>Number(v.value)];
    });
    await save('Year',{fy:y},'Ledgers');
  },'primary');
  alertDesk(notice);
  if(!fy){add(b,'p',owner?'Create a financial year to start your books.':'Ask the owner to create a financial year.','hint');return}
  const ledgers=Object.entries(d.ledgers),groups=Object.entries(d.groups);
  const choices=ledgers.map(([k,v])=>[k,v.name]).sort((a,b)=>a[1].localeCompare(b[1]));
  const tabs=add(b,'nav','','tabs');
  for(const t of ['Trial balance','Ledgers',...(client.rights.Masters?.includes('View')?['Masters']:[]),'Opening','Journal',...(client.rights.Invoices?.includes('View')?['Invoices','Returns']:[]),...(client.rights.Inventory?.includes('View')?['Stock']:[]),...(client.rights.Valuation?.includes('View')?['Valuation']:[]),...(client.rights.BRS?.includes('View')?['BRS']:[]),...(client.rights.GST?.includes('View')?['GST']:[]),'Day Book','Outstanding','Reports'])btn(tabs,t,()=>refresh(t),t===tab?'primary':'soft');
  const heading=add(b,'div','','row section');add(heading,'h2',tab);
  workspaceKeys(b,{id,client,d,tab,request,choices,can,owner,correctId});
  if(tab==='Outstanding')return outstanding93(b,id,client,d,request,can,notice,route);
  if(tab==='GST')return gst12(b,id,client,d,request,route);
  if(tab==='BRS')return bank11(b,id,client,d,route,heading,request);
  if(tab==='Valuation')return valuation101(b,id,client,d,route,heading,request);
  if(tab==='Stock')return stockPanel(b,id,client,d,route,heading,request);
  if(tab==='Returns')return returns94(b,id,client,d,route,heading,request);
  if(tab==='Invoices')return invoicePanel(b,request,d,client,id,route,heading);
  if(tab==='Masters')return masterPanel(b,request,d,client,id,route);
  if(tab==='Reports')return reportPanel(b,request,d,client,route,id);
  const history=[...d.entries].sort((a,b)=>a.date.localeCompare(b.date)||a.id-b.id);
  function split(x){return [x>0n?rupees(x):'—',x<0n?rupees(x):'—']}
  function showLines(parent,lines){
    const row=grid(parent,['Ledger','Debit ₹','Credit ₹']);
    let total=0n;
    for(const [k,v] of Object.entries(lines)){const x=BigInt(v);if(x>0)total+=x;row([d.ledgers[k].name,...split(x)])}
    row(['Total',rupees(total),rupees(total)],'total');
  }
  if(tab==='Trial balance'){
    if(!ledgers.length){add(b,'p','Create accounts in Ledgers to begin.','hint');return}
    const totals=new Map(choices.map(([k])=>[k,BigInt(d.opening[k]||0)]));
    for(const e of history)for(const [k,x] of Object.entries(e.lines))totals.set(k,totals.get(k)+BigInt(x));
    let dr=0n,cr=0n;
    const row=grid(b,['Ledger','Group','Debit ₹','Credit ₹']);
    for(const [k,x] of totals){
      const l=d.ledgers[k];if(x>0)dr+=x;else cr-=x;
      const td=row([l.name,d.groups[l.group].name,...split(x)]).firstChild;td.replaceChildren();
      btn(td,l.name,()=>books(id,client,fy,'Reports','',0,'ledger:'+k),'ledgerLink');
    }
    row(['Closing total',dr===cr?'Balanced':'Check totals',rupees(dr),rupees(cr)],'total');
  }
  if(tab==='Ledgers'){
    if(can){
      const actions=add(heading,'div','','choices');
      for(const kind of ['Group','Ledger'])btn(actions,'＋ '+kind,async()=>{
        const g=kind==='Group';
        const data=await modal('New '+kind.toLowerCase(),f=>{
          const n=field(f,kind+' name');n.maxLength=90;
          const sel=select(f,g?'Account type':'Group',g?d.roots.map(x=>[x,x]):groups.map(([k,v])=>[k,v.name+' · '+v.root]));
          return ['Save '+kind.toLowerCase(),()=>({name:n.value,[g?'root':'group']:sel.value})];
        });
        await save(kind,data,tab);
      },kind==='Ledger'?'primary':'soft');
    }
    const details=add(b,'details');add(details,'summary',groups.length+' account groups');
    const g=grid(details,['Group','Type']);groups.forEach(([,v])=>g([v.name,v.root]));
    for(const [k,v] of choices){
      const box=add(b,'details');add(box,'summary',v+' · '+d.groups[d.ledgers[k].group].name);
      box.ontoggle=()=>{
        if(!box.open||box.querySelector('table'))return;
        const row=grid(box,['Date','Particulars','Debit ₹','Credit ₹','Balance']);
        let x=0n;
        function line(date,memo,z,e){x+=BigInt(z);const tr=row([date,memo,...split(BigInt(z)),rupees(x)+(x<0?' Cr':x>0?' Dr':'')]);if(e?.invoice){tr.cells[1].replaceChildren();btn(tr.cells[1],memo,()=>books(id,client,fy,'Invoices','',0,String(e.id)),'ledgerLink')}}
        line(fy+'-04-01','Opening',d.opening[k]||0);
        history.filter(e=>e.lines[k]).forEach(e=>line(e.date,e.number+' · '+e.memo,e.lines[k],e));
      };
    }
    if(!choices.length)add(b,'p','No ledgers yet. Add a ledger under a group.','hint');
  }
  if(['Opening','Journal','Day Book'].includes(tab)){
    const opening=tab==='Opening',day=tab==='Day Book';
    const types=['Journal','Payment','Receipt','Contra'];
    const byID=new Map(history.map(e=>[e.id,e]));
    const corrections=new Map(history.filter(e=>e.corrects).map(e=>[e.corrects,e]));
    const reversals=new Map(history.filter(e=>e.reverse).map(e=>[e.reverse,e]));
    const original=byID.get(correctId);
    if(correctId&&(!original||reversals.has(correctId)||!owner||!can))return refresh('Day Book','Voucher no longer editable.');
    const allowed=choices.filter(([k])=>!opening||d.roots.slice(0,3).includes(d.groups[d.ledgers[k].group].root));
    const start=fy+'-04-01',end=(fy+1)+'-03-31';
    const dateField=(f,min=start)=>{const a=field(f,'Date','date',[min,inDate(),end].sort()[1]);a.min=min;a.max=end;return a};
    if(opening){
      add(b,'p',history.length?'Opening balances are frozen after the first journal.':'Enter balanced opening amounts before the first journal. Replacing the opening updates the entire set.','hint');
      if(Object.keys(d.opening).length)showLines(b,d.opening);
    }
    if(!day&&can&&(!opening||(owner&&!history.length))){
      if(allowed.length<2)add(b,'p',opening?'Add at least two asset, liability or equity ledgers.':'Add at least two ledgers first.','hint');
      else{
        const f=add(b,'form','','posting');
        let date,memo,voucher,reason;
        if(!opening){
          if(original){
            add(f,'strong','Correct '+original.number+' · Original will be reversed on '+original.date);
            btn(f,'Cancel correction',async()=>(await discard(b))&&refresh('Day Book'));
          }
          voucher=select(f,'Voucher type',types.map(t=>[t,t]),original?.voucher||(types.includes(route)?route:'Journal'));
          const tip=add(f,'small');
          voucher.onchange=()=>{tip.textContent=({Journal:'Use any balanced combination of ledgers.',Payment:'Debit other ledgers and credit cash or bank.',Receipt:'Debit cash or bank and credit other ledgers.',Contra:'Transfer between cash and bank ledgers only.'})[voucher.value]+(voucher.value==='Journal'?'':' Use ledgers grouped under Cash in hand or Bank accounts for cash and bank lines.')};
          voucher.onchange();
          date=dateField(f);if(original)date.value=original.date;
          memo=field(f,'Narration','text',original?.memo||'');memo.maxLength=240;
          if(original){reason=field(f,'Reason for correction');reason.maxLength=200}
        }
        const rows=add(f,'div','','entryRows'),summary=add(f,'strong'),controls=add(f,'div','','choices');
        const read=()=>Array.from(rows.children,r=>({ledger:r.querySelector('select').value,side:r.querySelectorAll('select')[1].value,amount:r.querySelector('input').value.trim()}));
        function update(){
          let dr=0n,cr=0n,valid=true;
          const values=read();
          for(const l of values){
            if(!l.amount)continue;
            if(!/^[0-9]{1,12}(?:\.[0-9]{1,2})?$/.test(l.amount)){valid=false;continue}
            const [w,p='']=l.amount.split('.');const x=BigInt(w)*100n+BigInt(p.padEnd(2,'0'));
            if(l.side==='Dr')dr+=x;else cr+=x;
          }
          summary.textContent='Dr ₹'+rupees(dr)+'   ·   Cr ₹'+rupees(cr)+'   ·   '+(dr===cr&&dr?'Balanced':'Difference ₹'+rupees(dr-cr));
          const diff=dr-cr,side=diff>0n?'Cr':'Dr';
          const candidate=values.findIndex(x=>!x.amount&&x.side===side);
          const raw=rupees(diff).replaceAll(',','');
          Array.from(rows.children).forEach((r,i)=>{
            if(!opening)billChoice(r,d,values[i],date.value,update,original);
            const a=r.querySelector('input'),hint=r.querySelector('.suggest');
            const enabled=valid&&diff!==0n&&candidate===i&&raw.length<=15;
            hint.hidden=!enabled;
            a.placeholder=enabled?raw:'';
            hint.textContent=enabled?'Use '+side+' ₹'+rupees(diff):'';
            hint.onclick=()=>{if(!a.value.trim()&&enabled){a.value=raw;update();a.focus();a.select()}};
            a.onkeydown=e=>{if(e.key==='Enter'&&enabled&&!a.value.trim()){e.preventDefault();hint.click()}};
          });
        }
        function line(k='',v=''){
          const r=add(rows,'div','','postingLine');
          const pick=select(r,'Ledger',[['','Choose ledger'],...allowed],k);pick.required=true;pick.className='acctPick';
          select(r,'Side',[['Dr','Dr'],['Cr','Cr']],v?(BigInt(v)>0?'Dr':'Cr'):(rows.children.length===1?'Dr':'Cr'));
          const a=field(r,'Amount ₹','text',v?rupees(v).replaceAll(',',''):'');a.inputMode='decimal';a.maxLength=15;
          const hint=add(r,'button','','suggest');hint.type='button';hint.hidden=true;
          const remove=add(r,'button','×','soft');remove.classList.add('removeLine');remove.type='button';remove.setAttribute('aria-label','Remove line');remove.onclick=()=>{r.remove();update()};
        }
        if(original)Object.entries(original.lines).forEach(([k,v])=>line(k,v));else if(opening&&Object.keys(d.opening).length)Object.entries(d.opening).forEach(([k,v])=>line(k,v));else{line();line()}
        f.oninput=update;update();
        const plus=add(controls,'button','＋ Line');plus.type='button';plus.onclick=()=>{line();update();rows.lastElementChild.querySelector('select').focus()};
        add(controls,'button',opening?'Save opening':original?'Post correction':'Post voucher','primary').type='submit';
        const error=add(f,'p');error.setAttribute('role','alert');
        if(memo){memo.parentElement.className='entryMemo';f.insertBefore(memo.parentElement,summary)}

        f.quickAdd=async()=>{
          const r=await modal('Create ledger',box=>{
            const n=field(box,'Ledger name');n.maxLength=90;
            const g=select(box,'Group',groups.filter(([,v])=>!opening||d.roots.slice(0,3).includes(v.root)).map(([k,v])=>[k,v.name+' · '+v.root]));
            return ['Create ledger',()=>({name:n.value,group:g.value})];
          });
          const res=await request('Ledger',{fy,...r},{rev:d.rev,nonce:crypto.randomUUID()});
          const k=String(res.rev);d.rev=res.rev;
          d.ledgers[k]=r;allowed.push([k,r.name]);
          for(const a of rows.querySelectorAll('.acctPick'))add(a,'option',r.name).value=k;
          const target=f.lastPick||rows.querySelector('.acctPick');
          if(target?.isConnected){target.value=k;target.focus();target.dispatchEvent(new Event('input',{bubbles:true}))}
          alertDesk('Ledger created.');
        };
        rows.onfocusin=e=>{f.lastPick=e.target.closest('.postingLine')?.querySelector('select')};
        f.oninput=()=>{b.dataset.dirty='1';update()};
        rows.addEventListener('click',e=>{if(e.target.closest('button'))b.dataset.dirty='1'});
        plus.addEventListener('click',()=>b.dataset.dirty='1');
        rows.querySelector('select')?.focus({preventScroll:true});
        f.onsubmit=e=>{e.preventDefault();task(async()=>{
          const lines=read(),bills={};
          Array.from(rows.children).forEach((r,i)=>{if(r.readBill)bills[lines[i].ledger]=r.readBill()});
          if(!await askUI((opening?'Save complete opening':original?'Reverse '+original.number+' and post replacement':'Post '+voucher.value)+' for '+client.name+' · '+fyText(fy)+'?'))return;
          try{await save(opening?'Opening':original?'Correct':'Journal',opening?{lines}:{lines,bills,date:date.value,memo:memo.value,voucher:voucher.value,...(original?{target:original.id,reason:reason.value}:{})},opening?tab:'Day Book')}
          catch(ex){error.textContent=ex.message+' Reload before retrying if the outcome is unclear.'}
        })};
      }
    }
    if(!opening&&!day)btn(b,'View posted vouchers →',async()=>(await discard(b))&&refresh('Day Book'));
    if(day){
      if(can)btn(heading,'＋ Voucher',()=>refresh('Journal'),'primary');
      const filters=add(b,'div','','bookFilters');
      const from=field(filters,'From','date',start),to=field(filters,'To','date',end);
      for(const v of [from,to]){v.min=start;v.max=end}
      const type=select(filters,'Type',[['','All types'],...[...types,'Sales','Purchase','Credit Note','Debit Note','Reversal'].map(t=>[t,t])]);
      const search=field(filters,'Search','search');search.placeholder='Number or narration';search.required=false;
      const count=add(b,'p','','hint'),list=add(b,'div');
      function draw(){
        list.replaceChildren();
        if(!from.value||!to.value||from.value>to.value||from.value<start||to.value>end){count.textContent='Check dates for '+fyText(fy);return}
        const found=history.filter(e=>e.date>=from.value&&e.date<=to.value&&(!type.value||type.value===e.voucher)&&(e.number+' '+e.memo).toLowerCase().includes(search.value.trim().toLowerCase())).reverse();
        count.textContent=found.length+' of '+history.length+' vouchers';
        for(const e of found){
          const box=add(list,'details');
          const reversed=reversals.get(e.id),replacement=corrections.get(e.id);
          const total=Object.values(e.lines).reduce((s,v)=>BigInt(v)>0?s+BigInt(v):s,0n);
          const head=add(box,'summary',e.number+' · '+e.date+' · ₹'+rupees(total));
          add(head,'small',e.memo+(replacement?' · Corrected':reversed?' · Reversed':''));
          const details=add(box,'div');
          box.ontoggle=()=>{
            if(!box.open||details.childElementCount)return;
            const stamp=new Date(e.time*1000).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'});
            add(details,'small',e.voucher+' · #'+e.id+' · '+stamp+' IST · User '+e.actor);
            if(e.reverse)add(details,'p','Reversal of '+byID.get(e.reverse).number);
            if(reversed)add(details,'p','Reversed by '+reversed.number+' · '+reversed.memo);
            if(replacement)add(details,'p','Replaced by '+replacement.number);
            if(e.invoice)btn(details,'Invoice details',()=>books(id,client,fy,'Invoices','',0,String(e.id)));
            if(e.corrects)add(details,'p','Corrects '+byID.get(e.corrects).number+' · '+reversals.get(e.corrects).memo);
            for(const [k,a] of Object.entries(e.bills||{})){
              add(details,'small',d.ledgers[k].name+' · '+a.kind+' '+(a.ref||'')+' '+(a.due||''));
              for(const t of a.targets||[])add(details,'p',(d.bills.rows.find(x=>x.key===t.key)?.ref||t.key)+' · ₹'+rupees(t.value));
            }
            showLines(details,e.lines);
            if(owner&&!d.locked&&!e.reverse&&!reversed){
              const actions=add(details,'div','','choices');
              if(!e.adjustment&&!['Sales','Purchase','Credit Note','Debit Note'].includes(e.voucher))btn(actions,'Correct voucher',()=>books(id,client,fy,'Journal','',e.id));
              btn(actions,'Reverse voucher',async()=>{
                const change=await modal('Reverse '+e.number,f=>{
                  const date=dateField(f,e.date),memo=field(f,'Reason');
                  return ['Post reversal',()=>({date:date.value,memo:memo.value,target:e.id})];
                });
                await save('Reverse',change,tab);
              },'danger');
            }
          };
        }
      }
      filters.oninput=draw;filters.onchange=draw;draw();
    }
  }
}

async function reportPanel(b,request,d,client,route='',id){
  const fy=d.fy,begin=fy+'-04-01',finish=(fy+1)+'-03-31';
  const types=[['pl','Profit & Loss'],['bs','Balance Sheet'],['trial','Detailed trial balance'],['cash','Cash Book'],['bank','Bank Book'],['ledger','Ledger statement']];
  const controls=add(b,'div','','reportFilters');
  const type=select(controls,'Report',types,'pl');
  const from=field(controls,'From','date',begin),to=field(controls,'To','date',finish);
  for(const a of [from,to]){a.min=begin;a.max=finish}
  const filter=select(controls,'Ledger',[]);
  const apply=btn(controls,'Show report',()=>load(query()),'primary');
  const panel=add(b,'section','','reportSheet');
  const path=[];
  const query=()=>({fy,report:type.value,start:type.value==='bs'?begin:from.value,end:to.value,ledger:filter.value});
  function choices(key=''){
    const v=type.value;
    from.parentElement.hidden=v==='bs';
    filter.parentElement.hidden=!['bank','cash','ledger'].includes(v);
    filter.replaceChildren();
    if(v!=='ledger')add(filter,'option','All ledgers').value='';
    for(const [k,l] of Object.entries(d.ledgers).sort((a,b)=>a[1].name.localeCompare(b[1].name))){
      if(v==='ledger'||v==='cash'&&l.group==='g0'||v==='bank'&&l.group==='g1')add(filter,'option',l.name).value=k;
    }
    if(key)filter.value=key;
  }
  function dirty(){panel.replaceChildren();alertDesk('');path.length=0}
  type.onchange=()=>{dirty();choices()};
  from.oninput=to.oninput=filter.onchange=dirty;
  function amount(x,signed=false){
    const v=BigInt(x);return signed?rupees(v)+(v<0?' Cr':v>0?' Dr':''):v<0?'('+rupees(v)+')':rupees(v);
  }
  async function load(q){
    if(q.report==='ledger'&&!q.ledger)throw Error('Create a ledger first.');
    if(!q.start||!q.end||q.start>q.end||q.start<begin||q.end>finish)throw Error('Check dates for '+fyText(fy));
    let r;
    for(const a of controls.querySelectorAll('button,select,input'))a.disabled=true;
    try{r=(await request('Report',q,{rev:d.rev})).report}
    finally{for(const a of controls.querySelectorAll('button,select,input'))a.disabled=false}
    alertDesk('');panel.replaceChildren();
    type.value=q.report;from.value=r.start;to.value=r.end;choices(q.ledger);
    const ops=add(panel,'div','','choices noPrint');
    if(path.length)btn(ops,'← Back to report',async()=>{const prev=path.pop();try{await load(prev)}catch(e){path.push(prev);throw e}});
    btn(ops,'Print / PDF',()=>window.print());
    if(client.rights.Books.includes('Export'))btn(ops,'Excel ↓',async()=>{
      const file=await request('Excel',q,{rev:r.rev});
      if(!(file instanceof Blob))throw Error('Excel export not available.');
      const url=URL.createObjectURL(file),a=add(document.body,'a');a.href=url;a.download='VCOM-'+q.report+'-'+r.start+'-'+r.end+'.xlsx';a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
    },'primary');
    add(panel,'small',r.client+'   /   '+fyText(fy)+'   /   INR','reportName');
    add(panel,'h2',r.title);
    add(panel,'small',(q.report==='bs'?'As at '+r.end:r.start+'  to  '+r.end)+'   ·   Revision '+r.rev);
    const cards=add(panel,'div','','reportCards');
    for(const [k,v] of r.cards){
      const card=add(cards,'div');add(card,'small',k);add(card,'strong','₹'+amount(v,k==='Opening'||k==='Closing'));
    }
    if(r.rows.some(x=>x.key))add(panel,'small','Select a ledger name to see its entries.','noPrint');
    const wrap=add(panel,'div','','reportWrap'),table=add(wrap,'table','','reportTable');
    const head=add(add(table,'thead'),'tr');
    r.columns.forEach((v,i)=>add(head,'th',v,i>=r.numeric?'money':''));
    const body=add(table,'tbody');
    for(const row of r.rows){
      const tr=add(body,'tr','',row.style);
      row.cells.forEach((x,i)=>{
        const numeric=i>=r.numeric,td=add(tr,'td','',numeric?'money':'');
        const bill=r.columns[i]==='Voucher'&&x&&d.entries.find(e=>e.invoice&&e.number===x);
        if(bill)btn(td,x,()=>books(id,client,fy,'Invoices','',0,String(bill.id)),'ledgerLink');
        else if(row.key&&i===r.columns.indexOf('Ledger')){
          btn(td,x,async()=>{
            path.push(q);
            try{await load({...q,report:row.key==='@pl'?'pl':'ledger',ledger:row.key==='@pl'?'':row.key});panel.scrollIntoView({block:'start'})}
            catch(e){path.pop();throw e}
          },'ledgerLink');
        }else td.textContent=numeric&&x!==''?amount(x,r.columns[i]==='Balance'):x;
      });
    }
    if(r.note)add(panel,'small',r.note,'reportNote');
  }
  if(route)type.value=route.split(':')[0];choices(route.split(':')[1]);await load(query());
}

async function masterPanel(b,request,d,client,id,route){
  const fy=d.fy,perms=client.rights.Masters||[];
  const {masters}=await request('MasterList',{fy},{rev:d.rev});
  const types=['Customer','Supplier','Product','Service'];
  const container=add(b,'div','','masterArea');
  let kind=types.includes(route)?route:'Customer';
  let filter='';
  function list(){
    container.replaceChildren();b.dataset.dirty='';
    const bar=add(container,'div','','masterBar');
    for(const t of types){
      const count=masters.filter(x=>x.kind===t).length;
      btn(bar,t+'s ('+count+')',()=>{kind=t;filter='';list()},kind===t?'primary':'soft');
    }
    const line=add(container,'div','','row tools');
    const search=add(line,'input');search.type='search';search.placeholder='Search '+kind.toLowerCase()+'s by name or code';search.value=filter;
    if(!d.locked&&perms.includes('Create'))btn(line,'＋ New '+kind.toLowerCase(),()=>editor(null),'primary newMaster');
    const view=add(container,'div','','gridWrap');
    function draw(){
      filter=search.value;view.replaceChildren();
      const party=['Customer','Supplier'].includes(kind);
      const row=grid(view,party?['Name','Code','Mobile','GSTIN','Ledger','Status']:['Name','Code','Unit','HSN / SAC','Sale ₹','Cost ₹','GST %','Status']);
      let count=0;
      for(const m of masters){
        const x=m.fields;
        if(m.kind!==kind||!(x.name+' '+x.code).toLowerCase().includes(filter.trim().toLowerCase()))continue;
        count++;
        const tr=row([x.name,x.code||'—',...(party?[x.mobile||'—',x.gstin||'—',d.ledgers[x.ledger]?.name||'Unlinked']:[x.unit,x.hsn||'—',x.sale||'—',x.cost||'—',x.gst||'—']),x.status]);
        tr.firstChild.replaceChildren();btn(tr.firstChild,x.name,()=>editor(m),'ledgerLink');
      }
      if(!count)add(view,'p',filter?'No matches.':'No '+kind.toLowerCase()+'s in this year.','hint');
    }
    search.oninput=draw;draw();
    add(container,'small','Masters belong to '+fyText(fy)+'. Select a name for details. Inactive records retain their history.');
    search.focus({preventScroll:true});
  }
  function editor(m){
    container.replaceChildren();
    const x=m?.fields||{}, party=['Customer','Supplier'].includes(kind);
    const editable=!d.locked&&perms.includes(m?'Edit':'Create');
    const name=(m?(editable?'Alter ':'View '):'Create ')+kind.toLowerCase();
    const top=add(container,'div','','row tools');add(top,'h3',name);
    btn(top,'← Master list',async()=>{if((await discard(b)))list()},'soft masterBack');
    const f=add(container,'form','','masterEdit');f.autocomplete='off';
    const fields={};
    const input=(k,title,max,required=false,type='text',def='')=>{
      const a=field(f,title+(required?' *':''),type,x[k]??def);
      a.name=k;a.required=required;a.maxLength=max;fields[k]=a;
    };
    const pick=(k,title,items,def='')=>{const a=select(f,title,items,x[k]??def);a.name=k;fields[k]=a};
    input('name','Name',90,true);input('code',party?'Party code':'Item code',36);
    pick('status','Status',[['Active','Active'],['Inactive','Inactive']],'Active');
    if(party){
      input('contact','Contact person',80);input('mobile','Mobile (+91)',18,false,'tel');input('email','Email',160,false,'email');
      input('gstin','GSTIN',15);input('days','Credit days',4);fields.days.inputMode='numeric';
      const opts=[['','Unlinked']];
      if(client.rights.Books.includes('Create'))opts.push(['new','Create ledger with same name']);
      for(const [k,v] of Object.entries(d.ledgers))if(v.group===(kind==='Customer'?'g2':'g4'))opts.push([k,v.name]);
      pick('ledger',kind==='Customer'?'Trade receivables':'Trade payables',opts);
      input('address','Address',300);fields.address.parentElement.className='wide';
    }else{
      input('unit','Unit',20,true,'text',kind==='Product'?'Nos':'Service');
      input('hsn',kind==='Product'?'HSN':'SAC',8);input('gst','GST %',6);
      input('sale','Selling price ₹',15);input('cost','Purchase price ₹',15);
      for(const k of ['gst','sale','cost'])fields[k].inputMode='decimal';
      input('description','Description',300);fields.description.parentElement.className='wide';
    }
    const help=party?'Optional ledger link. Changing a link will not change previous vouchers. GSTIN format only.':'Rates are editable defaults. No tax or stock transaction is posted.';
    add(f,'small',help,'wide');
    if(m)add(f,'small','Version '+m.version+' · '+new Date(m.time*1000).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})+' IST','wide');
    if(!editable){Object.values(fields).forEach(a=>a.disabled=true);f.onsubmit=e=>e.preventDefault();return}
    const footer=add(f,'div','','wide row');const error=add(footer,'span');error.role='alert';
    add(footer,'button','Save '+kind.toLowerCase(),'primary').type='submit';
    f.oninput=()=>b.dataset.dirty='1';
    f.onsubmit=e=>{
      e.preventDefault();task(async()=>{
        const data=Object.fromEntries(new FormData(f));
        if(data.ledger==='new'&&!await askUI('Create a new trade ledger and save this '+kind.toLowerCase()+'?'))return;
        try{
          await request('MasterSave',{fy,kind,fields:data,id:m?.id||'',version:m?.version||0},{rev:d.rev,nonce:crypto.randomUUID()});
          b.dataset.dirty='';
          await books(id,client,fy,'Masters',kind+' saved.',0,kind);
        }catch(err){error.textContent=err.message+' Check the list before retrying.'}
      });
    };
    fields.name.focus({preventScroll:true});
  }
  list();
}

function discard(b){return !b.dataset.dirty||askUI('Leave without saving your changes?')}
function askUI(message){
  if(document.querySelector('.confirm122[open]'))return Promise.resolve(false);
  return new Promise(resolve=>{
    const dlg=add(document.body,'dialog','','vc-modal confirm122');
    const risky=/^(Remove|Delete|Decline|Revoke|Discard|Leave|Replace|Reverse|Unmatch|Undo)/i.test(message);
    const discard=/^(Discard|Leave)/.test(message);
    const title=discard?'Unsaved changes':message.split(/[?·]/)[0].trim().split(' ').slice(0,1)[0];
    const verb=/^(Remove|Delete|Decline|Revoke|Replace|Reverse|Unmatch|Undo|Save|Import|Post|Lock|Unlock|Invite|Match|Create)$/.test(title)?title:'Confirm';
    const head=add(dlg,'header');
    add(head,'small','V COM');
    add(head,'h2',discard?title:'Confirm action').id='question122';
    add(dlg,'p',message).id='detail122';
    dlg.setAttribute('aria-labelledby','question122');dlg.setAttribute('aria-describedby','detail122');
    const bar=add(dlg,'div','','choices');
    const no=add(bar,'button',discard?'Keep editing':'Cancel','soft');
    const yes=add(bar,'button',discard?'Discard changes':verb,risky?'danger':'primary');
    const finish=v=>{dlg.close();dlg.remove();resolve(v)};
    no.autofocus=true;no.onclick=()=>finish(false);yes.onclick=()=>finish(true);
    dlg.oncancel=e=>{e.preventDefault();finish(false)};
    dlg.showModal();no.focus()
  })
}
// Preserve constraint validation, replacing browser bubbles with accessible inline feedback.
const errors122=new WeakMap();let first122=null,seq122=0;
function clear122(input){
  const hint=errors122.get(input);if(!hint)return;
  const ids=(input.getAttribute('aria-describedby')||'').split(' ').filter(x=>x&&x!==hint.id);
  if(ids.length)input.setAttribute('aria-describedby',ids.join(' '));else input.removeAttribute('aria-describedby');
  input.removeAttribute('aria-invalid');hint.remove();errors122.delete(input);
}
document.addEventListener('invalid',e=>{
  const input=e.target;e.preventDefault();clear122(input);
  const hint=add(input.parentElement,'small',input.validationMessage||'Check this field.','field122');
  input.after(hint);hint.id='feedback122-'+(++seq122);hint.role='alert';
  input.setAttribute('aria-invalid','true');
  input.setAttribute('aria-describedby',((input.getAttribute('aria-describedby')||'')+' '+hint.id).trim());
  errors122.set(input,hint);
  if(!first122){first122=input;queueMicrotask(()=>{const t=first122;first122=null;if(t.isConnected&&t.offsetWidth){t.focus();t.scrollIntoView({block:'nearest'})}})}
},true);
for(const name of ['input','change'])document.addEventListener(name,e=>clear122(e.target),true);

function workspaceKeys(b,{id,client,d,tab,request,choices,can,owner,correctId}){
  const rail=add(b,'aside','','keyRail noPrint');
  const hot=new Map(),fy=d.fy;
  function key(name,title,fn){
    const a=add(rail,'button');a.type='button';add(a,'kbd',name);add(a,'span',title);
    a.onclick=()=>task(fn);hot.set(name.toLowerCase(),a);
  }
  const go=async(t,route='')=>{if((await discard(b)))return books(id,client,fy,t,'',0,route)};
  add(rail,'strong','V COM  /  BOOKS');
  key('F1','Shortcuts',shortcutGuide);
  key('F2','Date',()=>{
    const input=b.querySelector('input[type=date]:not([disabled])');
    if(input){const visible=[...b.querySelectorAll('input[type=date]')].find(x=>x.offsetWidth);visible?.focus()}
    else alertDesk('Select Journal, Day Book or Reports to enter a date.');
  });
  if(can){
    for(const [shortcut,kind] of [['F4','Contra'],['F5','Payment'],['F6','Receipt'],['F7','Journal']]){
      key(shortcut,kind,()=>{
        const v=b.querySelector('.posting label select');
        if(tab==='Journal'&&v){
          v.value=kind;v.dispatchEvent(new Event('change'));v.dispatchEvent(new Event('input',{bubbles:true}));b.dataset.dirty='1';b.querySelector('.acctPick')?.focus();return;
        }
        return go('Journal',kind)
      });
    }
  }
  if(can&&client.rights.Invoices?.includes('Create')){
    key('Alt+F8','Credit note',()=>go('Returns','Sales'));
    key('Alt+F9','Debit note',()=>go('Returns','Purchase'));
    key('F8','Sales',()=>go('Invoices','Sales'));
    key('F9','Purchase',()=>go('Invoices','Purchase'));
  }
  if(client.rights.GST?.includes('View'))key('Alt+J','GST',()=>go('GST'));
  if(client.rights.BRS?.includes('View'))key('Alt+K','Bank reconciliation',()=>go('BRS'));
  if(client.rights.Valuation?.includes('View'))key('Alt+V','Valuation',()=>go('Valuation'));
  key('Alt+T','Trial balance',()=>go('Trial balance'));
  if(client.rights.Inventory?.includes('View'))key('Alt+I','Inventory',()=>go('Stock'));
  key('Alt+L','Ledgers',()=>go('Ledgers'));
  if(client.rights.Masters?.includes('View'))key('Alt+M','Masters',()=>go('Masters'));
  if(client.rights.Invoices?.includes('View'))key('Alt+N','Returns',()=>go('Returns'));
  key('Alt+O','Outstanding',()=>go('Outstanding'));
  key('Alt+D','Day Book',()=>go('Day Book'));
  key('Alt+R','Reports',()=>go('Reports'));
  key('Alt+B','Balance Sheet',()=>go('Reports','bs'));
  key('Alt+P','Profit & Loss',()=>go('Reports','pl'));
  if(can&&['Opening','Journal','Ledgers'].includes(tab))key('Alt+C','New ledger',()=>{
    const f=b.querySelector('.posting');
    if(f?.quickAdd)return f.quickAdd();
    if(tab==='Ledgers'){setTimeout(()=>[...b.querySelectorAll('button')].find(a=>a.textContent==='＋ Ledger')?.click(),0);return}
    return go('Ledgers');
  });
  if(tab==='Masters'&&client.rights.Masters?.includes('Create')&&!d.locked)key('Alt+C','Create',()=>setTimeout(()=>b.querySelector('.newMaster')?.click(),0));
  if(tab==='GST'){
    key('Alt+Y','GST dashboard',()=>setTimeout(()=>b.querySelector('.gstDashboard')?.click(),0));
    key('Alt+Q','2B matching',()=>setTimeout(()=>b.querySelector('.gstMatch')?.click(),0));
    if(client.rights.Books.includes('Export'))key('Alt+E','Excel',()=>setTimeout(()=>b.querySelector('.gstExport')?.click(),0))
  }
  if(tab==='BRS'){
    key('Alt+G','Group match',()=>setTimeout(()=>b.querySelector('.group111')?.click(),0));
    key('Alt+U','Reconcile',()=>setTimeout(()=>b.querySelector('.report111')?.click(),0));
    if(client.rights.Books.includes('Export'))key('Alt+E','Excel',()=>setTimeout(()=>{const a=b.querySelector('.excel111');if(a)a.click();else alertDesk('Open Balance report and calculate first.')},0));
  }
  if(tab==='Reports'&&client.rights.Books.includes('Export'))key('Alt+E','Excel',()=>setTimeout(()=>b.querySelector('.reportSheet .primary')?.click(),0));
  if(['Masters','Journal','Opening','Invoices','Returns'].includes(tab))key('Ctrl+A','Accept',()=>setTimeout(()=>b.querySelector('.posting,.masterEdit,.invoiceEntry')?.requestSubmit(),0));
  key('Esc','Back',()=>{
    const back=b.querySelector('.masterBack')||[...b.querySelectorAll('.reportSheet button')].find(x=>x.textContent==='← Back to report');
    if(back)return setTimeout(()=>back.click(),0);
    if(tab==='Trial balance')return openOrg(id,'','Clients',client.id);
    return go('Trial balance');
  });
  b.runKey=name=>{const a=hot.get(name);if(a)a.click();return !!a};

  // Await the user's choice before changing views. Keep the draft on cancellation or failure.
  for(const button of [...b.querySelectorAll('.tabs button,.toolsNav button,.period button'),...desk.firstElementChild.querySelectorAll('button:not(.guideBtn)')]){
    const run=button.onclick;
    button.onclick=async e=>{
      if(working||!await discard(b)||!button.isConnected)return;
      return run.call(button,e)
    }
  }
  const fyPicker=b.querySelector('.period select');
  if(fyPicker)fyPicker.onchange=()=>{
    const next=Number(fyPicker.value);fyPicker.value=String(fy);
    task(async()=>{if(await discard(b))return books(id,client,next)})
  };
  window.scrollTo(0,0);
}
document.addEventListener('keydown',e=>{
  const b=desk.querySelector('.books');
  if(e.defaultPrevented||e.isComposing||e.metaKey)return;
  if(e.key==='F1'&&!e.ctrlKey&&!e.altKey&&!e.shiftKey&&!desk.hidden){
    e.preventDefault();if(!e.repeat&&!document.querySelector('dialog[open]'))shortcutGuide();return
  }
  if(!b)return;
  const dlg=document.querySelector('dialog[open]');
  const key=e.key.toLowerCase();
  const form=e.target.closest('form');
  if(e.ctrlKey&&!e.altKey&&(key==='a'||key==='enter')&&form&&form.querySelector('button[type=submit]')){
    e.preventDefault();if(!e.repeat&&(!working||dlg))form.requestSubmit();return
  }
  if(!dlg&&!e.ctrlKey&&!e.shiftKey&&key!=='enter'){
    const name=(e.altKey?'alt+':'')+(key==='escape'?'esc':key);
    if(b.runKey?.(name)){e.preventDefault();return}
  }
  if(!form||e.altKey||e.ctrlKey||key!=='enter'||!e.target.matches('input,select'))return;
  e.preventDefault();
  const fields=[...form.querySelectorAll('input,select,button[type=submit]')].filter(a=>a.offsetWidth&&!a.disabled);
  const next=fields[fields.indexOf(e.target)+(e.shiftKey?-1:1)];
  if(next){next.focus();if(next.type==='text')next.select()}
});
window.addEventListener('beforeunload',e=>{if(desk.querySelector('.books')?.dataset.dirty){e.preventDefault();e.returnValue=''}});

function invoiceSheet(box,x,number,reversed){
  const cash=v=>'₹'+rupees(v);
  add(box,'small',number?'V COM   /   ACCOUNTING COPY':'V COM   /   REVIEW BEFORE POSTING');
  add(box,'h2',x.type+(x.source?' · ':' invoice · ')+x.ref+(reversed?'  ·  REVERSED':''));
  add(box,'p',x.company+'   ·   '+x.date+'   ·   '+(number||'Unposted'));
  if(x.gstDetails)add(box,'p','POS '+(x.gstDetails.pos||'pending')+' · '+(x.gstDetails.supply||'Supply pending')+(x.gstDetails.category?' · '+x.gstDetails.category:''));
  if(x.source){
    add(box,'strong','Against '+x.original+' · '+x.originalDate);
    add(box,'p','Reason · '+x.reason);
    add(box,'p','At posting · Adjusted '+cash(x.applied)+' · Left on account '+cash(x.unallocated),'noteSummary');
  }
  if(x.due)add(box,'p','Due '+x.due);
  add(box,'strong',(['Sales','Credit Note'].includes(x.type)?'Customer':'Supplier')+' · '+x.name);
  if(x.address||x.gstin)add(box,'p',[x.address,x.gstin].filter(Boolean).join(' · '));
  const row=grid(box,['Item','HSN / SAC','Qty','Rate ₹','Base ₹','GST %','Tax ₹','Total ₹']);
  for(const i of x.items)row([i.name,i.hsn||'—',i.qty+' '+i.unit,rupees(i.rate),rupees(i.net),i.gst,rupees(i.tax),rupees(BigInt(i.net)+BigInt(i.tax))]);
  const sums=add(box,'div','','billSums');
  add(sums,'span','Subtotal '+cash(x.base));
  for(const [name,a] of Object.entries(x.taxes))add(sums,'span',name+' '+cash(a.value));
  add(sums,'strong','Total '+cash(x.total));
  add(box,'h3','Ledger posting');
  const ledger=grid(box,['Account','Debit ₹','Credit ₹']);
  for(const [k,v] of Object.entries(x.lines))ledger([x.accounts[k],v>0?rupees(v):'—',v<0?rupees(v):'—']);
  add(box,'small','Internal accounting record only. Tax treatment supplied by the user. No portal submission.');
}
async function invoicePanel(b,request,d,client,id,route,heading){
  const fy=d.fy;
  const go=(next='',notice='')=>books(id,client,fy,'Invoices',notice,0,next);
  const writable=!d.locked&&client.rights.Invoices.includes('Create')&&client.rights.Books.includes('Create');
  const entries=d.entries.filter(x=>x.invoice).reverse(),voided=new Set(d.entries.map(x=>x.reverse));
  if(!route){
    if(writable){
      const ops=add(heading,'div','','choices');
      for(const t of ['Sales','Purchase'])btn(ops,'＋ '+t,()=>go(t),'primary');
    }
    if(!entries.length){add(b,'p','No invoices for this year. Link a customer or supplier to a ledger in Masters and add a product or service.','hint');return}
    const search=field(b,'Find invoice','search');search.placeholder='Party, reference or voucher';search.required=false;
    const list=add(b,'div');
    function draw(){
      list.replaceChildren();
      const row=grid(list,['Date','Type','Reference','Party','Voucher','Amount ₹','Status']);
      for(const e of entries){
        const x=e.invoice;
        if(x.source)continue;
        if(![x.name,x.ref,x.type,e.number].join(' ').toLowerCase().includes(search.value.trim().toLowerCase()))continue;
        const r=row([x.date,x.type,'',x.name,e.number,rupees(x.total),voided.has(e.id)?'Reversed':'Posted']);
        btn(r.children[2],x.ref,()=>go(String(e.id)),'ledgerLink');
      }
    }
    search.oninput=draw;draw();return;
  }
  const back=async()=>{if((await discard(b)))return go()};
  if(!['Sales','Purchase'].includes(route)){
    const entry=entries.find(e=>String(e.id)===route);
    if(!entry)return go();
    const sheet=add(b,'section','','reportSheet billSheet');
    const bar=add(sheet,'div','','choices noPrint');
    btn(bar,'← Register',entry.invoice.source?()=>books(id,client,fy,'Returns'):back,'soft masterBack');
    if(entry.invoice.source)btn(bar,'Original invoice',()=>go(String(entry.invoice.source)));
    else{
      if(writable&&!voided.has(entry.id))btn(bar,entry.invoice.type==='Sales'?'＋ Credit Note':'＋ Debit Note',()=>books(id,client,fy,'Returns','',0,String(entry.id)));
      for(const n of entries.filter(n=>n.invoice.source===entry.id))btn(bar,n.invoice.ref+(voided.has(n.id)?' (reversed)':''),()=>go(String(n.id)));
    }
    btn(bar,'Print / PDF',()=>window.print(),'primary');
    invoiceSheet(sheet,entry.invoice,entry.number,voided.has(entry.id));return;
  }
  if(!writable)return go();
  btn(heading,'← Register',back,'soft masterBack');
  const {masters}=await request('MasterList',{fy},{rev:d.rev});
  const sale=route==='Sales',kind=sale?'Customer':'Supplier',active=masters.filter(m=>m.fields.status==='Active');
  const sku=active.filter(m=>['Product','Service'].includes(m.kind));
  const parties=active.filter(m=>m.kind===kind&&d.ledgers[m.fields.ledger]);
  const ledgers=Object.entries(d.ledgers);
  const tradeList=ledgers.filter(([,l])=>l.group===(sale?'g7':'g9'));
  const taxList=ledgers.filter(([,l])=>!['g0','g1','g2','g4'].includes(l.group)&&d.groups[l.group].root===(sale?'Liabilities':'Assets'));
  const missing=[];
  if(!parties.length)missing.push('Link an active '+kind.toLowerCase()+' to a trade ledger in Masters.');
  if(!sku.length)missing.push('Add a product or service in Masters.');
  if(!tradeList.length)missing.push('In Ledgers, create an account under '+(sale?'Sales':'Purchases')+'.');
  if(missing.length){add(b,'h3',route+' setup');for(const msg of missing)add(b,'p',msg);return}
  const f=add(b,'form','','invoiceEntry');
  add(f,'h3',route+' invoice  /  '+fyText(fy));
  const main=add(f,'div','','billFields');
  function pick(root,label,opts){
    const s=select(root,label,[['','Choose…'],...opts]);s.required=true;return s
  }
  const start=fy+'-04-01',end=(fy+1)+'-03-31';
  const date=field(main,'Date','date',[start,inDate(),end].sort()[1]);date.min=start;date.max=end;
  const ref=field(main,sale?'Invoice number':'Supplier invoice number');ref.maxLength=40;
  const party=pick(main,kind,parties.map(m=>[m.id,m.fields.name]));
  const trade=pick(main,sale?'Sales ledger':'Purchase ledger',tradeList.map(([k,l])=>[k,l.name]));
  if(tradeList.length===1)trade.selectedIndex=1;
  const posCode=field(main,'Place of supply · 2-digit code');posCode.required=false;posCode.maxLength=2;posCode.pattern='[0-9]{2}';posCode.inputMode='numeric';posCode.placeholder='Pending review';
  const supply=select(main,'Supply type',[['','Pending review'],...['Regular','Exempt','Nil rated','Non-GST','Zero rated','Reverse charge','Other'].map(t=>[t,t])]);
  const category=sale?select(main,'Recipient type',[['','Suggest from GSTIN · review'],['B2B','B2B'],['B2C','B2C']]):null;
  const mode=pick(main,'Tax treatment',[['None','No tax'],['Split','CGST + SGST'],['IGST','IGST']]);
  const taxes={};
  for(const label of ['CGST','SGST','IGST'])taxes[label]=pick(main,label+' ledger',taxList.map(([k,l])=>[k,l.name]));
  const note=add(f,'small');
  const lines=add(f,'div'),tools=add(f,'div','','row'),rows=[];
  const total=add(tools,'strong');
  function update(){
    const split=mode.value==='Split',none=mode.value==='None';
    for(const [k,t] of Object.entries(taxes)){
      const shown=k==='IGST'?mode.value==='IGST':split;
      t.disabled=!shown;t.parentElement.hidden=!shown;
    }
    note.textContent='Rates exclude tax. Verify GST manually.'+(split||mode.value==='IGST'?' Use separate '+(sale?'liability':'asset')+' ledgers for each tax component.':'');
    let sum=0n,ok=true;
    for(const r of rows){
      r.gst.disabled=none;
      function parse(s,n){
        if(!new RegExp('^[0-9]{1,12}(?:[.][0-9]{1,'+n+'})?$').test(s))throw Error();
        const [a,b='']=s.split('.');return BigInt(a+b.padEnd(n,'0'))
      }
      try{
        const net=(parse(r.qty.value,3)*parse(r.rate.value,2)+500n)/1000n,bp=none?0n:parse(r.gst.value,2);
        const value=net+(split?2n*((net*bp+10000n)/20000n):(net*bp+5000n)/10000n);
        r.amount.textContent='₹'+rupees(value);sum+=value;
      }catch{ok=false;r.amount.textContent='—'}
    }
    total.textContent=ok?'Total ₹'+rupees(sum):'Complete each line';
  }
  function line(){
    if(rows.length>=100)return;
    const box=add(lines,'div','','billLine');
    const item=pick(box,'Product / service',sku.map(m=>[m.id,[m.fields.code,m.fields.name].filter(Boolean).join(' · ')]));
    const qty=field(box,'Quantity','text','1'),rate=field(box,'Rate ₹'),gst=field(box,'GST %');
    for(const a of [qty,rate,gst])a.inputMode='decimal';
    const amount=add(box,'strong','—');
    const r={item,qty,rate,gst,amount};rows.push(r);
    item.onchange=()=>{const x=sku.find(m=>m.id===item.value)?.fields;rate.value=x?.[sale?'sale':'cost']||'';gst.value=x?.gst||'';qty.parentElement.firstChild.textContent='Qty '+(x?.unit||'');update()};
    const remove=btn(box,'×',()=>{if(rows.length>1){rows.splice(rows.indexOf(r),1);box.remove();b.dataset.dirty='1';update()}},'soft');
    remove.setAttribute('aria-label','Remove item');update();return item;
  }
  btn(tools,'＋ Line',()=>{line()?.focus();b.dataset.dirty='1'});
  line();mode.onchange=update;
  f.oninput=()=>{b.dataset.dirty='1';update()};
  add(f,'button','Review posting','primary').type='submit';
  const err=add(f,'p');err.setAttribute('role','alert');
  ref.focus();
  f.onsubmit=e=>{e.preventDefault();task(async()=>{
    const q={fy,type:route,date:date.value,gstDetails:{pos:posCode.value,supply:supply.value,category:category?.value||""},ref:ref.value,party:party.value,trade:trade.value,mode:mode.value,taxes:Object.fromEntries(Object.entries(taxes).filter(([,a])=>!a.disabled).map(([k,a])=>[k,a.value])),rows:rows.map(r=>({id:r.item.value,qty:r.qty.value,rate:r.rate.value,gst:r.gst.disabled?'0':r.gst.value}))};
    err.textContent='';
    try{
      const {doc,token}=await request('PreviewInvoice',q,{rev:d.rev});
      const confirmed=await modal('Review '+route.toLowerCase(),form=>{
        form.closest('dialog').classList.add('billDialog');
        invoiceSheet(form,doc);
        return ['Post invoice',()=>true];
      });
      if(!confirmed)return;
      const result=await request('Invoice',{...q,token},{rev:d.rev,nonce:crypto.randomUUID()});
      b.dataset.dirty='';f.inert=true;
      try{await go(String(result.rev),'Posted · '+result.number)}catch{err.textContent='Posted. Reload the invoice register.'}
    }catch(ex){if(ex?.message&&ex.message!=='Cancelled.')err.textContent=ex.message+' Check the register before retrying.'}
  })};
}

// A posted match changes two open amounts by equal paise without changing either ledger.
function openItems(d,asof,posting=false){
  const balances=new Map(d.bills.rows.map(x=>[x.key,BigInt(x.value)]));
  for(const t of d.bills.links){
    if((!posting&&t.date>asof)||(t.void&&t.void<=asof))continue;
    for(const k of [t.src,t.dst])balances.set(k,balances.get(k)-BigInt(t.value));
  }
  return d.bills.rows.filter(x=>x.date<=asof&&(!x.void||(!posting&&x.void>asof))).map(x=>({...x,left:balances.get(x.key)})).sort((a,b)=>(a.due||a.date).localeCompare(b.due||b.date));
}
const plain93=n=>rupees(n).replaceAll(',','');
function paise93(v){
  if(!/^\d{1,12}(?:\.\d{1,2})?$/.test(v))return 0n;
  const [a,b='']=v.split('.');return BigInt(a)*100n+BigInt(b.padEnd(2,'0'));
}
function billChoice(r,d,line,date,update,original){
  const k=line.ledger,stamp=[k,line.side,date].join('/');
  if(r.billStamp===stamp){r.tally?.();return}
  r.billStamp=stamp;r.tally=null;r.readBill=null;r.querySelector('.billChoice')?.remove();
  if(!['g2','g4'].includes(d.ledgers[k]?.group))return;
  const pane=add(r,'div','','billChoice'),more=add(pane,'div','','billExtra');
  const pending=openItems(d,date,true).filter(x=>x.k===k&&x.side!==line.side&&x.left>0n&&x.id!==original?.id);
  const prev=original?.bills?.[k];
  const kinds=['Against Reference','New Reference','Advance','On Account'];
  const type=select(pane,'Bill allocation',[['','Select method…'],...kinds.map(x=>[x,x])],prev?.kind||(pending.length?'':'On Account'));
  type.required=true;pane.append(more);
  const amount=r.querySelector('input');
  function renderBill(){
    more.replaceChildren();r.tally=null;
    const kind=type.value;
    r.readBill=()=>({kind});
    if(!kind){add(more,'small',pending.length+' open item(s). Choose Against Reference to settle.');return}
    if(kind==='On Account'){add(more,'small','Unallocated. Match later in Outstanding.');return}
    if(kind!=='Against Reference'){
      const ref=field(more,'Reference','text',prev?.ref||'');ref.maxLength=40;
      const due=kind==='New Reference'?field(more,'Due date','date',prev?.due||date):null;
      if(due)due.min=date;
      r.readBill=()=>({kind,ref:ref.value.trim(),due:due?.value||''});return
    }
    if(!pending.length){add(more,'small','No open items on the opposite side for this date.');return}
    const list=add(more,'div','','pending93'),items=[];
    for(const x of pending){
      const l=add(list,'div','','oneBill');
      const desc=add(l,'div');add(desc,'strong',x.ref+' · ₹'+rupees(x.left));
      add(desc,'small',x.number+' · '+(x.due?'Due '+x.due:x.kind)+' · '+x.side);
      const input=add(l,'input');input.inputMode='decimal';input.placeholder='0.00';input.maxLength=15;input.setAttribute('aria-label','Apply to '+x.ref);
      items.push({x,input});
      const use=add(l,'button','Apply','soft');use.type='button';
      use.onclick=()=>{
        const used=items.reduce((v,i)=>v+(i.input===input?0n:paise93(i.input.value)),0n);
        const rest=paise93(amount.value)-used;
        if(!amount.value)amount.value=plain93(x.left+used);
        input.value=plain93(rest>0n&&rest<x.left?rest:x.left);
        input.focus();input.select();update();
      };
    }
    const info=add(more,'strong');
    r.tally=()=>{
      let applied=0n;
      for(const {x,input} of items){
        const n=paise93(input.value);applied+=n;
        input.setCustomValidity(input.value&&(!n||n>x.left)?'Use a positive amount up to the open balance.':'');
      }
      const delta=paise93(amount.value)-applied;
      info.textContent='Applied ₹'+rupees(applied)+(delta===0n&&applied?' · Balanced':(delta<0n?' · Excess ₹':' · Remaining ₹')+rupees(delta));
      type.setCustomValidity(!applied||delta!==0n?'Apply the exact party line amount.':'');
    };
    r.tally();
    r.readBill=()=>({kind,targets:items.filter(i=>i.input.value).map(i=>({key:i.x.key,amount:i.input.value}))});
  }
  type.onchange=()=>{type.setCustomValidity('');renderBill()};renderBill();
}
function outstanding93(b,id,client,d,request,can,notice,route){
  const fy=d.fy,start=fy+'-04-01',end=(fy+1)+'-03-31',today=[start,inDate(),end].sort()[1];
  const all=Object.entries(d.ledgers).filter(([,l])=>['g2','g4'].includes(l.group)).map(([k,l])=>[k,l.name]);
  const filters=add(b,'div','','bookFilters noPrint');
  const at=field(filters,'As of','date',today);at.min=start;at.max=end;
  const kind=select(filters,'Group',[['','All parties'],['g2','Receivables'],['g4','Payables']]);
  const party=select(filters,'Party ledger',[['','All ledgers'],...all],route);
  const state=select(filters,'Status',[['open','Open items'],['late','Overdue'],['all','Include settled']]);
  const panel=add(b,'section','','reportSheet due93');
  const byKey=new Map(d.bills.rows.map(x=>[x.key,x]));
  async function send(op,data){
    const res=await request(op,{fy,version:d.bills.version,...data},{rev:d.rev,nonce:crypto.randomUUID()});
    try{await books(id,client,fy,'Outstanding',res.message,0,party.value)}catch{alertDesk('Saved. Reload books.')}
  }
  const age=x=>x.due?Math.round((Date.parse(at.value)-Date.parse(x.due))/86400000):null;
  const groups=['Not overdue','1–30 days','31–60 days','61–90 days','91+ days','No due date'];
  function draw(){
    panel.replaceChildren();
    if(!at.value||at.value<start||at.value>end){add(panel,'p','Choose a date in this financial year.');return}
    const items=openItems(d,at.value).filter(x=>(!party.value||party.value===x.k)&&(!kind.value||d.ledgers[x.k].group===kind.value));
    const available=openItems(d,at.value,true);
    const ops=add(panel,'div','','choices noPrint');
    btn(ops,'Print / PDF',()=>window.print());
    add(panel,'small',client.name+' · '+fyText(fy)+' · As of '+at.value+' · INR');
    const cards=add(panel,'div','','reportCards');
    function card(name,n){const el=add(cards,'div');add(el,'small',name);add(el,'strong','₹'+rupees(n))}
    const buckets=groups.map(()=>[0n,0n]);
    for(const x of items){
      const n=age(x),idx=n===null?5:n<=0?0:n<=30?1:n<=60?2:n<=90?3:4;
      buckets[idx][x.side==='Dr'?0:1]+=x.left;
    }
    for(const [i,title] of ['Debit','Credit'].entries()){
      card(title+' open',buckets.reduce((s,t)=>s+t[i],0n));
      card(title+' overdue',buckets.slice(1,5).reduce((s,t)=>s+t[i],0n));
    }
    add(panel,'h3','Ageing by due date');
    const bucket=grid(panel,['Side',...groups],groups.length);
    for(const [i,title] of ['Debit','Credit'].entries())bucket([title,...buckets.map(t=>rupees(t[i]))]);
    add(panel,'small','Totals include all open items for the selected parties. Earlier invoices without stored terms and unallocated amounts appear under No due date.');
    add(panel,'h3',state.selectedOptions[0].textContent);
    const row=grid(panel,['Party','Reference','Date','Due','Age','Side','Original ₹','Open ₹','Action']);
    let count=0;
    for(const x of items){
      if((!x.left&&state.value!=='all')||(state.value==='late'&&!(age(x)>0)))continue;
      count++;
      const e=d.entries.find(e=>e.id===x.id),n=age(x);
      const tr=row([d.ledgers[x.k].name,'',x.date,x.due||'—',!x.left?'Settled':n===null?'—':n>0?n+'d late':n===0?'Today':'Current',x.side,rupees(x.value),rupees(x.left),''],n>0&&x.left?'late93':'');
      if(e?.invoice)btn(tr.cells[1],x.ref,()=>books(id,client,fy,'Invoices','',0,String(x.id)),'ledgerLink');
      else add(tr.cells[1],'strong',x.ref);
      add(tr.cells[1],'small',x.kind);
      const src=available.find(t=>t.key===x.key),opts=available.filter(t=>t.k===x.k&&t.side!==x.side&&t.left>0n);
      if(can&&src?.left>0n&&opts.length)btn(tr.cells[8],'Match',async()=>{
        const m=await modal('Match '+x.ref+' · '+d.ledgers[x.k].name,f=>{
          add(f,'p','Existing entries only. No new debit or credit. Effective '+at.value+'.');
          const dst=select(f,'Opposite item',opts.map(t=>[t.key,t.ref+' · '+t.number+' · ₹'+rupees(t.left)]));
          const value=field(f,'Amount ₹');value.inputMode='decimal';
          function suggest(){const a=opts[dst.selectedIndex].left;value.value=plain93(a<src.left?a:src.left)}
          dst.onchange=suggest;suggest();
          return ['Match entries',()=>({date:at.value,ledger:x.k,dr:x.side==='Dr'?x.key:dst.value,cr:x.side==='Cr'?x.key:dst.value,amount:value.value})];
        });await send('Match',m);
      },'soft noPrint');
    }
    if(!count)add(panel,'p','No items in this selection.');
    add(panel,'h3','Applied amounts');
    const link=grid(panel,['Date','Party','From','Against','Amount ₹','Source']);
    const keys=new Set(items.map(x=>x.key));
    for(const t of d.bills.links){
      if(!keys.has(t.src)||!keys.has(t.dst)||t.date>at.value||(t.void&&t.void<=at.value))continue;
      const x=byKey.get(t.src),y=byKey.get(t.dst);
      const tr=link([t.date,d.ledgers[x.k].name,x.ref,y.ref,rupees(t.value),t.seq?'Manual':x.number]);
      if(t.seq&&client.role==='Owner'&&!d.locked)btn(tr.cells[5],'Undo',async()=>{
        if(await askUI('Undo this manual match from its original date? Ledger balances will stay unchanged.'))await send('Unmatch',{seq:t.seq});
      },'soft noPrint');
    }
  }
  kind.onchange=()=>{party.value='';draw()};party.onchange=()=>{kind.value='';draw()};at.oninput=state.onchange=draw;draw()
}

async function returns94(b,id,client,d,route,heading,request){
  const fy=d.fy,go=next=>books(id,client,fy,'Returns','',0,next),view=n=>books(id,client,fy,'Invoices','',0,String(n));
  const can=!d.locked&&client.rights.Invoices.includes('Create')&&client.rights.Books.includes('Create');
  const all=d.entries.filter(e=>e.invoice).reverse(),notes=all.filter(e=>e.invoice.source);
  const voids=new Map(d.entries.filter(e=>e.reverse).map(e=>[e.reverse,e.date]));
  const active=all.filter(e=>!e.invoice.source&&!voids.has(e.id));
  const units=s=>{const [a,c='']=s.split('.');return Number(a)*1000+Number(c.padEnd(3,'0'))};
  const fmt=n=>String(n/1000);
  function remaining(e){
    const slots=e.invoice.items.map(i=>units(i.qty));
    for(const n of notes)if(n.invoice.source===e.id&&!voids.has(n.id))for(const i of n.invoice.items)slots[i.index]-=units(i.qty);
    return slots;
  }
  if(!route||!can){
    if(can){
      const ops=add(heading,'div','','choices');
      btn(ops,'＋ Credit Note',()=>go('Sales'),'primary');
      btn(ops,'＋ Debit Note',()=>go('Purchase'),'primary');
    }
    const panel=add(b,'section','','reportSheet register94');
    const bar=add(panel,'div','','choices noPrint');
    const search=field(bar,'Find a return','search');search.required=false;search.placeholder='Note, invoice or party';
    const type=select(bar,'Type',[['','All notes'],['Credit Note','Sales returns'],['Debit Note','Purchase returns']]);
    btn(bar,'Print / PDF',()=>window.print());
    add(panel,'h3',client.name+' · Returns · '+fyText(fy));
    const list=add(panel,'div');
    function draw(){
      list.replaceChildren();
      const row=grid(list,['Date','Type','Note','Invoice','Party','Base ₹','Tax ₹','Total ₹','Status']);
      let cr=0n,dr=0n,count=0;
      for(const n of notes){
        const x=n.invoice;
        if(type.value&&x.type!==type.value||![x.name,x.ref,x.original].join(' ').toLowerCase().includes(search.value.trim().toLowerCase()))continue;
        count++;
        const cancelled=voids.has(n.id);
        const r=row([x.date,x.type,'','',x.name,rupees(x.base),rupees(x.total-x.base),rupees(x.total),cancelled?'Reversed':'Posted']);
        btn(r.cells[2],x.ref,()=>view(n.id),'ledgerLink');btn(r.cells[3],x.original,()=>view(x.source),'ledgerLink');
        if(!cancelled){if(x.type==='Credit Note')cr+=BigInt(x.total);else dr+=BigInt(x.total)}
      }
      if(!count)add(list,'p','No returns in this selection.');
      else add(list,'strong','Posted credits ₹'+rupees(cr)+' · Posted debits ₹'+rupees(dr));
    }
    search.oninput=type.onchange=draw;draw();return;
  }
  btn(heading,'← Return register',async()=>{if((await discard(b)))return go('')},'soft masterBack');
  if(['Sales','Purchase'].includes(route)){
    add(b,'h3',route==='Sales'?'Credit Note · Select sales invoice':'Debit Note · Select purchase invoice');
    const search=field(b,'Find original invoice','search');search.required=false;search.placeholder='Invoice number or party';
    const list=add(b,'div');
    const eligible=active.filter(e=>e.invoice.type===route&&remaining(e).some(v=>v>0));
    function draw(){
      list.replaceChildren();const row=grid(list,['Date','Invoice','Party','Original total ₹']);
      let count=0;
      for(const e of eligible){
        const x=e.invoice;if(!(x.ref+' '+x.name).toLowerCase().includes(search.value.trim().toLowerCase()))continue;
        const r=row([e.date,'',x.name,rupees(x.total)]);count++;
        btn(r.cells[1],x.ref,()=>go(String(e.id)),'ledgerLink');
      }
      if(!count)add(list,'p','No matching invoices with returnable quantity in this year.');
    }
    search.oninput=draw;draw();search.focus();return;
  }
  const entry=active.find(e=>String(e.id)===route);
  if(!entry)return go('');
  const orig=entry.invoice,qty=remaining(entry),label=orig.type==='Sales'?'Credit Note':'Debit Note';
  if(!qty.some(n=>n>0)){add(b,'p','All quantities have already been returned.');return}
  const first=notes.filter(n=>n.invoice.source===entry.id).reduce((a,n)=>[a,voids.get(n.id)||n.date].sort()[1],orig.date);
  const last=(fy+1)+'-03-31',f=add(b,'form','','invoiceEntry form94');
  add(f,'h3',label+' · '+orig.name);
  add(f,'p','Against '+orig.type+' invoice '+orig.ref+' · '+orig.date+' · ₹'+rupees(orig.total));
  const main=add(f,'div','','billFields');
  const date=field(main,'Date','date',[first,inDate(),last].sort()[1]);date.min=first;date.max=last;
  const ref=field(main,'Note number');ref.maxLength=40;
  const reason=field(main,'Reason for return');reason.maxLength=180;
  const ops=add(f,'div','','row');
  add(ops,'strong','Return quantities');
  const fields=[];
  btn(ops,'Full remaining return',()=>{fields.forEach((a,j)=>a.value=fmt(qty[j]));b.dataset.dirty='1'});
  const row=grid(f,['Item','Unit','Rate ₹','GST %','Invoiced','Remaining','Return qty']);
  orig.items.forEach((i,j)=>{
    const r=row([i.name,i.unit,rupees(i.rate),i.gst,i.qty,fmt(qty[j]),'']);
    const a=add(r.cells[6],'input');a.inputMode='decimal';a.maxLength=13;a.placeholder='0';a.disabled=!qty[j];
    a.setAttribute('aria-label','Return quantity '+(j+1)+' '+i.name);fields.push(a)
  });
  add(f,'small','Review original ledger and tax adjustments before posting. Any excess stays on the party account.');
  add(f,'button','Review note','primary').type='submit';
  const error=add(f,'p');error.setAttribute('role','alert');
  f.oninput=()=>b.dataset.dirty='1';ref.focus();
  f.onsubmit=e=>{e.preventDefault();task(async()=>{
    const q={fy,source:entry.id,date:date.value,ref:ref.value.trim(),reason:reason.value.trim(),quantities:fields.map(a=>a.value.trim()||'0')};
    error.textContent='';
    try{
      const {doc,token}=await request('PreviewReturn',q,{rev:d.rev});
      await modal('Review '+label,box=>{
        box.closest('dialog').classList.add('billDialog');invoiceSheet(box,doc);
        return ['Post '+label,()=>true]
      });
      const res=await request('Return',{...q,token},{rev:d.rev,nonce:crypto.randomUUID()});
      f.inert=true;b.dataset.dirty='';
      try{await books(id,client,fy,'Invoices',label+' posted · '+res.number,0,String(res.rev))}
      catch{alertDesk('Posted. Reload the return register.')}
    }catch(ex){if(ex.message!=='Cancelled.')error.textContent=ex.message+' Check Returns before retrying.'}
  })};
}

const shortcuts10=[
 ['01   Navigation',[
  ['F1','Shortcut guide','Open this list from a workspace.'],
  ['Alt+D','Day Book','Review posted vouchers and reversals.'],
  ['Alt+G','Group match','In BRS, link a split payment or a batch deposit.'],
  ['Alt+I','Inventory','See stock levels and product movements.'],
  ['Alt+J','GST workspace','Open GST registers and 2B imports.'],
  ['Alt+K','Bank reconciliation','Compare bank statements with posted vouchers.'],
  ['Alt+L','Ledgers','Open account groups and ledgers.'],
  ['Alt+M','Masters','Open parties, products and services.'],
  ['Alt+N','Returns','Open the credit and debit note register.'],
  ['Alt+O','Outstanding','Match bills and review ageing.'],
  ['Esc','Back or close','Close a dialog or go back in Books.']
 ]],
 ['02   Vouchers & invoices',[
  ['F2','Date','Focus the first available date field.'],
  ['F4','Contra','Transfer between cash and bank accounts.'],
  ['F5','Payment','Pay a supplier or record money out.'],
  ['F6','Receipt','Receive money or settle customer bills.'],
  ['F7','Journal','Post a balanced debit and credit entry.'],
  ['F8','Sales','Create a sales invoice.'],
  ['F9','Purchase','Record a supplier invoice.'],
  ['Alt+F8','Credit note','Select a sale to return.'],
  ['Alt+F9','Debit note','Select a purchase to return.']
 ]],
 ['03   Entry & editing',[
  ['Alt+C','Create ledger','In Journal, Opening or Ledgers.'],
  ['Alt+C','Create master','In the selected Masters list.'],
  ['Enter','Next field','Move forward in an entry form.'],
  ['Enter','Use balance','Accept the suggested balancing amount.'],
  ['Shift+Enter','Previous field','Move back in an entry form.'],
  ['Ctrl+A','Accept form','Review or submit the current form.'],
  ['Ctrl+Enter','Accept form','Same action as Ctrl+A.'],
  ['Tab','Next control','Move to the next field or button.'],
  ['Shift+Tab','Previous control','Move to the previous field or button.']
 ]],
 ['04   Reports & output',[
  ['Alt+B','Balance Sheet','Review assets, liabilities and equity.'],
  ['Alt+E','Excel export','Download the open report if permitted.'],
  ['Alt+P','Profit & Loss','See income and expenses.'],
  ['Alt+Q','GSTR-2B matching','In GST, compare books and imported purchases.'],
  ['Alt+R','Reports','Open financial reports.'],
  ['Alt+T','Trial balance','Review balances and open a ledger.'],
  ['Alt+U','Balance report','In BRS, check the period and bank balances.'],
  ['Alt+V','Stock valuation','Review closing stock and cost of sales.'],
  ['Alt+Y','GST dashboard','In GST, review findings and ITC totals.'],
  ['Ctrl+P','Print / PDF','Print the guide, a report or a document.']
 ]]
];
function shortcutGuide(){
  if(document.querySelector('dialog[open]'))return;
  const dlg=add(document.body,'dialog','','guide10');
  dlg.setAttribute('aria-labelledby','guideTitle');
  const head=add(dlg,'header'),brand=add(head,'div');
  add(brand,'small','V COM    /    BOOKS     •     R12.2');
  add(brand,'h2','Keyboard shortcuts').id='guideTitle';
  const close=add(head,'button','Close · Esc');close.onclick=()=>dlg.close();
  const tools=add(dlg,'div','','guideTools');
  const search=add(tools,'input');search.type='search';search.placeholder='Search keys or actions, e.g. F5, stock, receipt';search.setAttribute('aria-label','Search shortcuts');
  const filter=add(tools,'select');filter.setAttribute('aria-label','Shortcut category');
  add(filter,'option','All categories').value='';
  shortcuts10.forEach(([title])=>add(filter,'option',title).value=title);
  const print=add(tools,'button','Print / PDF');print.onclick=()=>window.print();
  const list=add(dlg,'div','','guideGroups');
  const foot=add(dlg,'footer','Open Books to use accounting shortcuts. Access depends on your role and the year lock. If a key is reserved by your browser, use the on-screen buttons or try Fn with a function key.');
  function draw(){
    list.replaceChildren();
    const norm=s=>s.toLowerCase().replace(/[^a-z0-9]/g,'');
    for(const [name,rows] of shortcuts10){
      if(filter.value&&filter.value!==name)continue;
      const found=rows.filter(r=>norm([name,...r].join(' ')).includes(norm(search.value)));
      if(!found.length)continue;
      const section=add(list,'section');add(section,'h3',name);
      for(const [key,action,tip] of found){
        const cell=add(section,'div'),text=add(cell,'div');
        add(text,'strong',action);add(text,'small',tip);
        add(cell,'kbd',key);
      }
    }
    if(!list.children.length)add(list,'p','No shortcuts found. Clear the search or choose another category.');
  }
  search.oninput=filter.onchange=draw;draw();
  dlg.onkeydown=e=>{if(e.key==='Escape'){e.preventDefault();dlg.close()}};dlg.onclose=()=>dlg.remove();dlg.showModal();search.focus()
}

async function stockPanel(b,id,client,d,route,heading,request){
  const fy=d.fy,start=fy+'-04-01',end=(fy+1)+'-03-31',today=[start,inDate(),end].sort()[1];
  if(client.rights.Valuation?.includes('View'))btn(heading,'Valuation · Alt+V',()=>books(id,client,fy,'Valuation'));
  const data=await request('Stock',{fy},{rev:d.rev});
  const go=(item='',msg='')=>books(id,client,fy,'Stock',msg,0,item);
  const fmt=value=>{
    const n=BigInt(value),abs=n<0n?-n:n;
    return (n<0n?'−':'')+(abs/1000n).toLocaleString('en-IN')+((abs%1000n)?'.'+String(abs%1000n).padStart(3,'0').replace(/0+$/,''):'')
  };
  const status=(m,n)=>n<0n?'Negative':m.minimum!==''&&n<=BigInt(m.minimum)?'Reorder':n===0n?'Empty':'In stock';
  const title=m=>[m.code,m.name].filter(Boolean).join(' · ')+(!m.current?' (old unit)':!m.active?' (inactive)':'');
  const product=data.items.find(m=>m.key===route);
  if(product)btn(heading,'← Stock summary',()=>go(),'soft masterBack');
  if(!data.items.length){
    add(b,'p','Add a product in Masters to start tracking stock. Services are excluded.');
    if(client.rights.Masters?.includes('View'))btn(b,'Open products',()=>books(id,client,fy,'Masters','',0,'Product'));
    return;
  }
  const controls=add(b,'div','','bookFilters noPrint');
  const from=field(controls,'From','date',start),to=field(controls,'Through','date',end);
  for(const a of [from,to]){a.min=start;a.max=end}
  const search=product?null:field(controls,'Product or code','search');
  if(search)search.required=false;
  const filter=product?null:select(controls,'Status',[['','All items'],...['Negative','Reorder','Empty','In stock'].map(x=>[x,x])]);
  const panel=add(b,'section','','reportSheet stock10');
  async function post(m,setup){
    const change=await modal(setup?'Opening & reorder':'Stock movement',f=>{
      add(f,'strong',title(m)+' · '+m.unit);
      add(f,'p',setup?'Opening applies from '+start+'. Use the quantity before any invoices in this year.':'Use only for changes outside invoices and returns. No accounting voucher is created.');
      const kind=setup?null:select(f,'Movement',[['Inward','Inward (+)'],['Outward','Outward (−)']]);
      const date=setup?null:field(f,'Movement date','date',today);
      if(date){date.min=start;date.max=end}
      const qty=field(f,setup?'Opening quantity':'Quantity','text',setup?fmt(m.opening).replaceAll(',',''):'');
      qty.inputMode='decimal';
      const low=setup?field(f,'Reorder at or below (optional)','text',m.minimum===''?'':fmt(m.minimum).replaceAll(',','')):null;
      if(low){low.required=false;low.inputMode='decimal'}
      const reason=field(f,'Reason / reference');reason.maxLength=160;
      return [setup?'Save settings':'Review movement',()=>({kind:kind?.value||'Setup',date:date?.value||start,qty:qty.value.trim(),minimum:low?.value.trim()||'',ref:reason.value.trim()})];
    });
    if(!setup&&!await askUI(change.kind+' · '+change.qty+' '+m.unit+' · '+m.name+' · '+change.date+'\nPost this quantity change?'))return;
    await request('StockPost',{fy,key:m.key,master:m.version,version:data.version,...change},{rev:d.rev,nonce:crypto.randomUUID()});
    try{await go(m.key,'Stock saved.')}catch{alertDesk('Saved. Reload stock before continuing.')}
  }
  function draw(){
    panel.replaceChildren();
    if(!from.value||!to.value||from.value<start||to.value>end||from.value>to.value){add(panel,'p','Check the date range.');return}
    const ops=add(panel,'div','','choices noPrint');
    if(product&&product.active&&product.current&&!d.locked){
      if(client.rights.Inventory.includes('Create'))btn(ops,'＋ Movement',()=>post(product,false),'primary');
      if(client.role==='Owner')btn(ops,'Opening & reorder',()=>post(product,true));
    }
    btn(ops,'Print / PDF',()=>window.print());
    add(panel,'small',client.name+'   /   '+fyText(fy)+'   /   '+from.value+' to '+to.value);
    add(panel,'h2',product?title(product)+' · '+product.unit:'Stock summary');
    const lines=(product?[product]:data.items).map(m=>{
      let opening=BigInt(m.opening),inc=0n,out=0n;const moves=[];
      for(const x of m.moves){
        const q=BigInt(x.qty);
        if(x.date<from.value)opening+=q;
        else if(x.date<=to.value){moves.push(x);if(q>0n)inc+=q;else out-=q}
      }
      const closing=opening+inc-out;
      return {m,opening,inc,out,closing,moves,state:status(m,closing)};
    });
    const cards=add(panel,'div','','reportCards');
    function card(k,v){const a=add(cards,'div');add(a,'small',k);add(a,'strong',v)}
    if(!product){
      const visible=lines.filter(({m,state})=>(!filter.value||state===filter.value)&&title(m).toLowerCase().includes(search.value.trim().toLowerCase()));
      card('Items shown',String(visible.length));
      for(const state of ['Reorder','Empty','Negative'])card(state,String(visible.filter(x=>x.state===state).length));
      add(panel,'small','Select an item to view movements. Reorder levels use current settings.','noPrint');
      const row=grid(panel,['Product','Unit','Opening','Inward','Outward','Closing','Reorder at','Status']);
      for(const {m,opening,inc,out,closing,state} of visible){
        const r=row(['',m.unit,fmt(opening),fmt(inc),fmt(out),fmt(closing),m.minimum===''?'—':fmt(m.minimum),state]);
        btn(r.cells[0],title(m),()=>go(m.key),'ledgerLink');
        r.cells[7].className=state==='Negative'?'red10':state==='Reorder'?'amber10':'';
      }
      if(!visible.length)add(panel,'p','No products match these filters.');
    }else{
      const {m,opening,inc,out,closing,moves,state}=lines[0];
      card('Opening',fmt(opening));card('Inward',fmt(inc));card('Outward',fmt(out));card('Closing',fmt(closing));
      add(panel,'p',state+' · Current reorder level '+(m.minimum===''?'not set':fmt(m.minimum)),closing<0n?'red10':'');
      const row=grid(panel,['Date','Movement','Reference','Voucher','Inward','Outward','Balance']);
      for(const x of moves){
        const q=BigInt(x.qty),r=row([x.date,x.kind,'',x.number,q>0n?fmt(q):'—',q<0n?fmt(-q):'—',fmt(x.balance)]);
        if(x.source)btn(r.cells[2],x.ref,()=>books(id,client,fy,'Invoices','',0,String(x.source)),'ledgerLink');
        else r.cells[2].textContent=x.ref;
        if(BigInt(x.balance)<0n)r.cells[6].classList.add('red10');
      }
      if(!moves.length)add(panel,'p','No movements in this period.');
      if(m.settings.length){
        const history=add(panel,'details');add(history,'summary','Opening & reorder history');
        const line=grid(history,['Changed','Reference','Opening','Reorder at','Reason']);
        for(const x of [...m.settings].reverse())line([dateOf(x.time),x.number,fmt(x.qty),x.minimum===''?'—':fmt(x.minimum),x.ref]);
      }
    }
    add(panel,'small','Quantities only. Products include posted purchases, sales, returns and reversals. Services are excluded. Negative balances need review.','reportNote');
  }
  controls.oninput=draw;draw()
}

async function valuation101(b,id,client,d,route,heading,request){
  const fy=d.fy,begin=fy+'-04-01',end=(fy+1)+'-03-31',owner=client.role==='Owner',can=owner&&!d.locked;
  const date=route||[begin,inDate(),end].sort()[1];
  const bar=add(b,'div','','bookFilters noPrint');
  const asof=field(bar,'Valuation date','date',date);asof.min=begin;asof.max=end;
  const methods=[['Average','Moving weighted average'],['FIFO','FIFO']];
  const method=select(bar,'Cost method',methods);
  const label=v=>methods.find(m=>m[0]===v)?.[1]||'Not selected';
  const panel=add(b,'section','','reportSheet cost101');
  const money=v=>BigInt(v)<0n?'−₹'+rupees(v):'₹'+rupees(v);
  const qty=v=>(BigInt(v)<0n?'−':'')+rupees(BigInt(v)*100n/1000n).split('.')[0]+(BigInt(v)%1000n?'.'+String(v).replace('-','').padStart(3,'0').slice(-3).replace(/0+$/,''):'');
  function reset(){panel.replaceChildren();alertDesk('')}
  asof.oninput=method.onchange=reset;
  btn(bar,'Show valuation',()=>load(method.value),'primary');
  async function load(choice){
    reset();
    const date=asof.value;
    if(!date||date<begin||date>end)throw Error('Choose a date in this financial year.');
    const req=(op,q={},write=false)=>request(op,{fy,date,...q},{rev:d.rev,...(write?{nonce:crypto.randomUUID()}:{})});
    let r;
    asof.disabled=method.disabled=true;
    try{r=await req('Valuation',{method:choice})}finally{asof.disabled=method.disabled=false}
    method.value=r.method;
    const actions=add(panel,'div','','choices noPrint');
    btn(actions,'Print / PDF',()=>window.print());
    async function save(source,amount,reason){
      await req('CostInput',{source,amount,reason,seq:r.seq,version:r.version},true);
      await load(r.method);alertDesk('Saved for '+client.name+' · '+fyText(fy));
    }
    if(can&&!r.last&&r.saved!==r.method)btn(actions,'Save method',async()=>{
      if(await askUI('Use '+label(r.method)+' for '+client.name+' · '+fyText(fy)+'?'))await save('method',r.method,'Owner selected '+r.method);
    },'primary');
    add(panel,'small',client.name+'  /  '+fyText(fy)+'  /  '+begin+' to '+date);
    add(panel,'h2','Stock valuation & COGS');
    add(panel,'p',label(r.method)+(r.method===r.saved?' · Saved method':' · Preview only · Saved method: '+label(r.saved)));
    if(r.last)add(panel,'small','Last active adjustment · '+r.last.date+' · '+label(r.last.method)+'. Reverse active adjustments newest first to change method.');
    const totals=r.totals;
    if(totals){
      const cards=add(panel,'div','','reportCards');
      for(const [k,title] of [['closing','Closing stock'],['cogs','Cost of goods sold'],['sales','Net product sales'],['gross','Product gross profit']]){
        const c=add(cards,'div');add(c,'small',title);add(c,'strong',money(totals[k]));
      }
      add(panel,'p','Opening '+money(totals.opening)+'  ·  Net purchases '+money(totals.purchases)+'  ·  Manual movements '+money(totals.other)+'  ·  Return variance '+money(totals.variance));
    }else add(panel,'p','Incomplete valuation. Resolve the flagged products before posting.','costWarning');
    if(!r.rows.length){add(panel,'p','Create a product in Masters to begin.');return}
    const row=grid(panel,['Product','Unit','Closing qty','Opening ₹','Purchases ₹','COGS ₹','Closing ₹','Gross profit ₹']);
    const drill=add(panel,'div');
    for(const x of r.rows){
      if(x.error){const tr=row([x.name,x.unit,x.error],'costWarning');tr.cells[2].colSpan=6;continue}
      const a=x.amounts,tr=row(['',x.unit,qty(x.qty),...['opening','purchases','cogs','closing','gross'].map(k=>money(a[k]))]);
      btn(tr.cells[0],(x.code?x.code+' · ':'')+x.name,()=>{
        drill.replaceChildren();add(drill,'h3',x.name+' · '+x.unit);
        btn(drill,'Close details',()=>drill.replaceChildren(),'soft noPrint');
        const line=grid(drill,['Date','Voucher','Movement','Quantity','Value change ₹','COGS ₹','Qty left','Value left ₹']);
        for(const m of x.trace)line([m.date,m.number,m.kind,qty(m.qty),money(m.cost),money(m.cogs),qty(m.balance),money(m.value)]);
        if(!x.trace.length)add(drill,'p','No movements through this date.');
        drill.scrollIntoView({block:'nearest'});
      },'ledgerLink')
    }
    add(panel,'small','Select a product for its cost history. Net invoice values exclude separate tax lines and services. Sales returns restore original issue cost. Reversals cancel the original movement through the selected date.','reportNote');
    if(r.inputs.length){
      add(panel,'h3','Opening and inward costs');
      add(panel,'small','Enter the total cost for each batch, not the price per unit.');
      const line=grid(panel,['Product','Source','Quantity','Total cost ₹','Action']);
      for(const v of r.inputs){
        const x=r.rows.find(a=>a.key===v.item),tr=line([x.name,v.label,qty(v.qty)+' '+x.unit,v.value===''?'Missing':money(v.value),'']);
        if(can)btn(tr.cells[4],v.value===''?'Enter cost':'Revise',async()=>{
          const data=await modal('Total cost · '+x.name,f=>{
            add(f,'p',v.label+' · '+qty(v.qty)+' '+x.unit);
            const a=field(f,'Total cost ₹','text',v.value===''?'':plain93(v.value));a.inputMode='decimal';
            const reason=field(f,'Reason or source');
            return ['Save cost',()=>[v.source,a.value.trim(),reason.value.trim()]]
          });await save(...data)
        },'soft noPrint');
      }
    }
    if(!can||!totals||r.method!==r.saved)return;
    const block=add(panel,'div','','adjust101 noPrint');
    add(block,'h3','Owner review · Cumulative adjustment');
    add(block,'p','Choose dedicated ledgers. Opening inventory must match the product opening costs. Only the difference from earlier adjustments is posted.');
    const picks=add(block,'div','','billFields'),fields={};
    for(const [key,title] of [['asset','Inventory asset'],['cogs','COGS expense'],['other','Stock variance expense']]){
      const opts=Object.entries(d.ledgers).filter(([,a])=>d.groups[a.group].root===(key==='asset'?'Assets':'Expenses')&&!['g0','g1','g2','g3','g9'].includes(a.group)).map(([k,a])=>[k,a.name]);
      fields[key]=select(picks,title,[['','Select ledger'],...opts],r.last?.config[key]||'');
      fields[key].disabled=!!r.last;
    }
    add(block,'small','Missing accounts? In Ledgers create an inventory group under Assets and two separate ledgers under Operating expenses.');
    btn(block,'Preview adjustment',async()=>{
      const config=Object.fromEntries(Object.entries(fields).map(([k,a])=>[k,a.value]));
      const q={method:r.method,config};
      const {adj,token}=await req('PreviewCOGS',q);
      if(!Object.keys(adj.lines).length){alertDesk('No adjustment needed for this date.');return}
      await modal('Approve stock adjustment',f=>{
        f.closest('dialog').classList.add('billDialog');
        add(f,'p',client.name+' · '+date+' · '+label(adj.method));
        add(f,'strong','Closing '+money(adj.totals.closing)+' · COGS '+money(adj.totals.cogs));
        const line=grid(f,['Ledger','Debit ₹','Credit ₹']);
        let sum=0n;
        for(const [k,v] of Object.entries(adj.lines)){
          line([d.ledgers[k].name,BigInt(v)>0n?rupees(v):'—',BigInt(v)<0n?rupees(v):'—']);
          if(BigInt(v)>0n)sum+=BigInt(v);
        }
        line(['Total',rupees(sum),rupees(sum)]);
        const approval=add(f,'label','I approve these entries for posting.','approval101');
        const box=add(approval,'input');box.type='checkbox';box.required=true;
        return ['Approve & post',()=>true];
      });
      const posted=await req('PostCOGS',{...q,token,approved:true},true);
      block.inert=true;
      try{await books(id,client,fy,'Valuation','Adjustment posted · '+posted.number,0,date)}
      catch{alertDesk('Posted · '+posted.number+'. Reload books.')}
    },'primary');
  }
  const msg=el('notice')?.textContent;await load('');if(msg)alertDesk(msg)
}

function bankDate11(s,order,fy){
  let date;
  if(/^\d{4,6}(\.0+)?$/.test(s))date=new Date(Date.UTC(1899,11,30)+Number(s)*86400000).toISOString().slice(0,10);
  else{
    const a=s.split(/[.\/-]/);
    if(a.length!==3||a.some(v=>!/^\d+$/.test(v)))throw Error('Use DD/MM/YYYY or YYYY-MM-DD.');
    let [y,m,d]=a[0].length===4?a:order==='DMY'?[a[2],a[1],a[0]]:[a[2],a[0],a[1]];
    date=[y,m.padStart(2,'0'),d.padStart(2,'0')].join('-');
  }
  if(!/^\d{4}-\d\d-\d\d$/.test(date)||date<fy+'-04-01'||date>(fy+1)+'-03-31'||new Date(date).toISOString().slice(0,10)!==date)throw Error('Check date and financial year.');
  return date;
}
function paise11(s){
  if(!s||s==='-')return 0n;
  s=s.replace(/^₹\s*/,'');
  if(!/^[+-]?(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})+,\d{3})(?:\.\d{1,2})?$/.test(s))throw Error('Check amount format.');
  const [a,b='']=s.replace(/[,+-]/g,'').split('.');
  const v=BigInt(a)*100n+BigInt(b.padEnd(2,'0'));
  if(v>99999999999999n)throw Error('Amount exceeds limit.');
  return s.startsWith('-')?-v:v;
}
const cash11=v=>(BigInt(v)<0n?'−':'')+'₹'+rupees(v);
function import11(root,data,fy,commit){
  const head=add(root,'div','','brFields');
  const header=select(head,'Column headings',data.slice(0,Math.min(50,data.length-1)).map((a,i)=>[String(i),(i+1)+' · '+a.join(' / ').slice(0,75)]),'0');
  const order=select(head,'Date order',[['DMY','Day / Month / Year'],['MDY','Month / Day / Year']],'DMY');
  const cols=add(root,'div','','brFields'),preview=add(root,'div');
  function map(){
    cols.replaceChildren();preview.replaceChildren();
    const i=Number(header.value),labels=data[i],opts=[['','—'],...labels.map((a,n)=>[String(n),(n+1)+' · '+a])];
    function column(title,re){return select(cols,title,opts,String(labels.findIndex(a=>re.test(a.trim()))))}
    const date=column('Date',/^(txn |transaction |posting |value |tran )?date$/i),memo=column('Description',/narration|description|particular|remarks|details/i),ref=column('Reference',/ref|utr|cheque|chq/i);
    const dr=column('Debit · out',/debit|withdraw|^dr\b/i),cr=column('Credit · in',/credit|deposit|^cr\b/i),amt=column('Signed amount',/^amount\b/i);
    if(dr.value||cr.value)amt.value='';
    add(cols,'small','Use debit and credit OR one signed column. Deposits are positive. Blank descriptions use the reference.');
    function draw(){
      preview.replaceChildren();
      try{
        const keys=[date,memo,ref,dr,cr,amt].map(x=>x.value).filter(Boolean);
        if(!date.value||!(memo.value||ref.value)||new Set(keys).size!==keys.length||(amt.value?(dr.value||cr.value):(!dr.value&&!cr.value)))throw Error('Select distinct date, description or reference, and amount columns.');
        const rows=data.slice(i+1).map((a,n)=>{
          const get=k=>a[k.value]||'';
          try{
            const out=paise11(get(dr)),inc=paise11(get(cr)),v=amt.value?paise11(get(amt)):inc-out;
            if(out<0n||inc<0n||(out&&inc)||!v)throw Error('Check debit and credit.');
            if(!get(memo)&&!get(ref))throw Error('Missing description or reference.');
            return {date:bankDate11(get(date),order.value,fy),memo:get(memo)||get(ref),ref:get(ref),amount:String(v)};
          }catch(e){throw Error('Transaction '+(n+1)+' · '+e.message)}
        });
        if(rows.length>1000)throw Error('Split into batches of up to 1,000 transactions.');
        const total=rows.reduce((a,r)=>a+BigInt(r.amount),0n);
        add(preview,'h3','Preview · '+rows.length+' transactions · Net '+cash11(total));
        const row=grid(preview,['#','Date','Description','Reference','Out ₹','In ₹']);
        rows.forEach((r,i)=>row([i+1,r.date,r.memo,r.ref,+r.amount<0?rupees(r.amount):'',+r.amount>0?rupees(r.amount):'']));
        btn(preview,'Import '+rows.length+' transactions',()=>commit(rows),'primary');
      }catch(e){add(preview,'p',e.message,'hint')}
    }
    cols.onchange=order.onchange=draw;draw();
  }
  header.onchange=map;map();
}
async function bank11(b,id,client,d,route,heading,request){
  const fy=d.fy,all=Object.entries(d.ledgers),banks=all.filter(([,v])=>v.group==='g1').map(([k,v])=>[k,v.name]);
  if(!banks.length){add(b,'p','Create a ledger under Bank accounts in Ledgers to start reconciliation.');return}
  const pick=select(heading,'Bank ledger',banks,route?.bank||route),bank=pick.value,name=d.ledgers[bank].name;
  const begin=fy+'-04-01',finish=(fy+1)+'-03-31',start=route?.start||begin,end=route?.end||finish;
  const reload=(msg='',k=bank,tab=0)=>books(id,client,fy,'BRS',msg,0,{bank:k,start,end,tab});
  pick.onchange=async()=>{const next=pick.value;pick.value=bank;if((await discard(b)))task(()=>reload('',next))};
  const can=!d.locked&&client.rights.BRS.includes('Create');
  const r=await request('BankView',{fy,bank},{rev:d.rev});
  const {rows,books:entries,links,history,version,posted,groups,checks,tips}=r;
  const inRange=x=>start<=x.date&&x.date<=end;
  const auto=Object.fromEntries(Object.entries(r.auto).filter(([k])=>inRange(rows[k])));
  const groupKeys=Object.keys(groups).filter(k=>groups[k].statement.some(n=>inRange(rows[n]))||groups[k].vouchers.some(n=>inRange(entries[n])));
  const grouped=new Set(Object.values(groups).flatMap(g=>g.statement));
  const write=async(op,x)=>{
    const result=await request(op,{fy,bank,version,...x},{rev:d.rev,nonce:crypto.randomUUID()});
    b.dataset.dirty='';
    try{await reload(result.number?'Posted & matched · '+result.number:'Reconciliation saved.',bank,op==='BankBalance'?5:op==='BankGroup'?4:0)}catch{alertDesk('Saved. Reload books before continuing.')}
  };
  const panel=add(b,'section','','br11');
  const dates=add(panel,'div','','brDates noPrint');
  const from=field(dates,'From','date',start),until=field(dates,'Through','date',end);
  for(const x of [from,until]){x.min=begin;x.max=finish}
  btn(dates,'Apply dates',async()=>{
    if(!from.checkValidity()||!until.checkValidity()||from.value>until.value)throw Error('Check dates within this year.');
    if((await discard(b)))return books(id,client,fy,'BRS','',0,{bank,start:from.value,end:until.value,tab:active});
  },'primary');
  btn(dates,'Full FY',async()=>{if((await discard(b)))return books(id,client,fy,'BRS','',0,bank)});
  add(panel,'strong',name+'   /   '+start+'  to  '+end,'brRange');
  const tools=add(panel,'div','','brTools noPrint');let active=0;
  const taken=new Set([...Object.values(links),...Object.values(groups).flatMap(g=>g.vouchers)]),ordered=obj=>Object.keys(obj).filter(k=>inRange(obj[k])).sort((a,b)=>obj[a].date.localeCompare(obj[b].date));
  const left=ordered(rows).filter(k=>!links[k]&&!grouped.has(k)),right=ordered(entries).filter(k=>!taken.has(k)),matches=ordered(rows).filter(k=>links[k]);
  const sum=(keys,obj)=>keys.reduce((n,k)=>n+BigInt(obj[k].amount),0n);
  const cards=add(panel,'div','','brStats');
  for(const [label,value] of [['Open statement · '+left.length,cash11(sum(left,rows))],['Open books · '+right.length,cash11(sum(right,entries))],['Open item gap',cash11(sum(left,rows)-sum(right,entries))],['Matches / groups',matches.length+' / '+groupKeys.length]]){
    const card=add(cards,'div');add(card,'small',label);add(card,'strong',value)
  }
  add(panel,'p',name+' · '+fyText(fy)+' · Open items in selected dates only. Balance report includes earlier pending items. + In / − Out.','hint');
  const content=add(panel,'div');
  function reset(){content.replaceChildren();b.dataset.dirty=''}
  if(can){
    const file=add(tools,'input');file.type='file';file.accept='.csv,.xlsx';file.hidden=true;file.setAttribute('aria-label','Statement file');
    btn(tools,'Import CSV / Excel',async()=>{if((await discard(b))){file.value='';file.click()}},'primary');
    file.onchange=()=>task(async()=>{
      const f=file.files[0];if(!f)return;
      if(f.size>1048576||!/\.(csv|xlsx)$/i.test(f.name))throw Error('Select a CSV or XLSX up to 1 MB.');
      const bytes=new Uint8Array(await f.arrayBuffer());let raw='';
      for(let i=0;i<bytes.length;i+=16384)raw+=String.fromCharCode(...bytes.subarray(i,i+16384));
      const out=await request('BankRead',{fy,bank,data:btoa(raw),format:f.name.split('.').pop().toLowerCase()},{rev:d.rev});
      reset();b.dataset.dirty='1';
      add(content,'h3','Map statement · '+name);
      import11(content,out.rows,fy,async rows=>{if(await askUI('Import '+rows.length+' rows to '+name+' · '+fyText(fy)+'? No vouchers will be posted.'))return write('BankImport',{rows})})
    });
  }
  const views=['Unreconciled','Suggestions','Matched','Audit','Group match','Balance report'];
  const buttons=views.map((label,i)=>btn(tools,label+([left.length+right.length,Object.keys(auto).length,matches.length,history.length][i]?' · '+[left.length+right.length,Object.keys(auto).length,matches.length,history.length][i]:''),async()=>{if((await discard(b)))show(i)}));
  buttons[4].classList.add('group111');buttons[5].classList.add('report111');
  const print=btn(tools,'Print / PDF',()=>window.print());
  function show(i){
    active=i;reset();buttons.forEach((a,n)=>{a.classList.toggle('primary',n===i);a.classList.toggle('soft',n!==i)});
    print.hidden=i===5;
    panel.classList.toggle('balanceMode',i===5);
    if(i===4)return split111(content,{rows,entries,left,right,groupKeys,groups,can,write,b});
    if(i===5)return balance111(content,{request,fy,bank,start,end,checks,version,rev:d.rev,can,write,b,client});
    add(content,'h3',views[i]+' · '+name);
    if(i===2&&groupKeys.length)add(content,'p',groupKeys.length+' grouped matches · Review or unmatch in Group match.');
    if(i===3){
      add(content,'small','Full financial year · all recorded actions');
      const row=grid(content,['#','Time · IST','User','Action','Details']);
      for(const a of history)row([a.seq,new Date(a.time*1000).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'}),a.actor.slice(-8),a.action.slice(4),a.check?a.check.start+' → '+a.check.end+' · '+cash11(a.check.first)+' → '+cash11(a.check.last):a.group?'G'+a.seq+' · '+a.group.statement.join(', ')+' → '+a.group.vouchers.map(k=>entries[k].number).join(', '):a.split?'G'+a.split:a.count?a.count+' rows':a.pairs?Object.entries(a.pairs).map(([k,j])=>k+' → '+entries[j].number).join(', '):a.row+' · '+(a.reason||entries[a.book]?.number||'')]);
      return
    }
    if(i===1)add(content,'p','Unique matches only. Review date, direction, amount and narration before accepting.');
    const keys=i===1?Object.keys(auto):i===2?matches:left;
    if(!keys.length&&!(i===2&&groupKeys.length))add(content,'p',i?'No rows here.':'No open statement rows. Import a statement to compare it with the books.','hint');
    if(keys.length){
      const row=grid(content,['ID · Date','Statement / Ref','Amount ₹','Book voucher','Action']);
      for(const k of keys){
        const x=rows[k],j=links[k]||auto[k],y=entries[j];
        const tr=row([k+' · '+x.date,x.memo+' · '+x.ref,cash11(x.amount),y?(links[k]?'':'Suggested · ')+y.number+' · '+y.date+' · '+y.memo:'—','']);
        if(tips[k]&&!links[k])add(tr.children[1],'small','Suggested · '+tips[k],'brTip');
        if(!can)continue;
        const ops=tr.lastElementChild;
        if(links[k])btn(ops,'Unmatch',async()=>{if(await askUI('Unmatch '+y.number+'? The voucher stays in Books.'))return write('BankUndo',{row:k})});
        else{
          const available=right.filter(q=>entries[q].amount===x.amount);
          if(available.length)btn(ops,'Match',async()=>{
            const entry=await modal('Match · '+cash11(x.amount),f=>{
              add(f,'p',x.date+' · '+x.memo+' · '+x.ref);
              const v=select(f,'Open voucher',available.map(q=>[q,entries[q].number+' · '+entries[q].date+' · '+entries[q].memo]),j);
              return ['Confirm match',()=>v.value]
            });
            await write('BankLink',{row:k,entry})
          });
          if(!i&&client.rights.Books.includes('Create')&&!posted[k]&&all.length>1)btn(ops,'Create voucher',async()=>{
            const choice=await modal('Review voucher · '+x.date,f=>{
              add(f,'p',name+' · '+x.memo+' · '+x.ref);
              if(available.length)add(f,'strong','Same amount already in books. Check for duplicates first.');
              const dest=select(f,'Counter ledger',[['','Choose ledger'],...all.filter(([q])=>q!==bank).map(([q,v])=>[q,v.name])]);dest.required=true;
              if(tips[k]){
                add(f,'small','Suggestion · '+tips[k]+'. Verify the counter ledger before posting.');
                const suggested=all.filter(([q,v])=>q!==bank&&v.group===(tips[k]==='Interest income'?'g8':'g10')&&v.name.toLowerCase()===tips[k].toLowerCase());
                if(suggested.length===1)dest.value=suggested[0][0]
              }
              const memo=field(f,'Narration','text',[x.memo,x.ref].filter(Boolean).join(' · ').slice(0,240));memo.maxLength=240;
              const lines=add(f,'p');
              dest.onchange=()=>{
                const l=d.ledgers[dest.value],inc=BigInt(x.amount)>0n;
                lines.textContent=l?(['g0','g1'].includes(l.group)?'Contra':inc?'Receipt':'Payment')+' · Dr '+(inc?name:l.name)+' / Cr '+(inc?l.name:name)+' · ₹'+rupees(x.amount)+(['g2','g4'].includes(l.group)?' · On account. Allocate in Outstanding.':''):'';
              };
              dest.onchange();
              return ['Post & match',()=>({other:dest.value,memo:memo.value})]
            });await write('BankPost',{row:k,...choice})
          });
          if(!i&&client.role==='Owner'&&!posted[k])btn(ops,'Exclude',async()=>{
            const reason=await modal('Exclude import row '+k,f=>{add(f,'p','Only for incorrect imports. The audit record remains.');const v=field(f,'Reason');return ['Exclude row',()=>v.value]});
            await write('BankVoid',{row:k,reason})
          },'plain')
        }
      }
      if(i===1&&can)btn(content,'Auto-match '+keys.length+' reviewed pairs',async()=>{if(await askUI('Match all '+keys.length+' suggested pairs?'))return write('BankAuto',{pairs:auto})},'primary')
    }
    if(!i){
      add(content,'h3','Unmatched book entries · '+right.length);
      const row=grid(content,['Date','Voucher','Narration','Amount ₹']);
      right.forEach(k=>{const e=entries[k];row([e.date,e.number,e.memo,cash11(e.amount)])})
    }
  }
  show(route?.tab||0);
}

function split111(root,{rows,entries,left,right,groups,groupKeys,can,write,b}){
  add(root,'h3','Group match');
  if(can&&left.length&&right.length){
    add(root,'p','Select one bank row and several vouchers, or several bank rows and one voucher. Use the same direction. Expand the dates if needed.','hint');
    const bar=add(root,'div','','brTotals');
    const msg=add(bar,'strong');
    const sides=[new Set(),new Set()];
    const total=(side,data)=>[...side].reduce((n,k)=>n+BigInt(data[k].amount),0n);
    const save=btn(bar,'Match group',async()=>{
      const [statement,vouchers]=sides.map(s=>Array.from(s));
      if(await askUI('Match '+statement.length+' bank row(s) to '+vouchers.length+' voucher(s) for '+cash11(total(sides[0],rows))+'?'))await write('BankGroup',{statement,vouchers})
    },'primary');
    function update(){
      const [a,z]=sides,v=total(a,rows),w=total(z,entries);
      const values=[...[...a].map(k=>rows[k].amount),...[...z].map(k=>entries[k].amount)];
      b.dataset.dirty=values.length?'1':'';
      msg.textContent='Bank ('+a.size+') '+cash11(v)+'  ·  Books ('+z.size+') '+cash11(w)+'  ·  Difference '+cash11(v-w);
      save.disabled=v!==w||Math.min(a.size,z.size)!==1||Math.max(a.size,z.size)<2||Math.max(a.size,z.size)>100||new Set(values.map(x=>BigInt(x)>0n)).size!==1
    }
    const cols=add(root,'div','','brSplit');
    for(const [index,label,keys,data] of [[0,'Statement',left,rows],[1,'Book vouchers',right,entries]]){
      const col=add(cols,'div');add(col,'h4',label);
      const search=field(col,'Find '+label.toLowerCase(),'search');search.required=false;
      const box=add(col,'div','','brList');
      keys.forEach(k=>{
        const x=data[k],line=add(box,'label'),cb=add(line,'input');cb.type='checkbox';
        const text=add(line,'span');add(text,'small',x.date+' · '+(x.number||x.ref||k));add(text,'span',x.memo);add(line,'strong',cash11(x.amount));
        cb.onchange=()=>{if(cb.checked)sides[index].add(k);else sides[index].delete(k);update()}
      });
      search.oninput=()=>{for(const line of box.children)line.hidden=!line.firstElementChild.checked&&!line.textContent.toLowerCase().includes(search.value.trim().toLowerCase())}
    }
    update()
  }else add(root,'p',can?'Both sides need open items. Try Full FY.':'View only.','hint');
  add(root,'h3','Matched groups · '+groupKeys.length);
  if(groupKeys.length){
    const row=grid(root,['Group','Statement','Books','Amount','Action']);
    for(const k of groupKeys){
      const g=groups[k];
      const tr=row(['G'+k,g.statement.map(n=>n+' · '+rows[n].date+' · '+rows[n].memo+' '+cash11(rows[n].amount)).join(' / '),g.vouchers.map(n=>entries[n].number+' · '+entries[n].date+' '+cash11(entries[n].amount)).join(' / '),cash11(g.statement.reduce((v,n)=>v+BigInt(rows[n].amount),0n)),'']);
      if(can)btn(tr.lastElementChild,'Unmatch group',async()=>{if((await discard(b))&&await askUI('Unmatch all of G'+k+'? Vouchers stay posted.'))return write('BankSplit',{group:k})})
    }
  }
}
function balance111(root,{request,fy,bank,start,end,checks,version,rev,can,write,b,client}){
  const saved=checks[start+'/'+end];
  add(root,'h3','Bank reconciliation · '+client.name);
  const bar=add(root,'div','','brDates noPrint');
  const format=v=>v===undefined?'':(BigInt(v)<0n?'-':'')+rupees(v).replaceAll(',','');
  const first=field(bar,'Statement opening ₹','text',format(saved?.first)),last=field(bar,'Statement closing ₹','text',format(saved?.last));
  const output=add(root,'div');
  for(const f of [first,last]){
    f.placeholder='Enter balance';f.oninput=()=>{output.replaceChildren();b.dataset.dirty='1'}
  }
  const read=f=>{
    const s=f.value.trim();if(!s||s==='-')throw Error('Enter both balances. Use 0 for zero.');
    return String(paise11(s))
  };
  const run=async()=>{
    const q={fy,bank,start,end,version};
    if(first.value.trim()||last.value.trim()){q.first=read(first);q.last=read(last)}
    const token=[first.value,last.value].join('|');
    const {report:r}=await request('BankReport',q,{rev});
    if(token!==[first.value,last.value].join('|'))return;
    output.replaceChildren();
    const ops=add(output,'div','','brTotals');
    add(ops,'strong',r.status+' · '+r.pending+' pending',r.status==='Review differences'?'brWarn':'');
    if(can&&q.first!==undefined&&(!saved||q.first!==saved.first||q.last!==saved.last)){
      btn(ops,'Save balances',async()=>{if(await askUI('Save the entered statement balances for '+start+' to '+end+'? '+r.status+'. No journal will be posted.'))return write('BankBalance',{first:q.first,last:q.last,start,end})},'primary')
    }
    if(client.rights.Books.includes('Export'))btn(ops,'Excel · Alt+E',async()=>{
      const blob=await request('BankExcel',q,{rev});
      const link=add(document.body,'a');link.href=URL.createObjectURL(blob);link.download='VCOM-BRS-'+start+'-'+end+'.xlsx';link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),30000)
    },'soft excel111');
    btn(ops,'Print / PDF',()=>window.print());
    const cols=add(output,'div','','brSummary');
    for(const [title,items] of [['Statement check',r.metrics.slice(0,7)],['Book reconciliation',r.metrics.slice(7)]]){
      const card=add(cols,'div');add(card,'h4',title);
      for(const [label,v] of items){
        const diff=/difference|less adjusted/i.test(label);
        const line=add(card,'div','',diff?'brDiff':'');
        add(line,'span',label);add(line,'strong',v===null?'Not entered':cash11(v),diff&&v!==null&&BigInt(v)!==0n?'brWarn':'')
      }
    }
    add(output,'p','Pending items include prior dates in this FY through '+end+'. A match clears when all its entries fall on or before the cutoff. Cheques are identified by narration.','hint');
    for(const open of [true,false]){
      const records=r.details.filter(x=>(x[5]!=='Matched')===open);
      add(output,'h3',(open?'Pending at cutoff':'Matched movements in period')+' · '+records.length);
      if(!records.length)continue;
      const row=grid(output,r.columns);
      for(const record of records){const cells=record.slice();cells[4]=cash11(cells[4]);row(cells)}
    }
  };
  btn(bar,'Calculate',run,'primary');
  const info=add(root,'p',(saved?'Saved balances loaded. ':'')+'Enter statement balances as shown by the bank. Use a minus for overdraft. Leave both blank for a pending-items report.','hint noPrint');
  root.insertBefore(info,output);
  const periods=Object.values(checks).sort((a,b)=>b.seq-a.seq);
  if(periods.length){
    const pick=select(bar,'Saved periods',[['','Choose dates'],...periods.map(t=>[t.start+'/'+t.end,t.start+' → '+t.end])],'');
    pick.onchange=async()=>{const t=checks[pick.value];pick.value='';if(t&&(await discard(b))){const a=b.querySelectorAll('.brDates input[type=date]');a[0].value=t.start;a[1].value=t.end;b.dataset.dirty='';b.querySelector('.brDates button').click()}}
  }
  bar.onkeydown=e=>{if(e.key==='Enter'&&e.target.matches('input')){e.preventDefault();task(run)}};
}

async function gst12(b,id,client,d,request,route){
  const fy=d.fy,can=client.rights.GST.includes('Create')&&!d.locked;
  const months=Array.from({length:12},(_,i)=>new Date(Date.UTC(fy,3+i,1)).toISOString().slice(0,7));
  const monthName=m=>new Date(m+'-01T00:00:00Z').toLocaleDateString('en-IN',{month:'short',year:'numeric',timeZone:'UTC'});
  const startM=route?.first||months[0],endM=route?.last||months[11];
  const start=startM+'-01',end=new Date(Date.UTC(fy,4+months.indexOf(endM),0)).toISOString().slice(0,10);
  const call=(op,data={})=>request(op,{fy,start,end,...data},{rev:d.rev,...(['GSTImport','GSTReview'].includes(op)?{nonce:crypto.randomUUID()}:{})});
  const r=await call('GSTView'),auth={version:r.version,gstin:r.gstin,reviewRev:r.reviewRev};
  const reload=(first,last,page,notice='')=>books(id,client,fy,'GST',notice,0,{first,last,page});
  const root=add(b,'section','','gst12'),bar=add(root,'div','','brDates noPrint');
  const options=months.map(m=>[m,monthName(m)]);
  const from=select(bar,'From month',options,startM),to=select(bar,'Through month',options,endM);
  let page=route?.page||'Dashboard';
  btn(bar,'Apply period',async()=>{if(from.value>to.value)throw Error('Check the month range.');if((await discard(b)))return reload(from.value,to.value,page)},'primary');
  const quarters=select(bar,'Quick period',[['','Select'],['FY','Full year'],...['Apr–Jun','Jul–Sep','Oct–Dec','Jan–Mar'].map((v,i)=>[String(i),v])]);
  quarters.onchange=async()=>{const x=quarters.value;quarters.value='';if(x&&(await discard(b)))task(()=>x==='FY'?reload(months[0],months[11],page):reload(months[3*x],months[3*x+2],page))};
  if(client.rights.Books.includes('Export'))btn(bar,'Excel · Alt+E',async()=>{
    const blob=await call('GSTExcel',auth);
    const a=add(document.body,'a');a.href=URL.createObjectURL(blob);a.download='VCOM-GST-'+startM+'-'+endM+'.xlsx';a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
  },'soft gstExport');
  const print=btn(bar,'Print / PDF',()=>window.print());
  const hero=add(root,'div','','gstHero');
  add(hero,'strong',client.name+'   /   '+(r.gstin||'Set primary GSTIN in Client profile'));
  add(hero,'span',monthName(startM)+' – '+monthName(endM)+' · INR');
  const stats=add(root,'div','','gstStats');
  for(const [k,label] of [['Sales','Sales'],['Purchases','Purchases']]){
    const values=r.totals[k]||['0','0','0','0','0','0'];
    const card=add(stats,'div');add(card,'small',label+' · base');add(card,'strong',cash11(values[0]));
    add(card,'small','Tax recorded '+cash11(BigInt(values[5])-BigInt(values[0])))
  }
  const counter=add(stats,'div');add(counter,'small','2B · matched invoices');add(counter,'strong',String(r.counts.Matched||0));add(counter,'small',r.coverage==='2B missing: '+months.join(', ')?'No statements loaded for this year':r.coverage);
  add(root,'p',r.note,'hint');
  const nav=add(root,'div','','gstNav noPrint'),buttons={},body=add(root,'div');
  for(const name of ['Dashboard',...(can?['Import 2B']:[]),'Reconciliation','ITC review',...Object.keys(r.tabs).filter(k=>!['Dashboard','Reconciliation','ITC review'].includes(k))]){
    buttons[name]=btn(nav,name,async()=>{if((await discard(b)))draw(name)},'soft')
  }
  function draw(name){
    page=name;body.replaceChildren();b.dataset.dirty='';print.hidden=name==='Import 2B';
    for(const [k,button] of Object.entries(buttons))button.className=(k===page?'primary':'soft')+(k==='Reconciliation'?' gstMatch':k==='Dashboard'?' gstDashboard':'');
    add(body,'h3',page);
    if(page==='Import 2B')return upload();
    if(page==='Dashboard'){
      const cards=add(body,'div','','gstStats');
      for(const [status,amount] of Object.entries(r.itc)){
        const card=add(cards,'div');add(card,'small',status+' · 2B invoice tax');add(card,'strong',cash11(amount))
      }
      btn(body,'Review purchases · Alt+Q',()=>draw('Reconciliation'),'primary noPrint')
    }
    const tab=r.tabs[page];
    const notes={
      'Dashboard':'Open the reconciliation to review each finding. The cards show invoice tax only, before notes. No ITC is claimed.',
      'ITC review':'Imported B2B invoice tax only. Notes and books-only purchases are excluded. Owner decisions do not post entries or claim credit.',
      'Review history':'All reviews for this financial year and GSTIN, newest first. A changed source can require a new review.',
      'Sales':'Sales less credit notes. Reversals use the reversal posting date.',
      'Purchases':'Purchases less debit notes. Book tax is not a claim of eligible credit.',
      'HSN-SAC':'Quantities are net of notes and reversals, separated by unit, rate and party type.',
      'GSTR-1 working':'Outward book movements by rate. GSTIN presence suggests B2B or B2C only. Confirm recipient status, place of supply and portal table manually.',
      'Outward detail':'One row per outward item, using posted rates and signed note or reversal values.',
      'GSTR-3B working':'Invoice and return movements only. Review zero-rated, exempt and reverse-charge transactions separately. No tax payable or eligible ITC calculated.',
      'Checks':'Review against original documents. Tax-only journals and other non-invoice vouchers are outside these registers.',
      'Reconciliation':'Active book purchases vs selected 2B months. Match uses supplier GSTIN, invoice number, date, base, each tax and total. Review supplier notes and timing differences separately. Missing periods can cause Books only results.',
      'GSTR-2B':'Source values as imported. Review ITC flags, reverse charge and supplier notes separately.',
      '2B coverage':'Only B2B and CDNR are imported. Check excluded sections separately. A replacement supersedes the entire month.'
    };
    add(body,'p',notes[page],'hint');
    const controls=add(body,'div','','brDates noPrint');
    const search=field(controls,'Search rows','search');search.required=false;search.placeholder='GSTIN, ref, party or item';
    const filter=page==='Reconciliation'?select(controls,'Result',[['','All results'],...Object.entries(r.counts).map(([k,v])=>[k,k+' · '+v])]):null;
    const out=add(body,'div');let pos=0;
    function list(){
      out.replaceChildren();
      const q=search.value.trim().toLowerCase();
      const rows=tab.rows.filter(a=>(!filter?.value||filter.value===a[0])&&(!q||a.join(' ').toLowerCase().includes(q)));
      add(out,'small',rows.length?'Rows '+(pos+1)+'–'+Math.min(pos+100,rows.length)+' of '+rows.length+' · Print current page · Excel exports all tabs':'No rows for this selection.');
      if(!rows.length)return;
      const row=grid(out,tab.headers,tab.money);
      for(const a of rows.slice(pos,pos+100)){
        const tr=row(a.map((v,i)=>i>=a.length-tab.money&&v!==''?cash11(v):v||'—'));
        if(['Sales','Purchases'].includes(page)){
          const entry=d.entries.find(e=>e.number===a[7]);
          if(entry?.invoice){tr.cells[2].replaceChildren();btn(tr.cells[2],a[2],()=>books(id,client,fy,'Invoices','',0,String(entry.id)),'ledgerLink')}
        }
        if(page==='Reconciliation'){
          tr.cells[0].className=a[0]==='Matched'?'gstOk':'gstReview';
          if(client.role==='Owner'&&!d.locked)btn(tr.cells[0],'Review row',async()=>{
            const t=r.decisions[tab.rows.indexOf(a)];
            const decision=await modal('Review · '+a[2],f=>{
              add(f,'p',[a[3],a[1],a[0],a[7]].filter(Boolean).join(' · '));
              add(f,'p','2B total '+(a[15]?cash11(a[15]):'—')+' · Books '+(a[16]?cash11(a[16]):'—'));
              add(f,'p','POS (2B / books) '+(a[9]||'—')+' / '+(a[10]||'—')+' · ITC '+(a[6]||'—')+' · IMS '+(a[11]||'—'));
              const state=select(f,'Decision',['Open','Follow up','Resolved'].map(v=>[v,v]),t.status);
              const credit=select(f,'ITC review',['Pending','Ineligible',...(t.allow?['Eligible']:[])].map(v=>[v,v]),t.itc);
              add(f,'small',t.allow?'Verify eligibility and IMS before choosing Eligible and Resolved. No claim will be filed.':'Eligibility unavailable for this finding. A review does not change either source.');
              const reason=field(f,'Reason','text',t.note);reason.maxLength=240;
              return ['Save review',()=>({status:state.value,itc:credit.value,note:reason.value})]
            });
            await call('GSTReview',{...auth,key:t.key,decision});
            await reload(startM,endM,'Reconciliation','Review saved.')
          },'soft noPrint review121')
        }
      }
      const pager=add(out,'div','','choices noPrint');
      if(pos)btn(pager,'← Previous',()=>{pos-=100;list()});
      if(pos+100<rows.length)btn(pager,'Next →',()=>{pos+=100;list()})
    }
    search.oninput=()=>{pos=0;list()};if(filter)filter.onchange=search.oninput;list()
  }
  function upload(){
    if(!r.gstin){add(body,'p','Save the primary GSTIN in Client profile first.');return}
    add(body,'p','Select one complete monthly GSTR-2B JSON after extracting the ZIP. Up to 6 MB and 20,000 documents. Preview sends the file to your V COM server. Only supported rows are saved after confirmation.','hint');
    const strip=add(body,'div','','brDates import122');
    const period=select(strip,'Return month',r.months.map(m=>[m,monthName(m)]),r.months.at(-1));
    const input=field(strip,'GSTR-2B JSON','file');input.accept='.json';input.addEventListener('change',()=>input.title=input.files[0]?.name||'');const preview=add(body,'div');
    period.onchange=input.onchange=()=>{preview.replaceChildren();b.dataset.dirty=''};
    btn(strip,'Preview import',async()=>{
      preview.replaceChildren();b.dataset.dirty='';
      const f=input.files[0],month=period.value;
      if(!f||f.size>6000000||!f.name.toLowerCase().endsWith('.json'))throw Error('Choose a .json file up to 6 MB.');
      const q={...auth,month,raw:await f.text()};
      const a=await call('GSTPreview',q);
      if(period.value!==month||input.files[0]!==f)return;
      alertDesk('');add(preview,'h3',monthName(month)+' · '+a.count+(a.count===1?' document · ':' documents · ')+r.gstin);
      add(preview,'p','Generated '+(a.generated||'—')+' · Existing documents '+a.previous+' · Showing first '+a.sample.length);
      if(a.excluded.length)add(preview,'p','Excluded sections · '+a.excluded.join(', '),'gstReview');
      const row=grid(preview,['Type','GSTIN','Date','Reference','Total','ITC flag']);
      for(const x of a.sample)row([x.kind,x.tin,x.date,x.ref,cash11(x.amounts[5]),x.itc]);
      if(a.same){add(preview,'strong','Same data already saved.');return}
      b.dataset.dirty='1';
      const action=a.previous?'Replace entire month':'Save statement';
      btn(preview,action,async()=>{
        if(!await askUI(action+' for '+r.gstin+' · '+monthName(month)+' with '+a.count+(a.count===1?' document':' documents')+'? No vouchers or ITC claims will be posted.'))return;
        await call('GSTImport',{...q,token:a.token,replace:!!a.previous});
        b.dataset.dirty='';preview.replaceChildren();
        try{await reload(month,month,'Reconciliation','GSTR-2B saved. Review the results.')}catch{alertDesk('Saved. Reload GST to review.')}
      },'primary')
    },'primary')
  }
  draw(buttons[page]?page:'Sales')
}
