import { test, expect } from "@playwright/test";

test("shared optimizer compresses profile photos to the 512px / 100KB target", async ({ page }) => {
  await page.goto("http://127.0.0.1:4173/login.html", { waitUntil: "domcontentloaded" });
  const result = await page.evaluate(async () => {
    const { optimizeImageFile } = await import("/image-optimizer.js");
    const canvas = document.createElement("canvas");
    canvas.width = 2400;
    canvas.height = 1600;
    const context = canvas.getContext("2d");
    const gradient = context.createLinearGradient(0, 0, canvas.width, canvas.height);
    gradient.addColorStop(0, "#123456");
    gradient.addColorStop(1, "#f0c080");
    context.fillStyle = gradient;
    context.fillRect(0, 0, canvas.width, canvas.height);
    for (let i = 0; i < 120; i++) {
      context.fillStyle = i % 2 ? "#ffffff" : "#102030";
      context.fillText("Friends Future Vision Forever " + i, 20, 20 + i * 12);
    }
    const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/png"));
    const input = new File([blob], "large-profile.png", { type: "image/png" });
    const output = await optimizeImageFile(input, "photo");
    const bitmap = await createImageBitmap(output);
    const result = { inputBytes: input.size, outputBytes: output.size, width: bitmap.width, height: bitmap.height, type: output.type };
    bitmap.close();
    return result;
  });
  expect(result.outputBytes).toBeLessThanOrEqual(100 * 1024);
  expect(Math.max(result.width, result.height)).toBeLessThanOrEqual(512);
  expect(result.type).toBe("image/webp");
});

test("shared optimizer compresses identity-document images separately and leaves PDFs unchanged", async ({ page }) => {
  await page.goto("http://127.0.0.1:4173/login.html", { waitUntil: "domcontentloaded" });
  const result = await page.evaluate(async () => {
    const { optimizeImageFile } = await import("/image-optimizer.js");
    const canvas = document.createElement("canvas");
    canvas.width = 3400;
    canvas.height = 2400;
    const context = canvas.getContext("2d");
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.strokeStyle = "#111";
    context.lineWidth = 8;
    context.strokeRect(20, 20, canvas.width - 40, canvas.height - 40);
    context.fillStyle = "#111";
    context.font = "bold 48px Arial";
    for (let i = 0; i < 32; i++) context.fillText("IDENTITY DOCUMENT SAMPLE LINE " + i, 80, 120 + i * 68);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/png"));
    const input = new File([blob], "identity.png", { type: "image/png" });
    const output = await optimizeImageFile(input, "document");
    const bitmap = await createImageBitmap(output);
    const pdf = new File([new Uint8Array([37, 80, 68, 70])], "identity.pdf", { type: "application/pdf" });
    const pdfOutput = await optimizeImageFile(pdf, "document");
    const result = { inputBytes: input.size, outputBytes: output.size, width: bitmap.width, height: bitmap.height, type: output.type, pdfUnchanged: pdfOutput === pdf };
    bitmap.close();
    return result;
  });
  expect(result.outputBytes).toBeLessThanOrEqual(1500 * 1024);
  expect(Math.max(result.width, result.height)).toBeLessThanOrEqual(2600);
  expect(result.pdfUnchanged).toBe(true);
});
