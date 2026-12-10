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
const empty = message => '<div class="empty">' + esc(message) + "</div>";

async function cleanupNewFiles(paths, rowIds = []) {
  if (rowIds.length) {
    const { error } = await supabase.from("committee_documents").delete().in("id", rowIds);
    if (error) console.warn("Could not remove unpublished Rules rows", error);
  }
  if (paths.length) {
    const { error } = await supabase.storage.from("committee-documents").remove(paths);
    if (error) console.warn("Could not remove unpublished Rules files", error);
  }
}

function renderDocuments(docs, urls) {
  if (!docs.length) return empty("এখনো কোনো নিয়মাবলির নথি আপলোড করা হয়নি।");

  return '<div class="deed-documents">' + docs.map((doc, index) => {
    const signedUrl = urls[index];
    if (!signedUrl) return '<article class="deed-document">' + empty("পৃষ্ঠা " + (index + 1) + " লোড করা যায়নি।") + "</article>";

    const label = doc.mime_type === "application/pdf" ? "PDF " + (index + 1) : "পৃষ্ঠা " + (index + 1);
    const preview = doc.mime_type === "application/pdf"
      ? '<iframe class="deed-pdf" src="' + esc(signedUrl) + '" title="' + esc(label) + '"></iframe>'
      : '<div class="deed-image-frame"><img src="' + esc(signedUrl) + '" alt="' + esc(label) + '" loading="lazy"></div>';

    return '<article class="deed-document"><div class="deed-document-heading"><strong>' + esc(label) + '</strong><a class="button secondary" href="' + esc(signedUrl) + '" target="_blank" rel="noopener">Open</a></div>' + preview + "</article>";
  }).join("") + "</div>";
}

async function load() {
  if (!root) return;
  if (!supabaseReady) {
    root.innerHTML = empty("Document service is unavailable.");
    return;
  }

  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
  if (sessionError || !sessionData?.session) {
    root.innerHTML = empty("নিয়মাবলির নথি দেখতে সদস্য লগইন করুন।")
      + '<p><a class="button secondary" href="login.html">Login</a></p>';
    return;
  }

  const user = sessionData.session.user;
  const { data: profile, error: profileError } = await supabase
    .from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (profileError) {
    root.innerHTML = empty("আপনার অনুমতি যাচাই করা যায়নি।");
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
    root.innerHTML = empty("নথি লোড করা যায়নি: " + error.message);
    return;
  }

  const currentDocs = docs || [];
  const signed = await Promise.all(currentDocs.map(doc =>
    supabase.storage.from("committee-documents").createSignedUrl(doc.storage_path, 1800)
  ));
  const urls = signed.map(result => result.error ? null : result.data?.signedUrl || null);

  root.innerHTML = renderDocuments(currentDocs, urls) + (isSuper
    ? '<form id="deedUploadForm" class="section rules-upload-form">'
      + '<h3>নিয়মাবলির পৃষ্ঠা আপলোড</h3>'
      + '<label class="dropzone" for="rulesFiles">একসঙ্গে একাধিক PDF / JPG / PNG / WEBP ফাইল নির্বাচন করুন'
      + '<input id="rulesFiles" name="files" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" multiple required>'
      + '</label><p class="muted small">সর্বোচ্চ ৩০টি ফাইল · প্রতিটি সর্বোচ্চ ১০ MB · মোট সর্বোচ্চ ৫০ MB। আপনি যেভাবে ফাইল নির্বাচন করবেন, সেই ধারায় পৃষ্ঠা সাজানো হবে।</p>'
      + '<div class="form-actions"><button type="submit" id="uploadRulesButton">Upload and Publish</button><span id="rulesUploadStatus" class="muted small" role="status"></span></div>'
      + '</form>'
    : "");

  const form = document.getElementById("deedUploadForm");
  if (!form) return;

  const fileInput = document.getElementById("rulesFiles");
  const uploadButton = document.getElementById("uploadRulesButton");
  const status = document.getElementById("rulesUploadStatus");

  fileInput.addEventListener("change", () => {
    const count = fileInput.files?.length || 0;
    fileInput.closest(".dropzone").dataset.selected = count ? count + "টি ফাইল নির্বাচিত" : "";
  });

  form.addEventListener("submit", async event => {
    event.preventDefault();
    const files = Array.from(fileInput.files || []);
    const totalSize = files.reduce((sum, file) => sum + file.size, 0);

    if (!files.length || files.length > MAX_FILES) {
      alert("১ থেকে ৩০টি ফাইল নির্বাচন করুন।");
      return;
    }
    if (files.some(file => !ALLOWED_TYPES.has(file.type) || !file.size || file.size > MAX_FILE_SIZE)) {
      alert("শুধু PDF/JPG/PNG/WEBP ফাইল দিন। প্রতিটি ফাইল সর্বোচ্চ ১০ MB হতে পারবে।");
      return;
    }
    if (totalSize > MAX_TOTAL_SIZE) {
      alert("সব ফাইল মিলিয়ে সর্বোচ্চ ৫০ MB নির্বাচন করুন।");
      return;
    }

    uploadButton.disabled = true;
    status.textContent = "ফাইল আপলোড হচ্ছে…";
    const oldDocs = currentDocs.slice();
    const uploadedPaths = [];
    let insertedIds = [];

    try {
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
          doc_type: "deed",
          title: "Rules page " + (index + 1),
          storage_path: path,
          mime_type: file.type,
          is_current: false,
          uploaded_by: user.id,
          page_order: index + 1
        });
        status.textContent = "ফাইল আপলোড হচ্ছে… " + (index + 1) + "/" + files.length;
      }

      const { data: inserted, error: insertError } = await supabase
        .from("committee_documents").insert(records).select("id");
      if (insertError) throw insertError;
      insertedIds = (inserted || []).map(row => row.id);
      if (insertedIds.length !== files.length) {
        throw new Error("সব পৃষ্ঠার রেকর্ড তৈরি হয়নি।");
      }

      status.textContent = "নতুন পৃষ্ঠাগুলো প্রকাশ করা হচ্ছে…";
      const { error: publishError } = await supabase.rpc(
        "set_current_committee_document_batch",
        { p_document_ids: insertedIds }
      );
      if (publishError) throw publishError;

      let cleanupPending = false;
      const oldIds = oldDocs.map(doc => doc.id);
      const oldPaths = oldDocs.map(doc => doc.storage_path).filter(Boolean);
      if (oldPaths.length) {
        const { error: removeError } = await supabase.storage
          .from("committee-documents").remove(oldPaths);
        if (removeError) {
          cleanupPending = true;
          console.warn("Previous Rules files remain in Storage", removeError);
        } else if (oldIds.length) {
          const { error: deleteError } = await supabase
            .from("committee_documents").delete().in("id", oldIds);
          if (deleteError) {
            cleanupPending = true;
            console.warn("Previous Rules rows remain inactive", deleteError);
          }
        }
      }

      status.textContent = cleanupPending
        ? "নতুন নথি প্রকাশ হয়েছে। আগের ফাইলের Cleanup পরে আবার করতে হবে।"
        : "নতুন নথির সব পৃষ্ঠা প্রকাশ হয়েছে।";
      alert(cleanupPending
        ? "নতুন নিয়মাবলি প্রকাশ হয়েছে। আগের কিছু ফাইলের Cleanup সম্পন্ন হয়নি।"
        : "নতুন নিয়মাবলির সব পৃষ্ঠা প্রকাশ হয়েছে।");
      await load();
    } catch (error) {
      await cleanupNewFiles(uploadedPaths, insertedIds);
      status.textContent = "আপলোড সম্পন্ন হয়নি।";
      alert("Rules upload error: " + (error?.message || "Unknown error"));
      uploadButton.disabled = false;
    }
  });
}

load();
