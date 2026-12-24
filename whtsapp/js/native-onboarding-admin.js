(() => {
    "use strict";
    const panel = document.getElementById("nativeOnboardAdmin");
    if (!panel) return;
    const base="https://app4.vbo.co.in/api/v1/whatsapp/native-onboarding/admin/";
    const token=localStorage.getItem("vbonotif_admin_token");
    const byId=id=>document.getElementById(id);
    const sel=byId("nativeOnboardClient"), status=byId("nativeOnboardStatus"), list=byId("nativeOnboardRequests");
    const gen=byId("nativeOnboardGenerate"), refresh=byId("nativeOnboardRefresh"), link=byId("nativeOnboardLink");
    let clients=[], busy=false, asking=false;
    async function ask(message) {
        if (busy || asking) return false;
        if (!window.VBOUI || typeof window.VBOUI.confirm !== "function") {
            status.textContent="Confirmation dialog unavailable. Refresh and try again.";
            return false;
        }
        asking=true;
        try { return await window.VBOUI.confirm(message, {title:"VBO Connect",type:"info",confirmText:"Continue"}); }
        finally { asking=false; }
    }
    function el(tag,txt,cls){const n=document.createElement(tag);if(txt!==undefined)n.textContent=txt;if(cls)n.className=cls;return n;}
    async function api(path,body){
        const headers={Authorization:"Bearer "+token};
        if(body!==undefined)headers["Content-Type"]="application/json";
        const res=await fetch(base+path,{method:body===undefined?"GET":"POST",headers,body:body===undefined?undefined:JSON.stringify(body),cache:"no-store",credentials:"omit",redirect:"error"});
        const data=await res.json().catch(()=>({}));
        if(!res.ok)throw Error(data.detail||"Request not confirmed.");
        return data;
    }
    function controls(){
        sel.disabled=refresh.disabled=busy;gen.disabled=busy||!sel.value;
        list.querySelectorAll("button").forEach(b=>b.disabled=busy);
    }
    function show(data){
        const labels={link_ready:"Awaiting client",verifying:"Verifying",verified:"Authorized — activation pending",failed:"Review required",cancelled:"Cancelled",expired:"Expired"};
        clients=data.clients||[];
        const selected=sel.value;
        sel.replaceChildren(new Option("Choose an unlinked Native client",""));
        const pending=new Set(data.requests.filter(r=>["link_ready","verifying","verified","failed"].includes(r.phase)).map(r=>r.tenant));
        clients.filter(c=>!pending.has(c.tenant)).forEach(c=>sel.add(new Option(c.tenant+" · +"+c.phone,c.tenant)));
        if([...sel.options].some(x=>x.value===selected))sel.value=selected;
        list.replaceChildren();
        if(!data.requests.length)list.append(el("p","No Native onboarding requests.","ro-muted"));
        for(const r of data.requests){
            const item=el("article",undefined,"ro-request"), head=el("div",undefined,"ro-request-head");
            head.append(el("strong",r.tenant+" · +"+r.phone),el("span",labels[r.phase]||r.phase,"ro-state"));item.append(head);
            item.append(el("small","Created "+new Date(r.created*1000).toLocaleString(),"ro-muted"));
            if(r.phase==="link_ready")item.append(el("small","Expires "+new Date(r.expires*1000).toLocaleString(),"ro-muted"));
            if(r.phase==="verified"){
                const a=r.activation||{};
                const detail="Messaging account: "+r.waba_id+" · Phone ID: "+r.phone_number_id;
                head.lastChild.textContent=a.review_required?"Review required":a.working?"Working":a.sending_enabled?"Testing required":a.subscription==="confirmed"?"Connected — sending locked":a.subscription==="pending"?"Subscription pending":"Authorized — activation pending";
                item.append(el("p",detail,"ro-muted"));
                function action(label,path,payload,question){
                    const b=el("button",label,"ro-button");b.type="button";
                    b.addEventListener("click",async()=>{if(!question||await ask(question))void run(async()=>{await api(path,payload);await load();});});
                    item.append(b);
                }
                if(a.review_required)item.append(el("p","Review the saved mapping before retrying. No automatic re-link.","ro-notice"));
                else if(a.subscription!=="confirmed"){
                    item.append(el("p","Activate VBO Connect only. Existing provider access remains unchanged; sending stays locked.","ro-notice"));
                    action(a.subscription==="pending"?"Retry webhook verification":"Activate connection","activate",{id:r.id},"Activate this VBO Connect authorization without removing the existing provider?");
                }else{
                    item.append(el("p","Webhook confirmed · Wallet "+(a.wallet_ready?"ready":"not ready")+" · Inbound "+(a.incoming||0)+" · Delivered outbound "+(a.outgoing||0),"ro-notice"));
                    if(a.approved)action("Disable sending","sending",{id:r.id,enabled:false},"Disable new VBO Connect sends?");
                    if(!a.approved&&a.wallet_ready){
                        const check=el("input");check.type="checkbox";
                        const label=el("label");label.append(check,document.createTextNode(" I verified this VBO messaging account uses prepaid funds only (no credit line or automatic recharge)."));item.append(label);
                        const enable=el("button","Enable sending (until revoked)","ro-button");enable.type="button";
                        enable.addEventListener("click",async()=>{if(!check.checked){status.textContent="Confirm Meta prepaid settings first.";return;}
                            if(await ask("Enable sending on the verified VBO Connect messaging account until revoked?"))void run(async()=>{await api("sending",{id:r.id,enabled:true,prepaid_confirmed:true});await load();});});item.append(enable);
                    }
                    if(a.sending_enabled&&!a.working&&a.incoming>0&&a.outgoing>0)
                        action("Mark Working","working",{id:r.id},"Confirm fresh two-way VBO message test and that the previous provider still works?");
                    if(!a.working)item.append(el("small","After enabling, receive a fresh message and reply from VBO Inbox. Confirm delivery and the existing provider before marking Working.","ro-muted"));
                }
            }
            if(r.phase==="failed"){
                item.append(el("p","Meta authorization not confirmed. Review the existing phone and permissions before issuing another link.","ro-notice"));
                if(r.diagnostic)item.append(el("small",["stage","reason","meta_code","meta_subcode"].map(k=>r.diagnostic[k]!==undefined?k+": "+r.diagnostic[k]:"").filter(Boolean).join(" · "),"ro-muted"));
            }
            if(["link_ready","expired","failed"].includes(r.phase)){
                const b=el("button","Cancel request","ro-button");b.type="button";
                b.addEventListener("click",async()=>{if(await ask("Cancel this request? This does not remove any Meta assets."))void run(async()=>{await api("cancel",{id:r.id});await load();});});item.append(b);
            }
            Object.assign(item.dataset,{tenant:r.tenant,phone:r.phone,created:r.created,updated:r.updated||r.created,phase:r.phase});
            list.append(item);
        }
        controls();
    }
    async function load(){show(await api("requests"));}
    async function run(task){if(busy)return;busy=true;controls();status.textContent="Please wait…";try{await task();status.textContent="Ready.";}catch(e){status.textContent=e.message;}finally{busy=false;controls();}}
    sel.addEventListener("change",controls);refresh.addEventListener("click",()=>void run(load));
    gen.addEventListener("click",async()=>{
        const c=clients.find(c=>c.tenant===sel.value);
        if(!c||!await ask("Generate one-time Native authorization link for "+c.tenant+" · +"+c.phone+"?"))return;
        void run(async()=>{
            const r=await api("generate",{tenant:c.tenant,phone:c.phone});
            link.value=r.link;
            byId("nativeOnboardLinkPanel").hidden=false;
            await load();
        });
    });
    byId("nativeOnboardCopy").addEventListener("click",async()=>{try{await navigator.clipboard.writeText(link.value);status.textContent="Private link copied.";}catch(_){link.select();status.textContent="Select and copy the private link."; }});
    byId("nativeOnboardHide").addEventListener("click",()=>{link.value="";byId("nativeOnboardLinkPanel").hidden=true;});
    if(token)void run(load);else status.textContent="Admin login required.";
})();
