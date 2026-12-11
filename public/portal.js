import "./password-visibility.js";
import { supabase } from "./supabase-client.js";
import { requireRole } from "./auth-guard.js";
import { enablePush } from "./push.js";
import { installPwa } from "./pwa.js";
import { BRAND_LOGO_SVG } from "./brand-logo.js";
import { optimizeImageFile } from "./image-optimizer.js";

const root=document.getElementById("app");
const page=document.body.dataset.page||"dashboard";
const money=n=>"৳"+Number(n||0).toLocaleString("en-BD",{minimumFractionDigits:2,maximumFractionDigits:2});
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const dateText=v=>v?new Date(v+"T00:00:00").toLocaleDateString(lang==="bn"?"bn-BD":"en-GB"):"—";
const monthText=v=>v?new Date(v+"-01T00:00:00").toLocaleDateString(lang==="bn"?"bn-BD":"en-GB",{month:"long",year:"numeric"}):"—";
function contributionLedgerTotal(rows, activeMemberIds){
 const reversedIds=new Set(rows.map(row=>row.reversal_of_id).filter(Boolean));
 return rows.reduce((sum,row)=>{
  if(!activeMemberIds.has(row.member_id)||row.transaction_type!=="contribution"||row.direction!=="in"||reversedIds.has(row.id))return sum;
  const parts=String(row.reference_no||"").split("|");
  const month=parts[0]==="FFV_MATRIX"&&/^\d{4}-\d{2}$/.test(parts[1]||"")?parts[1]:String(row.transaction_date||"").slice(0,7);
  return month>="2027-01"&&month<"2032-01"?sum+Number(row.amount||0):sum;
 },0);
}
const localDate=d=>d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
const today=()=>localDate(new Date());
let access=null,lang="bn";try{lang=localStorage.getItem("ffv-lang")==="en"?"en":"bn"}catch{}
document.documentElement.lang=lang;
const t=(bn,en)=>lang==="bn"?bn:en;
const normalizeDigits=value=>String(value??"").replace(/[০-৯٠-٩]/g,digit=>{const code=digit.codePointAt(0);return String(code>=0x0660&&code<=0x0669?code-0x0660:code-0x09e6)});
function localizeToastMessage(message){
 const value=String(message??"");
 const trimmed=value.trim();
 if(!trimmed)return value;
 const pairs=uiPhraseTranslations[lang]||[];
 const phrase=pairs.find(([from])=>from.toLocaleLowerCase()===trimmed.toLocaleLowerCase());
 if(phrase){const offset=value.indexOf(trimmed);return value.slice(0,offset)+phrase[1]+value.slice(offset+trimmed.length)}
 const words=uiTranslations[lang]||[];
 for(const entry of words){
  if(!Array.isArray(entry)||entry.length<2)continue;
  const [pattern,to]=entry;
  if(pattern instanceof RegExp){
   pattern.lastIndex=0;
   const match=pattern.exec(trimmed);
   if(match&&match.index===0&&match[0].length===trimmed.length){
    const offset=value.indexOf(trimmed);return value.slice(0,offset)+to+value.slice(offset+trimmed.length);
   }
  }else if(typeof pattern==="string"&&pattern.toLocaleLowerCase()===trimmed.toLocaleLowerCase()){
   const offset=value.indexOf(trimmed);return value.slice(0,offset)+to+value.slice(offset+trimmed.length);
  }
 }
 return value;
}
let toastTimer=null;
function toast(message,isError=false){
 let n=document.getElementById("globalToast");
 if(!n){n=document.createElement("div");n.id="globalToast";n.className="toast";n.setAttribute("role","alert");n.setAttribute("aria-live","assertive");document.body.append(n)}
 n.className="toast"+(isError?" toast-error":"");
 n.textContent=localizeToastMessage(message);
 n.hidden=false;
 clearTimeout(toastTimer);
 toastTimer=setTimeout(()=>{n.hidden=true},4800);
}
document.addEventListener("click",async event=>{
 const numberButton=event.target.closest("[data-copy-payment-number]");
 const amountButton=event.target.closest("[data-copy-payment-amount]");
 if(!numberButton&&!amountButton)return;
 const value=numberButton?.dataset.copyPaymentNumber||document.querySelector('#paymentSubmitForm [name="amount"]')?.value||"";
 if(!value){toast("কপি করার মতো Amount পাওয়া যায়নি।",true);return}
 try{await navigator.clipboard.writeText(value);toast(numberButton?"Payment number কপি হয়েছে।":"Payment amount কপি হয়েছে।")}
 catch{toast("Copy করা যায়নি। হাতে কপি করুন।",true)}
});
document.addEventListener("click",event=>{
 const button=event.target.closest("[data-print-payment-receipt]");
 if(!button)return;
 const popup=window.open("","_blank","width=560,height=720");
 if(!popup){toast("Receipt print window খোলা যায়নি। Browser popup allow করুন।",true);return}
 const fields=[["Receipt No.",button.dataset.receipt||"—"],["Member",button.dataset.member||"—"],["Amount",button.dataset.amount||"—"],["Method",button.dataset.method||"—"],["Payment date",button.dataset.date||"—"],["Transaction ID",button.dataset.reference||"—"],["Sender",button.dataset.sender||"—"],["Status",button.dataset.status||"—"]];
 popup.document.write('<!doctype html><html><head><meta charset="utf-8"><title>Payment Receipt</title><style>body{font:15px Arial,sans-serif;color:#111;padding:28px;max-width:520px;margin:auto}h1{font-size:22px}table{width:100%;border-collapse:collapse}td{padding:10px 6px;border-bottom:1px solid #ddd}td:first-child{color:#555;width:38%}.foot{margin-top:24px;color:#555;font-size:12px}@media print{button{display:none}}</style></head><body><h1>Friends Future Vision Forever</h1><h2>Payment Receipt</h2><table>'+fields.map(([k,v])=>'<tr><td>'+esc(k)+'</td><td><strong>'+esc(v)+'</strong></td></tr>').join("")+'</table><p class="foot">Payment claim receipt. Approval is subject to Super Admin verification.</p><button onclick="window.print()">Print / Save PDF</button></body></html>');
 popup.document.close();
});

async function refreshUnreadCount(){
 const badges=[...document.querySelectorAll("#unreadCount,#mobileUnreadCount")];
 const userId=access?.session?.user?.id;
 if(!badges.length||!userId||!supabase)return;
 try{
  const {count,error}=await supabase.from("notifications")
   .select("id",{count:"exact",head:true})
   .eq("user_id",userId)
   .is("read_at",null);
  if(error)throw error;
  const total=Number(count||0);
  badges.forEach(badge=>{badge.textContent=total>99?"99+":String(total);badge.hidden=total<1});
 }catch(error){
  console.warn("Unread notification count unavailable",error);
  badges.forEach(badge=>badge.hidden=true);
 }
}
const uiTranslations={
 bn:[
  [/Payment History/gi,"পেমেন্টের ইতিহাস"],[/Payment Proof/gi,"পেমেন্টের প্রমাণ"],[/Transaction ID/gi,"লেনদেন নম্বর"],[/Member Info/gi,"সদস্য তথ্য"],[/Personal Due/gi,"ব্যক্তিগত বকেয়া"],[/Super Admin/gi,"সুপার অ্যাডমিন"],[/MY STATEMENT/gi,"আমার বিবরণী"],[/MY PROFILE/gi,"আমার প্রোফাইল"],[/Upload Status/gi,"আপলোডের অবস্থা"],[/Current Password/gi,"বর্তমান পাসওয়ার্ড"],[/New Password/gi,"নতুন পাসওয়ার্ড"],[/Confirm Password/gi,"পাসওয়ার্ড নিশ্চিত করুন"],[/Payment/gi,"পেমেন্ট"],[/Amount/gi,"পরিমাণ"],[/Receipt/gi,"রসিদ"],[/Profile/gi,"প্রোফাইল"],[/Upload/gi,"আপলোড"],[/Document/gi,"নথি"],[/Photo/gi,"ছবি"],[/Nominee/gi,"নমিনি"],[/Identity/gi,"পরিচয়"],[/Status/gi,"অবস্থা"],[/Pending/gi,"অপেক্ষমাণ"],[/Approved/gi,"অনুমোদিত"],[/Rejected/gi,"প্রত্যাখ্যাত"],[/Save/gi,"সংরক্ষণ"],[/Edit/gi,"সম্পাদনা"],[/Delete/gi,"মুছুন"],[/Cancel/gi,"বাতিল"],[/Search/gi,"খুঁজুন"],[/Filter/gi,"ফিল্টার"],[/Month/gi,"মাস"],[/Year/gi,"বছর"],[/Rate/gi,"হার"],[/Total/gi,"মোট"],[/Balance/gi,"ব্যালেন্স"],[/Cash/gi,"নগদ"],[/Bank/gi,"ব্যাংক"],[/Investment/gi,"বিনিয়োগ"],[/Expense/gi,"ব্যয়"],[/Notification/gi,"নোটিফিকেশন"],[/Settings/gi,"সেটিংস"],[/Transaction/gi,"লেনদেন"],[/Ledger/gi,"খতিয়ান"],[/Report/gi,"প্রতিবেদন"],[/Export/gi,"এক্সপোর্ট"],[/Import/gi,"ইমপোর্ট"],[/Print/gi,"প্রিন্ট"],[/Details/gi,"বিস্তারিত"],[/Change/gi,"পরিবর্তন"],[/Submit/gi,"জমা দিন"],[/Request/gi,"অনুরোধ"],[/Review/gi,"পর্যালোচনা"],[/Current/gi,"বর্তমান"],[/New/gi,"নতুন"],[/Confirm/gi,"নিশ্চিত করুন"],[/Choose/gi,"নির্বাচন করুন"],[/File/gi,"ফাইল"],[/Image/gi,"ছবি"],[/Name/gi,"নাম"],[/Email/gi,"ইমেইল"],[/Password/gi,"পাসওয়ার্ড"],[/Login/gi,"লগইন"],[/Dashboard/gi,"ড্যাশবোর্ড"],[/History/gi,"ইতিহাস"],[/Download/gi,"ডাউনলোড"],[/Back/gi,"ফিরে যান"],[/Close/gi,"বন্ধ করুন"],[/Open/gi,"খুলুন"],[/Select/gi,"নির্বাচন করুন"],
  ["মাসিক জমার হার সম্পাদনা","মাসিক জমার হার সম্পাদনা"],["প্রত্যেক সদস্যের মাসিক হার আলাদাভাবে দিন। একবার Save করলে সব পরিবর্তন একসঙ্গে সংরক্ষিত হবে।","প্রত্যেক সদস্যের মাসিক জমার হার আলাদাভাবে দিন। একবারে সব পরিবর্তন সংরক্ষণ করুন।"],["কার্যকর হওয়ার তারিখ (মাসের ১ তারিখ)","কার্যকর হওয়ার তারিখ (মাসের ১ তারিখ)"],["সবার জন্য ডিফল্ট মাসিক জমা ৳২,০০০। Super Admin প্রয়োজন হলে সদস্যভেদে হার পরিবর্তন করতে পারবেন; Due স্বয়ংক্রিয়ভাবে আপডেট হবে।","সবার জন্য ডিফল্ট মাসিক জমা ৳২,০০০। সুপার অ্যাডমিন প্রয়োজন অনুযায়ী সদস্যভেদে হার পরিবর্তন করতে পারবেন; বকেয়া স্বয়ংক্রিয়ভাবে হালনাগাদ হবে।"],["আগাম জমা Total Deposit-এ সঙ্গে সঙ্গে যোগ হবে; তবে Due কমবে সেই Accounting Month এ পৌঁছালে।","আগাম জমা মোট জমার সঙ্গে সঙ্গে যোগ হবে; তবে সংশ্লিষ্ট হিসাবের মাস এলে বকেয়া কমবে।"],["Login Account তৈরি/সেট","লগইন অ্যাকাউন্ট তৈরি/সেট"],["Login Gmail / Email","লগইন ইমেইল"],["Login ID তৈরি / Temporary Password সেট","লগইন আইডি তৈরি / অস্থায়ী পাসওয়ার্ড সেট"],["New Financial Transaction","নতুন আর্থিক লেনদেন"],["Remove Member","সদস্য অপসারণ"],["Payment account settings","পেমেন্ট অ্যাকাউন্ট সেটিংস"],["Pending payment submissions","অপেক্ষমাণ পেমেন্ট জমার অনুরোধ"],["Payment submission","পেমেন্ট জমার অনুরোধ"],["Your payment history","আপনার পেমেন্টের ইতিহাস"],["Submit for verification","যাচাইয়ের জন্য জমা দিন"],["Receipt / Print","রসিদ / প্রিন্ট"],["Upload new proof","নতুন প্রমাণপত্র আপলোড"],["Proof month","প্রমাণপত্রের মাস"],["Document Scanner","নথি স্ক্যানার"],["Scan & Enhance Images","ছবি স্ক্যান ও উন্নত করুন"],["Apply Crop","ছাঁটাই প্রয়োগ করুন"],["Manual crop","ম্যানুয়াল ছাঁটাই"],["Preview ready","প্রিভিউ প্রস্তুত"],["Original files","মূল ফাইল"],["Amount (৳)","জমার পরিমাণ (৳)"],["Payment method","পেমেন্টের মাধ্যম"],["Payment date","পেমেন্টের তারিখ"],["Sender-এর শেষ ৪ ডিজিট অথবা সম্পূর্ণ ফোন নম্বর","প্রেরকের শেষ ৪ সংখ্যা অথবা সম্পূর্ণ ফোন নম্বর"]

 ],
 en:[
  [/পেমেন্টের ইতিহাস/g,"Payment History"],[/পেমেন্টের প্রমাণ/g,"Payment Proof"],[/লেনদেন নম্বর/g,"Transaction ID"],[/সদস্য তথ্য/g,"Member Info"],[/ব্যক্তিগত বকেয়া/g,"Personal Due"],[/সুপার অ্যাডমিন/g,"Super Admin"],[/আমার বিবরণী/g,"MY STATEMENT"],[/আমার প্রোফাইল/g,"MY PROFILE"],[/আপলোডের অবস্থা/g,"Upload Status"],[/বর্তমান পাসওয়ার্ড/g,"Current Password"],[/নতুন পাসওয়ার্ড/g,"New Password"],[/পাসওয়ার্ড নিশ্চিত করুন/g,"Confirm Password"],[/পেমেন্ট/g,"Payment"],[/পরিমাণ/g,"Amount"],[/রসিদ/g,"Receipt"],[/প্রোফাইল/g,"Profile"],[/আপলোড/g,"Upload"],[/নথি/g,"Document"],[/ছবি/g,"Photo"],[/নমিনি/g,"Nominee"],[/পরিচয়/g,"Identity"],[/অবস্থা/g,"Status"],[/অপেক্ষমাণ/g,"Pending"],[/অনুমোদিত/g,"Approved"],[/প্রত্যাখ্যাত/g,"Rejected"],[/বাতিল/g,"Cancel"],[/সংরক্ষণ/g,"Save"],[/সম্পাদনা/g,"Edit"],[/মুছুন/g,"Delete"],[/খুঁজুন/g,"Search"],[/ফিল্টার/g,"Filter"],[/মাস/g,"Month"],[/বছর/g,"Year"],[/হার/g,"Rate"],[/মোট/g,"Total"],[/ব্যালেন্স/g,"Balance"],[/নগদ/g,"Cash"],[/ব্যাংক/g,"Bank"],[/বিনিয়োগ/g,"Investment"],[/ব্যয়/g,"Expense"],[/নোটিফিকেশন/g,"Notification"],[/সেটিংস/g,"Settings"],[/লেনদেন/g,"Transaction"],[/খতিয়ান/g,"Ledger"],[/প্রতিবেদন/g,"Report"],[/এক্সপোর্ট/g,"Export"],[/ইমপোর্ট/g,"Import"],[/প্রিন্ট/g,"Print"],[/বিস্তারিত/g,"Details"],[/পরিবর্তন/g,"Change"],[/জমা দিন/g,"Submit"],[/অনুরোধ/g,"Request"],[/পর্যালোচনা/g,"Review"],[/বর্তমান/g,"Current"],[/নতুন/g,"New"],[/নিশ্চিত করুন/g,"Confirm"],[/নির্বাচন করুন/g,"Select"],[/ফাইল/g,"File"],[/নাম/g,"Name"],[/ইমেইল/g,"Email"],[/পাসওয়ার্ড/g,"Password"],[/লগইন/g,"Login"],[/ড্যাশবোর্ড/g,"Dashboard"],[/ইতিহাস/g,"History"],[/ডাউনলোড/g,"Download"],[/ফিরে যান/g,"Back"],[/বন্ধ করুন/g,"Close"],[/খুলুন/g,"Open"]
 ]
};
const uiPhraseTranslations={
 bn:[
  ["Admin Change Audit","অ্যাডমিন পরিবর্তন নিরীক্ষা"],
  ["Monthly contribution rate","মাসিক জমার হার"],
  ["Edit monthly contribution rates","মাসিক জমার হার সম্পাদনা"],
  ["Member deposits and dues","সদস্যদের জমা ও বকেয়া"],
  ["Current rate (selected date)","নির্বাচিত তারিখের বর্তমান হার"],
  ["New monthly rate","নতুন মাসিক হার"],
  ["Member Name","সদস্যের নাম"],["Member ID","সদস্য আইডি"],["Total Deposit","মোট জমা"],["Total Due","মোট বকেয়া"],
  ["Save Changes","পরিবর্তন সংরক্ষণ"],["Super Admin only","শুধু সুপার অ্যাডমিন"],["Rate not set","হার নির্ধারণ করা হয়নি"],
  ["View change history · latest 50","সর্বশেষ ৫০টি পরিবর্তনের ইতিহাস দেখুন"],["Hide audit","নিরীক্ষা বন্ধ করুন"],
  ["Payment History","পেমেন্টের ইতিহাস"],["Payment Proof","পেমেন্টের প্রমাণ"],["Personal Due","জমা ও বকেয়া"],["Member Info","সদস্য তথ্য"],
  ["Pending profile changes","অপেক্ষমাণ প্রোফাইল পরিবর্তন"],["Pending private ID documents","অপেক্ষমাণ ব্যক্তিগত পরিচয়পত্র"],
  ["Pending website signups","অপেক্ষমাণ ওয়েবসাইট নিবন্ধন"],["Pending Google Form registrations","অপেক্ষমাণ গুগল ফর্ম নিবন্ধন"],
  ["Login Account setup","লগইন অ্যাকাউন্ট সেটআপ"],["Login email","লগইন ইমেইল"],["Create login ID / set temporary password","লগইন আইডি তৈরি / অস্থায়ী পাসওয়ার্ড নির্ধারণ"],
  ["New financial transaction","নতুন আর্থিক লেনদেন"],["Financial Ledger","আর্থিক খতিয়ান"],["Remove Member","সদস্য অপসারণ"],
  ["Payment account settings","পেমেন্ট অ্যাকাউন্ট সেটিংস"],["Pending payment submissions","অপেক্ষমাণ পেমেন্ট জমার অনুরোধ"],
  ["Payment submission","পেমেন্ট জমার অনুরোধ"],["Your payment history","আপনার পেমেন্টের ইতিহাস"],["Submit for verification","যাচাইয়ের জন্য জমা দিন"],
  ["Receipt / Print","রসিদ / প্রিন্ট"],["Upload new proof","নতুন প্রমাণপত্র আপলোড"],["Proof month","প্রমাণপত্রের মাস"],
  ["Document Scanner","নথি স্ক্যানার"],["Scan & Enhance Images","ছবি স্ক্যান ও উন্নত করুন"],["Apply Crop","ছাঁটাই প্রয়োগ করুন"],
  ["Amount (৳)","জমার পরিমাণ (৳)"],["Payment method","পেমেন্টের মাধ্যম"],["Payment date","পেমেন্টের তারিখ"],
  ["Transaction ID","লেনদেন নম্বর"],["Name","নাম"],
  ["প্রত্যেক সদস্যের মাসিক হার আলাদাভাবে দিন। একবার Save করলে সব পরিবর্তন একসঙ্গে সংরক্ষিত হবে।","প্রত্যেক সদস্যের মাসিক জমার হার আলাদাভাবে দিন। একবারে সব পরিবর্তন সংরক্ষণ করুন।"],
  ["কার্যকর হওয়ার তারিখ (মাসের ১ তারিখ)","কার্যকর হওয়ার তারিখ (মাসের ১ তারিখ)"],
  ["সবার জন্য ডিফল্ট মাসিক জমা ৳২,০০০। Super Admin প্রয়োজন হলে সদস্যভেদে হার পরিবর্তন করতে পারবেন; Due স্বয়ংক্রিয়ভাবে আপডেট হবে।","সবার জন্য ডিফল্ট মাসিক জমা ৳২,০০০। সুপার অ্যাডমিন প্রয়োজন অনুযায়ী সদস্যভেদে হার পরিবর্তন করতে পারবেন; বকেয়া স্বয়ংক্রিয়ভাবে হালনাগাদ হবে।"],
  ["আগাম জমা Total Deposit-এ সঙ্গে সঙ্গে যোগ হবে; তবে Due কমবে সেই Accounting Month এ পৌঁছালে।","আগাম জমা মোট জমার সঙ্গে সঙ্গে যোগ হবে; তবে সংশ্লিষ্ট হিসাবের মাস এলে বকেয়া কমবে।"],
  ["Login Account তৈরি/সেট","লগইন অ্যাকাউন্ট তৈরি/সেট"],["Login Gmail / Email","লগইন ইমেইল"],
  ["Login ID তৈরি / Temporary Password সেট","লগইন আইডি তৈরি / অস্থায়ী পাসওয়ার্ড নির্ধারণ"],
  ["Sender-এর শেষ ৪ ডিজিট অথবা সম্পূর্ণ ফোন নম্বর","প্রেরকের শেষ ৪ সংখ্যা অথবা সম্পূর্ণ ফোন নম্বর"],
  ["এই মাসের Proof তথ্য সম্পাদনা","এই মাসের প্রমাণপত্রের তথ্য সম্পাদনা"],
  ["Title, note, month এবং প্রকাশের অবস্থা একবারে Save হবে।","শিরোনাম, নোট, মাস এবং প্রকাশের অবস্থা একবারে সংরক্ষণ হবে।"],
  ["ফাইল এখানে Drop করুন অথবা Browse Files","ফাইল এখানে টেনে আনুন অথবা ফাইল নির্বাচন করুন"],
  ["Original ছবি সর্বোচ্চ 12MB; scan/compress হওয়ার পর 5MB-এর মধ্যে upload হবে। PDF সর্বোচ্চ 10MB। JPG, PNG, WEBP অথবা PDF।","মূল ছবি সর্বোচ্চ ১২ MB; স্ক্যান ও সংকোচনের পর ৫ MB-এর মধ্যে আপলোড হবে। PDF সর্বোচ্চ ১০ MB। JPG, PNG, WEBP অথবা PDF।"],
  ["Upload করলে ছবি স্বয়ংক্রিয়ভাবে scan ও optimize হবে; PDF অপরিবর্তিত থাকবে। Preview ও Manual Crop / Rotate চাইলে আগে Scan & Enhance Images চাপুন।","আপলোডের সময় ছবি স্বয়ংক্রিয়ভাবে স্ক্যান ও সংকুচিত হবে; PDF অপরিবর্তিত থাকবে। প্রিভিউ বা হাতে ছবি ছাঁটাই ও ঘোরাতে চাইলে আগে ছবি স্ক্যান ও উন্নত করুন।"],
  ["নির্বাচিত ফাইলগুলো PDF; PDF অপরিবর্তিত upload হবে।","নির্বাচিত ফাইলগুলো PDF; PDF অপরিবর্তিত আপলোড হবে।"],
  ["Scanner engine load হচ্ছে…","স্ক্যানার চালু হচ্ছে…"],
  ["Preview ready","প্রিভিউ প্রস্তুত"],
  ["ছবি স্বয়ংক্রিয়ভাবে scan ও optimize হচ্ছে…","ছবি স্বয়ংক্রিয়ভাবে স্ক্যান ও সংকুচিত হচ্ছে…"],
  ["Scanner পাওয়া যায়নি; ছবি compress করে upload হবে।","স্ক্যানার পাওয়া যায়নি; ছবি সংকুচিত করে আপলোড হবে।"],
  ["এই মাসে এখনো কোনো রসিদ আপলোড করা হয়নি।","এই মাসে এখনো কোনো রসিদ আপলোড করা হয়নি।"],
  ["QR Scan করুন অথবা নম্বর কপি করে bKash / Nagad-এ Send Money করুন। তারপর Transaction ID জমা দিন; Super Admin যাচাই করে অনুমোদন করবেন।","QR কোড স্ক্যান করুন অথবা নম্বর কপি করে bKash / Nagad-এ টাকা পাঠান। এরপর লেনদেন নম্বর জমা দিন; সুপার অ্যাডমিন যাচাই করে অনুমোদন করবেন।"],
  ["Super Admin এখনো bKash/Nagad নম্বর সেট করেননি।","সুপার অ্যাডমিন এখনো bKash/Nagad নম্বর নির্ধারণ করেননি।"],
  ["bKash ও Nagad—দুটির পরিবর্তন একবারে Save হবে। শুধু Super Admin সম্পাদনা করতে পারবেন।","bKash ও Nagad—দুটির পরিবর্তন একবারে সংরক্ষণ হবে। শুধু সুপার অ্যাডমিন সম্পাদনা করতে পারবেন।"],
  ["Payment method","পেমেন্টের মাধ্যম"],["Account name","অ্যাকাউন্টের নাম"],["Account number","অ্যাকাউন্ট নম্বর"],
  ["Active রাখতে Account name ও number দিতে হবে।","সক্রিয় রাখতে অ্যাকাউন্টের নাম ও নম্বর দিতে হবে।"],
  ["QR image 2MB-এর মধ্যে JPG/PNG/WEBP হতে হবে।","QR ছবির আকার ২ MB-এর মধ্যে হতে হবে এবং JPG/PNG/WEBP ফরম্যাট হতে হবে।"],
  ["দুটি Payment method-এর পরিবর্তন Save হয়েছে।","দুটি পেমেন্ট মাধ্যমের পরিবর্তন সংরক্ষিত হয়েছে।"],
  ["Payment settings সংরক্ষণ সম্পন্ন।","পেমেন্ট সেটিংস সংরক্ষণ সম্পন্ন।"],
  ["কোনো Pending payment নেই।","কোনো অপেক্ষমাণ পেমেন্ট নেই।"],
  ["এই অ্যাকাউন্টে Payment submission করার অনুমতি নেই।","এই অ্যাকাউন্ট থেকে পেমেন্ট জমা দেওয়ার অনুমতি নেই।"],
  ["এই লগইন অ্যাকাউন্টের সঙ্গে Member record link করা নেই।","এই লগইন অ্যাকাউন্টের সঙ্গে কোনো সদস্যের রেকর্ড যুক্ত নেই।"],
  ["বর্তমান বকেয়া ","বর্তমান বকেয়া "],
  ["Amount আগে থেকেই পূরণ করা হয়েছে; প্রয়োজনে পরিবর্তন করতে পারবেন।","টাকার পরিমাণ আগে থেকেই পূরণ করা হয়েছে; প্রয়োজনে পরিবর্তন করতে পারবেন।"],
  ["বর্তমানে কোনো বকেয়া নেই। অগ্রিম জমা দিতে চাইলে Amount লিখুন।","বর্তমানে কোনো বকেয়া নেই। অগ্রিম জমা দিতে চাইলে টাকার পরিমাণ লিখুন।"],
  ["বর্তমান Due হিসাব পাওয়া যায়নি। Amount নিজে লিখুন।","বর্তমান বকেয়ার হিসাব পাওয়া যায়নি। টাকার পরিমাণ নিজে লিখুন।"],
  ["Nominee-এর পরিচয়পত্র","মনোনীত ব্যক্তির পরিচয়পত্র"],["Nominee NID","মনোনীত ব্যক্তির NID"],["Nominee Picture","মনোনীত ব্যক্তির ছবি"],
  ["Private document দেখুন","ব্যক্তিগত নথি দেখুন"],["কোনো Pending private upload নেই।","কোনো অপেক্ষমাণ ব্যক্তিগত ফাইল নেই।"],
  ["এই পেজে শুধু Super Admin প্রবেশ করতে পারবেন।","এই পেজে শুধু সুপার অ্যাডমিন প্রবেশ করতে পারবেন।"],
  ["Super Admin Control Panel","সুপার অ্যাডমিন নিয়ন্ত্রণ প্যানেল"],
  ["সব কমিটি ডেটা, আর্থিক লেনদেন, সদস্য, প্রমাণপত্র ও নোটিশ এখান থেকে নিয়ন্ত্রণ করো।","কমিটির তথ্য, আর্থিক লেনদেন, সদস্য, প্রমাণপত্র ও নোটিশ এখান থেকে নিয়ন্ত্রণ করুন।"],
  ["নির্বাচিত Active member-এর Login Account তৈরি/Temporary Password সেট করবেন?","নির্বাচিত সক্রিয় সদস্যের লগইন অ্যাকাউন্ট তৈরি বা অস্থায়ী পাসওয়ার্ড নির্ধারণ করবেন?"]
,
  ["Payment","পেমেন্ট"],["Active","সক্রিয়"],["Payment QR","পেমেন্টের QR কোড"],
  ["এই মাধ্যমে Send Money","এই মাধ্যমে টাকা পাঠান"],
  ["নম্বর কপি করে bKash/Nagad-এর অফিসিয়াল অ্যাপে Send Money সম্পন্ন করুন। OTP/PIN শুধু অফিসিয়াল অ্যাপেই দিন।","নম্বর কপি করে bKash/Nagad-এর অফিসিয়াল অ্যাপে টাকা পাঠান। OTP/PIN শুধু অফিসিয়াল অ্যাপেই দিন।"],
  ["bKash ও Nagad—দুটির পরিবর্তন একবারে Save হবে। শুধু Super Admin সম্পাদনা করতে পারবেন।","bKash ও Nagad—দুটির পরিবর্তন একবারে সংরক্ষণ হবে। শুধু সুপার অ্যাডমিন সম্পাদনা করতে পারবেন।"],
  ["QR image (optional)","QR ছবি (ঐচ্ছিক)"],["Remove current QR","বর্তমান QR সরান"],["Published","প্রকাশিত"],
  ["Upload selected files","নির্বাচিত ফাইল আপলোড করুন"],["Black & White · Recommended","সাদা-কালো · প্রস্তাবিত"],["Keep original colour","মূল রং অপরিবর্তিত রাখুন"],
  ["Rotation: 0° (default)","ঘোরানো: ০° (ডিফল্ট)"],["Rotate 90° clockwise","ঘড়ির কাঁটার দিকে ৯০° ঘোরান"],["Rotate 180°","১৮০° ঘোরান"],["Rotate 90° counter-clockwise","ঘড়ির কাঁটার বিপরীতে ৯০° ঘোরান"],
  ["Manual Crop / Rotate","নিজে ছবি ছাঁটাই / ঘোরান"],["Receipt No.","রসিদ নম্বর"],["Sender:","প্রেরক:"],["No active members yet.","এখনো কোনো সক্রিয় সদস্য নেই।"],
  ["Opening balance","প্রারম্ভিক ব্যালেন্স"],["Cash","নগদ"],["Bank","ব্যাংক"],["Investment","বিনিয়োগ"],["Expense","ব্যয়"],
  ["MY PROFILE","আমার প্রোফাইল"],["Identity Document","পরিচয়পত্র"],["Birth Registration","জন্মনিবন্ধন"],["Passport","পাসপোর্ট"],["NID","জাতীয় পরিচয়পত্র"],
  ["File(s) selected","টি ফাইল নির্বাচন করা হয়েছে"],["file(s) selected","টি ফাইল নির্বাচন করা হয়েছে"]
,
  ["My Profile","আমার প্রোফাইল"],["Time","সময়"],["Table","টেবিল"],["Action","কার্যক্রম"],["Record","রেকর্ড"],["Changed fields / Details","পরিবর্তিত ক্ষেত্র / বিস্তারিত"],["Actor","পরিবর্তনকারী"],
  ["কোনো Payment submission নেই।","কোনো পেমেন্ট জমার অনুরোধ নেই।"],["Payment verified and added once to ledger.","পেমেন্ট যাচাই করে একবারই আর্থিক খতিয়ানে যোগ করা হয়েছে।"],["Payment rejected.","পেমেন্ট প্রত্যাখ্যান করা হয়েছে।"],
  ["Audit log লোড হচ্ছে…","পরিবর্তনের ইতিহাস লোড হচ্ছে…"],["এখনো কোনো Admin change record নেই।","এখনো কোনো অ্যাডমিন পরিবর্তনের রেকর্ড নেই।"],
  ["Audit log লোড করা যায়নি","পরিবর্তনের ইতিহাস লোড করা যায়নি"],
  ["এই ডিভাইসে Push চালু করুন","এই ডিভাইসে নোটিফিকেশন চালু করুন"],["এই ডিভাইসে Push চালু হয়েছে।","এই ডিভাইসে নোটিফিকেশন চালু হয়েছে।"]

 ],
 en:[
  ["অ্যাডমিন পরিবর্তন নিরীক্ষা","Admin Change Audit"],["মাসিক জমার হার","Monthly contribution rate"],["মাসিক জমার হার সম্পাদনা","Edit monthly contribution rates"],
  ["সদস্যদের জমা ও বকেয়া","Member deposits and dues"],["নির্বাচিত তারিখের বর্তমান হার","Current rate (selected date)"],["নতুন মাসিক হার","New monthly rate"],
  ["সদস্যের নাম","Member Name"],["সদস্য আইডি","Member ID"],["মোট জমা","Total Deposit"],["মোট বকেয়া","Total Due"],
  ["পরিবর্তন সংরক্ষণ","Save Changes"],["শুধু সুপার অ্যাডমিন","Super Admin only"],["হার নির্ধারণ করা হয়নি","Rate not set"],
  ["সর্বশেষ ৫০টি পরিবর্তনের ইতিহাস দেখুন","View change history · latest 50"],["নিরীক্ষা বন্ধ করুন","Hide audit"],
  ["পেমেন্টের ইতিহাস","Payment History"],["পেমেন্টের প্রমাণ","Payment Proof"],["জমা ও বকেয়া","Deposits & Due"],["সদস্য তথ্য","Member Info"],
  ["অপেক্ষমাণ প্রোফাইল পরিবর্তন","Pending profile changes"],["অপেক্ষমাণ ব্যক্তিগত পরিচয়পত্র","Pending private ID documents"],
  ["অপেক্ষমাণ ওয়েবসাইট নিবন্ধন","Pending website signups"],["অপেক্ষমাণ গুগল ফর্ম নিবন্ধন","Pending Google Form registrations"],
  ["লগইন অ্যাকাউন্ট সেটআপ","Login Account setup"],["লগইন ইমেইল","Login email"],["লগইন আইডি তৈরি / অস্থায়ী পাসওয়ার্ড নির্ধারণ","Create login ID / set temporary password"],
  ["নতুন আর্থিক লেনদেন","New financial transaction"],["আর্থিক খতিয়ান","Financial Ledger"],["সদস্য অপসারণ","Remove Member"],
  ["পেমেন্ট অ্যাকাউন্ট সেটিংস","Payment account settings"],["অপেক্ষমাণ পেমেন্ট জমার অনুরোধ","Pending payment submissions"],
  ["পেমেন্ট জমার অনুরোধ","Payment submission"],["আপনার পেমেন্টের ইতিহাস","Your payment history"],["যাচাইয়ের জন্য জমা দিন","Submit for verification"],
  ["রসিদ / প্রিন্ট","Receipt / Print"],["নতুন প্রমাণপত্র আপলোড","Upload new proof"],["প্রমাণপত্রের মাস","Proof month"],
  ["নথি স্ক্যানার","Document Scanner"],["ছবি স্ক্যান ও উন্নত করুন","Scan & Enhance Images"],["ছাঁটাই প্রয়োগ করুন","Apply Crop"],
  ["জমার পরিমাণ (৳)","Amount (৳)"],["পেমেন্টের মাধ্যম","Payment method"],["পেমেন্টের তারিখ","Payment date"],
  ["লেনদেন নম্বর","Transaction ID"],["নাম","Name"],
  ["প্রত্যেক সদস্যের মাসিক জমার হার আলাদাভাবে দিন। একবারে সব পরিবর্তন সংরক্ষণ করুন।","Enter each member’s monthly contribution rate separately. Save once to apply all changes."],
  ["কার্যকর হওয়ার তারিখ (মাসের ১ তারিখ)","Effective date (first day of month)"],
  ["সবার জন্য ডিফল্ট মাসিক জমা ৳২,০০০। সুপার অ্যাডমিন প্রয়োজন অনুযায়ী সদস্যভেদে হার পরিবর্তন করতে পারবেন; বকেয়া স্বয়ংক্রিয়ভাবে হালনাগাদ হবে।","The default monthly contribution is ৳2,000. The Super Admin can change rates per member; dues update automatically."],
  ["আগাম জমা মোট জমার সঙ্গে সঙ্গে যোগ হবে; তবে সংশ্লিষ্ট হিসাবের মাস এলে বকেয়া কমবে।","Advance deposits are included in total deposits immediately; dues decrease when the relevant accounting month arrives."],
  ["লগইন অ্যাকাউন্ট তৈরি/সেট","Login Account setup"],["লগইন ইমেইল","Login email"],
  ["লগইন আইডি তৈরি / অস্থায়ী পাসওয়ার্ড নির্ধারণ","Create login ID / set temporary password"],
  ["প্রেরকের শেষ ৪ সংখ্যা অথবা সম্পূর্ণ ফোন নম্বর","Sender’s last 4 digits or full phone number"],
  ["এই মাসের প্রমাণপত্রের তথ্য সম্পাদনা","Edit proof details for this month"],
  ["শিরোনাম, নোট, মাস এবং প্রকাশের অবস্থা একবারে সংরক্ষণ হবে।","Title, note, month and publication status will be saved together."],
  ["ফাইল এখানে টেনে আনুন অথবা ফাইল নির্বাচন করুন","Drop files here or Browse files"],
  ["মূল ছবি সর্বোচ্চ ১২ MB; স্ক্যান ও সংকোচনের পর ৫ MB-এর মধ্যে আপলোড হবে। PDF সর্বোচ্চ ১০ MB। JPG, PNG, WEBP অথবা PDF।","Original images: max 12 MB; after scan/compression, upload size must be under 5 MB. PDF max 10 MB. JPG, PNG, WEBP or PDF."],
  ["আপলোডের সময় ছবি স্বয়ংক্রিয়ভাবে স্ক্যান ও সংকুচিত হবে; PDF অপরিবর্তিত থাকবে। প্রিভিউ বা হাতে ছবি ছাঁটাই ও ঘোরাতে চাইলে আগে ছবি স্ক্যান ও উন্নত করুন।","Images are automatically scanned and optimized during upload; PDFs remain unchanged. For preview or manual crop/rotate, select Scan & Enhance Images first."],
  ["নির্বাচিত ফাইলগুলো PDF; PDF অপরিবর্তিত আপলোড হবে।","Selected files are PDFs and will be uploaded unchanged."],
  ["স্ক্যানার চালু হচ্ছে…","Loading scanner…"],["প্রিভিউ প্রস্তুত","Preview ready"],["ছবি স্বয়ংক্রিয়ভাবে স্ক্যান ও সংকুচিত হচ্ছে…","Images are being scanned and optimized…"],
  ["স্ক্যানার পাওয়া যায়নি; ছবি সংকুচিত করে আপলোড হবে।","Scanner unavailable; images will be compressed before upload."],
  ["এই মাসে এখনো কোনো রসিদ আপলোড করা হয়নি।","No receipts have been uploaded for this month yet."],
  ["QR কোড স্ক্যান করুন অথবা নম্বর কপি করে bKash / Nagad-এ টাকা পাঠান। এরপর লেনদেন নম্বর জমা দিন; সুপার অ্যাডমিন যাচাই করে অনুমোদন করবেন।","Scan the QR code or copy the number and send money through bKash / Nagad. Then submit the transaction ID for Super Admin review and approval."],
  ["সুপার অ্যাডমিন এখনো bKash/Nagad নম্বর নির্ধারণ করেননি।","The Super Admin has not set the bKash/Nagad numbers yet."],
  ["bKash ও Nagad—দুটির পরিবর্তন একবারে সংরক্ষণ হবে। শুধু সুপার অ্যাডমিন সম্পাদনা করতে পারবেন।","Changes to both bKash and Nagad settings are saved together. Only the Super Admin can edit them."],
  ["অ্যাকাউন্টের নাম","Account name"],["অ্যাকাউন্ট নম্বর","Account number"],
  ["সক্রিয় রাখতে অ্যাকাউন্টের নাম ও নম্বর দিতে হবে।","Account name and number are required to keep this method active."],
  ["QR ছবির আকার ২ MB-এর মধ্যে হতে হবে এবং JPG/PNG/WEBP ফরম্যাট হতে হবে।","QR image must be JPG/PNG/WEBP and no larger than 2 MB."],
  ["দুটি পেমেন্ট মাধ্যমের পরিবর্তন সংরক্ষিত হয়েছে।","Changes to both payment methods were saved."],
  ["পেমেন্ট সেটিংস সংরক্ষণ সম্পন্ন।","Payment settings saved."],
  ["কোনো অপেক্ষমাণ পেমেন্ট নেই।","There are no pending payments."],
  ["এই অ্যাকাউন্ট থেকে পেমেন্ট জমা দেওয়ার অনুমতি নেই।","This account is not allowed to submit payments."],
  ["এই লগইন অ্যাকাউন্টের সঙ্গে কোনো সদস্যের রেকর্ড যুক্ত নেই।","No member record is linked to this login account."],
  ["টাকার পরিমাণ আগে থেকেই পূরণ করা হয়েছে; প্রয়োজনে পরিবর্তন করতে পারবেন।","The amount is prefilled; you can change it if needed."],
  ["বর্তমানে কোনো বকেয়া নেই। অগ্রিম জমা দিতে চাইলে টাকার পরিমাণ লিখুন।","There is no current due. Enter an amount if you want to make an advance deposit."],
  ["বর্তমান বকেয়ার হিসাব পাওয়া যায়নি। টাকার পরিমাণ নিজে লিখুন।","The current due could not be calculated. Enter the amount manually."],
  ["মনোনীত ব্যক্তির পরিচয়পত্র","Nominee identity document"],["মনোনীত ব্যক্তির NID","Nominee NID"],["মনোনীত ব্যক্তির ছবি","Nominee photo"],
  ["ব্যক্তিগত নথি দেখুন","View private document"],["কোনো অপেক্ষমাণ ব্যক্তিগত ফাইল নেই।","No pending private uploads."],
  ["এই পেজে শুধু সুপার অ্যাডমিন প্রবেশ করতে পারবেন।","Only the Super Admin can access this page."],
  ["সুপার অ্যাডমিন নিয়ন্ত্রণ প্যানেল","Super Admin control panel"],
  ["কমিটির তথ্য, আর্থিক লেনদেন, সদস্য, প্রমাণপত্র ও নোটিশ এখান থেকে নিয়ন্ত্রণ করুন।","Manage committee data, financial transactions, members, proofs and notices here."],
  ["নির্বাচিত সক্রিয় সদস্যের লগইন অ্যাকাউন্ট তৈরি বা অস্থায়ী পাসওয়ার্ড নির্ধারণ করবেন?","Create a login account or set a temporary password for the selected active member?"]
,
  ["পেমেন্ট","Payment"],["সক্রিয়","Active"],["পেমেন্টের QR কোড","Payment QR"],
  ["এই মাধ্যমে টাকা পাঠান","Send money with this method"],
  ["নম্বর কপি করে bKash/Nagad-এর অফিসিয়াল অ্যাপে টাকা পাঠান। OTP/PIN শুধু অফিসিয়াল অ্যাপেই দিন।","Copy the number and send money in the official bKash/Nagad app. Enter OTP/PIN only in the official app."],
  ["bKash ও Nagad—দুটির পরিবর্তন একবারে সংরক্ষণ হবে। শুধু সুপার অ্যাডমিন সম্পাদনা করতে পারবেন।","Changes to bKash and Nagad settings are saved together. Only the Super Admin can edit them."],
  ["QR ছবি (ঐচ্ছিক)","QR image (optional)"],["বর্তমান QR সরান","Remove current QR"],["প্রকাশিত","Published"],
  ["নির্বাচিত ফাইল আপলোড করুন","Upload selected files"],["সাদা-কালো · প্রস্তাবিত","Black & White · Recommended"],["মূল রং অপরিবর্তিত রাখুন","Keep original colour"],
  ["ঘোরানো: ০° (ডিফল্ট)","Rotation: 0° (default)"],["ঘড়ির কাঁটার দিকে ৯০° ঘোরান","Rotate 90° clockwise"],["১৮০° ঘোরান","Rotate 180°"],["ঘড়ির কাঁটার বিপরীতে ৯০° ঘোরান","Rotate 90° counter-clockwise"],
  ["নিজে ছবি ছাঁটাই / ঘোরান","Manual Crop / Rotate"],["রসিদ নম্বর","Receipt No."],["প্রেরক:","Sender:"],["প্রারম্ভিক ব্যালেন্স","Opening balance"],["নগদ","Cash"],["ব্যাংক","Bank"],["বিনিয়োগ","Investment"],["ব্যয়","Expense"],
  ["আমার প্রোফাইল","MY PROFILE"],["পরিচয়পত্র","Identity Document"],["জন্মনিবন্ধন","Birth Registration"],["পাসপোর্ট","Passport"],["জাতীয় পরিচয়পত্র","NID"]
,
  ["আমার প্রোফাইল","My Profile"],["সময়","Time"],["টেবিল","Table"],["কার্যক্রম","Action"],["রেকর্ড","Record"],["পরিবর্তিত ক্ষেত্র / বিস্তারিত","Changed fields / Details"],["পরিবর্তনকারী","Actor"],
  ["কোনো পেমেন্ট জমার অনুরোধ নেই।","There are no payment submissions."],["পেমেন্ট যাচাই করে একবারই আর্থিক খতিয়ানে যোগ করা হয়েছে।","Payment verified and added once to the ledger."],["পেমেন্ট প্রত্যাখ্যান করা হয়েছে।","Payment rejected."],
  ["পরিবর্তনের ইতিহাস লোড হচ্ছে…","Loading change history…"],["এখনো কোনো অ্যাডমিন পরিবর্তনের রেকর্ড নেই।","No admin change records yet."],["পরিবর্তনের ইতিহাস লোড করা যায়নি","Could not load change history"],
  ["এই ডিভাইসে নোটিফিকেশন চালু করুন","Enable notifications on this device"],["এই ডিভাইসে নোটিফিকেশন চালু হয়েছে।","Notifications enabled on this device."]

 ]
};
function localizePageUI(){
 const root=document.getElementById("pageContent");if(!root)return;
 const phrases=uiPhraseTranslations[lang]||[];
 const pairs=uiTranslations[lang]||[];
 const escapeRegExp=value=>value.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
 const translateValue=raw=>{
  const value=String(raw??"");
  const trimmed=value.trim();
  if(!trimmed)return value;
  const phrase=phrases.find(([from])=>from.toLocaleLowerCase()===trimmed.toLocaleLowerCase());
  if(phrase)return value.slice(0,value.indexOf(trimmed))+phrase[1]+value.slice(value.indexOf(trimmed)+trimmed.length);
  for(const entry of pairs){
   if(!Array.isArray(entry)||entry.length<2)continue;
   const [pattern,to]=entry;
   if(pattern instanceof RegExp){
    pattern.lastIndex=0;
    const match=pattern.exec(trimmed);
    if(match&&match.index===0&&match[0].length===trimmed.length){
     const offset=value.indexOf(trimmed);
     return value.slice(0,offset)+to+value.slice(offset+trimmed.length);
    }
   }else if(typeof pattern==="string"&&pattern.toLocaleLowerCase()===trimmed.toLocaleLowerCase()){
    const offset=value.indexOf(trimmed);
    return value.slice(0,offset)+to+value.slice(offset+trimmed.length);
   }
  }
  return value;
 };
 root.querySelectorAll("h1,h2,h3,label,button,a,summary,legend,figcaption,small,th,td,span,option,p,.lead,.muted,.empty,.notice,.success,.error,.pill").forEach(element=>{
  if(element.closest("[data-no-translate],.list-item,.notification-list,.person,.member-profile-summary,.member-profile-field"))return;
  const walker=document.createTreeWalker(element,NodeFilter.SHOW_TEXT),nodes=[];
  while(walker.nextNode())nodes.push(walker.currentNode);
  for(const node of nodes){const next=translateValue(node.nodeValue);if(next!==node.nodeValue)node.nodeValue=next}
 });
 root.querySelectorAll("input[placeholder],textarea[placeholder]").forEach(input=>{
  input.placeholder=translateValue(input.placeholder);
 });
}
let pageUiObserver=null;
function setPage(html){const target=document.getElementById("pageContent");target.innerHTML=html;localizePageUI()}
function card(label,value,sub=""){return '<article class="card"><div class="label">'+esc(label)+'</div><div class="value">'+esc(value)+'</div><small>'+esc(sub)+'</small></article>'}
function empty(msg){return '<div class="empty">'+esc(msg)+'</div>'}
function icon(name){
 const paths={home:'<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',menu:'<path d="M4 6h16M4 12h16M4 18h16"/>',globe:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18"/>',bell:'<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/>',rules:'<path d="M7 3h10l3 3v15H7zM17 3v4h4M10 11h7M10 15h7"/>',members:'<path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M20 8v6M23 11h-6"/>',data:'<path d="M4 19V5M4 19h17M8 15l4-4 3 2 5-7"/>',due:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18M7 15h4"/>',proof:'<path d="M7 3h8l4 4v14H7zM15 3v5h5M10 14l2 2 4-4"/>',payment:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18M7 15h4"/>',profile:'<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',admin:'<path d="M12 3 4 6v5c0 5 3.5 8.5 8 10 4.5-1.5 8-5 8-10V6zM9 12l2 2 4-4"/>'};
 return '<svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+(paths[name]||paths.data)+'</svg>';
}
function navItem(href,label,iconName){const cls=[page===href.replace(".html","")?'active':'',href==="statement.html"?'sidebar-statement-button button secondary':''].filter(Boolean).join(' ');return '<a href="'+href+'" '+(cls?'class="'+cls+'"':'')+'>'+icon(iconName)+'<span>'+label+'</span></a>'}
function mobileNavItem(href,label,iconName){return '<a href="'+href+'" '+(page===href.replace(".html","")?'class="active"':'')+' aria-label="'+label+'">'+icon(iconName)+'<span>'+label+'</span></a>'}
function applyTheme(theme){
 const dark=theme==="dark";
 document.body.classList.toggle("dark-theme",dark);
 const button=document.getElementById("themeToggle");
 if(button){button.textContent=dark?"☀ Light":"☾ Dark";button.setAttribute("aria-pressed",String(dark));button.title=dark?"Switch to light mode":"Switch to dark mode"}
}
function shell(){
 const isSuper=access.role==="super_admin",isPublic=access.role==="public";
 const roleLabel=isSuper?t("সুপার অ্যাডমিন","Super Admin"):t("সদস্য","Member");
 const nav=navItem("dashboard.html",t("হোম","Home"),"home")+navItem("rules.html",t("নিয়মাবলি","RULES"),"rules")+navItem("member-info.html",t("সদস্য তথ্য","MEMBER INFO"),"members")+navItem("data.html",t("তথ্য","DATA"),"data")+(isPublic?"":navItem("personal-due.html",t("জমা ও বকেয়া","DEPOSITS & DUE"),"due")+navItem("proof.html",t("জমার প্রমাণ","PROOF"),"proof")+navItem("payment.html",t("পেমেন্ট","PAYMENT"),"payment")+(isSuper?navItem("admin.html",t("সুপার অ্যাডমিন","SUPER ADMIN"),"admin"):"")+(access.role==="member"?navItem("statement.html",t("আমার বিবরণী","MY STATEMENT"),"data")+navItem("member.html",t("আমার প্রোফাইল","MY PROFILE"),"profile"):""));
 const sidebarNav=isPublic?navItem("login.html",t("লগইন","LOGIN"),"profile"):navItem("personal-due.html",t("জমা ও বকেয়া","DEPOSITS & DUE"),"due")+navItem("proof.html",t("জমার প্রমাণ","PROOF"),"proof")+navItem("payment.html",t("পেমেন্ট","PAYMENT"),"payment")+(isSuper?navItem("admin.html",t("সুপার অ্যাডমিন","SUPER ADMIN"),"admin"):"")+(access.role==="member"?navItem("statement.html",t("আমার বিবরণী","MY STATEMENT"),"data")+navItem("member.html",t("আমার প্রোফাইল","MY PROFILE"),"profile"):(isSuper?navItem("statement.html",t("আমার বিবরণী","MY STATEMENT"),"data"):""));
 const exportMenu="";
 const sidebarTools=(isSuper?'<details class="export-menu sidebar-export-menu"><summary>'+t("ডাটা এক্সপোর্ট","EXPORT DATA")+'</summary><div class="export-menu-panel"><button type="button" data-export-action="full-xlsx">'+t("সম্পূর্ণ ওয়েবসাইট · Excel","Full website · Excel")+'</button><button type="button" data-export-action="full-docx">'+t("সম্পূর্ণ ওয়েবসাইট · Word","Full website · Word")+'</button></div></details>':"")+(access.role==="member"?'<a class="secondary sidebar-statement-button" href="statement.html">'+t("আমার বিবরণী PDF","MY STATEMENT PDF")+'</a>':"")+'<button class="secondary sidebar-install-button" id="sidebarInstallAppBtn" type="button">'+t("অ্যাপ ইনস্টল","Install App")+'</button>';
 const initialName=access.profile?.full_name||access.session.user.email?.split("@")[0]||roleLabel;
 const mobileBottomNav=!isPublic?'<nav class="mobile-bottom-nav" aria-label="'+t("দ্রুত নেভিগেশন","Quick navigation")+'">'+mobileNavItem("dashboard.html",t("হোম","Home"),"home")+mobileNavItem("member-info.html",t("সদস্য","Members"),"members")+mobileNavItem("rules.html",t("নিয়ম","Rules"),"rules")+mobileNavItem("data.html",t("ডাটা","Data"),"data")+'<button type="button" id="mobileMenuBtn" aria-label="Open menu">'+icon("menu")+'<span>'+t("আরও","More")+'</span></button></nav>':'<nav class="mobile-bottom-nav public-mobile-nav" aria-label="'+t("দ্রুত নেভিগেশন","Quick navigation")+'">'+mobileNavItem("dashboard.html",t("হোম","Home"),"home")+mobileNavItem("member-info.html",t("সদস্য","Members"),"members")+mobileNavItem("rules.html",t("নিয়ম","Rules"),"rules")+mobileNavItem("data.html",t("ডাটা","Data"),"data")+'<a href="login.html" aria-label="Login">'+icon("profile")+'<span>'+t("লগইন","Login")+'</span></a></nav>'
 root.innerHTML='<div class="shell"><header class="topbar"><button class="icon-button menu-button" id="menuBtn" aria-label="Open menu" aria-expanded="false" aria-controls="sidebarPanel">'+icon("menu")+'</button><div class="brand topbar-brand">'+BRAND_LOGO_SVG+'<div class="topbar-identity"><strong id="headerUserName">'+esc(String(initialName).toLocaleUpperCase("en-US"))+'</strong><small>Friends Future Vision Forever</small></div></div><div class="actions">'+exportMenu+''+(isPublic?'<a class="button" href="login.html">'+t("লগইন","LOGIN")+'</a>':'<span class="role topbar-role">'+roleLabel+'</span><button class="icon-button notification-trigger" id="notificationBtn" aria-label="Notifications" title="Notifications">'+icon("bell")+'<span class="unread-count" id="unreadCount" hidden></span></button>')+'</div></header><div class="site-ticker global-site-ticker" id="globalNoticeTicker" role="region" aria-label="Latest notice" hidden><strong class="site-ticker-label">'+t("নোটিশ","Notice")+'</strong><div class="site-ticker-window"><span id="globalNoticeTickerText"></span></div></div><nav class="nav primary-nav" id="primaryNav" aria-label="'+t("প্রধান নেভিগেশন","Main navigation")+'">'+nav+'</nav><div class="drawer-backdrop" id="drawerBackdrop" hidden></div><aside class="sidebar-panel" id="sidebarPanel" aria-label="'+t("প্রধান নেভিগেশন","Main navigation")+'" hidden><div class="sidebar-head"><a class="sidebar-brand" href="dashboard.html">'+BRAND_LOGO_SVG.replaceAll("ffvTopArcGrad","ffvTopArcGradSidebar")+'<strong>'+esc(String(initialName).toLocaleUpperCase("en-US"))+'</strong></a><button class="icon-button drawer-close" id="closeSidebar" aria-label="Close menu">×</button></div><nav class="nav sidebar-nav" id="mainNav">'+sidebarNav+'</nav><div class="sidebar-footer">'+(isPublic?'<a class="button" href="login.html">'+t("লগইন","LOGIN")+'</a>':'<div class="sidebar-account"><span class="account-role">'+roleLabel+'</span><span class="account-email">'+esc(access.session.user.email||"")+'</span></div><button class="secondary" id="sidebarThemeToggle" type="button">'+t("ডার্ক / লাইট","Dark / Light")+'</button><button class="secondary" id="sidebarLanguageToggle" type="button">'+(lang==="bn"?"English":"বাংলা")+'</button>'+sidebarTools+'<button class="secondary" id="logoutBtn">'+t("লগআউট","Log out")+'</button>')+'</div></aside><aside class="notification-panel" id="notificationPanel" aria-label="Notifications" hidden><div class="notification-head"><strong>'+t("নোটিফিকেশন","Notifications")+'</strong><button class="icon-button" id="closeNotifications" aria-label="Close notifications">×</button></div><div class="notification-list" id="notificationList">'+empty(t("লোড হচ্ছে…","Loading…"))+'</div></aside><main class="page" id="pageContent"><div class="empty">তথ্য লোড হচ্ছে…</div></main><footer class="footer">Friends Future Vision Forever · '+t("নিরাপদ সদস্য পোর্টাল","Secure member portal")+'</footer>'+mobileBottomNav+'</div>';

 pageUiObserver?.disconnect();
 pageUiObserver=new MutationObserver(()=>localizePageUI());
 pageUiObserver.observe(document.getElementById("pageContent"),{childList:true,subtree:true});
 localizePageUI();
 let savedTheme="light";try{savedTheme=localStorage.getItem("ffv-theme")==="dark"?"dark":"light"}catch{}
 applyTheme(savedTheme);
 document.getElementById("themeToggle")?.addEventListener("click",()=>{const next=document.body.classList.contains("dark-theme")?"light":"dark";try{localStorage.setItem("ffv-theme",next)}catch{}applyTheme(next)});
 document.getElementById("sidebarThemeToggle")?.addEventListener("click",()=>{const next=document.body.classList.contains("dark-theme")?"light":"dark";try{localStorage.setItem("ffv-theme",next)}catch{}applyTheme(next)});
  document.getElementById("sidebarLanguageToggle")?.addEventListener("click",()=>{lang=lang==="bn"?"en":"bn";document.documentElement.lang=lang;try{localStorage.setItem("ffv-lang",lang)}catch{}shell();renderPage()});
 document.getElementById("sidebarInstallAppBtn")?.addEventListener("click",async()=>{try{const result=await installPwa();if(!result.available)toast("এই browser-এ সরাসরি Install prompt পাওয়া যায়নি। Chrome menu ⋮ থেকে Add to Home screen চেষ্টা করুন।");else if(result.outcome==="accepted")toast("App install শুরু হয়েছে।")}catch(error){toast(error.message||"Install prompt চালু করা যায়নি।")}});
 document.querySelectorAll("[data-export-action]").forEach(button=>button.addEventListener("click",async()=>{
  const action=button.dataset.exportAction,original=button.textContent;button.disabled=true;button.textContent="তৈরি হচ্ছে…";
  try{
   const tools=await import("./export-tools.js");
   if(action==="page-xlsx")await tools.exportCurrentPage("xlsx");
   else if(action==="page-docx")await tools.exportCurrentPage("docx");
   else{
    if(!confirm("সম্পূর্ণ Website Export-এ সদস্যদের ব্যক্তিগত তথ্য ও আর্থিক রেকর্ড থাকবে। ফাইলটি নিরাপদে রাখবেন। চালিয়ে যাবেন?"))return;
    await tools.exportFullWebsite(supabase,action==="full-docx"?"docx":"xlsx");
   }
   toast("Export file তৈরি হয়েছে। Download folder পরীক্ষা করুন।");
  }catch(error){console.error(error);toast("Export ব্যর্থ: "+(error.message||"Unknown error"),true)}
  finally{button.disabled=false;button.textContent=original}
 }));
 if(!isPublic){
  loadGlobalNoticeTicker();
  const sidebar=document.getElementById("sidebarPanel"),panel=document.getElementById("notificationPanel"),backdrop=document.getElementById("drawerBackdrop");
  const closeDrawers=()=>{sidebar.hidden=true;panel.hidden=true;backdrop.hidden=true;document.getElementById("menuBtn").setAttribute("aria-expanded","false");document.getElementById("mobileMenuBtn")?.setAttribute("aria-expanded","false")};
  const openSidebar=()=>{const open=sidebar.hidden;closeDrawers();sidebar.hidden=!open;backdrop.hidden=!open;document.getElementById("menuBtn").setAttribute("aria-expanded",String(open));document.getElementById("mobileMenuBtn")?.setAttribute("aria-expanded",String(open))};
  document.getElementById("menuBtn").addEventListener("click",openSidebar);
  document.getElementById("mobileMenuBtn")?.addEventListener("click",openSidebar);
  document.getElementById("closeSidebar").addEventListener("click",closeDrawers);
  document.getElementById("closeNotifications").addEventListener("click",closeDrawers);
  backdrop.addEventListener("click",closeDrawers);
  const openNotifications=async()=>{const open=panel.hidden;closeDrawers();if(open){panel.hidden=false;await loadNotificationPanel()}};
  document.getElementById("notificationBtn").addEventListener("click",openNotifications);
  document.getElementById("mainNav").addEventListener("click",e=>{if(e.target.closest("a"))closeDrawers()});
  document.getElementById("primaryNav").addEventListener("click",e=>{if(e.target.closest("a"))closeDrawers()});
  document.getElementById("logoutBtn").addEventListener("click",async()=>{try{sessionStorage.removeItem("ffv:member-photo-cache")}catch{}const {error}=await supabase.auth.signOut();if(error)toast(error.message);else location.replace("login.html")});

  refreshUnreadCount();
 }
}
async function loadGlobalNoticeTicker(){
 const ticker=document.getElementById("globalNoticeTicker"),textNode=document.getElementById("globalNoticeTickerText");
 if(!ticker||!textNode)return;
 try{
  let message="";
  // The Super Admin notice editor publishes to public.notices.
  const noticeResult=await supabase.from("notices").select("title,body").eq("published",true).order("published_at",{ascending:false}).limit(1).maybeSingle();
  if(!noticeResult.error&&noticeResult.data)message=String(noticeResult.data.body||noticeResult.data.title||"").trim();
  // Compatibility fallback for installations where the original ticker settings are still populated.
  if(!message){
   const settingsResult=await supabase.from("site_settings").select("setting_key,setting_value").in("setting_key",["ticker_message","ticker_enabled"]);
   if(!settingsResult.error){
    const settings=Object.fromEntries((settingsResult.data||[]).map(row=>[row.setting_key,row.setting_value]));
    if(settings.ticker_enabled!=="false")message=String(settings.ticker_message||"").trim();
   }
  }
  if(!message){ticker.hidden=true;return}
  textNode.textContent=message;
  textNode.classList.add("notice-marquee-text");
  ticker.hidden=false;
 }catch(error){
  console.warn("Global notice ticker unavailable",error);
  ticker.hidden=true;
 }
}
async function loadHeaderIdentity(){
 let name=access.profile?.full_name||"";
 if(access.role==="member"){
  const {data,error}=await supabase.from("members").select("full_name").eq("auth_user_id",access.session.user.id).maybeSingle();
  if(!error&&data?.full_name)name=data.full_name;
 }
 if(name){
  const label=name.toLocaleUpperCase("en-US");
  const target=document.getElementById("headerUserName");if(target)target.textContent=label;
  const side=document.querySelector(".sidebar-brand strong");if(side)side.textContent=label;
 }
}
async function loadNotificationPanel(){
 const box=document.getElementById("notificationList");if(!box)return;
 box.innerHTML=empty(t("লোড হচ্ছে…","Loading…"));
 const {data,error}=await supabase.from("notifications").select("id,title,body,notification_type,created_at,read_at").eq("user_id",access.session.user.id).order("created_at",{ascending:false}).limit(25);
 if(error){box.innerHTML=empty(t("নোটিফিকেশন লোড করা যায়নি।","Could not load notifications."));return}
 box.innerHTML=data.length?data.map(n=>'<article class="notification-item '+(n.read_at?"is-read":"is-unread")+'"><div class="notification-item-top"><strong>'+esc(n.title)+'</strong>'+(n.read_at?'':'<span class="notification-dot"></span>')+'</div><p>'+esc(n.body)+'</p><small>'+esc(new Date(n.created_at).toLocaleString())+'</small>'+(n.read_at?'':'<button class="secondary mark-notification-read" data-id="'+esc(n.id)+'">'+t("পড়া হয়েছে","Mark as read")+'</button>')+'</article>').join(""):empty(t("এখনো কোনো নোটিফিকেশন নেই।","No notifications yet."));
 box.querySelectorAll(".mark-notification-read").forEach(button=>button.addEventListener("click",async()=>{button.disabled=true;const {error}=await supabase.from("notifications").update({read_at:new Date().toISOString()}).eq("id",button.dataset.id);if(error){toast(error.message);button.disabled=false;return}await loadNotificationPanel();refreshUnreadCount()}));
}

async function summary(){
 const {data,error}=await supabase.rpc("get_financial_summary");
 if(error)throw error;
 return data||{};
}
function dashboardChartMarkup(summaryData){
 const rows=(summaryData.monthly_trend||[]).slice(-12);
 const values=rows.map(r=>Number(r.contributions||0));
 const max=Math.max(1,...values);
 const bars=rows.map((r,i)=>"<div class=\"mini-bar-item\"><span>"+esc(String(r.month||"").slice(5))+"</span><i style=\"height:"+Math.max(3,100*values[i]/max)+"%\"></i></div>").join("");
 const pts=values.map((v,i)=>(12+i*476/Math.max(1,values.length-1))+","+(178-150*v/max)).join(" ");
 const line="<svg viewBox=\"0 0 500 200\" class=\"matrix-chart-svg\" role=\"img\" aria-label=\"Monthly contributions\"><polyline points=\""+pts+"\" fill=\"none\" stroke=\"#3976d2\" stroke-width=\"4\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/></svg>";
 const parts=[{name:"Contributions",value:Number(summaryData.total_contributions||0),color:"#15966f"},{name:"Expenses",value:Number(summaryData.total_expenses||0),color:"#d56d72"},{name:"Investment",value:Number(summaryData.investment_balance||0),color:"#3976d2"}];
 const total=parts.reduce((n,x)=>n+x.value,0);let angle=0;const stops=parts.map(x=>{const start=angle;angle+=total?x.value/total*360:0;return x.color+" "+start+"deg "+angle+"deg"}).join(",");
 const pie="<div class=\"matrix-pie\" style=\"background:conic-gradient("+stops+")\"></div><div class=\"matrix-chart-legend\">"+parts.map(x=>"<span><i style=\"background:"+x.color+"\"></i>"+x.name+" · "+money(x.value)+"</span>").join("")+"</div>";
 return "<section class=\"section matrix-charts\"><h2>"+t("আর্থিক চার্ট","Financial charts")+"</h2><div class=\"matrix-chart-grid\"><article class=\"card\"><strong>"+t("মাসিক জমা · Column","Monthly contributions · Column")+"</strong><div class=\"mini-bars\">"+bars+"</div></article><article class=\"card\"><strong>"+t("জমার প্রবণতা · Line","Contribution trend · Line")+"</strong>"+line+"</article><article class=\"card\"><strong>"+t("আর্থিক অনুপাত · Pie","Financial mix · Pie")+"</strong>"+pie+"</article></div></section>";
}
async function renderDashboard(){
 const [s,dueResult,memberCountResult,ledgerResult]=await Promise.all([
  Promise.race([
   summary(),
   new Promise((_,reject)=>setTimeout(()=>reject(new Error("Dashboard data request timed out. Network বা Supabase connection পরীক্ষা করে Reload করুন।")),15000))
  ]),
  supabase.rpc("get_member_shared_financial_data_v2"),
  supabase.from("member_directory").select("member_id",{count:"exact",head:true}),
  access.role==="super_admin"
   ? supabase.from("financial_transactions").select("id,member_id,transaction_type,amount,transaction_date,reference_no,direction,reversal_of_id").in("transaction_type",["contribution","reversal"]).order("created_at",{ascending:true}).order("id",{ascending:true})
   : Promise.resolve({data:[],error:null})
 ]);
 const {data:dueRows,error:dueError}=dueResult;
 if(dueError)throw dueError;
 if(memberCountResult.error)throw memberCountResult.error;
 if(ledgerResult.error)throw ledgerResult.error;
 const activeMemberCount=memberCountResult.count||0;
 const dashboardUpdatedAt=s.last_updated?new Date(s.last_updated).toLocaleString("en-GB",{dateStyle:"medium",timeStyle:"short"}):"";
 const dashboardCard=(label,value,sub="")=>card(label,value,[sub,dashboardUpdatedAt?t("সর্বশেষ আপডেট: ","Last updated: ")+dashboardUpdatedAt:""].filter(Boolean).join(" · "));
 const dueByMember=new Map();
 (dueRows||[]).forEach(row=>{if(!dueByMember.has(row.member_id))dueByMember.set(row.member_id,{due:Number(row.total_due||0),paid:Number(row.total_paid||0),configured:Boolean(row.due_configured)});});
 const memberTotals=Array.from(dueByMember.values());
 const totalDue=memberTotals.reduce((sum,item)=>sum+(item.configured?item.due:0),0);
 const totalMemberPaid=memberTotals.reduce((sum,item)=>sum+item.paid,0);
 const activeMemberIds=new Set((dueRows||[]).map(row=>row.member_id));
 const activeLedgerContributions=contributionLedgerTotal(ledgerResult.data||[],activeMemberIds);
 const contributionDifference=activeLedgerContributions-totalMemberPaid;
 const reconciliationNotice=access.role==="super_admin"&&Math.abs(contributionDifference)>0.01
  ?'<div class="error" role="alert"><strong>'+t("হিসাব মিলছে না — যাচাই প্রয়োজন","Financial reconciliation issue — review required")+'</strong><p>'+t("সক্রিয় সদস্যদের হিসাবের খতিয়ান ও জমার তালিকার মধ্যে ","Between the active-member ledger and DATA matrix, ")+money(Math.abs(contributionDifference))+t(" পার্থক্য আছে। "," difference found. ")+(contributionDifference>0?t("খতিয়ানে বেশি","Higher in the ledger"):t("জমার তালিকায় বেশি","Higher in the DATA matrix"))+t(". DATA ও আর্থিক খতিয়ান মিলিয়ে সংশোধন করুন।",". Reconcile the DATA matrix and Financial Ledger.")+'</p></div>'
  :"";

 setPage('<p class="lead">'+t("কমিটির যাচাইকৃত আর্থিক সারসংক্ষেপ। সদস্যদের ব্যক্তিগত তথ্য এখানে প্রকাশ করা হয় না।","Verified committee-wide financial summary. Individual member details are not shown here.")+'</p>'+(access.role==="member"?'<div class="form-actions dashboard-statement-action"><a class="button" href="statement.html">'+icon("data")+' '+t("আমার স্টেটমেন্ট","My Statement")+'</a></div>':"")+reconciliationNotice+'<div class=\"grid\">'+
 dashboardCard(t("মোট সদস্য","Total members"),String(activeMemberCount),t("অনুমোদিত সক্রিয় সদস্য","Approved active members"))+
 dashboardCard(t("মোট সম্পদ","Total assets"),money(s.total_assets),t("নগদ + ব্যাংক + বিনিয়োগ","Cash + bank + investments"))+
 dashboardCard(t("ব্যাংক ব্যালেন্স","Bank balance"),money(s.bank_balance))+
 dashboardCard(t("হাতে নগদ","Cash in hand"),money(s.cash_balance))+
 dashboardCard(t("মোট বিনিয়োগ","Investment balance"),money(s.investment_balance))+
 dashboardCard(t("সদস্যদের মোট জমা","Member contributions"),money(s.total_contributions))+
 dashboardCard(t("সদস্যদের মোট বকেয়া","Total member due"),money(totalDue))+
 dashboardCard(t("মোট ব্যয়","Total expenses"),money(s.total_expenses))+
 dashboardCard(t("অন্যান্য আয় + বিনিয়োগ লাভ","Other income + investment profit"),money(Number(s.other_income||0)+Number(s.investment_profit||0)))+
 dashboardCard(t("লেনদেন সংখ্যা","Transactions"),String(s.transaction_count||0),s.last_updated?t("সর্বশেষ আপডেট: ","Last updated: ")+new Date(s.last_updated).toLocaleString():"")
 +'</div>'+dashboardChartMarkup(s)+(access.role==="super_admin"?'<div class="form-actions"><a class="button" href="admin.html#financial-entry">✎ '+t("Hand Cash / Bank / Investment যোগ বা সংশোধন","Add or edit cash, bank and investment")+'</a></div>':"")+'<div class="notice">'+t("এই হিসাব Database-এর লেনদেন থেকে তৈরি। এখনো কোনো লেনদেন না থাকলে শূন্য দেখাবে; পুরোনো বা প্রাথমিক ব্যালেন্স Super Admin এন্ট্রি না করা পর্যন্ত এখানে যোগ হবে না।","Figures are calculated from database transactions. Zero means no ledger entries have been recorded; historical or opening balances must be entered by the Super Admin.")+'</div><section class="section"><div class="section-head"><h2>'+t("সাম্প্রতিক নোটিশ","Recent notices")+'</h2><span class="pill">'+t("লগইন করা সদস্যদের জন্য","For signed-in users")+'</span></div><div id="noticeList" class="list">'+empty(t("কোনো প্রকাশিত নোটিশ নেই।","No published notices."))+'</div></section><section class="section"><h2>'+t("আপনার নোটিফিকেশন","Your notifications")+'</h2><div id="inboxList" class="list">'+empty(t("কোনো নোটিফিকেশন নেই।","No notifications."))+'</div></section><div class="notice">'+t("নোটিফিকেশনের বিস্তারিত দেখতে লগইন করো। Push alert শুধু সাধারণ বার্তা দেখাবে।","Sign in to view notification details. Push alerts display only a generic message.")+'</div><div class="form-actions"><button class="secondary" id="enablePush">এই ডিভাইসে Push চালু করুন</button></div>');
 document.getElementById("enablePush").addEventListener("click",async()=>{try{await enablePush(supabase,access.session.user.id);toast("এই ডিভাইসে Push চালু হয়েছে।")}catch(e){toast(e.message||"Push চালু করা যায়নি।")}});
 const [notices,inbox]=await Promise.all([
  supabase.from("notices").select("id,title,body,notice_type,meeting_at,published_at").eq("published",true).order("published_at",{ascending:false}).limit(8),
  supabase.from("notifications").select("id,title,body,notification_type,created_at,read_at").eq("user_id",access.session.user.id).order("created_at",{ascending:false}).limit(10)
 ]);
 if(!notices.error){const noticeList=document.getElementById("noticeList");const latestNotice=notices.data[0];noticeList.innerHTML=(notices.data.length?notices.data.map(n=>'<article class="list-item"><strong>'+esc(n.title)+'</strong><p>'+esc(n.body)+'</p><small>'+esc(n.notice_type==="meeting"&&n.meeting_at?new Date(n.meeting_at).toLocaleString():new Date(n.published_at).toLocaleString())+'</small></article>').join(""):empty(t("কোনো প্রকাশিত নোটিশ নেই।","No published notices.")))}
 if(!inbox.error){document.getElementById("inboxList").innerHTML=inbox.data.length?inbox.data.map(n=>'<article class="list-item"><div class="row"><strong>'+esc(n.title)+'</strong>'+(n.read_at?'<span class="pill">Read</span>':'<span class="pill">New</span>')+'</div><p>'+esc(n.body)+'</p><small>'+esc(new Date(n.created_at).toLocaleString())+'</small>'+(n.read_at?"":' <button class="secondary mark-read" data-id="'+esc(n.id)+'">পড়া হয়েছে</button>')+'</article>').join(""):empty(t("কোনো নোটিফিকেশন নেই।","No notifications."));document.querySelectorAll(".mark-read").forEach(b=>b.addEventListener("click",async()=>{const {error}=await supabase.from("notifications").update({read_at:new Date().toISOString()}).eq("id",b.dataset.id);if(error)toast(error.message);else{renderDashboard();refreshUnreadCount()}}))}
}
function monthCount(start){
 if(!start)return 0;
 const a=new Date(start+"T00:00:00"),b=new Date();
 return Math.max(0,(b.getFullYear()-a.getFullYear())*12+b.getMonth()-a.getMonth()+1);
}
async function renderDue(){
 const [sharedResult,rateResult,rateHistoryResult]=await Promise.all([
  supabase.rpc("get_member_shared_financial_data_v2"),
  access.role==="super_admin"
   ? supabase.from("members").select("id,member_no,full_name,monthly_contribution").eq("status","active").order("member_no")
   : Promise.resolve({data:null,error:null}),
  access.role==="super_admin"
   ? supabase.from("member_contribution_rates").select("member_id,monthly_amount,effective_from,effective_to").order("effective_from")
   : Promise.resolve({data:null,error:null})
 ]);
 const {data:sharedRows,error}=sharedResult;
 if(error)throw error;
 if(rateResult.error)throw rateResult.error;
 if(rateHistoryResult.error)throw rateHistoryResult.error;
 const byMember=new Map();
 (sharedRows||[]).forEach(row=>{
  if(!byMember.has(row.member_id)){
   byMember.set(row.member_id,{
    member_no:row.member_no,full_name:row.full_name,
    received:Number(row.total_paid||0),due:Number(row.total_due||0),
    configured:Boolean(row.due_configured)
   });
  }
 });
 const rows=Array.from(byMember.values()).sort((a,b)=>String(a.member_no||"").localeCompare(String(b.member_no||"")));
 if(!rows.length){setPage("<h1>Personal Due</h1>"+empty("এখনো কোনো Active Member পাওয়া যায়নি।"));return}
 const sumPaid=rows.reduce((n,r)=>n+r.received,0);
 const sumDue=rows.reduce((n,r)=>n+(r.configured?r.due:0),0);
 const dueClass=v=>v>5000?"due-high":v>2000?"due-medium":"due-low";
 const deposits=rows.map(r=>"<tr><td>"+esc(r.member_no||"—")+"</td><td>"+esc(r.full_name)+"</td><td>"+money(r.received)+"</td></tr>").join("");
 const dues=rows.map(r=>"<tr><td>"+esc(r.member_no||"—")+"</td><td>"+esc(r.full_name)+"</td><td>"+(r.configured?'<span class=\"due-chip '+dueClass(r.due)+'\">'+money(r.due)+'</span>':'<span class=\"due-chip due-unconfigured\">Rate not set</span>')+"</td></tr>").join("");
 let rateEditor="";
 if(access.role==="super_admin"){
  const rateMembers=rateResult.data||[];
  const rateHistory=new Map();
  (rateHistoryResult.data||[]).forEach(rate=>{if(!rateHistory.has(rate.member_id))rateHistory.set(rate.member_id,[]);rateHistory.get(rate.member_id).push(rate)});
  const effectiveDefault=today()>="2027-01-01"?today().slice(0,7)+"-01":"2027-01-01";
  const rateRows=(rateMembers||[]).map(m=>{
   const current= (rateHistory.get(m.id)||[]).filter(rate=>rate.effective_from<=effectiveDefault&&(!rate.effective_to||rate.effective_to>=effectiveDefault)).sort((a,b)=>String(b.effective_from).localeCompare(String(a.effective_from)))[0];
   const currentRate=Number(current?.monthly_amount??2000);
   return '<tr><td>'+esc(m.member_no||"—")+'</td><td>'+esc(m.full_name)+'</td><td>'+money(currentRate)+'</td><td><input class="due-rate-input" data-rate-member="'+esc(m.id)+'" data-current="'+currentRate+'" type="number" min="1" step="1" inputmode="numeric" value="'+currentRate+'" aria-label="New monthly rate for '+esc(m.full_name)+'"></td></tr>'
  }).join("");
  rateEditor='<section class="section"><div class="section-head"><h2>মাসিক জমার হার সম্পাদনা</h2><span class="pill">Super Admin only</span></div><p class="muted small">প্রত্যেক সদস্যের মাসিক হার আলাদাভাবে দিন। একবার Save করলে সব পরিবর্তন একসঙ্গে সংরক্ষিত হবে।</p><div class="field due-effective-field"><label for="dueEffectiveFrom">কার্যকর হওয়ার তারিখ (মাসের ১ তারিখ)</label><input id="dueEffectiveFrom" type="date" min="2027-01-01" max="2031-12-01" value="'+effectiveDefault+'"></div><div class="table-wrap"><table class="due-rate-table"><thead><tr><th>Member ID</th><th>Name</th><th>Current rate (selected date)</th><th>New monthly rate</th></tr></thead><tbody>'+rateRows+'</tbody></table></div><div class="form-actions"><button type="button" id="saveDueRates">Save Changes</button><span id="dueRateStatus" class="muted small"></span></div></section>';
 }
 setPage("<h1>"+t("জমা ও বকেয়া","Deposits & Due")+"</h1>"+rateEditor+"<p class=\"lead\">"+t("সব সক্রিয় সদস্যের জমা ও বকেয়া দেখা যাচ্ছে। সদস্যরা শুধু দেখতে পারবেন; সম্পাদনা শুধু Super Admin করতে পারবেন।","All active members’ deposits and dues. Members have view-only access; only the Super Admin can edit.")+"</p><p class=\"small muted\">"+t("আগাম জমা Total Deposit-এ সঙ্গে সঙ্গে যোগ হবে; তবে Due কমবে সেই Accounting Month এ পৌঁছালে।","Advance payments are included in Total Deposit immediately; they reduce Due only when their accounting month arrives.")+"</p><section class=\"section\"><h2>"+t("মোট জমা","Total deposits")+"</h2><div class=\"table-wrap\"><table><thead><tr><th>Member ID</th><th>Member Name</th><th>Total Deposit</th></tr></thead><tbody>"+deposits+"<tr class=\"total-row\"><td colspan=\"2\">TOTAL</td><td>"+money(sumPaid)+"</td></tr></tbody></table></div></section><section class=\"section\"><h2>"+t("মোট বকেয়া","Total due")+"</h2><div class=\"table-wrap\"><table><thead><tr><th>Member ID</th><th>Member Name</th><th>Total Due</th></tr></thead><tbody>"+dues+"<tr class=\"total-row\"><td colspan=\"2\">TOTAL</td><td>"+money(sumDue)+"</td></tr></tbody></table></div><p class=\"small muted\">"+t("সবুজ: ৳২,০০০ পর্যন্ত · হলুদ: ৳২,০০০-এর বেশি থেকে ৳৫,০০০ পর্যন্ত · লাল: ৳৫,০০০-এর বেশি","Green: up to ৳2,000 · Yellow: above ৳2,000 to ৳5,000 · Red: above ৳5,000")+"</p></section>"+'<div class="notice">'+t("সবার জন্য ডিফল্ট মাসিক জমা ৳২,০০০। Super Admin প্রয়োজন হলে সদস্যভেদে হার পরিবর্তন করতে পারবেন; Due স্বয়ংক্রিয়ভাবে আপডেট হবে।","The default monthly contribution is ৳2,000 for every active member. The Super Admin can change each member’s rate; Due updates automatically.")+"</div>");
 if(access.role==="super_admin"){
  const dueDateInput=document.getElementById("dueEffectiveFrom");
  const refreshRateBaseline=()=>{
   const selectedDate=dueDateInput.value;
   for(const input of document.querySelectorAll(".due-rate-input")){
    const history=rateHistory.get(input.dataset.rateMember)||[];
    const current=history.filter(rate=>rate.effective_from<=selectedDate&&(!rate.effective_to||rate.effective_to>=selectedDate)).sort((a,b)=>String(b.effective_from).localeCompare(String(a.effective_from)))[0];
    const amount=Number(current?.monthly_amount??2000);
    input.dataset.current=String(amount);input.value=String(amount);
   }
  };
  dueDateInput?.addEventListener("change",refreshRateBaseline);
  document.getElementById("saveDueRates")?.addEventListener("click",async()=>{
   const dateInput=document.getElementById("dueEffectiveFrom");
   const effectiveFrom=dateInput.value;
   if(!effectiveFrom||new Date(effectiveFrom+"T00:00:00").getDate()!==1||effectiveFrom<"2027-01-01"||effectiveFrom>="2032-01-01"){toast("কার্যকর তারিখ ১ তারিখ হতে হবে এবং Jan 2027–Dec 2031-এর মধ্যে হতে হবে।",true);dateInput.focus();return}
   const inputs=Array.from(document.querySelectorAll(".due-rate-input"));
   const changes=inputs.filter(input=>input.value.trim()!==""&&Number(input.value)!==Number(input.dataset.current||0))
    .map(input=>({member_id:input.dataset.rateMember,amount:Number(input.value),effective_from:effectiveFrom}));
   if(changes.some(change=>!(change.amount>0)||!Number.isFinite(change.amount))){toast("প্রত্যেক মাসিক হার শূন্যের বেশি হতে হবে।",true);return}
   if(!changes.length){toast("কোনো পরিবর্তন করা হয়নি।");return}
   const button=document.getElementById("saveDueRates"),status=document.getElementById("dueRateStatus");
   button.disabled=true;status.textContent="সংরক্ষণ হচ্ছে…";
   try{
    const {data,error}=await supabase.rpc("save_member_contribution_rates",{p_changes:changes});
    if(error)throw error;
    status.textContent=String(data?.saved||changes.length)+"টি হার সংরক্ষিত হয়েছে।";
    toast("মাসিক জমার হার সংরক্ষণ সম্পন্ন।");
    await renderDue();
   }catch(error){console.error(error);status.textContent="সংরক্ষণ হয়নি।";toast("Save error: "+(error.message||"Unknown error"),true)}
   finally{const current=document.getElementById("saveDueRates");if(current)current.disabled=false}
  });
 }
}
async function renderMembers(){
 const [directoryResult,ownResult]=await Promise.all([
  supabase.from("member_directory").select("member_id,member_no,full_name,full_name_bn,profile_photo_path").order("member_no"),
  access.role==="member"
   ? supabase.from("members").select("id").eq("auth_user_id",access.session.user.id).maybeSingle()
   : Promise.resolve({data:null,error:null})
 ]);
 const {data,error}=directoryResult;if(error)throw error;
 if(!data.length){setPage('<h1>Member Info</h1>'+empty(t("এখনো কোনো Active member নেই।","No active members yet.")));return}
 if(ownResult.error)throw ownResult.error;const ownId=ownResult.data?.id||null;
 const photoPaths=[...new Set(data.map(member=>member.profile_photo_path).filter(Boolean))];
 const photoUrlByPath=new Map();
 let photoCache={};
 try{photoCache=JSON.parse(sessionStorage.getItem("ffv:member-photo-cache")||"{}")}catch{}
 const missingPaths=[];
 for(const path of photoPaths){
  const cached=photoCache[path];
  if(cached?.url&&Number(cached.expiresAt)>Date.now()+5*60*1000)photoUrlByPath.set(path,cached.url);
  else missingPaths.push(path);
 }
 if(missingPaths.length){
  try{
   const {data:signed,error:signedError}=await supabase.storage.from("member-profile-photos").createSignedUrls(missingPaths,86400);
   if(signedError)throw signedError;
   (signed||[]).forEach((item,index)=>{
    const path=item.path||missingPaths[index];
    if(item.signedUrl){photoUrlByPath.set(path,item.signedUrl);photoCache[path]={url:item.signedUrl,expiresAt:Date.now()+23*60*60*1000}}
   });
   try{sessionStorage.setItem("ffv:member-photo-cache",JSON.stringify(photoCache))}catch{}
  }catch(batchError){
   console.warn("Batch profile photo URLs unavailable; using individual fallback",batchError);
   const fallback=await Promise.all(missingPaths.map(async path=>{
    const {data:signed}=await supabase.storage.from("member-profile-photos").createSignedUrl(path,86400);
    return {path,url:signed?.signedUrl||null};
   }));
   fallback.forEach(item=>{if(item.url){photoUrlByPath.set(item.path,item.url);photoCache[item.path]={url:item.url,expiresAt:Date.now()+23*60*60*1000}}});
   try{sessionStorage.setItem("ffv:member-photo-cache",JSON.stringify(photoCache))}catch{}
  }
 }
 const cards=data.map(m=>{
  const photoUrl=photoUrlByPath.get(m.profile_photo_path);
  const label=lang==="bn"?(m.full_name_bn||m.full_name):m.full_name;
  const canOpen=access.role==="super_admin"||m.member_id===ownId;
  const photo=photoUrl?'<img class="member-directory-avatar" loading="lazy" decoding="async" src="'+esc(photoUrl)+'" alt="'+esc(m.full_name||"Member")+'">':"";
  const inside=(photo||'<span class="member-directory-avatar member-directory-fallback">'+esc(String(label||"M").trim().slice(0,1).toUpperCase())+'</span>')+'<strong class="member-directory-name">'+esc(label)+'</strong>';
  return canOpen?'<div class="member-directory-person-wrap"><a class="member-directory-person" href="member-profile.html?id='+encodeURIComponent(m.member_id)+'" aria-label="'+esc("Open profile: "+label)+'">'+inside+'</a>'+(access.role==="super_admin"?'<a class="member-directory-edit" href="member-profile.html?id='+encodeURIComponent(m.member_id)+'&edit=1">✎ Edit Profile</a>':"")+'</div>':'<div class="member-directory-person">'+inside+'</div>';
 });
 setPage('<h1>'+t("সদস্য পরিচিতি","Member directory")+'</h1><p class="lead">'+t("সদস্যদের ছবি ও নাম। নিজের ছবি বা নাম চাপলে ব্যক্তিগত প্রোফাইল খুলবে। Super Admin যেকোনো সদস্যের প্রোফাইল খুলতে পারবেন।","Members are shown by photo and name. Members can open their own profile; Super Admin can open any profile.")+'</p><div class="member-directory-grid">'+cards.join("")+'</div>');
}
async function renderProofs(){
 let proofQuery=supabase.from("committee_proofs").select("id,proof_month,title,storage_path,note,published,created_at").order("proof_month",{ascending:true});
 if(access.role!=="super_admin")proofQuery=proofQuery.eq("published",true);
 const {data,error}=await proofQuery;if(error)throw error;
 const counts={};(data||[]).forEach(p=>{const k=p.proof_month.slice(0,7);counts[k]=(counts[k]||0)+1});
 const months=[];for(let i=0;i<60;i++){const d=new Date(2027,i,1);months.push(d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0"))}
 const cards=months.map(k=>'<button type="button" class="proof-month-card" data-proof-month="'+k+'"><strong>'+esc(monthText(k))+'</strong><span>'+String(counts[k]||0)+' files</span></button>').join("");
 setPage('<h1>'+t("মাসিক জমা ও বিনিয়োগের প্রমাণ","Monthly deposit and investment proofs")+'</h1><p class="lead">জানুয়ারি ২০২৭ থেকে ডিসেম্বর ২০৩১ · প্রতি মাসে একটি বা একাধিক রসিদ। শুধু নির্বাচিত মাসের ফাইল লোড হবে।</p><div class="proof-month-grid">'+cards+'</div><section class="section" id="proofMonthDetail">'+empty("ফাইল দেখতে অথবা আপলোড করতে একটি মাস নির্বাচন করুন।")+'</section>');
 document.querySelectorAll("[data-proof-month]").forEach(button=>button.addEventListener("click",()=>loadProofMonth(button.dataset.proofMonth,data)));
}
async function loadProofMonth(month,allProofs){
 const root=document.getElementById("proofMonthDetail");if(!root)return;
 const rows=(allProofs||[]).filter(p=>p.proof_month.slice(0,7)===month);
 const metaEditor=access.role==="super_admin"&&rows.length
  ?'<form id="proofMetaForm" class="section"><h3>এই মাসের Proof তথ্য সম্পাদনা</h3><p class="muted small">Title, note, month এবং প্রকাশের অবস্থা একবারে Save হবে।</p>'+rows.map(p=>'<div class="proof-meta-row" data-proof-meta-row><input type="hidden" name="id" value="'+esc(p.id)+'"><div class="field"><label>Title</label><input name="title" maxlength="180" required value="'+esc(p.title)+'"></div><div class="field"><label>Proof month</label><input name="proof_month" type="date" value="'+esc(p.proof_month)+'" required></div><div class="field"><label>Note</label><textarea name="note" rows="2" maxlength="500">'+esc(p.note||"")+'</textarea></div><label class="inline-check"><input name="published" type="checkbox" '+(p.published?"checked":"")+'> Published</label></div>').join("")+'<div class="form-actions"><button type="submit" id="saveProofMeta">Save Changes</button><span id="proofMetaStatus" class="muted small"></span></div></form>'
  :"";
 const uploadForm=access.role==="super_admin"
  ?'<form id="proofUploadForm" class="section"><input type="hidden" name="month" value="'+month+'"><h3>Upload new proof</h3><div class="field"><label>ছবি অথবা PDF — এক বা একাধিক ফাইল</label><label class="dropzone" id="proofDropzone">ফাইল এখানে Drop করুন অথবা Browse Files<input id="proofFilesInput" type="file" name="files" multiple accept="image/jpeg,image/png,image/webp,application/pdf"></label><small class="muted">Original ছবি সর্বোচ্চ 12MB; scan/compress হওয়ার পর 5MB-এর মধ্যে upload হবে। PDF সর্বোচ্চ 10MB। JPG, PNG, WEBP অথবা PDF।</small></div><div class="field"><label>Document Scanner</label><div class="scanner-controls"><select id="proofScanMode" aria-label="Scan output mode"><option value="bw">Black &amp; White · Recommended</option><option value="color">Keep original colour</option></select><select id="proofScanRotation" aria-label="Rotate document"><option value="0">Rotation: 0° (default)</option><option value="90">Rotate 90° clockwise</option><option value="180">Rotate 180°</option><option value="270">Rotate 90° counter-clockwise</option></select><button type="button" class="secondary" id="prepareProofScans">Scan &amp; Enhance Images</button><span id="proofScanStatus" class="muted small"></span></div><div id="proofScanPreview" class="scanner-preview" aria-live="polite"></div><small class="muted">Upload করলে ছবি স্বয়ংক্রিয়ভাবে scan ও optimize হবে; PDF অপরিবর্তিত থাকবে। Preview ও Manual Crop / Rotate চাইলে আগে Scan & Enhance Images চাপুন।</small></div><div class="field"><label>সাধারণ নোট (ঐচ্ছিক)</label><input name="note" maxlength="500"></div><div class="form-actions"><button type="submit" id="proofUploadButton">Upload selected files</button><span id="proofUploadStatus" class="muted small"></span></div></form>'
  :"";
 root.innerHTML='<h2>'+esc(monthText(month))+'</h2><div class="muted small">'+rows.length+' file(s)</div><div id="proofFiles" class="list">'+empty("ফাইল লোড হচ্ছে…")+'</div>'+metaEditor+uploadForm;
 const fileBox=document.getElementById("proofFiles");
 if(rows.length){
  const rendered=await Promise.all(rows.map(async proof=>{
   const {data:u,error:urlError}=await supabase.storage.from("committee-proofs").createSignedUrl(proof.storage_path,1800);
   if(urlError||!u?.signedUrl)return '<article class="list-item"><strong>'+esc(proof.title)+'</strong><span class="pill">File unavailable</span></article>';
   return '<article class="list-item"><div class="row"><strong>'+esc(proof.title)+'</strong><span class="pill">'+(proof.published?"Published":"Hidden")+'</span></div><p>'+esc(proof.note||"")+'</p><a class="button secondary" href="'+esc(u.signedUrl)+'" target="_blank" rel="noopener">Open proof</a></article>';
  }));
  fileBox.innerHTML=rendered.join("");
 }else fileBox.innerHTML=empty("এই মাসে এখনো কোনো রসিদ আপলোড করা হয়নি।");
 if(access.role==="super_admin"){
  const metaForm=document.getElementById("proofMetaForm");
  metaForm?.addEventListener("submit",async event=>{
   event.preventDefault();
   const changes=[...metaForm.querySelectorAll("[data-proof-meta-row]")].map(row=>({
    id:row.querySelector('[name="id"]').value,
    title:row.querySelector('[name="title"]').value.trim(),
    proof_month:row.querySelector('[name="proof_month"]').value,
    note:row.querySelector('[name="note"]').value.trim(),
    published:row.querySelector('[name="published"]').checked
   }));
   if(changes.some(item=>!item.title||!item.proof_month||!/^\d{4}-\d{2}-01$/.test(item.proof_month))){toast("Title দিতে হবে এবং Proof month মাসের ১ তারিখ হতে হবে।",true);return}
   const button=document.getElementById("saveProofMeta"),status=document.getElementById("proofMetaStatus");
   button.disabled=true;status.textContent="সংরক্ষণ হচ্ছে…";
   const {data,error}=await supabase.rpc("save_committee_proof_metadata",{p_changes:changes});
   if(error){status.textContent="Save হয়নি।";toast(error.message,true);button.disabled=false;return}
   status.textContent=(data?.saved||changes.length)+"টি Proof record Save হয়েছে।";
   toast("Proof তথ্য সংরক্ষণ সম্পন্ন।");await renderProofs();[...document.querySelectorAll("[data-proof-month]")].find(button=>button.dataset.proofMonth===month)?.click();
  });
  const form=document.getElementById("proofUploadForm"),input=document.getElementById("proofFilesInput"),drop=document.getElementById("proofDropzone");
  let preparedFiles=null;
  const scanButton=document.getElementById("prepareProofScans");
  const scanStatus=document.getElementById("proofScanStatus");
  const scanPreview=document.getElementById("proofScanPreview");
  const scanPreviewUrls=[];
  const clearScanPreview=()=>{scanPreviewUrls.forEach(url=>URL.revokeObjectURL(url));scanPreviewUrls.length=0;scanPreview.replaceChildren()};
  const ensureCropper=async()=>{
   if(window.Cropper)return window.Cropper;
   if(!window.__ffvCropperPromise){
    window.__ffvCropperPromise=new Promise((resolve,reject)=>{
     if(!document.querySelector('link[data-ffv-cropper]')){const css=document.createElement("link");css.rel="stylesheet";css.href="https://cdn.jsdelivr.net/npm/cropperjs@1.6.2/dist/cropper.min.css";css.dataset.ffvCropper="1";document.head.append(css)}
     const script=document.createElement("script");script.src="https://cdn.jsdelivr.net/npm/cropperjs@1.6.2/dist/cropper.min.js";script.async=true;script.onload=()=>window.Cropper?resolve(window.Cropper):reject(new Error("Crop tool did not initialize"));script.onerror=()=>reject(new Error("Crop tool could not load"));document.head.append(script);
    }).catch(error=>{window.__ffvCropperPromise=null;throw error});
   }
   return window.__ffvCropperPromise;
  };
  input.addEventListener("change",()=>{preparedFiles=null;clearScanPreview();scanStatus.textContent="";drop.dataset.selected=input.files.length?input.files.length+" file(s) selected":""});
  scanButton.addEventListener("click",async()=>{
   const originals=Array.from(input.files||[]);
   const tooLarge=originals.find(file=>file.type==="application/pdf"?file.size>10*1024*1024:file.size>12*1024*1024);
   if(tooLarge){toast("ফাইলের সাইজ সীমা অতিক্রম করেছে: "+tooLarge.name,true);return}
   const images=originals.filter(file=>file.type.startsWith("image/"));
   if(!originals.length){toast("আগে image অথবা PDF নির্বাচন করুন।");return}
   if(!images.length){scanStatus.textContent="নির্বাচিত ফাইলগুলো PDF; PDF অপরিবর্তিত upload হবে।";preparedFiles=originals;return}
   scanButton.disabled=true;scanStatus.textContent="Scanner engine load হচ্ছে…";clearScanPreview();preparedFiles=null;
   try{
    const {scanDocumentImage}=await import("./document-scanner.js");
    const scanned=new Map();
    const scanMode=document.getElementById("proofScanMode").value;
    const scanRotation=Number(document.getElementById("proofScanRotation").value);
    for(let index=0;index<originals.length;index++){
     const file=originals[index];
     if(!file.type.startsWith("image/"))continue;
     scanStatus.textContent="Scanning "+(scanned.size+1)+" / "+images.length+" · "+file.name;
     const result=await scanDocumentImage(file,scanMode,scanRotation);
     scanned.set(file,result.file);
     const card=document.createElement("article");card.className="scanner-preview-card";
     const image=document.createElement("img");image.loading="lazy";image.alt="Enhanced document preview";image.src=URL.createObjectURL(result.file);image.dataset.scanMode=scanMode;scanPreviewUrls.push(image.src);
     const details=document.createElement("div");
     const ratio=file.size?Math.round((1-result.outputSize/file.size)*100):0;
     const edgeText=result.cornersDetected?"Edges detected · perspective corrected":"Page edges not detected · image enhanced without perspective correction";
     details.textContent=edgeText+" · "+(result.outputSize/1024).toFixed(0)+" KB"+(ratio>0?" · "+ratio+"% smaller":"");
     const cropButton=document.createElement("button");cropButton.type="button";cropButton.className="button secondary scanner-crop-button";cropButton.textContent="Manual Crop / Rotate";
     cropButton.addEventListener("click",async()=>{
      if(cropButton.disabled)return;
      cropButton.disabled=true;
      let cropper=null,workspace=null;
      try{
       const CropperClass=await ensureCropper();
       workspace=document.createElement("div");workspace.className="scanner-crop-workspace";
       card.insertBefore(workspace,image);workspace.append(image);
       const controls=document.createElement("div");controls.className="scanner-crop-controls";
       const left=document.createElement("button"),right=document.createElement("button"),apply=document.createElement("button"),cancel=document.createElement("button");
       left.type=right.type=apply.type=cancel.type="button";left.textContent="↶ Rotate";right.textContent="Rotate ↷";apply.textContent="Apply Crop";cancel.textContent="Cancel";
       left.addEventListener("click",()=>cropper?.rotate(-90));right.addEventListener("click",()=>cropper?.rotate(90));
       controls.append(left,right,apply,cancel);workspace.append(controls);
       cropper=new CropperClass(image,{viewMode:1,dragMode:"crop",autoCropArea:.96,responsive:true,background:false,movable:true,zoomable:true,rotatable:true,scalable:false,guides:true,center:true,highlight:true,restore:false});
       cancel.addEventListener("click",()=>{cropper?.destroy();cropper=null;card.insertBefore(image,details);workspace.remove();cropButton.disabled=false});
       apply.addEventListener("click",async()=>{
        apply.disabled=true;apply.textContent="Processing…";
        try{
         const canvas=cropper.getCroppedCanvas({maxWidth:2800,maxHeight:2800,imageSmoothingEnabled:true,imageSmoothingQuality:"high"});
         if(!canvas)throw new Error("Crop output is empty");
         const toBlob=(type,quality)=>new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error("Could not encode cropped image")),type,quality));
         const isBw=image.dataset.scanMode==="bw";
         let blob=await toBlob(isBw?"image/png":"image/webp",isBw?undefined:.93);
         const targetBytes=Math.min(file.size,1*1024*1024);
         if(blob.size>targetBytes){
          let highQuality=blob,smallest=blob;
          for(const quality of [.93,.9,.86,.82,.78,.74,.7,.66]){
           const candidate=await toBlob("image/webp",quality);smallest=candidate;
           if(candidate.size<=targetBytes){blob=candidate;break}
          }
          if(blob.size>targetBytes)blob=highQuality.size<=5*1024*1024?highQuality:smallest;
         }
         if(blob.size>5*1024*1024)throw new Error("Cropped image is still over 5MB");
         const ext=blob.type==="image/png"?"png":"webp";
         const updated=new File([blob],file.name.replace(/\.[^.]+$/,"")+"_scan."+ext,{type:blob.type,lastModified:Date.now()});
         cropper.destroy();cropper=null;
         const oldUrl=image.src;const nextUrl=URL.createObjectURL(updated);scanPreviewUrls.push(nextUrl);image.src=nextUrl;
         if(oldUrl.startsWith("blob:"))URL.revokeObjectURL(oldUrl);
         scanned.set(file,updated);preparedFiles=originals.map(original=>scanned.get(original)||original);
         const savedRatio=file.size?Math.round((1-updated.size/file.size)*100):0;
         details.textContent=edgeText+" · Manual crop applied · "+(updated.size/1024).toFixed(0)+" KB"+(savedRatio>0?" · "+savedRatio+"% smaller":"");
         card.insertBefore(image,details);workspace.remove();cropButton.disabled=false;cropButton.textContent="Adjust Crop / Rotate";
        }catch(error){console.error("Crop apply failed",error);apply.disabled=false;apply.textContent="Apply Crop";toast("Crop save হয়নি: "+(error.message||"Unknown error"),true)}
       });
      }catch(error){
       console.error("Manual crop failed",error);if(cropper)cropper.destroy();if(workspace){card.insertBefore(image,details);workspace.remove()}cropButton.disabled=false;toast("Manual crop চালু হয়নি: "+(error.message||"Unknown error"),true);
      }
     });
     card.append(image,details,cropButton);scanPreview.append(card);
    }
    preparedFiles=originals.map(file=>scanned.get(file)||file);
    scanStatus.textContent=t("প্রিভিউ প্রস্তুত · "+scanned.size+"টি ছবি প্রক্রিয়াকরণ হয়েছে। আপলোড করলে উন্নত করা ছবিগুলো সংরক্ষিত হবে।","Preview ready · "+scanned.size+" images processed. The enhanced images will be saved when uploaded.");
   }catch(error){
    console.error("Document scanner failed",error);preparedFiles=null;clearScanPreview();scanStatus.textContent=t("স্ক্যান করা যায়নি: ","Scan failed: ")+(error.message||"Unknown error");toast(t("স্ক্যানার কাজ করেনি। মূল ফাইলগুলো অপরিবর্তিত আছে।","The scanner failed. Original files remain unchanged."),true);
   }finally{scanButton.disabled=false}
  });
  drop.addEventListener("dragover",event=>{event.preventDefault();drop.classList.add("dragover")});
  drop.addEventListener("dragleave",()=>drop.classList.remove("dragover"));
  drop.addEventListener("drop",event=>{event.preventDefault();drop.classList.remove("dragover");if(event.dataTransfer?.files?.length){input.files=event.dataTransfer.files;drop.dataset.selected=t(event.dataTransfer.files.length+"টি ফাইল নির্বাচন করা হয়েছে.",event.dataTransfer.files.length+" file(s) selected");input.dispatchEvent(new Event("change",{bubbles:true}))}});
  input.addEventListener("change",()=>{drop.dataset.selected=input.files.length?input.files.length+" file(s) selected":""});
  form.addEventListener("submit",async event=>{
   event.preventDefault();const files=Array.from(input.files||[]);
   if(!files.length){toast("কমপক্ষে একটি ফাইল নির্বাচন করুন।");return}
   const allowed=["image/jpeg","image/png","image/webp","application/pdf"];
   const invalidOriginal=files.find(file=>!allowed.includes(file.type)||(file.type==="application/pdf"?file.size>10*1024*1024:file.size>12*1024*1024));
   if(invalidOriginal){toast("ফাইলের ধরন বা সাইজ গ্রহণযোগ্য নয়: "+invalidOriginal.name,true);return}
   const button=document.getElementById("proofUploadButton"),status=document.getElementById("proofUploadStatus");
   button.disabled=true;
   let uploadFiles=preparedFiles||files;
   if(!preparedFiles&&files.some(file=>file.type.startsWith("image/"))){
    status.textContent="ছবি স্বয়ংক্রিয়ভাবে scan ও optimize হচ্ছে…";
    try{
     const {scanDocumentImage}=await import("./document-scanner.js");
     const scanMode=document.getElementById("proofScanMode").value;
     const scanRotation=Number(document.getElementById("proofScanRotation").value);
     uploadFiles=await Promise.all(files.map(async file=>{
      if(!file.type.startsWith("image/"))return file;
      try{return (await scanDocumentImage(file,scanMode,scanRotation)).file}
      catch(scanError){console.warn("Automatic document scan failed; using compression",scanError);return await optimizeImageFile(file,"document")}
     }));
    }catch(scannerError){
     console.warn("Automatic scanner unavailable; compressing images only",scannerError);
     uploadFiles=await Promise.all(files.map(file=>file.type.startsWith("image/")?optimizeImageFile(file,"document"):file));
     scanStatus.textContent=t("স্ক্যানার পাওয়া যায়নি; ছবি সংকুচিত করে আপলোড হবে।","Scanner unavailable; images will be compressed before upload.");
    }
   }
   uploadFiles=await Promise.all(uploadFiles.map(file=>file.type.startsWith("image/")?optimizeImageFile(file,"document"):file));
   const invalidProcessed=uploadFiles.find(file=>!allowed.includes(file.type)||(file.type==="application/pdf"?file.size>10*1024*1024:file.size>1500*1024));
   if(invalidProcessed){button.disabled=false;toast("প্রসেস করা ফাইলের ধরন বা সাইজ গ্রহণযোগ্য নয়: "+invalidProcessed.name,true);return}
   let success=0;
   for(const file of uploadFiles){
    status.textContent=t((success+1)+" / "+uploadFiles.length+"টি আপলোড হচ্ছে…",(success+1)+" / "+uploadFiles.length+" uploading…");
    const safeName=file.name.replace(/[^a-zA-Z0-9._-]/g,"_").slice(-80),path=month+"/"+crypto.randomUUID()+"-"+safeName;
    const {error:upError}=await supabase.storage.from("committee-proofs").upload(path,file,{upsert:false,contentType:file.type});
    if(upError){toast(file.name+": "+upError.message,true);continue}
    const {error:rowError}=await supabase.from("committee_proofs").insert({proof_month:month+"-01",title:file.name,note:String(new FormData(form).get("note")||"").trim()||null,storage_path:path,published:true,uploaded_by:access.session.user.id});
    if(rowError){await supabase.storage.from("committee-proofs").remove([path]);toast(file.name+": "+rowError.message,true);continue}
    success++;
   }
   status.textContent=t(success+" / "+uploadFiles.length+"টি আপলোড হয়েছে।",success+" / "+uploadFiles.length+" uploaded");
   preparedFiles=null;clearScanPreview();
   toast(t(success+"টি ফাইল আপলোড হয়েছে।",success+" file(s) uploaded."));await renderProofs();[...document.querySelectorAll("[data-proof-month]")].find(button=>button.dataset.proofMonth===month)?.click();
  });
 }
}async function renderPayment(){
 const isSuper=access.role==="super_admin";
 let methodQuery=supabase.from("payment_methods").select("id,method,account_name,account_number,qr_path,active").order("method");
 if(!isSuper)methodQuery=methodQuery.eq("active",true);
 const mr=await methodQuery;
 if(mr.error)throw mr.error;
 const methods=mr.data||[];
 const activeMethods=methods.filter(m=>m.active);
 const cards=await Promise.all(activeMethods.map(async m=>{
  const {data:u}=m.qr_path?await supabase.storage.from("payment-qr").createSignedUrl(m.qr_path,1800):{data:null};
  return '<article class="payment-method-card"><div class="row"><strong>'+esc(m.method.toUpperCase())+'</strong><span class="pill">Active</span></div><p>'+esc(m.account_name||"")+'</p><p class="payment-number">'+esc(m.account_number||"নম্বর সেট করা হয়নি")+'</p>'+(m.account_number?'<div class="row"><button class="secondary" type="button" data-copy-payment-number="'+esc(m.account_number)+'">নম্বর কপি করুন</button><button type="button" data-select-payment-method="'+esc(m.method)+'">এই মাধ্যমে Send Money</button></div>':"")+'<p class="muted small">নম্বর কপি করে bKash/Nagad-এর অফিসিয়াল অ্যাপে Send Money সম্পন্ন করুন। OTP/PIN শুধু অফিসিয়াল অ্যাপেই দিন।</p>'+(u?.signedUrl?'<img class="payment-qr" loading="lazy" src="'+esc(u.signedUrl)+'" alt="Payment QR">':"")+'</article>';
 }));
 const base='<h1>Payment</h1><p class="lead">QR Scan করুন অথবা নম্বর কপি করে bKash / Nagad-এ Send Money করুন। তারপর Transaction ID জমা দিন; Super Admin যাচাই করে অনুমোদন করবেন।</p><div class="payment-method-grid">'+(cards.join("")||empty("Super Admin এখনো bKash/Nagad নম্বর সেট করেননি।"))+'</div>';
 if(isSuper){
  const settings=["bkash","nagad"].map(method=>{
   const existing=methods.find(m=>m.method===method);
   return '<fieldset class="payment-method-form card" data-method="'+method+'"><legend>'+method.toUpperCase()+'</legend><div class="field"><label>Account name</label><input name="'+method+'_account_name" value="'+esc(existing?.account_name||"")+'" required></div><div class="field"><label>Account number</label><input name="'+method+'_account_number" value="'+esc(existing?.account_number||"")+'" required inputmode="tel"></div><div class="field"><label>QR image (optional)</label><input name="'+method+'_qr" type="file" accept="image/jpeg,image/png,image/webp"></div><label class="inline-check"><input name="'+method+'_active" type="checkbox" '+(existing?.active===false?"":"checked")+'> Active</label><label class="inline-check"><input name="'+method+'_remove_qr" type="checkbox"> Remove current QR</label></fieldset>';
  }).join("");
  setPage(base+'<section class="section"><h2>Payment account settings</h2><p class="muted">bKash ও Nagad—দুটির পরিবর্তন একবারে Save হবে। শুধু Super Admin সম্পাদনা করতে পারবেন।</p><form id="paymentSettingsForm"><div class="form-grid">'+settings+'</div><div class="form-actions"><button type="submit" id="savePaymentSettings">Save Changes</button><span id="paymentSettingsStatus" class="muted small"></span></div></form></section><section class="section"><h2>Pending payment submissions</h2><div id="pendingPayments" class="list">'+empty("লোড হচ্ছে…")+'</div></section>');
  document.getElementById("paymentSettingsForm").addEventListener("submit",async event=>{
   event.preventDefault();
   const form=event.currentTarget,fd=new FormData(form),updates=[],uploads=[];
   for(const method of ["bkash","nagad"]){
    const existing=methods.find(m=>m.method===method);
    const name=String(fd.get(method+"_account_name")||"").trim();
    const number=String(fd.get(method+"_account_number")||"").trim();
    const active=fd.get(method+"_active")==="on";
    const file=fd.get(method+"_qr");
    const removeQr=fd.get(method+"_remove_qr")==="on";
    if(active&&(!name||!number)){toast(method.toUpperCase()+" Active রাখতে Account name ও number দিতে হবে।",true);return}
    if(file?.size&& (file.size>2*1024*1024||!["image/jpeg","image/png","image/webp"].includes(file.type))){toast(method.toUpperCase()+" QR image 2MB-এর মধ্যে JPG/PNG/WEBP হতে হবে।",true);return}
    updates.push({method,account_name:name||existing?.account_name||"",account_number:number||existing?.account_number||"",qr_path:removeQr?null:(existing?.qr_path||null),active,updated_by:access.session.user.id});
    if(file?.size)uploads.push({method,file,oldPath:existing?.qr_path||null});
   }
   const button=document.getElementById("savePaymentSettings"),status=document.getElementById("paymentSettingsStatus");
   button.disabled=true;status.textContent="সংরক্ষণ হচ্ছে…";
   const newPaths=[];
   let paymentSaved=false;
   try{
    for(const item of uploads){
     const uploadFile=await optimizeImageFile(item.file,"qr");
     const ext=uploadFile.type==="image/png"?"png":uploadFile.type==="image/jpeg"?"jpg":"webp";
     const path=item.method+"/"+crypto.randomUUID()+"."+ext;
     const {error}=await supabase.storage.from("payment-qr").upload(path,uploadFile,{upsert:false,contentType:uploadFile.type});
     if(error)throw error;
     item.newPath=path;newPaths.push(path);
     const row=updates.find(x=>x.method===item.method);row.qr_path=path;
    }
    const {error:saveError}=await supabase.from("payment_methods").upsert(updates,{onConflict:"method"});
    if(saveError)throw saveError;
    paymentSaved=true;
    for(const method of ["bkash","nagad"]){
     const existing=methods.find(m=>m.method===method),updated=updates.find(m=>m.method===method);
     if(existing?.qr_path&&existing.qr_path!==updated.qr_path){
      try{await supabase.storage.from("payment-qr").remove([existing.qr_path])}catch(cleanupError){console.warn("Old QR cleanup failed",cleanupError)}
     }
    }
    status.textContent="দুটি Payment method-এর পরিবর্তন Save হয়েছে।";
    toast("Payment settings সংরক্ষণ সম্পন্ন।");
    await renderPayment();
   }catch(error){
    if(!paymentSaved){
     for(const path of newPaths){try{await supabase.storage.from("payment-qr").remove([path])}catch(cleanupError){console.warn("Temporary QR cleanup failed",cleanupError)}}
     status.textContent="Save হয়নি।";
     toast("Payment settings save error: "+(error.message||"Unknown error"),true);
    }else{
     status.textContent="Database-এ Save হয়েছে; refresh-এ সমস্যা হয়েছে।";
     toast("Payment settings Save হয়েছে, তবে page refresh করতে সমস্যা হয়েছে।",true);
    }
    button.disabled=false;
   }
  });
  const pending=await supabase.from("payment_submissions").select("id,member_id,submitted_by,amount,payment_date,payment_method,reference_no,sender_identifier,receipt_no,created_at,members(full_name,member_no)").eq("status","pending").order("created_at");
  const box=document.getElementById("pendingPayments");
  if(pending.error)box.textContent=pending.error.message;
  else if(!pending.data.length)box.innerHTML=empty("কোনো Pending payment নেই।");
  else box.innerHTML=pending.data.map(p=>'<article class="list-item"><strong>'+esc(p.members?.member_no||"")+' · '+esc(p.members?.full_name||"Member")+'</strong><p>'+money(p.amount)+' · '+esc(p.payment_method||"")+' · '+esc(p.payment_date)+'</p><p>Transaction ID: <strong>'+esc(p.reference_no)+'</strong></p><p>Receipt No.: <strong>'+esc(p.receipt_no||"—")+'</strong></p><p>Sender last 4 digits / phone: <strong>'+esc(p.sender_identifier||"—")+'</strong></p><div class="field"><label>Ledger account</label><select data-payment-account="'+esc(p.id)+'"><option value="cash">Cash</option><option value="bank">Bank</option></select></div><div class="row"><button data-payment-approve="'+esc(p.id)+'">Approve & add to ledger</button><button class="danger" data-payment-reject="'+esc(p.id)+'">Reject</button></div></article>').join("");
  box.querySelectorAll("[data-payment-approve],[data-payment-reject]").forEach(button=>button.addEventListener("click",async()=>{
   const approved=button.hasAttribute("data-payment-approve"),id=approved?button.dataset.paymentApprove:button.dataset.paymentReject,note=prompt("Admin note (optional):")||null,account=document.querySelector('[data-payment-account="'+id+'"]')?.value||"cash";
   const {error}=await supabase.rpc("review_payment_submission",{p_submission_id:id,p_approved:approved,p_admin_note:note,p_account_type:account});
   if(error)toast(error.message);else{toast(approved?"Payment verified and added once to ledger.":"Payment rejected.");renderPayment()}
  }));
  return;
 }
 if(access.role!=="member"){setPage(base+empty("এই অ্যাকাউন্টে Payment submission করার অনুমতি নেই।"));return}
 const {data:member,error:memberError}=await supabase.from("members").select("id,full_name,member_no").eq("auth_user_id",access.session.user.id).maybeSingle();
 if(memberError)throw memberError;
 if(!member){setPage(base+empty("এই লগইন অ্যাকাউন্টের সঙ্গে Member record link করা নেই।"));return}
 const financial=await supabase.rpc("get_member_shared_financial_data_v2");
 if(financial.error)throw financial.error;
 const ownFinancial=(financial.data||[]).find(row=>row.member_id===member.id);
 const dueAmount=Number(ownFinancial?.total_due||0);
 const dueConfigured=Boolean(ownFinancial?.due_configured);
 const history=await supabase.from("payment_submissions").select("id,amount,payment_date,payment_method,reference_no,sender_identifier,receipt_no,status,admin_note,created_at").eq("submitted_by",access.session.user.id).order("created_at",{ascending:false}).limit(20);
 if(history.error)throw history.error;
 const dueNote=dueConfigured
  ? (dueAmount>0
    ? t("বর্তমান বকেয়া ","Current due ")+money(dueAmount)+t("। টাকার পরিমাণ আগে থেকেই পূরণ করা হয়েছে; প্রয়োজনে পরিবর্তন করতে পারবেন।",". The amount is prefilled; you can change it if needed.")
    : t("বর্তমানে কোনো বকেয়া নেই। অগ্রিম জমা দিতে চাইলে টাকার পরিমাণ লিখুন।","There is no current due. Enter an amount if you want to make an advance deposit."))
  : t("বর্তমান বকেয়ার হিসাব পাওয়া যায়নি। টাকার পরিমাণ নিজে লিখুন।","The current due could not be calculated. Enter the amount manually.");
 setPage(base+'<section class="section"><h2>Payment submission</h2><div class="notice">'+esc(dueNote)+'</div><form id="paymentSubmitForm" class="form-grid"><div class="field"><label>Amount (৳)</label><input name="amount" type="number" min=".01" step=".01" value="'+(dueAmount>0?dueAmount.toFixed(2):"")+'" placeholder="টাকার পরিমাণ লিখুন" required><button type="button" class="secondary" data-copy-payment-amount>'+t("টাকার পরিমাণ কপি করুন","Copy amount")+'</button></div><div class="field"><label>Payment method</label><select name="method" required>'+activeMethods.map(m=>'<option value="'+esc(m.method)+'">'+esc(m.method.toUpperCase())+'</option>').join("")+'</select></div><div class="field"><label>Payment date</label><input name="date" type="date" max="'+today()+'" value="'+today()+'" required></div><div class="field"><label>Transaction ID</label><input name="reference" maxlength="100" autocomplete="off" required></div><div class="field"><label>Sender-এর শেষ ৪ ডিজিট অথবা সম্পূর্ণ ফোন নম্বর</label><input name="sender_identifier" type="tel" inputmode="tel" autocomplete="tel" maxlength="16" placeholder="শেষ ৪ ডিজিট / 01XXXXXXXXX" required><small class="muted">যেকোনো একটি দিলেই হবে।</small></div><div class="form-actions"><button type="submit">Submit for verification</button></div></form></section><section class="section"><h2>Your payment history</h2><div class="list">'+(history.data.map(p=>{const statusLabel=({pending:"যাচাই অপেক্ষমাণ",approved:"অনুমোদিত",rejected:"বাতিল"})[p.status]||p.status;return '<article class="list-item"><div class="row"><strong>'+money(p.amount)+'</strong><span class="pill">'+esc(statusLabel)+'</span></div><p>'+esc(p.payment_method||"")+' · '+esc(p.payment_date)+' · '+esc(p.reference_no)+'</p><p>Receipt No.: <strong>'+esc(p.receipt_no||"—")+'</strong></p><p>Sender: '+esc(p.sender_identifier||"—")+'</p><small>'+esc(p.admin_note||"")+'</small><div class="form-actions"><button type="button" class="secondary" data-print-payment-receipt data-receipt="'+esc(p.receipt_no||"")+'" data-member="'+esc(member.full_name||member.member_no||"Member")+'" data-amount="'+esc(money(p.amount))+'" data-method="'+esc(p.payment_method||"")+'" data-date="'+esc(p.payment_date)+'" data-reference="'+esc(p.reference_no||"")+'" data-sender="'+esc(String(p.sender_identifier||"").length>4?"••••"+String(p.sender_identifier).slice(-4):p.sender_identifier||"—")+'" data-status="'+esc(statusLabel)+'">Receipt / Print</button></div></article>'}).join("")||empty("কোনো Payment submission নেই।"))+'</div></section>');
 document.querySelectorAll("[data-select-payment-method]").forEach(button=>button.addEventListener("click",()=>{
  const methodSelect=document.querySelector('#paymentSubmitForm select[name="method"]');
  if(methodSelect)methodSelect.value=button.dataset.selectPaymentMethod;
  document.getElementById("paymentSubmitForm")?.scrollIntoView({behavior:"smooth",block:"start"});
 }));
 document.getElementById("paymentSubmitForm").addEventListener("submit",async e=>{
  e.preventDefault();const fd=new FormData(e.currentTarget),amount=Number(fd.get("amount")),reference=String(fd.get("reference")||"").trim();
  const senderIdentifier=normalizeDigits(fd.get("sender_identifier")||"").trim().replace(/[\s-]/g,"");
  const normalizedReference=normalizeDigits(fd.get("reference")||"").trim();
  const validSenderIdentifier=/^(?:\d{4}|(?:\+?88)?01[3-9]\d{8})$/.test(senderIdentifier);
  if(!(amount>0)||!reference||!validSenderIdentifier){toast(t("সঠিক টাকার পরিমাণ, লেনদেন নম্বর এবং প্রেরকের শেষ ৪ সংখ্যা অথবা সম্পূর্ণ ফোন নম্বর দিন।","Enter a valid amount, transaction ID, and the sender’s last 4 digits or full phone number."));return}
  const {error}=await supabase.from("payment_submissions").insert({member_id:member.id,submitted_by:access.session.user.id,amount,payment_date:fd.get("date"),payment_method:fd.get("method"),reference_no:normalizedReference,sender_identifier:senderIdentifier,status:"pending"});
  if(error){toast(error.code==="23505"?t("এই লেনদেন নম্বর আগে জমা দেওয়া হয়েছে।","This transaction ID has already been submitted."):error.message,true)}else{toast(t("পেমেন্ট যাচাইয়ের জন্য জমা হয়েছে।","Payment submitted for verification."));renderPayment()}
 });
}
async function renderProfile(){
 const {data:m,error}=await supabase.from("members").select("*").eq("auth_user_id",access.session.user.id).maybeSingle();
 if(error)throw error;
 if(!m){setPage('<h1>My Profile</h1>'+empty("এই অ্যাকাউন্টের সঙ্গে কোনো সদস্য প্রোফাইল যুক্ত নেই।"));return}
 const {data:financialRows,error:financialError}=await supabase.rpc("get_member_shared_financial_data_v2");
 if(financialError)throw financialError;
 const ownFinancial=(financialRows||[]).find(row=>row.member_id===m.id);
 const totalDeposit=Number(ownFinancial?.total_paid||0);
 const totalDue=ownFinancial?.due_configured?money(ownFinancial.total_due):"Rate not set";
 const approvedDocuments=await Promise.all([
  ["নিজের পরিচয়পত্র",m.member_identity_document_path,m.member_identity_document_type],
  ["Nominee-এর পরিচয়পত্র",m.nominee_nid_path,m.nominee_identity_document_type]
 ].map(async([label,path,type])=>{
  if(!path)return "";
  const {data:u,error:docError}=await supabase.storage.from("member-private-documents").createSignedUrl(path,900);
  if(docError||!u?.signedUrl)return '<article class="list-item"><strong>'+esc(label)+'</strong><small class="muted">ফাইলটি এখন খোলা যাচ্ছে না।</small></article>';
  return '<article class="list-item"><strong>'+esc(label)+' · '+esc(({nid:"NID",birth_registration:"Birth Registration",passport:"Passport"}[type]||"Identity Document"))+'</strong><a class="button secondary private-document-open" href="'+esc(u.signedUrl)+'" target="_blank" rel="noopener">ফাইল দেখুন</a></article>';
 }));
 const fields=[["full_name","নাম"],["full_name_bn","বাংলা নাম"],["phone","মোবাইল"],["email","ইমেইল"],["profession","পেশা"],["present_address","বর্তমান ঠিকানা"],["permanent_address","স্থায়ী ঠিকানা"],["emergency_contact_name","জরুরি যোগাযোগের নাম"],["emergency_contact_phone","জরুরি যোগাযোগের নম্বর"],["nominee_name","নমিনির নাম"],["nominee_phone","নমিনির নম্বর"]];
 const inputs=fields.map(([key,label])=>'<div class="field"><label>'+label+'</label><input name="'+key+'" value="'+esc(m[key]||"")+'"></div>').join("");
 const [requests,docs,profilePhoto,nomineePhoto]=await Promise.all([
  supabase.from("profile_change_requests").select("id,status,created_at,admin_note").eq("submitted_by",access.session.user.id).order("created_at",{ascending:false}).limit(10),
  supabase.from("member_private_documents").select("id,document_type,identity_type,status,storage_path,admin_note,uploaded_at").eq("member_id",m.id).order("uploaded_at",{ascending:false}).limit(20),
  m.profile_photo_path?supabase.storage.from("member-profile-photos").createSignedUrl(m.profile_photo_path,900):Promise.resolve({data:null}),
  m.nominee_photo_path?supabase.storage.from("member-private-documents").createSignedUrl(m.nominee_photo_path,900):Promise.resolve({data:null})
 ]);
 if(requests.error)throw requests.error;if(docs.error)throw docs.error;
 const docLabel=type=>({member_nid:"নিজের NID",nominee_nid:"Nominee NID",nominee_photo:"Nominee Picture"}[type]||"Private document");
 const docRows=await Promise.all((docs.data||[]).map(async d=>{
  const {data:u}=await supabase.storage.from("member-private-documents").createSignedUrl(d.storage_path,900);
  const typeLabel=({nid:"NID",birth_registration:"Birth Registration",passport:"Passport"}[d.identity_type]||"");
  return '<article class="list-item"><div class="row"><strong>'+esc(docLabel(d.document_type))+(typeLabel?' · '+esc(typeLabel):"")+'</strong><span class="pill">'+esc(d.status)+'</span></div><small>'+esc(new Date(d.uploaded_at).toLocaleString())+'</small><p>'+esc(d.admin_note||"")+'</p>'+(u?.signedUrl?'<a class="button secondary private-document-open" href="'+esc(u.signedUrl)+'" target="_blank" rel="noopener">ফাইল দেখুন</a>':"")+'</article>';
 }));
 const photoPreview=profilePhoto.data?.signedUrl?'<img class="profile-upload-preview" src="'+esc(profilePhoto.data.signedUrl)+'" alt="Current approved profile photo">':'<div class="profile-upload-placeholder">ছবি নেই</div>';
 const nomineePreview=nomineePhoto.data?.signedUrl?'<img class="profile-upload-preview nominee-preview" src="'+esc(nomineePhoto.data.signedUrl)+'" alt="Current approved nominee photo">':'<div class="profile-upload-placeholder">ছবি নেই</div>';
 setPage('<h1>My Profile</h1><p class="lead">আপনার তথ্য ও ছবি পরিবর্তনের অনুরোধ Super Admin অনুমোদন না করা পর্যন্ত মূল Profile-এ কার্যকর হবে না। NID ও Nominee-এর ফাইল শুধু আপনি এবং Super Admin দেখতে পারবেন।</p><div class="grid member-profile-summary">'+card("Member ID",m.member_no||"—")+card("Monthly contribution",m.monthly_contribution?money(m.monthly_contribution):"৳2,000 (default)")+card("Total Deposit",money(totalDeposit))+card("Total Due",totalDue)+'</div><section class="section"><h2>আপনার পরিচয়পত্র</h2><div class="list">'+(approvedDocuments.join("")||empty("অনুমোদিত পরিচয়পত্র পাওয়া যায়নি।"))+'</div></section><form id="profileRequest"><section class="section"><h2>ব্যক্তিগত তথ্য</h2><div class="form-grid">'+inputs+'</div></section><section class="section"><h2>Profile Picture</h2><div class="upload-card"><div class="upload-preview-wrap">'+photoPreview+'</div><div class="field"><label>নিজের Profile Picture · JPG, PNG বা WEBP · সর্বোচ্চ 20MB</label><input type="file" name="photo" accept="image/jpeg,image/png,image/webp"><small class="muted">Personal Profile-এ ছবি Rectangular দেখাবে। নতুন ছবি Approve না হওয়া পর্যন্ত পুরোনো ছবিই থাকবে।</small></div></div></section><section class="section"><h2>পরিচয়পত্র ও Nominee-এর ছবি</h2><div class="upload-grid"><div class="upload-card"><strong>নিজের পরিচয়পত্র</strong><div class="field"><label for="memberNidType">Document type</label><select id="memberNidType" name="member_nid_type"><option value="nid" '+(m.member_identity_document_type==="nid"?"selected":"")+'>NID</option><option value="birth_registration" '+(m.member_identity_document_type==="birth_registration"?"selected":"")+'>Birth Registration</option><option value="passport" '+(m.member_identity_document_type==="passport"?"selected":"")+'>Passport</option></select></div><label class="dropzone">ছবি/PDF নির্বাচন করুন<input type="file" name="member_nid" accept="image/jpeg,image/png,image/webp,application/pdf"></label><small class="muted">JPG, PNG, WEBP বা PDF · সর্বোচ্চ 10MB</small></div><div class="upload-card"><strong>Nominee-এর পরিচয়পত্র</strong><div class="field"><label for="nomineeNidType">Document type</label><select id="nomineeNidType" name="nominee_nid_type"><option value="nid" '+(m.nominee_identity_document_type==="nid"?"selected":"")+'>NID</option><option value="birth_registration" '+(m.nominee_identity_document_type==="birth_registration"?"selected":"")+'>Birth Registration</option><option value="passport" '+(m.nominee_identity_document_type==="passport"?"selected":"")+'>Passport</option></select></div><label class="dropzone">ছবি/PDF নির্বাচন করুন<input type="file" name="nominee_nid" accept="image/jpeg,image/png,image/webp,application/pdf"></label><small class="muted">JPG, PNG, WEBP বা PDF · সর্বোচ্চ 10MB</small></div><div class="upload-card"><strong>Nominee Picture</strong><div class="upload-preview-wrap">'+nomineePreview+'</div><label class="dropzone">Nominee-এর ছবি নির্বাচন করুন<input type="file" name="nominee_photo" accept="image/jpeg,image/png,image/webp"></label><small class="muted">JPG, PNG বা WEBP · মূল ছবি সর্বোচ্চ 20MB (স্বয়ংক্রিয়ভাবে Compress হবে)</small></div></div></section><div class="notice">সব নতুন ফাইল প্রথমে Pending Approval থাকবে। অনুমোদনের আগে অন্য সদস্য বা আপনার সক্রিয় Profile-এ নতুন ফাইল দেখানো হবে না। NID এবং Nominee NID অন্য কোনো সদস্য দেখতে পারবেন না।</div><div class="form-actions"><button type="submit" id="profileSubmit">পরিবর্তন ও ফাইল জমা দিন</button></div></form><section class="section"><h2>Password পরিবর্তন</h2><form id="passwordChangeForm"><div class="form-grid"><div class="field"><label for="currentPassword">Current Password</label><input id="currentPassword" name="current_password" type="password" autocomplete="current-password" required></div><div class="field"><label for="newPasswordProfile">New Password</label><input id="newPasswordProfile" name="new_password" type="password" autocomplete="new-password" minlength="8" required></div><div class="field"><label for="confirmPasswordProfile">Confirm New Password</label><input id="confirmPasswordProfile" name="confirm_password" type="password" autocomplete="new-password" minlength="8" required></div></div><div class="form-actions"><button type="submit" id="passwordChangeButton">Password পরিবর্তন করুন</button></div></form><p class="muted small">Password কমপক্ষে ৮ অক্ষরের হতে হবে।</p></section><section class="section"><h2>Profile request history</h2><div class="list">'+((requests.data||[]).map(r=>'<article class="list-item"><strong>'+esc(r.status)+'</strong><small>'+esc(new Date(r.created_at).toLocaleString())+'</small><p>'+esc(r.admin_note||"")+'</p></article>').join("")||empty("কোনো অনুরোধ নেই।"))+'</div></section><section class="section"><h2>আপনার Upload Status</h2><div class="list">'+(docRows.join("")||empty("কোনো NID বা Nominee ফাইল জমা দেওয়া হয়নি।"))+'</div></section>');
 const passwordForm=document.getElementById("passwordChangeForm");
 passwordForm.addEventListener("submit",async event=>{
  event.preventDefault();
  const currentPassword=document.getElementById("currentPassword").value;
  const newPassword=document.getElementById("newPasswordProfile").value;
  const confirmPassword=document.getElementById("confirmPasswordProfile").value;
  if(newPassword.length<8){toast("New Password কমপক্ষে ৮ অক্ষরের হতে হবে।");return}
  if(newPassword!==confirmPassword){toast("New Password এবং Confirm Password মিলছে না।");return}
  if(newPassword===currentPassword){toast("নতুন Password আগের Password থেকে আলাদা হতে হবে।");return}
  const button=document.getElementById("passwordChangeButton");button.disabled=true;button.textContent="যাচাই হচ্ছে…";
  const {error:verifyError}=await supabase.auth.signInWithPassword({email:access.session.user.email,password:currentPassword});
  if(verifyError){toast("Current Password সঠিক নয়।");button.disabled=false;button.textContent="Password পরিবর্তন করুন";return}
  const {error:updateError}=await supabase.auth.updateUser({password:newPassword});
  if(updateError){toast("Password পরিবর্তন হয়নি: "+updateError.message);button.disabled=false;button.textContent="Password পরিবর্তন করুন";return}
  toast("Password সফলভাবে পরিবর্তন হয়েছে।");
  passwordForm.reset();button.disabled=false;button.textContent="Password পরিবর্তন করুন";
 });
 document.querySelectorAll('#profileRequest input[type="file"]').forEach(input=>input.addEventListener("change",()=>{const label=input.closest("label");if(label)label.dataset.selected=input.files?.[0]?.name||""}));
 document.getElementById("profileRequest").addEventListener("submit",async e=>{
  e.preventDefault();const form=e.currentTarget,fd=new FormData(form),changes={};
  fields.forEach(([k])=>{const v=String(fd.get(k)||"").trim();if(v!==(m[k]||""))changes[k]=v});
  const photo=fd.get("photo"),memberDoc=fd.get("member_nid"),nomineeDoc=fd.get("nominee_nid"),nomineePic=fd.get("nominee_photo");
  const selected=[photo,memberDoc,nomineeDoc,nomineePic].filter(f=>f&&f.size);
  if(!Object.keys(changes).length&&!selected.length){toast("কোনো পরিবর্তন বা ফাইল নির্বাচন করা হয়নি।");return}
  for(const f of selected){
   const isPhoto=f===photo||f===nomineePic,limit=isPhoto?20*1024*1024:10*1024*1024;
   const allowed=isPhoto?["image/jpeg","image/png","image/webp"]:["image/jpeg","image/png","image/webp","application/pdf"];
   if(f.size>limit){toast(f.name+" ফাইলের আকার সীমার বেশি।");return}
   if(!allowed.includes(f.type)){toast(f.name+" ফাইলের ধরন গ্রহণযোগ্য নয়।");return}
  }
  const button=document.getElementById("profileSubmit");button.disabled=true;button.textContent="জমা হচ্ছে…";
  try{
   let photoPath=null;
   if(photo?.size){
    const uploadPhoto=await optimizeImageFile(photo,"photo");
    const ext=uploadPhoto.type==="image/png"?"png":uploadPhoto.type==="image/webp"?"webp":"jpg";
    photoPath=access.session.user.id+"/"+crypto.randomUUID()+"."+ext;
    const {error:upErr}=await supabase.storage.from("member-profile-photos").upload(photoPath,uploadPhoto,{upsert:false,contentType:uploadPhoto.type});
    if(upErr)throw upErr;
   }
   if(Object.keys(changes).length||photoPath){
    const {error:insErr}=await supabase.from("profile_change_requests").insert({member_id:m.id,submitted_by:access.session.user.id,requested_changes:changes,requested_photo_path:photoPath});
    if(insErr){if(photoPath)await supabase.storage.from("member-profile-photos").remove([photoPath]);throw insErr}
   }
   const uploads=[["member_nid",memberDoc,String(fd.get("member_nid_type")||m.member_identity_document_type||"nid")],["nominee_nid",nomineeDoc,String(fd.get("nominee_nid_type")||m.nominee_identity_document_type||"nid")],["nominee_photo",nomineePic,null]];
   let uploaded=0;
   for(const [docType,file,identityType] of uploads){
    if(!file?.size)continue;
    const uploadFile=file.type.startsWith("image/")?(docType==="nominee_photo"?await optimizeImageFile(file,"photo"):await optimizeImageFile(file,"document")):file;
    const ext=uploadFile.type==="application/pdf"?"pdf":uploadFile.type==="image/png"?"png":uploadFile.type==="image/webp"?"webp":"jpg";
    const path=access.session.user.id+"/"+crypto.randomUUID()+"."+ext;
    const {error:upError}=await supabase.storage.from("member-private-documents").upload(path,uploadFile,{upsert:false,contentType:uploadFile.type});
    if(upError)throw upError;
    const {error:rowError}=await supabase.from("member_private_documents").insert({member_id:m.id,owner_user_id:access.session.user.id,document_type:docType,identity_type:identityType,storage_path:path,status:"pending"});
    if(rowError){await supabase.storage.from("member-private-documents").remove([path]);throw rowError}
    uploaded++;
   }
   toast("জমা হয়েছে। "+(uploaded?"ডকুমেন্ট/ছবি":"") +" Super Admin-এর Approval-এর অপেক্ষায় আছে।");await renderProfile();
  }catch(err){console.error(err);toast("Upload/Save হয়নি: "+(err.message||"Unknown error"))}
  finally{const b=document.getElementById("profileSubmit");if(b){b.disabled=false;b.textContent="পরিবর্তন ও ফাইল জমা দিন"}}
 });
}
async function renderPendingPrivateDocuments(){
 const box=document.getElementById("pendingDocuments");if(!box)return;
 const {data,error}=await supabase.from("member_private_documents").select("id,member_id,owner_user_id,document_type,storage_path,uploaded_at,members(full_name,member_no)").eq("status","pending").order("uploaded_at");
 if(error){box.textContent=error.message;return}
 if(!data.length){box.innerHTML=empty("কোনো Pending private upload নেই।");return}
 const label=type=>({member_nid:"Member NID",nominee_nid:"Nominee NID",nominee_photo:"Nominee Picture"}[type]||type);
 const cards=await Promise.all(data.map(async d=>{
  const {data:u}=await supabase.storage.from("member-private-documents").createSignedUrl(d.storage_path,900);
  const preview=u?.signedUrl?(d.document_type==="nominee_photo"?'<p><img class="private-doc-thumb" src="'+esc(u.signedUrl)+'" alt="Nominee picture preview"></p>':'<p><a href="'+esc(u.signedUrl)+'" target="_blank" rel="noopener">Private document দেখুন</a></p>'):"<p class='muted small'>Preview তৈরি করা যায়নি।</p>";
  return '<article class="list-item"><strong>'+esc(d.members?.member_no||"")+' · '+esc(d.members?.full_name||"Member")+'</strong><p>'+esc(label(d.document_type))+'</p><small>'+esc(new Date(d.uploaded_at).toLocaleString())+'</small>'+preview+'<div class="row"><button data-doc-approve="'+esc(d.id)+'">Approve</button><button class="danger" data-doc-reject="'+esc(d.id)+'">Reject</button></div></article>';
 }));
 box.innerHTML=cards.join("");
 box.querySelectorAll("[data-doc-approve],[data-doc-reject]").forEach(b=>b.addEventListener("click",async()=>{
  const approved=b.hasAttribute("data-doc-approve"),id=approved?b.dataset.docApprove:b.dataset.docReject,note=prompt("Admin note (optional):")||null;
  b.disabled=true;
  const {error}=await supabase.rpc("review_private_document",{p_document_id:id,p_approved:approved,p_admin_note:note});
  if(error){toast(error.message);b.disabled=false}else{toast(approved?"Upload approved.":"Upload rejected.");await renderPendingPrivateDocuments()}
 }));
}
async function renderAdmin(){
 if(access.role!=="super_admin"){setPage('<h1>Super Admin</h1>'+empty("এই পেজে শুধু Super Admin প্রবেশ করতে পারবেন।"));return}
 setPage('<h1>Super Admin Control Panel</h1><p class="lead">সব কমিটি ডেটা, আর্থিক লেনদেন, সদস্য, প্রমাণপত্র ও নোটিশ এখান থেকে নিয়ন্ত্রণ করো।</p><div class="notice">সমিতির হিসাব ১ জানুয়ারি ২০২৭ থেকে। Opening balance দিতে হলে New Financial Transaction-এ Opening balance নির্বাচন করে Cash, Bank ও Investment-এর প্রতিটি প্রাথমিক অঙ্ক আলাদাভাবে এন্ট্রি করুন। এরপর সব পরিবর্তন ledger-এ সংরক্ষিত হবে।</div><section class="section"><h2>Login Account তৈরি/সেট</h2><form id="loginAccountForm"><div class="form-grid"><div class="field"><label>Active member</label><select id="loginAccountMember" required><option value="">সদস্য নির্বাচন করো</option></select></div><div class="field"><label>Login Gmail / Email</label><input id="loginAccountEmail" type="email" autocomplete="off" required placeholder="সদস্যের Gmail লিখুন"></div></div><div class="form-actions"><button type="submit" id="loginAccountButton">Login ID তৈরি / Temporary Password সেট</button></div></form><div id="loginAccountResult"></div><p class="muted small">শুধু Active member নির্বাচন করুন। নতুন Account তৈরি হবে, অথবা আগে তৈরি কিন্তু কখনো Login না করা Account-এর Temporary Password সেট হবে। Password একবারই দেখানো হবে—কপি করে সদস্যকে দিন। সদস্য পরে Profile থেকে Password পরিবর্তন করতে পারবে।</p></section><section class="section" id="financial-entry"><h2>নতুন আর্থিক লেনদেন</h2><p class="muted small">Hand Cash, Bank বা Investment-এর প্রাথমিক ব্যালেন্স দিতে Opening balance নির্বাচন করুন। পরবর্তী জমা/উত্তোলন/ব্যয়ও এখানেই যোগ হবে। পুরোনো লেনদেন নিচের Financial Ledger থেকে সংশোধন করুন; DATA Matrix-এর জমা DATA পেজ থেকে সম্পাদনা করুন।</p><form id="transactionForm"><div class="form-grid"><div class="field"><label>লেনদেনের ধরন</label><select name="type"><option value="opening_balance">Opening balance</option><option value="contribution">Member contribution</option><option value="withdrawal">Withdrawal</option><option value="expense">Expense</option><option value="other_income">Other income</option><option value="investment_profit">Investment profit</option><option value="investment_loss">Investment loss</option><option value="transfer">Account transfer</option></select></div><div class="field"><label>Amount (৳)</label><input name="amount" type="number" min=".01" step=".01" required></div><div class="field"><label>তারিখ</label><input name="date" type="date" value="2027-01-01" min="2027-01-01" max="2031-12-31" required></div><div class="field"><label>Account</label><select name="account"><option value="cash">Cash</option><option value="bank">Bank</option><option value="investment">Investment</option></select></div><div class="field"><label>Transfer destination (transfer হলে)</label><select name="destination"><option value="bank">Bank</option><option value="cash">Cash</option><option value="investment">Investment</option></select></div><div class="field"><label>সদস্য (ঐচ্ছিক; Contribution-এ বাধ্যতামূলক)</label><select name="member_id" id="transactionMember"><option value="">Select member</option></select></div><div class="field"><label>বিবরণ</label><input name="description" required></div><div class="field"><label>Reference No</label><input name="reference_no"></div></div><div class="form-actions"><button type="submit">লেনদেন সংরক্ষণ</button></div></form></section><section class="section"><h2>মাসিক প্রমাণপত্র</h2><p>মাস নির্বাচন করে Proof পেজে এক বা একাধিক ছবি/PDF Drop অথবা Browse করে আপলোড করুন।</p></section><section class="section"><h2>নোটিশ প্রকাশ</h2><form id="noticeForm"><div class="form-grid"><div class="field"><label>শিরোনাম</label><input name="title" required maxlength="180"></div><div class="field"><label>ধরন</label><select name="type"><option value="general">সাধারণ</option><option value="meeting">সভা</option><option value="reminder">স্মরণবার্তা</option></select></div><div class="field"><label>সভা হলে তারিখ ও সময়</label><input name="meeting_at" type="datetime-local"></div></div><div class="field" style="margin-top:12px"><label>বিস্তারিত</label><textarea name="body" required maxlength="5000"></textarea></div><div class="form-actions"><button type="submit">সবার জন্য প্রকাশ</button></div></form></section><section class="section"><h2>প্রকাশিত নোটিশ সম্পাদনা</h2><div id="adminNoticeEditor" class="list">লোড হচ্ছে…</div></section><section class="section"><h2>Pending Google Form registrations</h2><div id="pendingMembers" class="list"></div></section><section class="section"><h2>Pending website signups</h2><p class="muted small">সদস্যরা নিজেরা অ্যাকাউন্ট তৈরি করলে এখানে দেখা যাবে। Google Form-এর সঙ্গে একই Email মিললে Super Admin Approval-এর পর সদস্য Login করতে পারবে। Email Verification আলাদা করে করতে হবে না।</p><div id="pendingSignups" class="list">'+empty("লোড হচ্ছে…")+'</div></section><section class="section"><h2>Pending profile changes</h2><div id="pendingRequests" class="list">'+empty("লোড হচ্ছে…")+'</div></section><section class="section"><h2>Pending private ID documents</h2><div id="pendingDocuments" class="list">'+empty("লোড হচ্ছে…")+'</div></section><section class="section"><h2>সদস্য তালিকা</h2><div id="adminMembers" class="table-wrap"></div></section><section class="section" id="financial-ledger"><h2>সাম্প্রতিক লেনদেন</h2><div id="adminTransactions" class="table-wrap"></div></section>');
 const auditSection=document.createElement("section");
 auditSection.className="section";
 auditSection.innerHTML='<h2>Admin Change Audit</h2><div class="form-actions"><button type="button" id="toggleAdminChangeAudit" aria-expanded="false">'+t("পরিবর্তনের ইতিহাস দেখুন · সর্বশেষ ৫০টি","View change history · latest 50")+'</button></div><div id="adminChangeAudit" class="table-wrap" hidden></div>';
 document.getElementById("pageContent").append(auditSection);
 const [membersResult,signupResult,txResult,pendingResult,noticeRowsResult]=await Promise.all([
  supabase.from("members").select("id,member_no,full_name,phone,email,status,monthly_contribution,contribution_start_date,auth_user_id").order("member_no"),
  supabase.from("profiles").select("id,full_name,email,email_verified_at,role,created_at").in("role",["pending","rejected"]).order("created_at",{ascending:false}),
  supabase.from("financial_transactions").select("id,transaction_date,transaction_type,account_type,direction,amount,description,reference_no,transfer_group_id").order("transaction_date",{ascending:false}).limit(100),
  supabase.from("profile_change_requests").select("id,member_id,submitted_by,requested_changes,requested_photo_path,created_at,members(full_name,member_no)").eq("status","pending").order("created_at"),
  supabase.from("notices").select("id,title,body,notice_type,meeting_at,published,created_at").order("created_at",{ascending:false}).limit(50)
 ]);
 const {data:members,error:mErr}=membersResult;if(mErr)throw mErr;
 const {data:signupProfiles,error:signupError}=signupResult;if(signupError)throw signupError;
 const linkedAuthIds=members.map(m=>m.auth_user_id).filter(Boolean);
 const {data:loginProfiles,error:loginProfilesError}=linkedAuthIds.length
  ?await supabase.from("profiles").select("id,email").in("id",linkedAuthIds)
  :{data:[],error:null};
 if(loginProfilesError)throw loginProfilesError;
 const loginEmailByUserId=new Map((loginProfiles||[]).map(p=>[p.id,p.email]));
 const loginMemberSelect=document.getElementById("loginAccountMember");
 members.filter(m=>m.status==="active").forEach(m=>{const option=document.createElement("option");option.value=m.id;option.textContent=(m.member_no||"")+" · "+m.full_name+(m.auth_user_id?" · Account linked":" · No account");loginMemberSelect.append(option)});
 loginMemberSelect.addEventListener("change",()=>{const selected=members.find(m=>m.id===loginMemberSelect.value);document.getElementById("loginAccountEmail").value=(selected?.auth_user_id?loginEmailByUserId.get(selected.auth_user_id):"")||selected?.email||""});
 document.getElementById("loginAccountForm").addEventListener("submit",async event=>{
  event.preventDefault();
  const member_id=loginMemberSelect.value,email=document.getElementById("loginAccountEmail").value.trim().toLowerCase();
  if(!member_id||!email){toast("সদস্য ও Email নির্বাচন করুন।");return}
  if(!confirm("নির্বাচিত Active member-এর Login Account তৈরি/Temporary Password সেট করবেন?"))return;
  const button=document.getElementById("loginAccountButton");button.disabled=true;button.textContent="তৈরি হচ্ছে…";
  const {data,error}=await supabase.functions.invoke("create-member-login",{body:{member_id,email}});
  if(error){toast(data?.error||error.message);button.disabled=false;button.textContent="Login ID তৈরি / Temporary Password সেট";return}
  const result=document.getElementById("loginAccountResult");
  result.innerHTML='<article class="notice"><strong>Login Account প্রস্তুত</strong><p>Member: '+esc(data.member_no||"")+'</p><p>Email: '+esc(data.email)+'</p><label>Temporary Password — এখনই কপি করে নিরাপদে সদস্যকে দিন</label><input id="generatedMemberPassword" type="text" readonly value="'+esc(data.temporary_password)+'"><button type="button" id="copyMemberPassword">Password কপি করুন</button><p class="muted small">নিরাপত্তার জন্য এই Password পরে আর দেখানো হবে না। সদস্য Login করে Profile থেকে Password পরিবর্তন করবে।</p></article>';
  document.getElementById("copyMemberPassword").addEventListener("click",async()=>{const value=document.getElementById("generatedMemberPassword").value;try{await navigator.clipboard.writeText(value);toast("Temporary Password কপি হয়েছে।")}catch{document.getElementById("generatedMemberPassword").select();toast("Password select করা হয়েছে—Ctrl+C চাপুন।")}});
  toast(data.account_action==="created"?"Login Account তৈরি হয়েছে।":"আগের unused Account-এর Password সেট হয়েছে।");
  button.disabled=false;button.textContent="Login ID তৈরি / Temporary Password সেট";
 });
 const signupBox=document.getElementById("pendingSignups");
 if(signupBox){
  signupBox.innerHTML=signupProfiles.length?signupProfiles.map(p=>{
   const match=members.find(m=>m.email&&p.email&&m.email.trim().toLowerCase()===p.email.trim().toLowerCase()&&["pending","active"].includes(m.status)&&(!m.auth_user_id||m.auth_user_id===p.id));
   const status=p.role==="rejected"?"Rejected":"Pending";
   const actions=p.role==="rejected"
    ?'<button type="button" data-signup-action="reopen" data-user-id="'+esc(p.id)+'">Reopen</button>'
    :'<button type="button" data-signup-action="approve" data-user-id="'+esc(p.id)+'" '+(match?'':'disabled')+'>Approve &amp; Activate</button><button class="danger" type="button" data-signup-action="reject" data-user-id="'+esc(p.id)+'">Reject</button>';
   return '<article class="list-item"><div class="row"><strong>'+esc(p.full_name||"New signup")+'</strong><span class="pill">'+status+'</span></div><p>'+esc(p.email||"Email missing")+'</p><small>'+esc(new Date(p.created_at).toLocaleString())+'</small><p class="muted small">'+(match?'Matched member: '+esc(match.member_no||"No ID")+' · '+esc(match.full_name)+' ('+esc(match.status)+')':'কোনো মিল পাওয়া Member/Google Form record নেই। Google Form-এর ইমেইল আগে যাচাই করুন।')+' · '+(p.email_verified_at?'Email verified':'Email not verified — Super Admin approval will enable login')+'</p><div class="row">'+actions+'</div></article>';
  }).join(""):empty("কোনো website signup pending নেই।");
  signupBox.querySelectorAll("[data-signup-action]").forEach(button=>button.addEventListener("click",async()=>{
   const action=button.dataset.signupAction,user_id=button.dataset.userId;
   if(action==="approve"&&!confirm("এই ইমেইলের Google Form/member record Active করে Login অনুমোদন করবেন?"))return;
   if(action==="reject"&&!confirm("এই signup আবেদন Reject করবেন?"))return;
   button.disabled=true;
   const {data,error}=await supabase.functions.invoke("review-member-signup",{body:{action,user_id}});
   if(error){toast(data?.error||error.message);button.disabled=false;return}
   toast(action==="approve"?"সদস্য Active এবং Login অনুমোদিত হয়েছে।":action==="reject"?"Signup Reject করা হয়েছে।":"Signup আবার Pending করা হয়েছে।");
   renderAdmin();
  }));
 }
 const pendingMembers=members.filter(m=>m.status==="pending");
 const pendingBox=document.getElementById("pendingMembers");
 if(pendingBox){
  pendingBox.innerHTML=pendingMembers.length?pendingMembers.map(m=>{
   const hasSignup=signupProfiles.some(p=>p.role==="pending"&&p.email&&m.email&&p.email.trim().toLowerCase()===m.email.trim().toLowerCase());
   return '<article class="list-item"><div class="row"><strong>'+esc(m.member_no||"New applicant")+' · '+esc(m.full_name||"নাম পাওয়া যায়নি")+'</strong><span class="pill">Pending · Google Form</span></div><p class="muted small">'+esc(m.phone||"")+' '+esc(m.email||"")+'</p><p class="muted small">'+(hasSignup?'Website signup পাওয়া গেছে—উপরের Pending website signups অংশ থেকে অনুমোদন করুন।':'Approval-এর পর Admin Login Account তৈরি করে দিতে পারবেন; সদস্য চাইলে নিজেও Signup করতে পারবেন।')+'</p><a class="button secondary" href="member-profile.html?id='+encodeURIComponent(m.id)+'">প্রোফাইল দেখুন</a></article>';
  }).join(""):empty("কোনো Pending Google Form registration নেই।");
 }
 const memberSelect=document.getElementById("transactionMember");
 members.forEach(m=>{const o=document.createElement("option");o.value=m.id;o.textContent=(m.member_no||"")+(m.member_no?" · ":"")+m.full_name;memberSelect.append(o)});
 document.getElementById("adminMembers").innerHTML='<table><thead><tr><th>Member ID</th><th>Name</th><th>Status</th><th>Monthly</th><th>Start</th><th>Login link</th><th>Action</th></tr></thead><tbody>'+members.map(m=>'<tr><td>'+esc(m.member_no||"—")+'</td><td>'+esc(m.full_name)+'</td><td>'+esc(m.status)+'</td><td>'+esc(m.monthly_contribution?money(m.monthly_contribution):"৳2,000 (default)")+'</td><td>'+esc(m.contribution_start_date||"—")+'</td><td>'+((m.auth_user_id)?'<span class="pill">Linked</span>':'<span class="pill">Not linked</span>')+'</td><td><button type="button" class="danger" data-remove-member="'+esc(m.id)+'" data-member-no="'+esc(m.member_no||"")+'" data-member-name="'+esc(m.full_name||"")+'">Remove Member</button></td></tr>').join("")+'</tbody></table>';
 document.querySelectorAll("[data-remove-member]").forEach(button=>button.addEventListener("click",async()=>{
  const memberId=button.dataset.removeMember,memberNo=button.dataset.memberNo,memberName=button.dataset.memberName;
  if(!memberId||!memberNo){toast("Member ID পাওয়া যায়নি; Remove বন্ধ রাখা হয়েছে।",true);return}
  button.disabled=true;
  try{
   const previewResult=await supabase.functions.invoke("remove-member",{body:{action:"preview",member_id:memberId}});
   if(previewResult.error||!previewResult.data?.success){
    const blockers=previewResult.data?.blockers||[];
    const detail=blockers.map(item=>item.message+" ("+item.count+")").join("\n");
    alert((previewResult.data?.error||"সদস্য মুছে ফেলা যাবে না।")+(detail?"\n"+detail:""));
    button.disabled=false;return;
   }
   const preview=previewResult.data;
   if(!preview.can_remove){
    const blockers=preview.blockers||[];
    const detail=blockers.map(item=>item.message+" ("+item.count+")").join("\n");
    const cannotDisable=blockers.some(item=>["SUPER_ADMIN","SHARED_AUTH","UNLINKED_LOGIN"].includes(item.code));
    if(cannotDisable){
     alert("নিরাপত্তার কারণে এই Account Disable-ও করা যাচ্ছে না। আগে Account link/Role সমস্যা সমাধান করুন।\n"+detail);
     button.disabled=false;return;
    }
    const disableConfirm=confirm("Hard Delete নিরাপদ নয় — সংরক্ষণযোগ্য হিসাব বা Shared record পাওয়া গেছে।\n\nবিকল্প: Login বন্ধ করে Member Info, Storage ও সব হিসাব রেখে দেওয়া হবে।\n\nকারণ:\n"+detail+"\n\nLogin Disable করবেন?");
    if(!disableConfirm){button.disabled=false;return}
    const disableTyped=prompt("দ্বিতীয় যাচাই — Login বন্ধ করতে Member ID হুবহু লিখুন:\n"+memberNo);
    if(String(disableTyped||"").trim()!==memberNo){toast("Member ID মেলেনি। Disable বাতিল হয়েছে।",true);button.disabled=false;return}
    const disabled=await supabase.functions.invoke("remove-member",{body:{action:"disable",member_id:memberId,confirmation:disableTyped}});
    if(disabled.error||!disabled.data?.success){
     toast(disabled.data?.error||disabled.error?.message||"Login Disable সম্পন্ন হয়নি।",true);
     await renderAdmin();return;
    }
    toast(memberNo+" · Login বন্ধ হয়েছে; সদস্যের তথ্য ও হিসাব সংরক্ষিত আছে।");
    await renderAdmin();return;
   }
   const firstConfirm=confirm("প্রথম যাচাই — "+memberName+" ("+memberNo+")\n\nএই সদস্যের Login বন্ধ হবে এবং ব্যক্তিগত তথ্য, Member record ও ব্যক্তিগত Storage file স্থায়ীভাবে মুছে যাবে।\n\nমুছে ফেলার ফাইল: "+String(preview.file_count||0)+"টি\nআর্থিক লেনদেন: ০\n\nআপনি কি এগোতে চান?");
   if(!firstConfirm){button.disabled=false;return}
   const typed=prompt("দ্বিতীয় যাচাই — নিশ্চিত করতে নিচের Member ID হুবহু লিখুন:\n"+memberNo);
   if(String(typed||"").trim()!==memberNo){toast("Member ID মেলেনি। Delete বাতিল হয়েছে।",true);button.disabled=false;return}
   const result=await supabase.functions.invoke("remove-member",{body:{action:"remove",member_id:memberId,confirmation:typed}});
   if(result.error||!result.data?.success){
    toast(result.data?.error||result.error?.message||"Remove সম্পন্ন হয়নি।",true);
    await renderAdmin();return;
   }
   toast(memberNo+" · "+memberName+" সম্পূর্ণভাবে Remove হয়েছে।");
   await renderAdmin();
  }catch(error){
   console.error("Member removal failed",error);
   toast(error.message||"Member remove failed.",true);
   await renderAdmin();
  }
  finally{
   const current=document.querySelector('[data-remove-member="'+CSS.escape(memberId)+'"]');
   if(current)current.disabled=false;
  }
 }));
 const tx=txResult;
 const txBox=document.getElementById("adminTransactions");
 if(tx.error)txBox.innerHTML=empty(tx.error.message);
 else if(!tx.data.length)txBox.innerHTML=empty("এখনো কোনো লেনদেন নেই।");
 else{
  txBox.innerHTML='<form id="adminTransactionEditForm"><table><thead><tr><th>Date</th><th>Type</th><th>Account</th><th>Flow</th><th>Amount</th><th>Description</th><th>Editing</th></tr></thead><tbody>'+tx.data.map(x=>{
   const locked=x.transaction_type==="transfer"||Boolean(x.transfer_group_id)||String(x.reference_no||"").startsWith("FFV_MATRIX|");
   const reason=x.transaction_type==="transfer"||x.transfer_group_id?"Transfer pair locked":String(x.reference_no||"").startsWith("FFV_MATRIX|")?"Edit from DATA":"Editable";
   return '<tr data-transaction-row="'+esc(x.id)+'"><td>'+(locked?esc(x.transaction_date):'<input type="date" name="date" min="2027-01-01" max="2031-12-31" value="'+esc(x.transaction_date)+'" data-current="'+esc(x.transaction_date)+'">')+'</td><td>'+esc(x.transaction_type)+'</td><td>'+esc(x.account_type)+'</td><td>'+esc(x.direction)+'</td><td>'+(locked?money(x.amount):'<input type="number" name="amount" min=".01" step=".01" value="'+Number(x.amount)+'" data-current="'+Number(x.amount)+'">')+'</td><td>'+(locked?esc(x.description||""):'<input type="text" name="description" maxlength="500" value="'+esc(x.description||"")+'" data-current="'+esc(x.description||"")+'">')+'</td><td><span class="pill">'+reason+'</span><input type="hidden" name="id" value="'+esc(x.id)+'"></td></tr>';
  }).join("")+'</tbody></table><div class="form-actions"><button type="submit" id="saveAdminTransactions">Save Changes</button><span id="adminTransactionStatus" class="muted small"></span></div></form>';
  document.getElementById("adminTransactionEditForm").addEventListener("submit",async event=>{
   event.preventDefault();
   const changes=[];
   for(const row of txBox.querySelectorAll("[data-transaction-row]")){
    const amount=row.querySelector('[name="amount"]'),date=row.querySelector('[name="date"]'),description=row.querySelector('[name="description"]');
    if(!amount||!date||!description)continue;
    const next={id:row.querySelector('[name="id"]').value,amount:Number(amount.value),transaction_date:date.value,description:description.value.trim()};
    if(next.amount!==Number(amount.dataset.current)||next.transaction_date!==date.dataset.current||next.description!==description.dataset.current)changes.push(next);
   }
   if(!changes.length){toast("কোনো পরিবর্তন করা হয়নি।");return}
   if(changes.some(x=>!(x.amount>0)||!Number.isFinite(x.amount)||!x.transaction_date||x.transaction_date<"2027-01-01"||x.transaction_date>"2031-12-31")){toast("Amount ও Date অবশ্যই ১ জানুয়ারি ২০২৭–৩১ ডিসেম্বর ২০৩১-এর মধ্যে হতে হবে।",true);return}
   const button=document.getElementById("saveAdminTransactions"),status=document.getElementById("adminTransactionStatus");
   button.disabled=true;status.textContent="সংরক্ষণ হচ্ছে…";
   const {data,error}=await supabase.rpc("correct_financial_transactions",{p_idempotency_key:crypto.randomUUID(),p_changes:changes});
   if(error){status.textContent="Save হয়নি।";toast(error.message,true);button.disabled=false;return}
   status.textContent=(data?.saved||changes.length)+"টি লেনদেন সংশোধন হয়েছে।";
   toast("লেনদেনের সংশোধন সংরক্ষিত হয়েছে।");renderAdmin();
  });
 }
 const pending=pendingResult;
 const pBox=document.getElementById("pendingRequests");
 if(pending.error)pBox.textContent=pending.error.message;
 else if(!pending.data.length)pBox.innerHTML=empty("কোনো Pending request নেই।");
 else{
  pBox.innerHTML=pending.data.map(r=>'<article class="list-item request"><strong>'+esc(r.members?.member_no||"")+' '+esc(r.members?.full_name||"Member")+'</strong><small>'+esc(new Date(r.created_at).toLocaleString())+'</small><pre>'+esc(JSON.stringify(r.requested_changes,null,2))+'</pre><div id="photo-'+esc(r.id)+'"></div><div class="row"><button data-approve="'+esc(r.id)+'">Approve</button><button class="danger" data-reject="'+esc(r.id)+'">Reject</button></div></article>').join("");
  for(const r of pending.data){if(r.requested_photo_path){const {data:u}=await supabase.storage.from("member-profile-photos").createSignedUrl(r.requested_photo_path,3600);if(u?.signedUrl)document.getElementById("photo-"+r.id).innerHTML='<a href="'+esc(u.signedUrl)+'" target="_blank" rel="noopener"><img class="private-doc-thumb" src="'+esc(u.signedUrl)+'" alt="Pending profile photo preview"></a>'}}
  document.querySelectorAll("[data-approve],[data-reject]").forEach(b=>b.addEventListener("click",async()=>{const approved=b.hasAttribute("data-approve"),id=approved?b.dataset.approve:b.dataset.reject;const note=prompt("Admin note (optional):")||null;const {error}=await supabase.rpc("review_profile_change_request",{p_request_id:id,p_approved:approved,p_admin_note:note});if(error)toast(error.message);else{toast(approved?"Request approved.":"Request rejected.");renderAdmin()}}));
 }
 await renderPendingPrivateDocuments();
 const auditBox=document.getElementById("adminChangeAudit");
 const auditToggle=document.getElementById("toggleAdminChangeAudit");
 let auditLoaded=false;
 auditToggle?.addEventListener("click",async()=>{
  if(!auditBox)return;
  const opening=auditBox.hidden;
  auditBox.hidden=!opening;
  auditToggle.setAttribute("aria-expanded",String(opening));
  auditToggle.textContent=opening?"Audit বন্ধ করুন":"Audit দেখুন · সর্বশেষ ৫০টি";
  if(!opening||auditLoaded)return;
  auditToggle.disabled=true;
  auditBox.innerHTML=empty(t("পরিবর্তনের ইতিহাস লোড হচ্ছে…","Loading change history…"));
  try{
   const {data:auditRows,error:auditError}=await supabase.from("admin_change_audit").select("id,table_name,record_id,operation,old_record,new_record,changed_by,changed_at").order("changed_at",{ascending:false}).limit(50);
   if(auditError)throw auditError;
   if(!auditRows?.length)auditBox.innerHTML=empty(t("এখনো কোনো অ্যাডমিন পরিবর্তনের রেকর্ড নেই।","No admin change records yet."));
   else auditBox.innerHTML='<table><thead><tr><th>সময়</th><th>Table</th><th>Action</th><th>Record</th><th>Changed fields / Details</th><th>Actor</th></tr></thead><tbody>'+auditRows.map(a=>{
    const before=a.old_record||{},after=a.new_record||{};
    const keys=[...new Set([...Object.keys(before),...Object.keys(after)])].filter(key=>JSON.stringify(before[key])!==JSON.stringify(after[key]));
    const diff=Object.fromEntries(keys.map(key=>[key,{before:before[key]??null,after:after[key]??null}]));
    const details=keys.length?diff:(a.operation==="INSERT"?after:before);
    return '<tr><td>'+esc(new Date(a.changed_at).toLocaleString())+'</td><td>'+esc(a.table_name)+'</td><td>'+esc(a.operation)+'</td><td>'+esc(a.record_id||"—")+'</td><td><details><summary>'+esc(keys.slice(0,6).join(", ")||"Record details")+'</summary><pre>'+esc(JSON.stringify(details,null,2))+'</pre></details></td><td>'+esc(a.changed_by||"System / Service")+'</td></tr>';
   }).join("")+'</tbody></table>';
   auditLoaded=true;
  }catch(error){auditBox.innerHTML=empty(t("পরিবর্তনের ইতিহাস লোড করা যায়নি: ","Could not load change history: ")+(error.message||"Unknown error"))}
  finally{auditToggle.disabled=false}
 });
 document.getElementById("transactionForm").addEventListener("submit",async e=>{
  e.preventDefault();
  const d=new FormData(e.currentTarget);
  const type=String(d.get("type")||"");
  const amount=Number(d.get("amount"));
  const account=String(d.get("account")||"");
  const date=String(d.get("date")||"");
  const memberId=d.get("member_id")||null;
  const desc=String(d.get("description")||"").trim();
  const referenceNo=String(d.get("reference_no")||"").trim()||null;
  const destination=type==="transfer"?String(d.get("destination")||""):null;
  if(!(amount>0)||!Number.isFinite(amount)){toast("Amount অবশ্যই 0-এর বেশি হতে হবে।",true);return}
  if(!date){toast("লেনদেনের তারিখ দিতে হবে।",true);return}
  if(type==="opening_balance"&&date!=="2027-01-01"){toast("Opening balance-এর তারিখ ১ জানুয়ারি ২০২৭ হতে হবে।",true);return}
  if(type!=="opening_balance"&&(date<"2027-01-01"||date>"2031-12-31")){toast("লেনদেনের তারিখ ১ জানুয়ারি ২০২৭–৩১ ডিসেম্বর ২০৩১-এর মধ্যে হতে হবে।",true);return}
  if(type==="contribution"&&!memberId){toast("Contribution-এর জন্য সদস্য নির্বাচন করো।",true);return}
  if(type==="transfer"&&(!destination||account===destination)){toast("Source ও destination account আলাদা হতে হবে।",true);return}
  const direction=type==="transfer"?"out":(["withdrawal","expense","investment_loss"].includes(type)?"out":"in");
  const button=e.currentTarget.querySelector('button[type="submit"]');
  if(button)button.disabled=true;
  const {error}=await supabase.rpc("post_financial_transaction",{
   p_idempotency_key:crypto.randomUUID(),
   p_transaction_type:type,
   p_amount:amount,
   p_transaction_date:date,
   p_account_type:account,
   p_direction:direction,
   p_member_id:memberId,
   p_description:desc||null,
   p_reference_no:referenceNo,
   p_category:null,
   p_project_name:null,
   p_destination_account_type:destination
  });
  if(error){
   toast(error.message,true);
   if(button)button.disabled=false;
   return;
  }
  toast("লেনদেন সংরক্ষিত হয়েছে।");
  renderAdmin();
 });
 document.getElementById("noticeForm").addEventListener("submit",async e=>{e.preventDefault();const d=new FormData(e.currentTarget),type=d.get("type"),meeting=d.get("meeting_at");if(type==="meeting"&&!meeting){toast("সভা হলে সময় দিতে হবে।");return}const {error}=await supabase.from("notices").insert({title:d.get("title"),body:d.get("body"),notice_type:type,meeting_at:meeting?new Date(meeting).toISOString():null,published:true,published_at:new Date().toISOString(),created_by:access.session.user.id});if(error)toast(error.message);else{toast("নোটিশ প্রকাশ হয়েছে।");renderAdmin()}});
 const noticeRows=noticeRowsResult;
 const noticeEditor=document.getElementById("adminNoticeEditor");
 if(noticeRows.error)noticeEditor.innerHTML=empty(noticeRows.error.message);
 else if(!noticeRows.data.length)noticeEditor.innerHTML=empty("এখনো কোনো নোটিশ তৈরি হয়নি।");
 else{
  const toLocalDateTime=value=>{if(!value)return "";const d=new Date(value),pad=n=>String(n).padStart(2,"0");return d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate())+"T"+pad(d.getHours())+":"+pad(d.getMinutes())};
  noticeEditor.innerHTML='<form id="noticeEditForm">'+noticeRows.data.map(n=>'<article class="notice-edit-row" data-notice-row><input type="hidden" name="id" value="'+esc(n.id)+'"><div class="field"><label>Title</label><input name="title" maxlength="180" required value="'+esc(n.title)+'"></div><div class="field"><label>Type</label><select name="notice_type"><option value="general" '+(n.notice_type==="general"?"selected":"")+'>General</option><option value="meeting" '+(n.notice_type==="meeting"?"selected":"")+'>Meeting</option><option value="reminder" '+(n.notice_type==="reminder"?"selected":"")+'>Reminder</option></select></div><div class="field"><label>Meeting date/time</label><input name="meeting_at" type="datetime-local" value="'+esc(toLocalDateTime(n.meeting_at))+'"></div><div class="field"><label>Body</label><textarea name="body" rows="3" maxlength="5000" required>'+esc(n.body)+'</textarea></div><label class="inline-check"><input name="published" type="checkbox" '+(n.published?"checked":"")+'> Published</label></article>').join("")+'<div class="form-actions"><button type="submit" id="saveNoticeChanges">Save Changes</button><span id="noticeEditStatus" class="muted small"></span></div></form>';
  document.getElementById("noticeEditForm").addEventListener("submit",async event=>{
   event.preventDefault();
   const changes=[...noticeEditor.querySelectorAll("[data-notice-row]")].map(row=>{
    const meeting=row.querySelector('[name="meeting_at"]').value;
    return {id:row.querySelector('[name="id"]').value,title:row.querySelector('[name="title"]').value.trim(),body:row.querySelector('[name="body"]').value.trim(),notice_type:row.querySelector('[name="notice_type"]').value,meeting_at:meeting?new Date(meeting).toISOString():null,published:row.querySelector('[name="published"]').checked};
   });
   if(changes.some(item=>!item.title||!item.body||(item.notice_type==="meeting"&&!item.meeting_at))){toast("Title, Body এবং Meeting হলে date/time দিতে হবে।",true);return}
   const button=document.getElementById("saveNoticeChanges"),status=document.getElementById("noticeEditStatus");
   button.disabled=true;status.textContent="সংরক্ষণ হচ্ছে…";
   const {data,error}=await supabase.rpc("save_notice_updates",{p_changes:changes});
   if(error){status.textContent="Save হয়নি।";toast(error.message,true);button.disabled=false;return}
   status.textContent=(data?.saved||changes.length)+"টি নোটিশ Save হয়েছে।";
   toast("নোটিশের পরিবর্তন সংরক্ষিত হয়েছে।");renderAdmin();
  });
 }
}
async function renderPage(){
 try{
  if(page==="dashboard")await renderDashboard();
  else if(page==="personal-due")await renderDue();
  else if(page==="member-info")await renderMembers();
  else if(page==="proof")await renderProofs();
  else if(page==="member")await renderProfile();
  else if(page==="admin")await renderAdmin();
  else if(page==="payment")await renderPayment();
 }catch(error){console.error(error);setPage('<h1>তথ্য লোড করা যায়নি</h1><div class="error">'+esc(error.message||"Unknown error")+'</div><p class="muted">Supabase connection, permissions and table setup পরীক্ষা করো।</p>')}
}
access=await requireRole(page==="admin"?["super_admin"]:["super_admin","member"]);
if(access){shell();await loadHeaderIdentity();await renderPage()}
