import { test, expect, type Page } from "@playwright/test";

/**
 * The Invisible Media Notice extension (see
 * src/Umbraco.Community.TipTopTipTap/Client/src/tiptap/invisible-media-notice.*.ts) tells the editor
 * about images the rich text editor discarded or cannot show.
 *
 * Fixture: tests/e2e/fixtures/seed.Umbraco.sqlite.db (restored before the DemoSite starts) holds:
 *  - a "Media Notice RTE" data type with the extension enabled and its status bar item added
 *    (scripts/inject-media-notice-seed.mjs writes that config, plus the markup below, straight into
 *    the database, because none of it can be created through the backoffice: the editor throws the
 *    problem images away when it loads them)
 *  - a published "Media Notice Test" page whose stored markup has one paragraph per case
 *  - a published "Media Notice Clean" page with ordinary text only
 *
 * The seeded "Media Notice Test" page contains, as the editor receives it:
 *   CASE1  no src, no udi, zero size          -> discarded by the editor
 *   CASE2  no src, dead udi, zero size        -> discarded by the editor
 *   CASE3  /media/ src, no udi, zero size     -> kept, invisible
 *   CASE4  /media/ src, no udi, normal size   -> kept, visible (advice only, never removed)
 *   CASE5  query-only src, dead udi           -> kept, broken picture
 *   CASE6  external image                     -> kept, fine, not reported
 *   CASE7  empty src, dead udi                -> kept, broken picture
 *   CASE8  no src, dead udi, normal size      -> discarded by the editor
 * so the notice reports 3 discarded + 2 broken pictures + 1 zero-size + 1 not linked = 7.
 *
 * Nothing here changes what is stored: the save test intercepts the save request and aborts it after
 * reading it, so the seeded page stays broken and the suite can be re-run without restoring the
 * database.
 */

const NOTICE = "umb-tip-top-tip-tap-invisible-media-statusbar";

async function openPage(page: Page, name: string): Promise<void> {
  await page.goto("/umbraco/section/content");
  await page.getByRole("link", { name, exact: true }).first().click();
  await expect(page.locator('[contenteditable="true"]')).toBeVisible();
}

test("the notice reports every kind of problem image on a page with legacy markup", async ({ page }) => {
  await openPage(page, "Media Notice Test");

  const notice = page.locator(NOTICE);
  await expect(notice.getByText("7 images need attention")).toBeVisible({ timeout: 15_000 });

  await notice.getByRole("button", { name: "Details" }).click();
  const details = notice.locator("uui-popover-container");
  await expect(details).toContainText("3 images were removed when this page loaded");
  await expect(details).toContainText("2 images point at media that no longer exists");
  await expect(details).toContainText("1 image has a width or height of zero");
  await expect(details).toContainText("1 image is in the media folder but not linked to the media library");
  await expect(details).toContainText("Select Clean up, then save the page.");
});

test("Clean up and Save send the clean markup, keeping visible images and all the text", async ({ page }) => {
  await openPage(page, "Media Notice Test");

  const notice = page.locator(NOTICE);
  await expect(notice.getByText("7 images need attention")).toBeVisible({ timeout: 15_000 });

  // Read the real save request, then abort it so the seeded page is left untouched for the next run.
  // Only the PUT to .../management/api/v1/document/{id} is the save itself; the validation call before
  // it goes to .../v1.1/... and is let through.
  let savedBody: string | null = null;
  await page.route(/\/management\/api\/v1\/document\/[0-9a-f-]+$/, async (route) => {
    if (route.request().method() === "PUT") {
      savedBody = route.request().postData();
      await route.abort();
    } else {
      await route.continue();
    }
  });

  await notice.getByRole("button", { name: "Clean up" }).click();
  await expect(notice.getByText("Cleaned up. Save the page to keep the change.")).toBeVisible();
  await expect(notice.getByRole("button", { name: "Clean up" })).toHaveCount(0);

  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect.poll(() => savedBody, { timeout: 15_000 }).not.toBeNull();

  const payload = JSON.parse(savedBody as unknown as string) as {
    values: Array<{ alias: string; value: { markup?: string } | null }>;
  };
  const markup = payload.values.find((v) => v.alias === "bodyText")?.value?.markup;
  expect(markup, "the save request should carry the Body Text markup").toBeTruthy();

  // A real DOM parse of what would be stored, not substring matching.
  const stored = await page.evaluate((html) => {
    const doc = new DOMParser().parseFromString(html, "text/html");
    return {
      images: Array.from(doc.querySelectorAll("img")).map((img) => img.getAttribute("src")),
      paragraphs: Array.from(doc.querySelectorAll("p")).map((p) => p.textContent?.trim() ?? ""),
    };
  }, markup as string);

  // Everything invisible or broken is gone; the visible /media/ image (CASE4) and the external image
  // (CASE6) are untouched.
  expect(stored.images.sort()).toEqual(["/media/abc/y.jpg", "https://example.com/e.jpg"]);
  expect(markup).not.toContain("99999999-aaaa-bbbb-cccc-000000000001");

  // No text was lost, and the paragraphs that held the removed images are still there.
  expect(stored.paragraphs).toHaveLength(8);
  for (let i = 1; i <= 8; i++) {
    expect(stored.paragraphs.some((text) => text.startsWith(`CASE${i} `)), `CASE${i} text should survive`).toBe(true);
  }
});

test("the notice stays hidden on a page with nothing to report", async ({ page }) => {
  await openPage(page, "Media Notice Clean");

  // The status bar has loaded (the word count is the other item in it)...
  await expect(page.getByText(/\d+ words?/)).toBeVisible({ timeout: 15_000 });
  // ...but the notice itself shows nothing.
  await expect(page.locator(NOTICE).getByText(/need attention/)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Clean up" })).toHaveCount(0);
});
