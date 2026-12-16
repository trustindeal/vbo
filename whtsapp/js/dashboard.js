(function () {
"use strict";
const API_BASE = "https://app4.vbo.co.in/api/v1";
const token = localStorage.getItem("vbonotif_token");
const el = id => document.getElementById(id);
const put = (id,value) => { el(id).textContent = value; };
const numeric = v => (typeof v === "number" || (typeof v === "string" && v.trim() !== "")) && Number.isFinite(Number(v));
const money = v => numeric(v) ? "₹" + Number(v).toFixed(2) : "—";
const count = v => numeric(v) && Number(v)>=0 ? Number(v).toLocaleString("en-IN") : "—";
let busy = false;
function logoutLocal(){localStorage.removeItem("vbonotif_token");localStorage.removeItem("vbonotif_client");window.location.href="index.html";}
if (!token) { logoutLocal(); return; }
async function request(path,timeout=12000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(),timeout);
    try {
        const response = await fetch(API_BASE+path,{headers:{Authorization:"Bearer "+token},cache:"no-store",signal:controller.signal});
        if(response.status===401){logoutLocal();throw new Error("session_expired");}
        if(!response.ok)throw new Error("HTTP "+response.status);
        return await response.json();
    } finally { clearTimeout(timer); }
}
async function loadDashboard(){
    if(busy)return;busy=true;el("dashboardLoadError").hidden=true;el("dashboardRetry").disabled=true;
    el("dashboardMetaPanel").hidden=true;el("dashboardMetaLink").removeAttribute("href");
    try{
        // Core account data first. Optional Meta and push analytics cannot delay its rendering.
        const data=await request("/auth/me");
        if(!data || !data.client_name)throw new Error("Invalid account response");
        const name=data.display_name||data.client_name;
        put("clientName",name);put("welcomeText","Welcome back, "+name);put("accountStatus",data.status==="active"?"Active account":data.status||"Unknown");
        const wallet=data.wallet||{},wa=data.whatsapp||{},pricing=data.pricing||{},bot=data.bot||{};
        put("walletBalance",money(wallet.balance));
        put("validTill",wallet.valid_till && window.VBOTime ? window.VBOTime.date(wallet.valid_till) : wallet.valid_till||"Not set");
        put("botStatus",typeof bot.enabled==="boolean"?(bot.enabled?"Enabled":"Disabled"):"—");
        put("whatsappName",wa.display_name||"WhatsApp Account");put("whatsappNumber",wa.phone_number||"Not configured");
        put("whatsappStatus",wa.phone_number?"Connected":"Not confirmed");
        put("textRate24h",money(pricing.text_message_24h??pricing.text_message));
        put("templateMarketingRate",money(pricing.template_marketing??pricing.template_message));
        put("templateOtherRate",money(pricing.template_other??pricing.template_message));
        await Promise.allSettled([loadMessagesToday(),loadPushUsage(),data.role==="owner"?loadMeta(data.client_name):Promise.resolve()]);
    }catch(error){
        for(const id of ["walletBalance","validTill","messagesToday","botStatus","textRate24h","templateMarketingRate","templateOtherRate"])put(id,"—");
        put("clientName","Unavailable");put("accountStatus","Account check failed");put("whatsappName","Unavailable");put("whatsappNumber","—");put("whatsappStatus","Unknown");put("pushBillingStatus","Unavailable");put("pushQuotaLine","Account information unavailable");put("pushQuotaNote","Retry to load your usage.");
        put("dashboardLoadMessage","Account information could not be loaded. Retry or sign in again.");el("dashboardLoadError").hidden=false;
        console.error("Dashboard load error:",error);
    }finally{busy=false;el("dashboardRetry").disabled=false;}
}
async function loadMessagesToday(){try{const u=await request("/whatsapp/wallet/usage-summary");put("messagesToday",count(u.messages_today));}catch(_){put("messagesToday","—");}}
async function loadPushUsage(){
    const status=el("pushBillingStatus");status.classList.remove("is-shadow","is-disabled");
    try{
        const u=await request("/whatsapp/push/usage-summary");
        put("pushQuotaLine",count(u.quota_remaining)+" / "+count(u.quota_total)+" free this month · then "+money(u.rate_inr)+" each");
        for(const [id,key] of [["pushUsed","quota_used"],["pushRemaining","quota_remaining"],["pushAcceptedDevices","accepted_devices"],["pushFailedDevices","failed_devices"]])put(id,count(u[key]));
        put("pushCharges",money(u.charged_inr));
        const mode=String(u.billing_mode||"").toLowerCase();put("pushBillingStatus",mode==="enforced"?"Wallet billing active":mode==="shadow"?"Reporting only":mode==="disabled"?"Disabled":"Unknown");
        status.classList.toggle("is-shadow",mode==="shadow");status.classList.toggle("is-disabled",mode!=="enforced"&&mode!=="shadow");
        put("pushQuotaNote",mode==="enforced"?"Monthly refill up to cap; paid usage needs valid wallet.":"Monthly refill up to cap; see billing status above.");
    }catch(_){put("pushBillingStatus","Unavailable");status.classList.add("is-disabled");put("pushQuotaLine","Push usage temporarily unavailable.");put("pushQuotaNote","Refresh the page to try again.");for(const id of ["pushUsed","pushRemaining","pushAcceptedDevices","pushFailedDevices","pushCharges"])put(id,"—");}
}
async function loadMeta(client){
    const panel=el("dashboardMetaPanel"),link=el("dashboardMetaLink");
    try{
        const d=await request("/auth/me?meta_billing=true"),m=d.meta_billing;
        if(d.role!=="owner"||d.client_name!==client||!m||m.balance_status!=="view_on_meta"||typeof m.waba_id!=="string"||!/^\d{5,32}$/.test(m.waba_id))return;
        const url=new URL("https://business.facebook.com/latest/billing_hub/accounts/details/");url.searchParams.set("asset_id",m.waba_id);
        if(typeof m.business_id==="string"&&/^\d{5,32}$/.test(m.business_id))url.searchParams.set("business_id",m.business_id);
        link.href=url.toString();panel.hidden=false;put("dashboardMetaBalance","—");put("dashboardMetaStatus","Checking estimate…");
        const a=await request("/auth/meta-wallet-estimate",25000);
        if(a.waba_id!==m.waba_id)throw new Error("Connection changed");
        if(a.status==="estimated"&&typeof a.estimated_balance==="string"&&/^-?\d+\.\d{2}$/.test(a.estimated_balance)&&Number.isFinite(a.analytics_observed_at)){
            put("dashboardMetaBalance",money(a.estimated_balance));
            const date=new Date(a.analytics_observed_at*1000).toLocaleString("en-IN");put("dashboardMetaStatus",(a.low_balance?"Low estimate · ":"")+"Analytics snapshot: "+date+" · verify on Meta");
        }else{put("dashboardMetaStatus",a.status==="needs_balance"?"Set actual funds in Wallet to start estimating.":a.status==="rate_review_required"?"Rate review required; check actual funds on Meta.":"Estimate unavailable; check actual funds on Meta or update Wallet.");}
    }catch(_){if(!panel.hidden){put("dashboardMetaBalance","—");put("dashboardMetaStatus","Estimate unavailable; check actual balance on Meta.");}}
}
el("dashboardRetry").addEventListener("click",loadDashboard);
el("logoutButton").addEventListener("click",async function(){try{await fetch(API_BASE+"/auth/logout?token="+encodeURIComponent(token),{method:"POST"});}catch(_){}logoutLocal();});
loadDashboard();
})();
