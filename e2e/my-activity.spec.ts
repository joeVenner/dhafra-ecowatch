import { expect, test } from "@playwright/test";
import { accessToken, newPerson, reportSpot } from "./helpers";

/** US-6: a reporter sees their points and what happened to their reports on the home screen. */
test("home shows my points and reports only after I have reported", async ({ browser, request }) => {
  const person = await newPerson(browser);

  // A first visit shows no activity and does not create an anonymous account.
  await person.page.goto("/");
  await expect(person.page.getByRole("link", { name: "Report waste" })).toBeVisible();
  await expect(person.page.getByRole("heading", { name: "Your reports" })).toHaveCount(0);
  await expect(accessToken(person.page)).rejects.toThrow(/No Supabase session/);

  await reportSpot(person.page);
  await person.page.goto("/");
  const impact = person.page.getByRole("region", { name: "Impact so far" });
  await expect(impact.getByText("Reports", { exact: true })).toBeVisible();
  await expect(impact.locator("dd").first()).not.toHaveText("—");
  const activity = person.page.getByRole("region", { name: "Your reports" });
  await expect(activity).toBeVisible();
  await expect(activity.locator("p", { hasText: "Your points" })).toContainText("10");
  await expect(activity.getByRole("listitem")).toHaveCount(1);
  await expect(activity.getByRole("listitem").first()).toContainText("Plastic bags, Food waste");
  await expect(activity.getByRole("listitem").first()).toContainText("Waiting for clean-up");

  // The endpoint needs a session and returns only the caller's own reports.
  expect((await request.get("/api/me/reports")).status()).toBe(401);
  const mine = await request.get("/api/me/reports", { headers: { Authorization: `Bearer ${await accessToken(person.page)}` } });
  const body = (await mine.json()) as { reports: Record<string, unknown>[] };
  expect(body.reports).toHaveLength(1);
  expect(Object.keys(body.reports[0]).sort()).toEqual(["priorityLevel", "reportCount", "reportedAt", "status", "wasteTypes"]);

  await person.context.close();
});
