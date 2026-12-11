import { supabase, supabaseReady } from "./supabase-client.js";

const root = document.getElementById("deedContent");
const MAX_FILES = 30;
const MAX_FILE_SIZE = 10 * 1024 * 1024;
const MAX_TOTAL_SIZE = 50 * 1024 * 1024;
const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "application/pdf"]);
const EXTENSIONS = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf"
};

const esc = value => String(value ?? "").replace(/[&<>"']/g, char => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
}[char]));
let language = "bn";
try { language = localStorage.getItem("ffv-lang") === "en" ? "en" : "bn"; } catch {}
const tr = (bn, en) => language === "bn" ? bn : en;
const empty = message => '<div class="empty">' + esc(message) + "</div>";

function addLanguageToggle() {
  const actions = document.querySelector(".topbar .actions");
  if (!actions || document.getElementById("rulesLanguageToggle") || document.getElementById("publicLanguageToggle")) return;
  const button = document.createElement("button");
  button.type = "button";
  button.id = "rulesLanguageToggle";
  button.className = "secondary";
  button.setAttribute("aria-label", "Switch language");
  button.addEventListener("click", () => {
    language = language === "bn" ? "en" : "bn";
    try { localStorage.setItem("ffv-lang", language); } catch {}
    document.documentElement.lang = language;
    button.textContent = language === "bn" ? "English" : "বাংলা";
    updateStaticText();
    load();
  });
  actions.insertBefore(button, actions.firstChild);
  button.textContent = language === "bn" ? "English" : "বাংলা";
}

function updateStaticText() {
  const heading = document.querySelector("main.page > h1");
  const sectionHeading = document.querySelector("#deedContent")?.closest(".section")?.querySelector("h2");
  if (heading) heading.textContent = tr("সমিতির নিয়মাবলি", "Society Rules");
  if (sectionHeading) sectionHeading.textContent = tr("নিয়মাবলির নথি", "Rules Documents");
  document.documentElement.lang = language;
}

function renderDocuments(docs, urls, isSuper) {
  if (!docs.length) return empty(tr("এখনো কোনো নিয়মাবলির পৃষ্ঠা আপলোড করা হয়নি।", "No rules pages have been uploaded yet."));

  return '<div class="deed-documents">' + docs.map((doc, index) => {
    const signedUrl = urls[index];
    const pageNumber = index + 1;
    if (!signedUrl) return '<article class="deed-document">' + empty(tr("পৃষ্ঠা ", "Page ") + pageNumber + tr(" লোড করা যায়নি।", " could not be loaded.")) + "</article>";

    const label = doc.mime_type === "application/pdf"
      ? "PDF " + pageNumber
      : tr("পৃষ্ঠা ", "Page ") + pageNumber;
    const preview = doc.mime_type === "application/pdf"
      ? '<iframe class="deed-pdf" src="' + esc(signedUrl) + '" title="' + esc(label) + '"></iframe>'
      : '<div class="deed-image-frame"><img src="' + esc(signedUrl) + '" alt="' + esc(label) + '" loading="lazy"></div>';

    const deleteButton = isSuper
      ? '<button type="button" class="danger" data-delete-rule-page="' + esc(doc.id) + '" data-storage-path="' + esc(doc.storage_path) + '">' + tr("এই পৃষ্ঠা মুছুন", "Delete this page") + '</button>'
      : "";
    return '<article class="deed-document"><div class="deed-document-heading"><strong>' + esc(label) + '</strong><div class="row"><a class="button secondary" href="' + esc(signedUrl) + '" target="_blank" rel="noopener">' + tr("খুলুন", "Open") + '</a>' + deleteButton + '</div></div>' + preview + "</article>";
  }).join("") + "</div>";
}

async function load() {
  if (!root) return;
  updateStaticText();
  if (!supabaseReady) {
    root.innerHTML = empty(tr("নথি সেবা পাওয়া যাচ্ছে না।", "Document service is unavailable."));
    return;
  }

  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
  if (sessionError || !sessionData?.session) {
    root.innerHTML = empty(tr("নিয়মাবলির নথি দেখতে সদস্য লগইন করুন।", "Please log in to view the rules documents."))
      + '<p><a class="button secondary" href="login.html">' + tr("লগইন", "Login") + '</a></p>';
    return;
  }

  const user = sessionData.session.user;
  const { data: profile, error: profileError } = await supabase
    .from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (profileError) {
    root.innerHTML = empty(tr("আপনার অনুমতি যাচাই করা যায়নি।", "Your access could not be verified."));
    return;
  }

  const isSuper = profile?.role === "super_admin";
  const { data: docs, error } = await supabase
    .from("committee_documents")
    .select("id,title,storage_path,mime_type,created_at,page_order,document_group_id")
    .eq("doc_type", "deed")
    .eq("is_current", true)
    .order("page_order", { ascending: true })
    .order("created_at", { ascending: true });

  if (error) {
    root.innerHTML = empty(tr("নথি লোড করা যায়নি: ", "Could not load documents: ") + error.message);
    return;
  }

  const currentDocs = docs || [];
  const signed = await Promise.all(currentDocs.map(doc =>
    supabase.storage.from("committee-documents").createSignedUrl(doc.storage_path, 1800)
  ));
  const urls = signed.map(result => result.error ? null : result.data?.signedUrl || null);

  root.innerHTML = renderDocuments(currentDocs, urls, isSuper) + (isSuper
    ? '<form id="deedUploadForm" class="section rules-upload-form">'
      + '<h3>' + tr("নতুন পৃষ্ঠা যোগ করুন", "Add More Rules Pages") + '</h3>'
      + '<label class="dropzone" for="rulesFiles">' + tr("একসঙ্গে একাধিক PDF / JPG / PNG / WEBP পৃষ্ঠা নির্বাচন করুন", "Select multiple PDF / JPG / PNG / WEBP pages") 
      + '<input id="rulesFiles" name="files" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" multiple required>'
      + '</label><p class="muted small">' + tr("নতুন পৃষ্ঠাগুলো বর্তমান পৃষ্ঠার শেষে যোগ হবে; আগের পৃষ্ঠা মুছবে না। সর্বোচ্চ ৩০টি পৃষ্ঠা · প্রতিটি সর্বোচ্চ ১০ MB · মোট সর্বোচ্চ ৫০ MB।", "New pages will be appended after the existing pages; existing pages will not be replaced. Maximum 30 pages · 10 MB per file · 50 MB total.") + '</p>'
      + '<div class="form-actions"><button type="submit" id="uploadRulesButton">' + tr("পৃষ্ঠা যোগ করুন", "Add Pages") + '</button><span id="rulesUploadStatus" class="muted small" role="status"></span></div>'
      + '</form>'
    : "");

  if (!isSuper) return;

  root.querySelectorAll("[data-delete-rule-page]").forEach(button => {
    button.addEventListener("click", async () => {
      const pageId = button.dataset.deleteRulePage;
      const storagePath = button.dataset.storagePath;
      const page = currentDocs.find(item => item.id === pageId);
      if (!page || !pageId || !storagePath) return;
      const confirmed = window.confirm(tr(
        "আপনি কি নিশ্চিতভাবে এই নিয়মাবলির পৃষ্ঠাটি মুছতে চান? এই কাজ ফিরিয়ে আনা যাবে না।",
        "Delete this rules page permanently? This action cannot be undone."
      ));
      if (!confirmed) return;
      button.disabled = true;
      const { data: deletedRows, error: rowError } = await supabase.from("committee_documents")
        .delete().eq("id", pageId).eq("doc_type", "deed").eq("is_current", true).select("id");
      if (rowError || deletedRows?.length !== 1) {
        alert(tr("পৃষ্ঠা মুছতে পারেনি: ", "Could not delete page: ") + (rowError?.message || "Delete could not be verified."));
        button.disabled = false;
        return;
      }
      const { error: storageError } = await supabase.storage
        .from("committee-documents").remove([storagePath]);
      if (storageError) {
        console.error("Rules page Storage cleanup failed", storageError);
        alert(tr(
          "পৃষ্ঠা তালিকা থেকে মুছে গেছে, কিন্তু Storage ফাইল পরিষ্কার করা যায়নি। পরে পরিষ্কার করতে হবে।",
          "The page was removed from the list, but its Storage file could not be cleaned up. It needs cleanup later."
        ));
      }
      await load();
    });
  });

  const form = document.getElementById("deedUploadForm");
  const fileInput = document.getElementById("rulesFiles");
  const uploadButton = document.getElementById("uploadRulesButton");
  const status = document.getElementById("rulesUploadStatus");

  fileInput.addEventListener("change", () => {
    const count = fileInput.files?.length || 0;
    fileInput.closest(".dropzone").dataset.selected = count
      ? tr(count + "টি ফাইল নির্বাচিত", count + " file(s) selected")
      : "";
  });

  form.addEventListener("submit", async event => {
    event.preventDefault();
    const files = Array.from(fileInput.files || []);
    const totalSize = files.reduce((sum, file) => sum + file.size, 0);

    if (!files.length || currentDocs.length + files.length > MAX_FILES) {
      alert(tr("বর্তমান পৃষ্ঠাসহ মোট ৩০টির বেশি পৃষ্ঠা রাখা যাবে না।", "A maximum of 30 pages, including existing pages, is allowed."));
      return;
    }
    if (files.some(file => !ALLOWED_TYPES.has(file.type) || !file.size || file.size > MAX_FILE_SIZE)) {
      alert(tr("শুধু PDF/JPG/PNG/WEBP ফাইল দিন। প্রতিটি ফাইল সর্বোচ্চ ১০ MB হতে পারবে।", "Only PDF/JPG/PNG/WEBP files are allowed. Each file must be 10 MB or smaller."));
      return;
    }
    if (totalSize > MAX_TOTAL_SIZE) {
      alert(tr("সব ফাইল মিলিয়ে সর্বোচ্চ ৫০ MB নির্বাচন করুন।", "The selected files must total 50 MB or less."));
      return;
    }

    uploadButton.disabled = true;
    status.textContent = tr("নতুন পৃষ্ঠা যোগ হচ্ছে…", "Adding new pages…");
    const uploadedPaths = [];
    let insertedIds = [];

    try {
      const nextOrder = currentDocs.reduce((max, doc) => Math.max(max, Number(doc.page_order) || 0), 0) + 1;
      const groupId = crypto.randomUUID();
      const records = [];
      for (let index = 0; index < files.length; index += 1) {
        const file = files[index];
        const path = "deed/" + crypto.randomUUID() + "." + EXTENSIONS[file.type];
        const { error: uploadError } = await supabase.storage
          .from("committee-documents")
          .upload(path, file, { upsert: false, contentType: file.type });
        if (uploadError) throw uploadError;
        uploadedPaths.push(path);
        records.push({
          id: crypto.randomUUID(),
          doc_type: "deed",
          title: "Rules page " + (nextOrder + index),
          storage_path: path,
          mime_type: file.type,
          is_current: true,
          uploaded_by: user.id,
          page_order: nextOrder + index,
          document_group_id: groupId
        });
        status.textContent = tr("আপলোড হচ্ছে… ", "Uploading… ") + (index + 1) + "/" + files.length;
      }

      insertedIds = records.map(record => record.id);
      const { data: inserted, error: insertError } = await supabase
        .from("committee_documents").insert(records).select("id");
      if (insertError) throw insertError;
      if (inserted?.length !== files.length) throw new Error("Not all page records were created.");

      status.textContent = tr("নতুন পৃষ্ঠাগুলো যোগ হয়েছে।", "New pages added.");
      alert(tr("নতুন পৃষ্ঠাগুলো যোগ হয়েছে। আগের পৃষ্ঠাগুলো অক্ষত আছে।", "New pages have been added. Existing pages are unchanged."));
      await load();
    } catch (error) {
      if (insertedIds.length) {
        const { error: rowCleanupError } = await supabase.from("committee_documents").delete().in("id", insertedIds);
        if (rowCleanupError) console.warn("Could not roll back Rules rows", rowCleanupError);
      }
      if (uploadedPaths.length) {
        const { error: fileCleanupError } = await supabase.storage.from("committee-documents").remove(uploadedPaths);
        if (fileCleanupError) console.warn("Could not roll back Rules files", fileCleanupError);
      }
      status.textContent = tr("পৃষ্ঠা যোগ করা যায়নি।", "Pages could not be added.");
      alert(tr("Rules upload error: ", "Rules upload error: ") + (error?.message || "Unknown error"));
      uploadButton.disabled = false;
    }
  });
}

addLanguageToggle();
updateStaticText();
load();
