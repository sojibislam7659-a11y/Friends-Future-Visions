import "./password-visibility.js";
import { BRAND_LOGO_SVG } from "./brand-logo.js";
import { supabase, supabaseReady } from "./supabase-client.js";

document.getElementById("passwordPageLogo").innerHTML = BRAND_LOGO_SVG;
let lang="bn";try{lang=localStorage.getItem("ffv-lang")==="en"?"en":"bn"}catch{}
const languageCopy={
 bn:{loading:"প্রথম লগইন যাচাই হচ্ছে…",title:"নতুন পাসওয়ার্ড সেট করতে চান?",intro:"আপনার প্রথম লগইনে নিজের পছন্দের পাসওয়ার্ড সেট করতে পারেন। এটি বাধ্যতামূলক নয়—চাইলে এড়িয়ে সরাসরি ড্যাশবোর্ডে যেতে পারবেন।",account:"আপনি এই অ্যাকাউন্টে লগইন করেছেন",email:"ইমেইল যাচাই হচ্ছে…",newPassword:"নতুন পাসওয়ার্ড (কমপক্ষে ১২ অক্ষর)",confirm:"নতুন পাসওয়ার্ড আবার লিখুন",save:"পাসওয়ার্ড পরিবর্তন করুন",skip:"এখন নয় — ড্যাশবোর্ডে যান",note:"এই পেজটি একবারই দেখানো হবে। এড়িয়ে গেলে পরবর্তী লগইনে আর আসবে না।",toggle:"English",service:"লগইন সেবা প্রস্তুত নয়। পরে আবার চেষ্টা করুন।",profile:"সদস্য অ্যাকাউন্ট যাচাই করা যায়নি। আবার লগইন করুন।",claim:"প্রথম লগইন যাচাই করা যায়নি। নিরাপত্তার জন্য আবার চেষ্টা করুন।",skipError:"Skip সংরক্ষণ করা যায়নি। ইন্টারনেট পরীক্ষা করে আবার চেষ্টা করুন।",short:"পাসওয়ার্ড কমপক্ষে ১২ অক্ষরের হতে হবে।",mismatch:"দুটি পাসওয়ার্ড এক নয়।",update:"পাসওয়ার্ড পরিবর্তন করা যায়নি। আবার চেষ্টা করুন।",complete:"পাসওয়ার্ড পরিবর্তিত হয়েছে, কিন্তু নিরাপত্তা স্ট্যাটাস আপডেট হয়নি। আবার চেষ্টা করুন।",seen:"পাসওয়ার্ড পরিবর্তিত হয়েছে, কিন্তু একবার দেখানোর তথ্য সংরক্ষণ করা যায়নি। Skip দিয়ে আবার চেষ্টা করুন।",load:"পেজটি লোড করা যায়নি। Reload করে আবার চেষ্টা করুন।",checking:"যাচাই হচ্ছে…",changing:"পাসওয়ার্ড পরিবর্তন হচ্ছে…",retry:"আবার চেষ্টা করুন",changed:"পাসওয়ার্ড পরিবর্তন হয়েছে"},
 en:{loading:"Verifying first login…",title:"Would you like to set a new password?",intro:"On your first login, you can set a password of your choice. This is optional—you can skip and go directly to the Dashboard.",account:"You are signed in with this account",email:"Checking email…",newPassword:"New password (at least 12 characters)",confirm:"Re-enter new password",save:"Change password",skip:"Not now — Go to Dashboard",note:"This page is shown only once. If you skip it, it will not appear on your next login.",toggle:"বাংলা",service:"The login service is unavailable. Please try again later.",profile:"The member account could not be verified. Please sign in again.",claim:"First-login verification failed. Please try again for security.",skipError:"Could not save your Skip choice. Check your connection and try again.",short:"Password must contain at least 12 characters.",mismatch:"The passwords do not match.",update:"Could not change the password. Please try again.",complete:"The password changed, but the security status could not be updated. Please try again.",seen:"The password changed, but the one-time prompt status could not be saved. Use Skip and try again.",load:"The page could not be loaded. Reload and try again.",checking:"Checking…",changing:"Changing password…",retry:"Try again",changed:"Password changed"}
};
function applyPageLanguage(){const c=languageCopy[lang];document.documentElement.lang=lang;const emailNode=document.getElementById("accountEmail");if(emailNode&&["ইমেইল যাচাই হচ্ছে…","Checking email…"].includes(emailNode.textContent))emailNode.textContent=c.email;for(const [id,key] of [["promptLoading","loading"],["passwordTitle","title"],["passwordIntro","intro"],["accountLabel","account"],["newPasswordLabel","newPassword"],["confirmPasswordLabel","confirm"],["savePasswordButton","save"],["skipPasswordButton","skip"],["passwordNote","note"]]){const node=document.getElementById(id);if(node)node.textContent=c[key]}document.getElementById("languageToggle").textContent=c.toggle}
document.getElementById("languageToggle").addEventListener("click",()=>{lang=lang==="bn"?"en":"bn";try{localStorage.setItem("ffv-lang",lang)}catch{}applyPageLanguage()});
applyPageLanguage();

const form = document.getElementById("passwordChangeForm");
const saveButton = document.getElementById("savePasswordButton");
const skipButton = document.getElementById("skipPasswordButton");
const message = document.getElementById("passwordMessage");
const emailLabel = document.getElementById("accountEmail");

function showMessage(key) {
  message.textContent = languageCopy[lang][key] || languageCopy[lang].load;
  message.style.display = "block";
}

function setBusy(busy, label) {
  saveButton.disabled = busy;
  skipButton.disabled = busy;
  if (label) saveButton.textContent = languageCopy[lang][label]||label;
}

async function goToDashboard() {
  location.replace("dashboard.html");
}

async function initialize() {
  if (!supabaseReady || !supabase) {
    showMessage("service");
    setBusy(true);
    return;
  }

  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
  const session = sessionData?.session;
  if (sessionError || !session?.user?.id) {
    location.replace("login.html");
    return;
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role,email,must_change_password,password_change_prompt_seen_at")
    .eq("id", session.user.id)
    .maybeSingle();

  if (profileError || !profile || profile.role !== "member") {
    showMessage("profile");
    setBusy(true);
    return;
  }

  const { data: member, error: memberError } = await supabase
    .from("members")
    .select("status")
    .eq("auth_user_id", session.user.id)
    .maybeSingle();

  if (memberError || !member || member.status !== "active") {
    await supabase.auth.signOut();
    location.replace("login.html?reason=inactive");
    return;
  }

  if (!profile.must_change_password || profile.password_change_prompt_seen_at) {
    await goToDashboard();
    return;
  }

  // Check eligibility without marking the prompt as seen. The seen timestamp
  // is written only after the member explicitly skips or successfully changes
  // the password, so closing the page cannot silently suppress the prompt.
  const { data: claimed, error: claimError } = await supabase.rpc("claim_first_login_password_prompt");
  if (claimError) {
    showMessage("claim");
    setBusy(true);
    return;
  }
  if (claimed !== true) {
    await goToDashboard();
    return;
  }

  emailLabel.textContent = session.user.email || profile.email || "ইমেইল পাওয়া যায়নি";
  document.getElementById("promptLoading").hidden = true;
  document.getElementById("promptContent").hidden = false;
}

async function dismissPrompt() {
  setBusy(true, "checking");
  const { error } = await supabase.rpc("dismiss_first_login_password_prompt");
  if (error) {
    showMessage("skipError");
    setBusy(false, "save");
    return;
  }
  await goToDashboard();
}

skipButton.addEventListener("click", dismissPrompt);

form.addEventListener("submit", async event => {
  event.preventDefault();
  const password = document.getElementById("newPassword").value;
  const confirmPassword = document.getElementById("confirmPassword").value;

  if (password.length < 12) {
    showMessage("short");
    return;
  }
  if (password !== confirmPassword) {
    showMessage("mismatch");
    return;
  }

  setBusy(true, "changing");
  const { error: passwordError } = await supabase.auth.updateUser({ password });
  if (passwordError) {
    showMessage("update");
    setBusy(false, "save");
    return;
  }

  const { error: completeError } = await supabase.rpc("complete_required_password_change");
  if (completeError) {
    showMessage("complete");
    setBusy(false, "retry");
    return;
  }

  const { error: seenError } = await supabase.rpc("dismiss_first_login_password_prompt");
  if (seenError) {
    showMessage("seen");
    setBusy(false, "changed");
    return;
  }

  await supabase.auth.refreshSession();
  await goToDashboard();
});

initialize().catch(error => {
  console.error("First-login password prompt failed", error);
  showMessage("load");
});
