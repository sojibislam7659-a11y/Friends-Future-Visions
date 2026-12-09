import { BRAND_LOGO_SVG } from "./brand-logo.js";
document.getElementById("signupBrandLogo").innerHTML = BRAND_LOGO_SVG;
import "./password-visibility.js";
import {supabase,supabaseReady} from "./supabase-client.js";
const form=document.getElementById("signupForm"),button=document.getElementById("signupButton"),message=document.getElementById("message");
let lang="bn";try{lang=localStorage.getItem("ffv-lang")==="en"?"en":"bn"}catch{}
const copy={
 bn:{title:"নিজের অ্যাকাউন্ট তৈরি করুন",intro:"Google Form-এ দেওয়া একই ইমেইল ব্যবহার করুন। ইমেইল যাচাই এবং সুপার অ্যাডমিনের অনুমোদন না হওয়া পর্যন্ত ওয়েবসাইটে প্রবেশ করা যাবে না।",name:"আপনার নাম",email:"ইমেইল",password:"পাসওয়ার্ড",confirm:"পাসওয়ার্ড আবার লিখুন",create:"অ্যাকাউন্ট তৈরি করুন",note:"ইমেইলটি Google Form/সদস্য রেকর্ডের ইমেইলের সঙ্গে মিলতে হবে। ভুল ইমেইল দিয়ে অ্যাকাউন্ট খুললে সুপার অ্যাডমিন সেটি অনুমোদন করতে পারবেন না। পাসওয়ার্ড শুধু Supabase Auth-এ নিরাপদভাবে সংরক্ষিত হবে।",existing:"আগে থেকেই অ্যাকাউন্ট আছে? লগইন করুন",toggle:"English",required:"Login service এখন প্রস্তুত নয়। পরে আবার চেষ্টা করুন।",short:"পাসওয়ার্ড কমপক্ষে ১২ অক্ষরের হতে হবে।",mismatch:"দুটি পাসওয়ার্ড এক নয়।",busy:"অ্যাকাউন্ট তৈরি হচ্ছে…",failed:"অ্যাকাউন্ট তৈরি করা যায়নি। ইমেইলটি আগে ব্যবহার করা হয়েছে কি না বা তথ্য ঠিক আছে কি না পরীক্ষা করুন।",sent:"অ্যাকাউন্টের আবেদন তৈরি হয়েছে। আপনার ইমেইলে যাচাইকরণ লিংক পাঠানো হয়েছে (যদি Email Confirmation চালু থাকে)। ইমেইল যাচাইয়ের পর সুপার অ্যাডমিন অনুমোদন করলে লগইন করতে পারবেন।"},
 en:{title:"Create your account",intro:"Use the same email address you provided in the Google Form. Website access is available only after email verification and Super Admin approval.",name:"Your name",email:"Email address",password:"Password",confirm:"Re-enter password",create:"Create account",note:"Your email must match the address in your Google Form/member record. The Super Admin cannot approve an account created with the wrong email. Your password is stored securely by Supabase Auth only.",existing:"Already have an account? Sign in",toggle:"বাংলা",required:"The login service is not ready. Please try again later.",short:"Password must contain at least 12 characters.",mismatch:"The passwords do not match.",busy:"Creating account…",failed:"Could not create the account. Check whether the email is already in use and verify your details.",sent:"Your account request has been created. A verification link has been sent if Email Confirmation is enabled. After verifying your email, the Super Admin must approve your account before you can sign in."}
};
function applyLanguage(){
 const c=copy[lang];document.documentElement.lang=lang;
 document.getElementById("signupTitle").textContent=c.title;document.getElementById("signupIntro").textContent=c.intro;
 document.getElementById("fullNameLabel").textContent=c.name;document.getElementById("emailLabel").textContent=c.email;
 document.getElementById("passwordLabel").textContent=c.password;document.getElementById("confirmPasswordLabel").textContent=c.confirm;
 button.textContent=c.create;document.getElementById("signupSecurityNote").textContent=c.note;
 document.getElementById("existingAccountLink").textContent=c.existing;document.getElementById("languageToggle").textContent=c.toggle;
 document.getElementById("fullName").placeholder=lang==="bn"?"Google Form-এ দেওয়া নাম":"Name used in the Google Form";
 document.getElementById("email").placeholder=lang==="bn"?"আপনার ইমেইল":"Your email address";
 document.getElementById("password").placeholder=lang==="bn"?"কমপক্ষে ১২ অক্ষর":"At least 12 characters";
 document.getElementById("confirmPassword").placeholder=lang==="bn"?"একই পাসওয়ার্ড":"Enter the same password";
}
document.getElementById("languageToggle").addEventListener("click",()=>{lang=lang==="bn"?"en":"bn";try{localStorage.setItem("ffv-lang",lang)}catch{}applyLanguage()});
applyLanguage();
const show=(key)=>{message.textContent=copy[lang][key];message.style.display="block"};
form.addEventListener("submit",async event=>{
 event.preventDefault();
 if(!supabaseReady){show("required");return}
 const fullName=document.getElementById("fullName").value.trim();
 const email=document.getElementById("email").value.trim().toLowerCase();
 const password=document.getElementById("password").value;
 const confirmation=document.getElementById("confirmPassword").value;
 if(password.length<12){show("short");return}
 if(password!==confirmation){show("mismatch");return}
 button.disabled=true;button.textContent=copy[lang].busy;message.style.display="none";
 const {data,error}=await supabase.auth.signUp({
  email,password,
  options:{data:{full_name:fullName},emailRedirectTo:new URL("login.html",location.href).href}
 });
 if(error){show("failed")}
 else{
  if(data.session)await supabase.auth.signOut();
  show("sent");
  form.reset();
 }
 button.disabled=false;button.textContent=copy[lang].create;
});
