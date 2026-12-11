import {supabase,supabaseReady} from "./supabase-client.js";
import { BRAND_LOGO_SVG } from "./brand-logo.js";
import { applySharedSidebar } from "./shared-sidebar.js";
import { installPwa } from "./pwa.js";
const home=document.getElementById("siteHome"),menu=document.getElementById("siteMenu"),nav=document.getElementById("siteNav"),bell=document.getElementById("siteBell"),login=document.getElementById("siteLogin");
let publicThemeButton=null;
let language="bn";try{language=localStorage.getItem("ffv-lang")==="en"?"en":"bn"}catch{}
const t=(bn,en)=>language==="bn"?bn:en;
const icon={home:'<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',menu:'<path d="M4 6h16M4 12h16M4 18h16"/>',bell:'<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/>',rules:'<path d="M7 3h10l3 3v15H7zM17 3v4h4M10 11h7M10 15h7"/>',members:'<path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8"/>',data:'<path d="M4 19V5M4 19h17M8 15l4-4 3 2 5-7"/>',due:'<path d="M4 4h16v16H4zM8 8h8M8 12h5M8 16h3"/>',proof:'<path d="M7 3h8l4 4v14H7zM15 3v5h5"/>',payment:'<rect x="2.5" y="6" width="19" height="12" rx="2"/><path d="M3 10h18M7 14h3"/>',statement:'<path d="M6 3h9l4 4v14H6zM15 3v5h5M9 12h7M9 16h7"/>',admin:'<path d="M12 3 4 6v5c0 5 3.5 8.5 8 10 4.5-1.5 8-5 8-10V6z"/>',profile:'<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>'};
function setupPublicTheme(){
 const actions=document.querySelector(".actions");
 if(!actions)return;
 let dark=false;try{dark=localStorage.getItem("ffv-theme")==="dark"}catch{}
 document.body.classList.toggle("dark-theme",dark);
 if(!publicThemeButton){
  const button=document.createElement("button");
  button.type="button";button.id="publicThemeToggle";button.className="secondary theme-toggle public-theme-toggle";
  button.addEventListener("click",()=>{const next=!document.body.classList.contains("dark-theme");document.body.classList.toggle("dark-theme",next);try{localStorage.setItem("ffv-theme",next?"dark":"light")}catch{}updatePublicThemeButton()});
  publicThemeButton=button;
 }
 updatePublicThemeButton();
}
function updatePublicThemeButton(){
 if(!publicThemeButton)return;
 const dark=document.body.classList.contains("dark-theme");
 publicThemeButton.textContent=dark?t("☀ লাইট","☀ Light"):t("☾ ডার্ক","☾ Dark");
 publicThemeButton.setAttribute("aria-pressed",String(dark));
}
function createPublicLanguageButton(){
 const button=document.createElement("button");
 button.type="button";button.id="publicLanguageToggle";button.className="secondary language-toggle";
 button.textContent=language==="bn"?"বাংলা ✓":"EN ✓";
 button.setAttribute("aria-pressed",String(language==="bn"));
 button.setAttribute("aria-label",t("বর্তমান ভাষা বাংলা; ইংরেজিতে পরিবর্তন করুন","Current language English; switch to Bangla"));
 button.addEventListener("click",()=>{language=language==="bn"?"en":"bn";try{localStorage.setItem("ffv-lang",language)}catch{}location.reload()});
 return button;
}
const svg=n=>'<svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+icon[n]+'</svg>';
const item=(href,label,n)=>'<a href="'+href+'"'+(location.pathname.split("/").pop()===href?' class="active" aria-current="page"':'')+'>'+svg(n)+'<span>'+label+'</span></a>';
function addPublicMobileNav(isAuthenticated){
 if(document.querySelector(".public-mobile-nav"))return;
 const current=location.pathname.split("/").pop()||"index.html";
 const mobileNav=document.createElement("nav");
 mobileNav.className="mobile-bottom-nav public-mobile-nav";
 mobileNav.setAttribute("aria-label",t("দ্রুত নেভিগেশন","Quick navigation"));
 const link=(href,label,name)=>'<a href="'+href+'"'+(current===href?' class="active" aria-current="page"':'')+'>'+svg(name)+'<span>'+label+'</span></a>';
 mobileNav.innerHTML=link(isAuthenticated?"dashboard.html":"index.html",t("হোম","Home"),"home")+
  link("member-info.html",t("সদস্য","Members"),"members")+link("rules.html",t("নিয়মাবলি","Rules"),"rules")+link("data.html",t("তথ্য","Data"),"data")+
  '<button type="button" class="public-more-button" aria-label="'+t("আরও","More")+'">'+svg("menu")+'<span>'+t("আরও","More")+'</span></button>';
 const more=mobileNav.querySelector(".public-more-button");
 more.addEventListener("click",()=>menu.click());
 document.querySelector(".shell")?.append(mobileNav);
}
function buildPublicDrawer(isAuthenticated,role,displayName,email=""){
 const shell=document.querySelector(".shell");if(!shell)return;
 const backdrop=document.createElement("div");backdrop.className="public-drawer-backdrop drawer-backdrop";backdrop.hidden=true;
 const drawer=document.createElement("aside");drawer.className="public-drawer sidebar-panel";drawer.hidden=true;drawer.setAttribute("aria-label",t("প্রধান মেনু","Main menu"));
 const links=isAuthenticated?[
  ...(role==="super_admin"?[["admin.html",t("সুপার অ্যাডমিন","SUPER ADMIN"),"admin"]]:[]),
  ["personal-due.html",t("জমা ও বকেয়া","DEPOSITS & DUE"),"due"],
  ["proof.html",t("জমার প্রমাণ","PROOF"),"proof"],
  ["payment.html",t("পেমেন্ট","PAYMENT"),"payment"],
  ["statement.html",t("আমার বিবরণী","MY STATEMENT"),"statement"]
 ]:[["login.html",t("লগইন","LOGIN"),"profile"]];
 const safe=value=>String(value||"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
 const roleLabel=role==="super_admin"?t("সুপার অ্যাডমিন","Super Admin"):t("সদস্য","Member");
 drawer.innerHTML='<div class="public-drawer-head sidebar-head"><a class="public-drawer-brand sidebar-brand" href="'+(isAuthenticated?"dashboard.html":"index.html")+'">'+BRAND_LOGO_SVG+'<strong>'+safe(String(displayName||"Friends Future Vision Forever").toLocaleUpperCase("en-US"))+'</strong></a><button type="button" class="icon-button public-drawer-close drawer-close" aria-label="'+t("মেনু বন্ধ করুন","Close menu")+'">×</button></div><nav class="public-drawer-nav sidebar-nav">'+links.map(([href,label,name])=>item(href,label,name)).join("")+'</nav><div class="public-drawer-footer sidebar-footer"></div>';
 applySharedSidebar(drawer,{ariaLabel:t("প্রধান মেনু","Main menu")});
 const footer=drawer.querySelector(".public-drawer-footer");
 if(isAuthenticated){
  const account=document.createElement("div");account.className="sidebar-account";
  account.innerHTML='<span class="account-role">'+roleLabel+'</span><span class="account-email">'+safe(email)+'</span>';
  footer.append(account);
 }
 const utilities=document.createElement("div");utilities.className="sidebar-utility-grid";
 if(publicThemeButton)utilities.append(publicThemeButton);
 utilities.append(createPublicLanguageButton());
 if(isAuthenticated&&role==="super_admin"){
  const exportButton=document.createElement("a");exportButton.className="button secondary public-drawer-export";exportButton.href="admin.html#export";exportButton.textContent=t("ডাটা এক্সপোর্ট","Export Data");utilities.append(exportButton);
 }
 const install=document.createElement("button");install.type="button";install.className="secondary public-drawer-install";install.textContent=t("অ্যাপ ইনস্টল","Install App");install.disabled=true;
 const enableInstall=()=>{install.disabled=false};window.addEventListener("ffv-install-available",enableInstall);
 install.addEventListener("click",async()=>{try{const result=await installPwa();if(!result.available)install.textContent=t("ইনস্টল সুবিধা নেই","Install unavailable");else if(result.outcome==="accepted")install.textContent=t("ইনস্টল শুরু হয়েছে","Installing")}catch{install.textContent=t("ইনস্টল করা যায়নি","Install failed")}});
 utilities.append(install);footer.append(utilities);
 if(isAuthenticated){
  const logout=document.createElement("button");logout.type="button";logout.className="secondary public-drawer-logout";logout.textContent=t("লগআউট","Log out");
  logout.addEventListener("click",async()=>{logout.disabled=true;const {error}=await supabase.auth.signOut();if(error){logout.disabled=false;logout.textContent=t("আবার চেষ্টা করুন","Try again")}else location.replace("login.html")});
  footer.append(logout);
 }else{
  const loginButton=document.createElement("a");loginButton.className="button public-drawer-login";loginButton.href="login.html";loginButton.textContent=t("লগইন","Login");footer.append(loginButton);
 }
 shell.append(backdrop,drawer);
 const close=()=>{drawer.hidden=true;backdrop.hidden=true;menu?.setAttribute("aria-expanded","false")};
 const toggle=()=>{const open=drawer.hidden;close();drawer.hidden=!open;backdrop.hidden=!open;menu?.setAttribute("aria-expanded",String(!open))};
 menu?.addEventListener("click",toggle);backdrop.addEventListener("click",close);drawer.querySelector(".public-drawer-close").addEventListener("click",close);drawer.querySelectorAll("a").forEach(a=>a.addEventListener("click",close));nav.hidden=true;
}
async function loadPublicTicker(){
 if(!supabaseReady||!["data","rules"].includes(document.body.dataset.page||""))return;
 try{
  let message="";
  const noticeResult=await supabase.from("notices").select("title,body").eq("published",true).order("published_at",{ascending:false}).limit(1).maybeSingle();
  if(!noticeResult.error&&noticeResult.data)message=String(noticeResult.data.body||noticeResult.data.title||"").trim();
  if(!message){
   const settingsResult=await supabase.from("site_settings").select("setting_key,setting_value").in("setting_key",["ticker_message","ticker_enabled"]);
   if(!settingsResult.error){
    const settings=Object.fromEntries((settingsResult.data||[]).map(row=>[row.setting_key,row.setting_value]));
    const enabled=String(settings.ticker_enabled??"true").toLowerCase()!=="false";
    const raw=settings.ticker_message;
    const settingText=typeof raw==="string"?raw:raw&&typeof raw==="object"?String(raw.text||raw.message||""):"";
    if(enabled)message=settingText.trim();
   }
  }
  let ticker=document.querySelector(".public-global-ticker");
  if(!ticker){
   ticker=document.createElement("div");ticker.id="globalNoticeTicker";ticker.className="site-ticker public-global-ticker";ticker.setAttribute("role","region");ticker.setAttribute("aria-label","Latest notice");
   const label=document.createElement("strong");label.className="site-ticker-label";label.textContent="নোটিশ";
   const windowNode=document.createElement("div");windowNode.className="site-ticker-window";
   const textNode=document.createElement("span");textNode.id="globalNoticeTickerText";textNode.className="notice-marquee-text";windowNode.append(textNode);ticker.append(label,windowNode);
   document.querySelector(".shell > .topbar")?.insertAdjacentElement("afterend",ticker);
  }
  const textNode=ticker.querySelector(".site-ticker-window span");
  if(!message){ticker.hidden=true;return}
  if(textNode)textNode.textContent=message;
  ticker.hidden=false;
 }catch(error){console.warn("Public notice unavailable",error)}
}
function showPublicNavigation(){
 setupPublicTheme();
 home.href="index.html";
 nav.innerHTML=item("rules.html",t("নিয়মাবলি","RULES"),"rules")+item("data.html",t("তথ্য","DATA"),"data");
 addPublicMobileNav(false);
 menu.setAttribute("aria-expanded","false");menu.setAttribute("aria-controls","siteNav");
 buildPublicDrawer(false,"public","Friends Future Vision Forever");
 login.hidden=false;login.textContent=t("লগইন","Login");bell.hidden=true;
 if(menu?.lastChild?.nodeType===3)menu.lastChild.nodeValue=language==="bn"?" মেনু":" MENU";
 document.body.classList.remove("auth-pending");
 if(["data","rules"].includes(document.body.dataset.page||""))loadPublicTicker();
}
async function init(){
 document.body.classList.add("auth-pending");
 const brandSlot=document.getElementById("publicBrandLogo");if(brandSlot)brandSlot.innerHTML=BRAND_LOGO_SVG;
 if(!supabaseReady){showPublicNavigation();return}
 const {data:s,error}=await supabase.auth.getSession();
 const session=s?.session;
 if(error||!session?.user?.id){showPublicNavigation();return}
 const {data:profile,error:pe}=await supabase.from("profiles").select("role,full_name").eq("id",session.user.id).maybeSingle();
 if(pe||!profile||!["super_admin","member"].includes(profile.role)){await supabase.auth.signOut();location.replace("login.html");return}
 let displayName=profile.full_name||"";
 if(profile.role==="member"){
  const {data:member,error:memberError}=await supabase.from("members").select("full_name").eq("auth_user_id",session.user.id).maybeSingle();
  if(!memberError&&member?.full_name)displayName=member.full_name;
 }
 displayName=displayName||session.user.email?.split("@")[0]||"";
 const brand=document.querySelector(".topbar .brand");
 if(brand&&displayName){
  const safeName=displayName.replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
  const initials=displayName.trim().split(/\s+/).filter(Boolean).slice(0,2).map(part=>part[0]).join("").toLocaleUpperCase("en-US");
  brand.innerHTML=BRAND_LOGO_SVG+'<div class="topbar-identity"><strong>'+safeName.toLocaleUpperCase("en-US")+'</strong><small>Friends Future Vision Forever</small></div>';
 }
 home.href="dashboard.html";
 setupPublicTheme();
 const role=profile.role;
 const links=[item("rules.html",t("নিয়মাবলি","RULES"),"rules"),item("member-info.html",t("সদস্য তথ্য","MEMBER INFO"),"members"),item("data.html",t("তথ্য","DATA"),"data"),item("personal-due.html",t("জমা ও বকেয়া","DEPOSITS & DUE"),"due"),item("proof.html",t("জমার প্রমাণ","PROOF"),"proof"),item("payment.html",t("পেমেন্ট","PAYMENT"),"payment"),...(role==="super_admin"?[item("admin.html",t("সুপার অ্যাডমিন","SUPER ADMIN"),"admin")]:[]),...(role==="member"?[item("statement.html",t("আমার বিবরণী","MY STATEMENT"),"data"),item("member.html",t("আমার প্রোফাইল","MY PROFILE"),"members")]:[])];
 nav.innerHTML=links.join("");
 addPublicMobileNav(true);
 menu.setAttribute("aria-expanded","false");menu.setAttribute("aria-controls","siteNav");
 buildPublicDrawer(true,role,displayName,session.user.email||"");
 login.hidden=true;bell.hidden=false;
 if(menu?.lastChild?.nodeType===3)menu.lastChild.nodeValue=language==="bn"?" মেনু":" MENU";

 const {count}=await supabase.from("notifications").select("id",{count:"exact",head:true}).eq("user_id",session.user.id).is("read_at",null);
 const badge=document.getElementById("siteUnread");if(count>0){badge.textContent=count>99?"99+":String(count);badge.hidden=false}
 bell.addEventListener("click",()=>location.href="dashboard.html");
 document.body.classList.remove("auth-pending");
 loadPublicTicker();
}
init().catch(()=>location.replace("login.html"));
