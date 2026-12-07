import { expect, test } from "@playwright/test";
import { adminClient, newPerson, reportSpot, spotOfReporter, userIdOf } from "./helpers";

/** Duplicate detection (US-3) and the Arabic, right-to-left default (spec 13). */

test("a second report at the same place merges into the same spot", async ({ browser }) => {
  const first = await newPerson(browser);
  const second = await newPerson(browser);
  await reportSpot(first.page);
  await reportSpot(second.page);
  await expect(second.page.getByText(/You are not alone: \d+ reports here/)).toBeVisible();

  const firstSpot = await spotOfReporter(await userIdOf(first.page));
  const secondSpot = await spotOfReporter(await userIdOf(second.page));
  expect(secondSpot).toBe(firstSpot);
  const { data } = await adminClient().from("spots").select("report_count").eq("id", firstSpot).single();
  expect(data?.report_count).toBeGreaterThanOrEqual(2);

  await first.context.close();
  await second.context.close();
});

test("Arabic is the default, right to left", async ({ browser }) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.locator("html")).toHaveAttribute("lang", "ar");
  await expect(page.getByRole("link", { name: "بلّغ عن نفايات" })).toBeVisible();
  await page.getByRole("button", { name: "English" }).click();
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  await context.close();
});
