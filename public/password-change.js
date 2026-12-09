import "./password-visibility.js";
import { BRAND_LOGO_SVG } from "./brand-logo.js";
import { supabase, supabaseReady } from "./supabase-client.js";

document.getElementById("passwordPageLogo").innerHTML = BRAND_LOGO_SVG;
let lang="bn";try{lang=localStorage.getItem("ffv-lang")==="en"?"en":"bn"}catch{}
const languageCopy={
 bn:{loading:"প্রথম লগইন যাচাই হচ্ছে…",title:"নতুন পাসওয়ার্ড সেট করতে চান?",intro:"আপনার প্রথম লগইনে নিজের পছন্দের পাসওয়ার্ড সেট করতে পারেন। এটি বাধ্যতামূলক নয়—চাইলে এড়িয়ে সরাসরি ড্যাশবোর্ডে যেতে পারবেন।",account:"আপনি এই অ্যাকাউন্টে লগইন করেছেন",email:"ইমেইল যাচাই হচ্ছে…",newPassword:"নতুন পাসওয়ার্ড (কমপক্ষে ১২ অক্ষর)",confirm:"নতুন পাসওয়ার্ড আবার লিখুন",save:"পাসওয়ার্ড পরিবর্তন করুন",skip:"এখন নয় — ড্যাশবোর্ডে যান",note:"এই পেজটি একবারই দেখানো হবে। এড়িয়ে গেলে পরবর্তী লগইনে আর আসবে না।",toggle:"English"},
 en:{loading:"Verifying first login…",title:"Would you like to set a new password?",intro:"On your first login, you can set a password of your choice. This is optional—you can skip and go directly to the Dashboard.",account:"You are signed in with this account",email:"Checking email…",newPassword:"New password (at least 12 characters)",confirm:"Re-enter new password",save:"Change password",skip:"Not now — Go to Dashboard",note:"This page is shown only once. If you skip it, it will not appear on your next login.",toggle:"বাংলা"}
};
function applyPageLanguage(){const c=languageCopy[lang];document.documentElement.lang=lang;const emailNode=document.getElementById("accountEmail");if(emailNode&&["ইমেইল যাচাই হচ্ছে…","Checking email…"].includes(emailNode.textContent))emailNode.textContent=c.email;for(const [id,key] of [["promptLoading","loading"],["passwordTitle","title"],["passwordIntro","intro"],["accountLabel","account"],["newPasswordLabel","newPassword"],["confirmPasswordLabel","confirm"],["savePasswordButton","save"],["skipPasswordButton","skip"],["passwordNote","note"]]){const node=document.getElementById(id);if(node)node.textContent=c[key]}document.getElementById("languageToggle").textContent=c.toggle}
document.getElementById("languageToggle").addEventListener("click",()=>{lang=lang==="bn"?"en":"bn";try{localStorage.setItem("ffv-lang",lang)}catch{}applyPageLanguage()});
applyPageLanguage();

const form = document.getElementById("passwordChangeForm");
const saveButton = document.getElementById("savePasswordButton");
const skipButton = document.getElementById("skipPasswordButton");
const message = document.getElementById("passwordMessage");
const emailLabel = document.getElementById("accountEmail");

function showMessage(text) {
  message.textContent = text;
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

  // Atomically claim the one-time prompt before displaying it. This prevents
  // another tab/device from showing the same prompt after the first claim.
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
