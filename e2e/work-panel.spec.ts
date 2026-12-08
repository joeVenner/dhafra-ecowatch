import { expect, test } from "@playwright/test";
import { accessToken, bearer, createStaff, newPerson, reportSpot, spotOfReporter, userIdOf } from "./helpers";

test("a worker sees assigned spots first and their own numbers", async ({ browser, request }) => {
  const worker = await createStaff("responder");
  const supervisor = await createStaff("supervisor");
  const reporter = await newPerson(browser);
  await reportSpot(reporter.page);
  const spotId = await spotOfReporter(await userIdOf(reporter.page));
  expect((await request.post(`/api/spots/${spotId}/assign`, { headers: bearer(supervisor.token), data: { assigneeId: worker.userId } })).status()).toBe(200);

  const { page } = await newPerson(browser);
  await page.goto("/login");
  await page.getByLabel("Email").fill(worker.email);
  await page.getByLabel("Password").fill(worker.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/console\/work$/);

  // My numbers: one spot assigned now, nothing cleaned yet.
  const stats = page.getByRole("region", { name: "My numbers" });
  await expect(stats.getByText("Assigned to me now")).toBeVisible();
  expect(await (await request.get("/api/work/stats", { headers: bearer(worker.token) })).json()).toEqual({
    cleanups: 0,
    kgRemoved: 0,
    bagsFilled: 0,
    points: 0,
    assignedNow: 1,
  });

  // The assigned spot is the first card, marked for this worker.
  const firstCard = page.locator("article").first();
  await expect(firstCard).toHaveAttribute("aria-labelledby", `spot-${spotId}`);
  await expect(firstCard.getByText("Assigned to you")).toBeVisible();

  // Stats are for workers only.
  expect((await request.get("/api/work/stats")).status()).toBe(401);
  expect((await request.get("/api/work/stats", { headers: bearer(await accessToken(reporter.page)) })).status()).toBe(403);
});
