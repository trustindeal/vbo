(function () {
    const isAdminPage = document.body && document.body.classList.contains("admin-shell");
    const tokenKey = isAdminPage ? "vbonotif_admin_token" : "vbonotif_token";
    const userKey = isAdminPage ? "vbonotif_admin_user" : "vbonotif_client";
    const loginPage = isAdminPage ? "admin-login.html" : "index.html";
    let redirecting = false;

    function clearSessionAndRedirect() {
        if (redirecting) return;
        redirecting = true;
        localStorage.removeItem(tokenKey);
        localStorage.removeItem(userKey);
        window.location.href = loginPage;
    }

    function shouldWatchRequest(input) {
        const url = typeof input === "string" ? input : input && input.url;
        if (!url) return false;
        return url.includes("/api/v1/") &&
            !url.includes("/auth/login") &&
            !url.includes("/whatsapp/admin/login");
    }

    if (window.fetch && !window.__vbonotifFetchWrapped) {
        const originalFetch = window.fetch.bind(window);
        window.fetch = async function (input, init) {
            const response = await originalFetch(input, init);
            if (shouldWatchRequest(input) && response.status === 401) {
                clearSessionAndRedirect();
            }
            return response;
        };
        window.__vbonotifFetchWrapped = true;
    }

    function parseTimestamp(value) {
        if (!value) return null;
        if (value instanceof Date) return value;

        if (typeof value === "number") {
            return new Date(value < 100000000000 ? value * 1000 : value);
        }

        const raw = String(value).trim();
        if (!raw || raw === "-") return null;

        if (/^\d+$/.test(raw)) {
            const numeric = Number(raw);
            return new Date(raw.length <= 10 ? numeric * 1000 : numeric);
        }

        let normalized = raw.replace(" ", "T");
        const hasTimezone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(normalized);
        const looksLikeDateTime = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(normalized);

        if (looksLikeDateTime && !hasTimezone) {
            normalized += "Z";
        }

        const parsed = new Date(normalized);
        return Number.isNaN(parsed.getTime()) ? null : parsed;
    }

    function formatTimestamp(value, options, fallback) {
        const parsed = parseTimestamp(value);
        if (!parsed) return fallback ?? String(value || "");

        return parsed.toLocaleString("en-IN", {
            timeZone: "Asia/Kolkata",
            hour12: false,
            ...options
        });
    }

    function getDateParts(value) {
        const parsed = parseTimestamp(value || new Date());
        if (!parsed) return null;

        const parts = new Intl.DateTimeFormat("en-IN", {
            timeZone: "Asia/Kolkata",
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
            hour: "2-digit",
            minute: "2-digit",
            hour12: false
        }).formatToParts(parsed);

        return parts.reduce(function (result, part) {
            if (part.type !== "literal") result[part.type] = part.value;
            return result;
        }, {});
    }

    window.VBOTime = {
        parse: parseTimestamp,
        parts: getDateParts,
        dateInput(value) {
            const parts = getDateParts(value || new Date());
            return parts ? `${parts.year}-${parts.month}-${parts.day}` : "";
        },
        date(value) {
            return formatTimestamp(value, {
                day: "2-digit",
                month: "short",
                year: "numeric"
            }, String(value || ""));
        },
        time(value) {
            return formatTimestamp(value, {
                hour: "2-digit",
                minute: "2-digit"
            }, "");
        },
        dateTime(value) {
            return formatTimestamp(value, {
                day: "2-digit",
                month: "short",
                hour: "2-digit",
                minute: "2-digit"
            }, String(value || ""));
        },
        dateTimeFull(value) {
            return formatTimestamp(value, {
                day: "2-digit",
                month: "short",
                year: "numeric",
                hour: "2-digit",
                minute: "2-digit"
            }, String(value || ""));
        },
        dateTimeNumeric(value) {
            return formatTimestamp(value, {
                day: "2-digit",
                month: "2-digit",
                year: "numeric",
                hour: "2-digit",
                minute: "2-digit"
            }, String(value || ""));
        },
        whatsAppTime(value) {
            const parsed = parseTimestamp(value);
            if (!parsed) return "";

            const now = new Date();
            const fmt = new Intl.DateTimeFormat("en-IN", {
                timeZone: "Asia/Kolkata",
                year: "numeric",
                month: "2-digit",
                day: "2-digit"
            });
            const todayStr = fmt.format(now);
            const itemStr = fmt.format(parsed);

            if (itemStr === todayStr) {
                return new Intl.DateTimeFormat("en-IN", {
                    timeZone: "Asia/Kolkata",
                    hour: "2-digit",
                    minute: "2-digit",
                    hour12: true
                }).format(parsed);
            }

            const yesterday = new Date(now);
            yesterday.setDate(now.getDate() - 1);
            const yesterdayStr = fmt.format(yesterday);

            if (itemStr === yesterdayStr) return "Yesterday";

            const p = fmt.formatToParts(parsed).reduce(function (acc, part) {
                if (part.type !== "literal") acc[part.type] = part.value;
                return acc;
            }, {});
            return `${p.day}/${p.month}/${String(p.year).slice(-2)}`;
        }
    };

    function ensureDialogRoot() {
        let root = document.getElementById("vboDialogRoot");
        if (root) return root;

        root = document.createElement("div");
        root.id = "vboDialogRoot";
        root.className = "vbo-dialog-root";
        document.body.appendChild(root);
        return root;
    }

    function closeDialog(root, resolver, value) {
        root.classList.remove("show");
        window.setTimeout(function () {
            root.innerHTML = "";
            resolver(value);
        }, 120);
    }

    function showDialog(options) {
        return new Promise(function (resolve) {
            const root = ensureDialogRoot();
            const title = options.title || "VBO Connect";
            const message = String(options.message || "");
            const type = options.type || "info";
            const needsInput = options.input === true;
            const defaultValue = options.defaultValue || "";
            const confirmText = options.confirmText || "OK";
            const cancelText = options.cancelText || "Cancel";
            const showCancel = options.cancel === true || needsInput;

            root.innerHTML = `
                <div class="vbo-dialog-backdrop"></div>
                <div class="vbo-dialog-card vbo-dialog-${type}" role="dialog" aria-modal="true" aria-labelledby="vboDialogTitle">
                    <div class="vbo-dialog-icon">${type === "danger" ? "!" : type === "success" ? "OK" : "i"}</div>
                    <div class="vbo-dialog-content">
                        <h2 id="vboDialogTitle">${escapeDialogHtml(title)}</h2>
                        <p>${escapeDialogHtml(message).replace(/\n/g, "<br>")}</p>
                        ${needsInput ? `<input class="vbo-dialog-input" id="vboDialogInput" value="${escapeDialogHtml(defaultValue)}">` : ""}
                        <div class="vbo-dialog-actions">
                            ${showCancel ? `<button type="button" class="vbo-dialog-button secondary" data-dialog-action="cancel">${escapeDialogHtml(cancelText)}</button>` : ""}
                            <button type="button" class="vbo-dialog-button primary" data-dialog-action="confirm">${escapeDialogHtml(confirmText)}</button>
                        </div>
                    </div>
                </div>
            `;

            root.classList.add("show");

            const input = root.querySelector("#vboDialogInput");
            const confirmButton = root.querySelector('[data-dialog-action="confirm"]');
            const cancelButton = root.querySelector('[data-dialog-action="cancel"]');

            function confirm() {
                closeDialog(root, resolve, needsInput ? (input ? input.value : "") : true);
            }

            function cancel() {
                closeDialog(root, resolve, needsInput ? null : false);
            }

            confirmButton.addEventListener("click", confirm);
            if (cancelButton) cancelButton.addEventListener("click", cancel);
            root.querySelector(".vbo-dialog-backdrop").addEventListener("click", cancel);

            root.addEventListener("keydown", function onKeydown(event) {
                if (!root.classList.contains("show")) {
                    root.removeEventListener("keydown", onKeydown);
                    return;
                }
                if (event.key === "Escape") cancel();
                if (event.key === "Enter" && (needsInput || document.activeElement === confirmButton)) confirm();
            });

            window.setTimeout(function () {
                if (input) {
                    input.focus();
                    input.select();
                } else {
                    confirmButton.focus();
                }
            }, 20);
        });
    }

    function escapeDialogHtml(value) {
        return String(value)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#039;");
    }

    window.VBOUI = {
        alert(message, options) {
            return showDialog({
                title: options?.title || "Notice",
                message,
                type: options?.type || "info",
                confirmText: options?.confirmText || "OK"
            });
        },
        success(message, options) {
            return showDialog({
                title: options?.title || "Success",
                message,
                type: "success",
                confirmText: options?.confirmText || "OK"
            });
        },
        confirm(message, options) {
            return showDialog({
                title: options?.title || "Confirm",
                message,
                type: options?.type || "danger",
                cancel: true,
                confirmText: options?.confirmText || "Confirm",
                cancelText: options?.cancelText || "Cancel"
            });
        },
        prompt(message, defaultValue, options) {
            return showDialog({
                title: options?.title || "Input Required",
                message,
                type: options?.type || "info",
                input: true,
                defaultValue: defaultValue || "",
                confirmText: options?.confirmText || "Continue",
                cancelText: options?.cancelText || "Cancel"
            });
        }
    };

    window.alert = function (message) {
        window.VBOUI.alert(message);
    };

    function setupMobileMenu() {
        const sidebar = document.querySelector(".sidebar");
        const brand = sidebar ? sidebar.querySelector(".brand") : null;
        if (!sidebar || !brand || document.getElementById("mobileMenuButton")) return;

        const button = document.createElement("button");
        button.type = "button";
        button.id = "mobileMenuButton";
        button.className = "mobile-menu-button";
        button.setAttribute("aria-label", "Open menu");
        button.setAttribute("aria-expanded", "false");
        button.innerHTML = "<span></span><span></span><span></span>";

        const backdrop = document.createElement("div");
        backdrop.className = "mobile-menu-backdrop";

        brand.appendChild(button);
        document.body.appendChild(backdrop);

        function setOpen(open) {
            document.body.classList.toggle("mobile-menu-open", open);
            button.setAttribute("aria-expanded", open ? "true" : "false");
            button.setAttribute("aria-label", open ? "Close menu" : "Open menu");
        }

        button.addEventListener("click", function () {
            setOpen(!document.body.classList.contains("mobile-menu-open"));
        });

        backdrop.addEventListener("click", function () {
            setOpen(false);
        });

        sidebar.querySelectorAll("a, button").forEach(function (item) {
            if (item === button) return;
            item.addEventListener("click", function () {
                if (window.matchMedia("(max-width: 760px)").matches) {
                    setOpen(false);
                }
            });
        });

        window.addEventListener("keydown", function (event) {
            if (event.key === "Escape") setOpen(false);
        });

        window.addEventListener("resize", function () {
            if (!window.matchMedia("(max-width: 760px)").matches) {
                setOpen(false);
            }
        });
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", setupMobileMenu);
    } else {
        setupMobileMenu();
    }
})();

;(()=>{
function campaignCard(host,onAction) {
 const r=host.attachShadow({mode:'open'});
 r.innerHTML=`<style>
 :host{display:block;font:14px Arial,sans-serif;color:#15243b;width:min(375px,calc(100vw - 36px));font-variant-numeric:tabular-nums}
 *{box-sizing:border-box}section{background:#fff;border:1px solid #dae4ea;border-radius:19px;box-shadow:0 14px 50px #12274924;overflow:hidden}
 header,footer,.row,.stats{display:flex;align-items:center;gap:10px}header{padding:16px 17px;background:#122238;color:white}
 svg{color:#51e6aa;flex:none}strong{flex:1;font-size:14px}button{cursor:pointer;font:600 13px Arial;border:1px solid #dce3ea;background:white;border-radius:9px;padding:10px 13px;color:#20334c}
 button:hover{background:#eff6f7}button:disabled{opacity:.5;cursor:wait}header button{background:#ffffff16;color:white;border:0;font-size:19px;padding:4px 10px}header button:hover{background:#ffffff35}
 article{padding:18px}.row{justify-content:space-between}b{font-size:23px;letter-spacing:-.6px}small,.label{color:#536579;font-size:12px}
 .track{background:#e7edf1;border-radius:9px;height:9px;margin:12px 0 17px;overflow:hidden}.bar{background:linear-gradient(95deg,#00886d,#27cc8d);height:100%;border-radius:9px;transition:width .45s}
 .stats{justify-content:space-between}.stats span{display:grid;gap:5px}.stats b{font-size:18px}
 .note{padding:12px 0 0;color:#516578;font-size:12px;line-height:1.5}footer{border-top:1px solid #e8edf1;margin-top:14px;padding-top:14px}footer button:last-child{margin-left:auto;color:#a43142}
 [hidden]{display:none!important}.warn .bar{background:#e6a33e}.warn svg{color:#ffce76}
 @media(prefers-reduced-motion:reduce){.bar{transition:none}}
 </style>
 <section><header><svg width="24" height="24" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" fill="none"><path d="M21 3 3 10l8 3 3 8zM11 13 21 3"/></svg><strong role="status"></strong><button aria-label="Minimize" aria-expanded="true">−</button></header>
 <article><div class="row"><div><b id="count"></b> <small>processed</small></div><b id="pct"></b></div>
 <div class="track" role="progressbar" aria-label="Campaign progress" aria-valuemin="0" aria-valuemax="100"><div class="bar"></div></div>
 <div class="stats">${['Accepted','Delivered','Failed','Pending'].map((n,i)=>'<span><small>'+n+'</small><b id="n'+i+'"></b></span>').join('')}</div>
 <div class="note"></div><footer><button id="toggle"></button><button id="cancel">Cancel</button></footer></article></section>`;
 const q=s=>r.querySelector(s),mini=q('header button'),panel=q('article');
 let current,busy=false;
 function draw(j){
 current=j;
 if(j.state==='completed'){
    mini.textContent='×';mini.setAttribute('aria-label','Dismiss');
    mini.onclick=()=>{sessionStorage.setItem('vq-dismiss:'+j.request,'1');host.remove()};
 }
 const done=j.accepted+j.failed+(j.skips||0)+(j.uncertain||0),percent=Math.floor(100*done/j.total);
 q('strong').textContent=j.label+(panel.hidden?' · '+percent+'%':'');
 q('#count').textContent=done.toLocaleString('en-US')+' / '+j.total.toLocaleString('en-US');
 q('#pct').textContent=percent+'%';
 q('.bar').style.width=percent+'%';q('.track').setAttribute('aria-valuenow',percent);
 q('section').classList.toggle('warn',j.state==='paused'||j.state==='throttled');
 [j.accepted,j.delivered,j.failed,j.total-done].forEach((n,i)=>q('#n'+i).textContent=n==null?'—':n.toLocaleString('en-US'));
 q('.note').textContent=j.note;
 if(j.status==='cancelled')q('#n3').textContent='0';
 q('footer').hidden=['completed','cancelled'].includes(j.state);
 q('#toggle').textContent=j.state==='paused'?'Resume':'Pause';
 for(const b of r.querySelectorAll('footer button'))b.disabled=busy;
 }
 mini.onclick=()=>{panel.hidden=!panel.hidden;mini.textContent=panel.hidden?'+':'−';mini.setAttribute('aria-expanded',String(!panel.hidden));mini.setAttribute('aria-label',panel.hidden?'Expand':'Minimize');draw(current)};
 async function act(action){if(busy)return; busy=true;draw(current);try{draw(await onAction(current.id,action))}catch{q('.note').textContent='Action unconfirmed. Check status before retrying.'}finally{busy=false;for(const b of r.querySelectorAll('footer button'))b.disabled=false}}
 q('#toggle').onclick=()=>act(current.state==='paused'?'resume':'pause');
 q('#cancel').onclick=()=>{if(confirm('Cancel remaining sends? Messages already submitted cannot be recalled.'))return act('cancel')};
 return draw
}
if(document.body && !document.body.classList.contains('admin-shell') && localStorage.getItem('vbonotif_token')){
 const token=localStorage.getItem('vbonotif_token'), url='https://app4.vbo.co.in/api/v1/whatsapp/inbox/campaigns';
 const headers={Authorization:'Bearer '+token};
 const dock=document.createElement('div');
 dock.style.cssText='position:fixed;right:12px;bottom:max(14px,env(safe-area-inset-bottom));max-height:70dvh;overflow:auto;z-index:2090;border-radius:19px;box-shadow:0 15px 45px #12274922;display:grid;gap:9px';
 document.body.append(dock);
 let cards=new Map(),timer,seq=0,stopped=false;
 const active=j=>['pending','running','paused'].includes(j.status);
 function model(j){
  const future=j.due>Date.now()/1000;
  let label=({pending:'Queued',running:'Sending',paused:'Paused',partial:'Partial',completed:'Complete',failed:'Finished',cancelled:'Cancelled'})[j.status];
  let state=active(j)?j.status:'completed';
  let note=j.error_message||'You can keep working while messages are sent.';
  if(future && j.status==='pending'){
   label='Scheduled';note=new Date(j.due*1000).toLocaleString();
  }else if(active(j)&&j.status!=='paused'&&j.pressure){
   state='throttled';label=j.pressure===2?'Waiting for capacity':'Sending slowly';note='Speed adjusts automatically to server load.';
  }else if(!active(j))note=j.status==='cancelled'?'Remaining sends cancelled.':'Delivery confirmations can arrive later.';
  if(j.delivery_failed)note+=' Delivery failed '+j.delivery_failed+'.';
  if(j.skips)note+=' Skipped '+j.skips+'.';
  if(j.uncertain)note+=' Review '+j.uncertain+'.';
  if(j.delivered===null)note+=' Delivery count unavailable.';
  return {...j,state,label:label+' · #'+j.id,note,accepted:j.sent_count,total:j.total_recipients,failed:j.failed_count};
 }
 async function poll(){
  clearTimeout(timer);
  const id=++seq;
  if(stopped||localStorage.getItem('vbonotif_token')!==token){dock.remove();return}
  let wait=20000;
  try{
   if(document.hidden)return;
   const res=await fetch(url,{headers,cache:'no-store',signal:AbortSignal.timeout(10000)});
   if(res.status===403||res.status===404){stopped=true;dock.remove();return}
   if(!res.ok)throw Error();
   const {jobs}=await res.json();
   if(id!==seq||localStorage.getItem('vbonotif_token')!==token)return;
   for(const [k,c] of cards)if(!jobs.some(j=>j.id===k)){c.host.remove();cards.delete(k)}
   for(const j of jobs){
    if(active(j)&&j.due<=Date.now()/1000)wait=3000;
    if(sessionStorage.getItem('vq-dismiss:'+j.request))continue;
    let card=cards.get(j.id);
    if(!card){
     const host=document.createElement('div');dock.append(host);
     const draw=campaignCard(host,async(job,action)=>{
      if(localStorage.getItem('vbonotif_token')!==token)throw Error();
      const r=await fetch(url+'/'+job+'/'+action,{method:'POST',headers,signal:AbortSignal.timeout(15000)});
      if(!r.ok)throw Error();
      await poll();return card.last;
     });
     card={host,draw};cards.set(j.id,card);
    }
    card.last=model(j);card.draw(card.last);
   }
  }catch(e){
    wait=8000;
    for(const c of cards.values())if(c.last)c.draw({...c.last,label:'Status unavailable',note:'Last known counts. Reconnecting…'});
  }finally{if(!stopped&&id===seq)timer=setTimeout(poll,wait)}
 }
 window.addEventListener('vq-refresh',poll);
 document.addEventListener('visibilitychange',poll);
 window.addEventListener('storage',()=>{if(localStorage.getItem('vbonotif_token')!==token)dock.remove()});
 poll();
}

})();
