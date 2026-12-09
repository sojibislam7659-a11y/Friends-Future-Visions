const IMAGE_LIMIT_BYTES = 20 * 1024 * 1024;

const IMAGE_PROFILES = {
 photo: { edges: [512, 448, 384, 320], target: 100 * 1024, type: "image/webp", qualities: [.92,.88,.84,.80,.76,.72,.68,.64,.60,.56,.52,.48,.44,.40] },
 document: { edges: [2600, 2400, 2200, 2000, 1800, 1600], target: 1500 * 1024, type: "image/webp", qualities: [.92,.88,.84,.80,.76,.72,.68,.64] },
 qr: { edges: [1800, 1600, 1400, 1200], target: 1500 * 1024, type: "image/png", qualities: [1] }
};

async function decodeImage(file) {
 if (typeof createImageBitmap === "function") {
  const bitmap = await createImageBitmap(file);
  return { image: bitmap, cleanup: () => bitmap.close?.() };
 }
 const url = URL.createObjectURL(file);
 try {
  const image = new Image();
  image.src = url;
  if (typeof image.decode === "function") await image.decode();
  else await new Promise((resolve, reject) => {
   image.onload = resolve;
   image.onerror = () => reject(new Error("ছবি খোলা যায়নি। অন্য ছবি নির্বাচন করুন।"));
  });
  return { image, cleanup: () => URL.revokeObjectURL(url) };
 } catch (error) {
  URL.revokeObjectURL(url);
  throw error;
 }
}

function encodeCanvas(canvas, type, quality) {
 return new Promise((resolve, reject) => {
  if (typeof canvas.toBlob !== "function") {
   reject(new Error("এই Browser-এ ছবি Compress সমর্থিত নয়। অন্য Browser ব্যবহার করুন।"));
   return;
  }
  canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("ছবি Compress করা যায়নি।")), type, quality);
 });
}

export async function optimizeImageFile(file, purpose = "photo") {
 if (!file?.type?.startsWith("image/")) return file;
 const profile = IMAGE_PROFILES[purpose] || IMAGE_PROFILES.photo;
 if (file.size > IMAGE_LIMIT_BYTES) throw new Error("মূল ছবির সাইজ ২০ MB-এর বেশি।");
 const decoded = await decodeImage(file);
 try {
  const { image } = decoded;
  if (!image.width || !image.height) throw new Error("ছবির Dimension পড়া যায়নি।");
  const largestEdge = Math.max(image.width, image.height);
  if (file.size <= profile.target && largestEdge <= profile.edges[0]) return file;

  for (const maxEdge of profile.edges) {
   const scale = Math.min(1, maxEdge / largestEdge);
   const width = Math.max(1, Math.round(image.width * scale));
   const height = Math.max(1, Math.round(image.height * scale));
   const canvas = document.createElement("canvas");
   canvas.width = width;
   canvas.height = height;
   const context = canvas.getContext("2d", { alpha: false });
   if (!context) throw new Error("ছবি প্রস্তুত করা যায়নি।");
   context.fillStyle = "#fff";
   context.fillRect(0, 0, width, height);
   context.drawImage(image, 0, 0, width, height);

   for (const quality of profile.qualities) {
    const blob = await encodeCanvas(canvas, profile.type, quality);
    if (blob.size > profile.target) continue;
    const extension = blob.type === "image/png" ? "png" : blob.type === "image/jpeg" ? "jpg" : "webp";
    const base = file.name.replace(/\.[^.]+$/, "") || "upload";
    return new File([blob], base + "-optimized." + extension, {
     type: blob.type,
     lastModified: file.lastModified || Date.now()
    });
   }
  }
  const targetLabel = purpose === "photo" ? "১০০ KB" : "১.৫ MB";
  throw new Error("ছবির মান বজায় রেখে " + targetLabel + "-এর মধ্যে Compress করা যায়নি। একটু কম Resolution-এর ছবি নির্বাচন করুন।");
 } finally {
  decoded.cleanup();
 }
}
