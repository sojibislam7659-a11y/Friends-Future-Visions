import { test, expect } from "@playwright/test";

const baseURL = process.env.FFV_QA_BASE_URL || "https://development-friends-future-visions-dev.sojibislam7659.workers.dev";

test("Login screen loads and exposes required controls", async ({ page }) => {
  const pageErrors = [];
  page.on("pageerror", error => pageErrors.push(error.message));

  const response = await page.goto(`${baseURL}/login.html`, { waitUntil: "domcontentloaded" });
  expect(response?.status()).toBe(200);
  await expect(page.locator("#loginForm")).toBeVisible();
  await expect(page.locator("#email")).toHaveAttribute("type", "email");
  await expect(page.locator("#password")).toHaveAttribute("type", "password");
  await expect(page.locator("#loginButton")).toBeVisible();
  await expect(page.locator("#forgotPasswordLink")).toBeVisible();
  expect(pageErrors, "Login page JavaScript errors detected").toEqual([]);

  await page.screenshot({ path: `test-results/login-${page.viewportSize()?.width || "unknown"}.png`, fullPage: true });
});

test("Unauthenticated visitor cannot enter the authenticated dashboard", async ({ page }) => {
  const pageErrors = [];
  page.on("pageerror", error => pageErrors.push(error.message));
  page.on("console", message => { if (message.type() === "error") console.log("BROWSER_CONSOLE_ERROR", message.text()); });
  page.on("requestfailed", request => console.log("BROWSER_REQUEST_FAILED", request.url(), request.failure()?.errorText));

  await page.goto(`${baseURL}/dashboard.html`, { waitUntil: "domcontentloaded" });
  await expect(page).toHaveURL(/\/login(?:\.html)?(?:$|[?#])/, { timeout: 25000 });
  expect(pageErrors, "Dashboard JavaScript errors detected").toEqual([]);
});

test("Unauthenticated visitor can view aggregate-only public Data", async ({ page }) => {
  const pageErrors = [];
  page.on("pageerror", error => pageErrors.push(error.message));

  const response = await page.goto(`${baseURL}/data.html`, { waitUntil: "domcontentloaded" });
  expect(response?.status()).toBe(200);
  await expect(page.locator("#publicData")).toContainText("সমিতির সামগ্রিক আর্থিক তথ্য", { timeout: 30000 });
  await expect(page.locator("#publicData")).toContainText("সদস্যভিত্তিক জমা, বকেয়া ও ব্যক্তিগত তথ্য প্রকাশ করা হয় না।");
  await expect(page.locator("#publicData")).not.toContainText("Member Contribution Matrix");
  await expect(page.locator("#publicData")).not.toContainText("Member ID");
  expect(pageErrors, "Public Data page JavaScript errors detected").toEqual([]);

  await expect(page.locator(".public-mobile-nav a[href='data.html']")).toHaveCount(1);
  if ((page.viewportSize()?.width || 9999) <= 600) {
    await expect(page.locator(".public-mobile-nav")).toBeVisible();
    await page.locator(".public-more-button").click();
  } else {
    await page.locator("#siteMenu").click();
  }
  await expect(page.locator(".public-drawer")).toBeVisible();
  await expect(page.locator(".public-drawer-nav a[href='login.html']")).toContainText(/LOGIN|লগইন/);
  await page.screenshot({ path: `playwright-release-results/public-data-${page.viewportSize()?.width || "unknown"}.png`, fullPage: true });
});

test("Rules page is document-only and no longer shows the old text editor fields", async ({ page }) => {
  const pageErrors = [];
  page.on("pageerror", error => pageErrors.push(error.message));

  const response = await page.goto(`${baseURL}/rules.html`, { waitUntil: "domcontentloaded" });
  expect(response?.status()).toBe(200);
  await expect(page.locator("h1")).toContainText("সমিতির নিয়মাবলি");
  await expect(page.locator("#deedContent")).toBeVisible();
  await expect(page.locator("#rulesEditForm")).toHaveCount(0);
  await expect(page.locator("body")).not.toContainText("শিরোনাম");
  await expect(page.locator("body")).not.toContainText("বিবরণ");
  await expect(page.locator("body")).not.toContainText("ক্রম");
  await expect(page.locator("body")).not.toContainText("প্রকাশিত থাকবে");
  expect(pageErrors, "Rules page JavaScript errors detected").toEqual([]);
});
