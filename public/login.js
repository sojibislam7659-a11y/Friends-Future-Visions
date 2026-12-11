import "./password-visibility.js";
import { BRAND_LOGO_SVG } from "./brand-logo.js";
document.getElementById("loginBrandLogo").innerHTML = BRAND_LOGO_SVG;
import {supabase,supabaseReady} from "./supabase-client.js";
const form=document.getElementById("loginForm"),btn=document.getElementById("loginButton"),msg=document.getElementById("message");
let lang="bn";try{lang=localStorage.getItem("ffv-lang")==="en"?"en":"bn"}catch{}
const copy={
 bn:{brandBn:"ফ্রেন্ডস ফিউচার ভিশন ফরএভার",title:"সদস্য লগইন",intro:"আপনার অনুমোদিত অ্যাকাউন্ট দিয়ে নিরাপদে প্রবেশ করুন।",emailLabel:"ইমেইল ঠিকানা",emailPlaceholder:"আপনার নিবন্ধিত ইমেইল",passwordLabel:"পাসওয়ার্ড",passwordPlaceholder:"আপনার পাসওয়ার্ড",loginButton:"লগইন করুন →",security:"শুধু অনুমোদিত সদস্য ও সুপার অ্যাডমিন প্রবেশ করতে পারবেন",privacy:"আপনার লগইন তথ্য অন্য কারও সঙ্গে শেয়ার করবেন না।",newMember:"নতুন সদস্য?",forgot:"পাসওয়ার্ড ভুলে গেছেন?",resendVerification:"ভেরিফিকেশন ইমেইল পাননি? আবার পাঠান",emailRequired:"আগে আপনার নিবন্ধিত ইমেইল লিখুন।",resetSent:"রিসেট লিংক পাঠানো হয়েছে।",resetTitle:"নতুন পাসওয়ার্ড সেট করুন",resetIntro:"আপনার ইমেইলে পাঠানো ৬ সংখ্যার কোড লিখুন, তারপর নতুন পাসওয়ার্ড দিন।",newPasswordLabel:"নতুন পাসওয়ার্ড",confirmPasswordLabel:"আবার লিখুন",savePassword:"কোড যাচাই করে পাসওয়ার্ড পরিবর্তন করুন",createAccount:"নিজে অ্যাকাউন্ট তৈরি করুন",toggle:"ইংরেজি",checking:"যাচাই হচ্ছে…",service:"লগইন সেবা কনফিগার করা হয়নি।",loginError:"লগইন করা যায়নি। তথ্য যাচাই করে আবার চেষ্টা করুন।",emailNotConfirmed:"আপনার ইমেইল এখনো যাচাই হয়নি। ইনবক্স বা স্প্যাম থেকে সর্বশেষ যাচাইকরণ বা আমন্ত্রণ লিংক খুলে ইমেইল যাচাই করুন।",invalidCredentials:"ইমেইল বা পাসওয়ার্ড সঠিক নয়। আবার যাচাই করুন।",resetRateLimited:"নিরাপত্তার কারণে অল্প সময়ের মধ্যে একাধিক ইমেইল পাঠানো যাচ্ছে না। কিছুক্ষণ অপেক্ষা করে আবার চেষ্টা করুন।",verificationSent:"যদি এই ইমেইলে অসম্পূর্ণ নিবন্ধন থাকে, যাচাইকরণ লিংক পাঠানো হয়েছে। ইনবক্স বা স্প্যাম ফোল্ডার দেখুন।",resendFailed:"যাচাইকরণ ইমেইল পাঠানো যায়নি। ইমেইল ঠিক আছে কি না দেখুন এবং কিছুক্ষণ পর আবার চেষ্টা করুন।",pending:"আপনার অ্যাকাউন্ট এখনো সুপার অ্যাডমিন অনুমোদন করেননি।",rejected:"এই অ্যাকাউন্টের আবেদন অনুমোদিত হয়নি। সুপার অ্যাডমিনের সঙ্গে যোগাযোগ করুন।",pendingVerified:"আপনার ইমেইল যাচাই হয়েছে। এখন সুপার অ্যাডমিনের অনুমোদনের অপেক্ষায় আছেন।",noAccess:"এই অ্যাকাউন্টের কমিটির সদস্য হিসেবে প্রবেশের অনুমতি নেই।"},
 en:{brandBn:"Friends Future Vision Forever",title:"Member Login",intro:"Sign in securely with your approved account.",emailLabel:"Email address",emailPlaceholder:"Your registered email",passwordLabel:"Password",passwordPlaceholder:"Your password",loginButton:"Sign in →",security:"Access is restricted to approved members and the Super Admin.",privacy:"Do not share your login credentials with anyone.",newMember:"New member?",forgot:"Forgot password?",resendVerification:"Didn’t receive the verification email? Resend",emailRequired:"Enter your registered email first.",resetSent:"Recovery code sent.",resetTitle:"Set a new password",resetIntro:"Enter the 6-digit code sent to your email, then choose a new password.",newPasswordLabel:"New password",confirmPasswordLabel:"Confirm new password",savePassword:"Verify code and update password",createAccount:"Create an account",toggle:"বাংলা",checking:"Checking…",service:"Login service is not configured.",loginError:"Unable to sign in. Check your details and try again.",emailNotConfirmed:"Your email is not verified yet. Open the latest verification or invitation link from your Inbox/Spam folder.",invalidCredentials:"The email or password is incorrect. Check your details and try again.",resetRateLimited:"For security, email requests are temporarily rate-limited. Wait a little before trying again.",verificationSent:"If this email has an unverified signup, a verification link has been sent. Check Inbox/Spam.",resendFailed:"Could not resend the verification email. Check the email address and try again later.",pending:"Your account is awaiting Super Admin approval.",rejected:"This application was not approved. Please contact the Super Admin.",pendingVerified:"Your email is verified. Your account is now awaiting Super Admin approval.",noAccess:"This account does not have committee access."}
};
function tr(key){return copy[lang][key]||copy.bn[key]||key}
const bilingual=(bn,en)=>lang==="bn"?bn:en;
function show(key){msg.textContent=tr(key);msg.style.display="block"}
function renderLanguage(){
 document.documentElement.lang=lang;try{localStorage.setItem("ffv-lang",lang)}catch{}
 document.querySelectorAll("[data-i18n]").forEach(node=>{const key=node.dataset.i18n;node.textContent=tr(key)});
 document.querySelectorAll("[data-i18n-placeholder]").forEach(node=>{node.placeholder=tr(node.dataset.i18nPlaceholder)});
 document.getElementById("languageToggle").textContent=tr("toggle");
 document.getElementById("forgotPasswordLink").textContent=tr("forgot");
 document.getElementById("resendVerificationLink").textContent=tr("resendVerification");
 document.getElementById("languageToggle").setAttribute("aria-label",lang==="bn"?"Switch language to English":"বাংলা ভাষায় পরিবর্তন করুন");
 document.getElementById("languageToggle").title=lang==="bn"?"Switch language to English":"বাংলা ভাষায় পরিবর্তন করুন";
 document.querySelectorAll("#resetPanel [data-i18n]").forEach(node=>{node.textContent=tr(node.dataset.i18n)});
 const required=document.getElementById("mandatoryPasswordPanel");
  if(required){
   required.querySelector("h1").textContent=bilingual("প্রথম লগইনে নতুন পাসওয়ার্ড সেট করুন","Set a new password on first sign-in");
   required.querySelector("p").textContent=bilingual("সুপার অ্যাডমিন দেওয়া অস্থায়ী পাসওয়ার্ডের বদলে নিজের নতুন পাসওয়ার্ড সেট করুন।","Replace the temporary password provided by the Super Admin with your own password.");
   required.querySelector('label[for="requiredNewPassword"]').textContent=bilingual("নতুন পাসওয়ার্ড (কমপক্ষে ১২ অক্ষর)","New password (at least 12 characters)");
   required.querySelector('label[for="requiredConfirmPassword"]').textContent=bilingual("নতুন পাসওয়ার্ড আবার লিখুন","Re-enter new password");
   document.getElementById("requiredPasswordButton").textContent=bilingual("পাসওয়ার্ড পরিবর্তন করুন","Change password");
  }
  const mfa=document.getElementById("superAdminMfaPanel");
  if(mfa){
   mfa.querySelector("h1").textContent=bilingual("সুপার অ্যাডমিন নিরাপত্তা যাচাই","Super Admin security verification");
   mfa.querySelector('label[for="mfaCode"]').textContent=bilingual("অথেনটিকেটরের ৬ সংখ্যার কোড","6-digit authenticator code");
   document.getElementById("mfaVerifyButton").textContent=bilingual("যাচাই করে প্রবেশ করুন","Verify and sign in");
   mfa.querySelectorAll(".small").item(mfa.querySelectorAll(".small").length-1).textContent=bilingual("এই QR কোড বা গোপন চাবি কাউকে দেবেন না। সম্ভব হলে নিজের দ্বিতীয় নিরাপদ ডিভাইসেও সংরক্ষণ করুন।","Do not share this QR code or secret key. If possible, store it on a second secure device.");
   document.getElementById("mfaSignOut").textContent=bilingual("লগআউট","Sign out");
  }
  document.title=lang==="bn"?"সদস্য লগইন | Friends Future Vision Forever":"Member Login | Friends Future Vision Forever";
}
document.getElementById("languageToggle").addEventListener("click",()=>{lang=lang==="bn"?"en":"bn";renderLanguage();if(msg.style.display==="block")msg.textContent=msg.dataset.messageKey?tr(msg.dataset.messageKey):msg.textContent});
function showKey(key){msg.dataset.messageKey=key;show(key)}

const resetPanel=document.getElementById("resetPanel"),resetMessage=document.getElementById("resetMessage");
const showResetMessage=text=>{resetMessage.textContent=text;resetMessage.style.display="block"};
const mfaPanel=document.getElementById("superAdminMfaPanel");
const mfaMessage=document.getElementById("mfaMessage");
let activeMfaFactorId=null;
const showMfaMessage=text=>{mfaMessage.textContent=text;mfaMessage.style.display="block"};
const startSuperAdminMfa=async()=>{
 form.hidden=true;resetPanel.hidden=true;mfaPanel.hidden=false;
 document.getElementById("forgotPasswordLink").hidden=true;
 document.getElementById("resendVerificationLink").hidden=true;
 document.querySelector(".security-note").hidden=true;
 document.querySelectorAll(".login > p.small").forEach(node=>node.hidden=true);
 const {data:aal,error:aalError}=await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
 if(aalError){showMfaMessage(aalError.message);return}
 if(aal?.currentLevel==="aal2"){location.replace("dashboard.html");return}
 const {data:factors,error:factorError}=await supabase.auth.mfa.listFactors();
 if(factorError){showMfaMessage(factorError.message);return}
 const totp=factors?.totp||[];
 const verified=totp.find(factor=>factor.status==="verified");
 if(verified){
  activeMfaFactorId=verified.id;
  document.getElementById("mfaQrCode").hidden=true;
  document.getElementById("mfaSecretWrap").hidden=true;
  document.getElementById("mfaInstruction").textContent=bilingual("আপনার অথেনটিকেটর অ্যাপ খুলে বর্তমান ৬ সংখ্যার কোড দিন।","Open your authenticator app and enter the current 6-digit code.");
 }else{
  const unverified=totp.find(factor=>factor.status==="unverified");
  if(unverified){
   const {error}=await supabase.auth.mfa.unenroll({factorId:unverified.id});
   if(error){showMfaMessage(error.message);return}
  }
  const {data:enrolled,error:enrollError}=await supabase.auth.mfa.enroll({
   factorType:"totp",
   friendlyName:"Friends Future Vision Super Admin"
  });
  if(enrollError||!enrolled?.id||!enrolled?.totp?.qr_code){
   showMfaMessage(enrollError?.message||"Authenticator setup could not start.");return;
  }
  activeMfaFactorId=enrolled.id;
  document.getElementById("mfaQrCode").src=enrolled.totp.qr_code;
  document.getElementById("mfaQrCode").hidden=false;
  document.getElementById("mfaSecret").textContent=enrolled.totp.secret||"";
  document.getElementById("mfaSecretWrap").hidden=false;
  document.getElementById("mfaInstruction").textContent=bilingual("Google Authenticator, Microsoft Authenticator বা অন্য TOTP অ্যাপ দিয়ে QR কোড স্ক্যান করুন। তারপর ৬ সংখ্যার কোড দিন।","Scan the QR code with Google Authenticator, Microsoft Authenticator, or another TOTP app. Then enter the 6-digit code.");
 }
 document.getElementById("mfaCode").focus();
};
document.getElementById("forgotPasswordLink").addEventListener("click",async event=>{
 event.preventDefault();if(!supabaseReady)return;
 const email=document.getElementById("email").value.trim().toLowerCase();
 if(!email){msg.textContent=tr("emailRequired");msg.style.display="block";document.getElementById("email").focus();return}
 const link=document.getElementById("forgotPasswordLink");link.style.pointerEvents="none";
 try{
  const {error}=await supabase.auth.resetPasswordForEmail(email,{redirectTo:new URL("login.html",location.href).href});
  if(error?.code==="over_email_send_rate_limit")showKey("resetRateLimited");
  else if(error)showKey("loginError");
  else{
   form.hidden=true;
   document.getElementById("resendVerificationLink").hidden=true;
   link.hidden=true;
   resetPanel.hidden=false;
   resetMessage.textContent=lang==="bn"?bilingual("আপনার ইমেইলে ৬ সংখ্যার পুনরুদ্ধার কোড পাঠানো হয়েছে। ইনবক্স বা স্প্যাম দেখুন।","A 6-digit recovery code has been sent to your email. Check Inbox or Spam."):"A 6-digit recovery code has been sent if this email has an account. Check Inbox/Spam.";
   resetMessage.style.display="block";
   document.getElementById("recoveryCode").focus();
  }
 }catch(error){showKey("loginError")}
 finally{link.style.pointerEvents=""}
});
document.getElementById("resendVerificationLink").addEventListener("click",async event=>{
 event.preventDefault();
 if(!supabaseReady)return;
 const email=document.getElementById("email").value.trim().toLowerCase();
 if(!email){msg.textContent=tr("emailRequired");msg.style.display="block";document.getElementById("email").focus();return}
 const link=document.getElementById("resendVerificationLink");
 if(link.dataset.busy==="true")return;
 link.dataset.busy="true";link.style.pointerEvents="none";
 try{
  const {error}=await supabase.auth.resend({type:"signup",email,options:{emailRedirectTo:new URL("login.html",location.href).href}});
  if(error?.code==="over_email_send_rate_limit")showKey("resetRateLimited");
  else if(error)showKey("resendFailed");
  else showKey("verificationSent");
 }catch(error){showKey("resendFailed")}
 finally{delete link.dataset.busy;link.style.pointerEvents=""}
});
let recoverySessionReady=false;
supabase.auth.onAuthStateChange((event,session)=>{
 if(event==="PASSWORD_RECOVERY"&&session){
  recoverySessionReady=true;
  form.hidden=true;document.querySelector(".security-note").hidden=true;document.querySelectorAll("body > main > p").forEach(x=>x.hidden=true);
  resetPanel.hidden=false;document.getElementById("forgotPasswordLink").hidden=true;
  document.getElementById("resendVerificationLink").hidden=true;
  document.getElementById("recoveryCode").required=false;
 }
});
document.getElementById("resetForm").addEventListener("submit",async event=>{
 event.preventDefault();
 const email=document.getElementById("email").value.trim().toLowerCase();
 const token=document.getElementById("recoveryCode").value.trim();
 const password=document.getElementById("newPassword").value,confirmPassword=document.getElementById("confirmNewPassword").value;
 if(password.length<12){showResetMessage(lang==="bn"?"পাসওয়ার্ড কমপক্ষে ১২ অক্ষরের হতে হবে।":"Password must be at least 12 characters.");return}
 if(password!==confirmPassword){showResetMessage(lang==="bn"?"দুটি পাসওয়ার্ড এক নয়।":"The passwords do not match.");return}
 const button=document.getElementById("resetButton");button.disabled=true;button.textContent=lang==="bn"?"যাচাই হচ্ছে…":"Verifying…";
 if(!recoverySessionReady){
  if(!email||!token){showResetMessage(lang==="bn"?"Email ও Verification Code দিন।":"Enter your email and verification code.");button.disabled=false;button.textContent=tr("savePassword");return}
  const {error:verifyError}=await supabase.auth.verifyOtp({email,token,type:"recovery"});
  if(verifyError){showResetMessage(lang==="bn"?bilingual("যাচাইকরণ কোড সঠিক নয় অথবা মেয়াদ শেষ। নতুন কোড নিন।","The verification code is invalid or expired. Request a new code."):"Invalid or expired verification code. Request a new code.");button.disabled=false;button.textContent=tr("savePassword");return}
  recoverySessionReady=true;
 }
 const {error}=await supabase.auth.updateUser({password});
 if(error){showResetMessage(error.message);button.disabled=false;button.textContent=tr("savePassword");return}
 const {data:resetUser}=await supabase.auth.getUser();
 if(resetUser.user){
  const {data:resetProfile}=await supabase.from("profiles").select("must_change_password").eq("id",resetUser.user.id).maybeSingle();
  if(resetProfile?.must_change_password){
   const {error:flagError}=await supabase.rpc("complete_required_password_change");
   if(flagError){showResetMessage("Password changed, but the temporary-password flag could not be cleared. Contact the Super Admin.");button.disabled=false;button.textContent=tr("savePassword");return}
  }
 }
 showResetMessage(lang==="bn"?bilingual("পাসওয়ার্ড পরিবর্তন হয়েছে। নতুন পাসওয়ার্ড দিয়ে লগইন করুন।","Password updated. Sign in with your new password."):"Password updated. Sign in with your new password.");
 await supabase.auth.signOut();
 setTimeout(()=>location.replace("login.html"),1200);
});

async function getLoginProfile(userId){
 const full=await supabase.from("profiles").select("role,must_change_password,password_change_prompt_seen_at").eq("id",userId).maybeSingle();
 if(!full.error)return full;
 // Production bootstrap compatibility: before the optional prompt migration,
 // fall back to role-only lookup so existing Super Admin MFA enrollment remains available.
 const fallback=await supabase.from("profiles").select("role").eq("id",userId).maybeSingle();
 if(!fallback.error)return {data:{...fallback.data,must_change_password:false,password_change_prompt_seen_at:null},error:null};
 return full;
}

const isPasswordRecovery=location.hash.includes('type=recovery');
if(!supabaseReady)showKey("service");
else{
 const {data}=await supabase.auth.getSession();
 if(data.session){
  const {data:profile}=await getLoginProfile(data.session.user.id);
  if(isPasswordRecovery){ /* Keep the recovery session active for updateUser(). */ }
  else if(profile?.role==="super_admin")await startSuperAdminMfa();
  else if(profile?.role==="member"&&profile.must_change_password&&!profile.password_change_prompt_seen_at)location.replace("password-change.html");
  else if(profile?.role==="member")location.replace("dashboard.html");
  else{
   await supabase.auth.signOut();
   if(profile?.role==="pending")showKey("pending");
   else if(profile?.role==="rejected")showKey("rejected");
  }
 }
}
document.getElementById("mfaForm").addEventListener("submit",async event=>{
 event.preventDefault();
 if(!activeMfaFactorId){showMfaMessage(bilingual("অথেনটিকেটর সেটআপ পাওয়া যায়নি। পৃষ্ঠা নতুন করে খুলে আবার চেষ্টা করুন।","Authenticator setup was not found. Reload the page and try again."));return}
 const code=document.getElementById("mfaCode").value.trim();
 if(!/^[0-9]{6}$/.test(code)){showMfaMessage(bilingual("৬ সংখ্যার কোড দিন.","Enter the 6-digit code."));return}
 const button=document.getElementById("mfaVerifyButton");button.disabled=true;button.textContent="যাচাই হচ্ছে…";
 const {data:challenge,error:challengeError}=await supabase.auth.mfa.challenge({factorId:activeMfaFactorId});
 if(challengeError){showMfaMessage(challengeError.message);button.disabled=false;button.textContent=bilingual("যাচাই করে প্রবেশ করুন","Verify and sign in");return}
 const {error:verifyError}=await supabase.auth.mfa.verify({factorId:activeMfaFactorId,challengeId:challenge.id,code});
 if(verifyError){showMfaMessage(bilingual("কোড সঠিক নয় অথবা মেয়াদ শেষ। নতুন কোড দিয়ে আবার চেষ্টা করুন।","The code is invalid or expired. Try again with a new code."));button.disabled=false;button.textContent="Verify করে প্রবেশ করুন";return}
 const {data:assurance,error:assuranceError}=await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
 if(assuranceError||assurance?.currentLevel!=="aal2"){showMfaMessage(bilingual("দুই ধাপের নিরাপত্তা যাচাই সম্পন্ন হয়নি। আবার চেষ্টা করুন।","Multi-factor authentication was not completed. Please try again."));button.disabled=false;button.textContent="Verify করে প্রবেশ করুন";return}
 await supabase.auth.refreshSession();
 location.replace("dashboard.html");
});
document.getElementById("mfaSignOut").addEventListener("click",async()=>{
 await supabase.auth.signOut();
 location.replace("login.html");
});

form.addEventListener("submit",async e=>{
 e.preventDefault();if(!supabaseReady)return;
 btn.disabled=true;btn.textContent=tr("checking");msg.style.display="none";
 const {data,error}=await supabase.auth.signInWithPassword({email:document.getElementById("email").value.trim(),password:document.getElementById("password").value});
 if(error){
  if(error.code==="email_not_confirmed")showKey("emailNotConfirmed");
  else if(error.code==="invalid_credentials")showKey("invalidCredentials");
  else showKey("loginError");
 }
 else{
  const {data:p,error:pe}=await getLoginProfile(data.user.id);
  if(!pe&&p?.role==="super_admin"){await startSuperAdminMfa();return}
  if(!pe&&p?.role==="member"&&p.must_change_password&&!p.password_change_prompt_seen_at){location.replace("password-change.html");return}
  if(!pe&&p?.role==="pending"){await supabase.auth.signOut();showKey("pendingVerified")}
  else if(!pe&&p?.role==="rejected"){await supabase.auth.signOut();showKey("rejected")}
  else if(pe||!p||!["super_admin","member"].includes(p.role)){await supabase.auth.signOut();showKey("noAccess")}
  else location.replace("dashboard.html")
 }
 btn.disabled=false;btn.textContent=tr("loginButton");document.getElementById("password").value="";
});
renderLanguage();
