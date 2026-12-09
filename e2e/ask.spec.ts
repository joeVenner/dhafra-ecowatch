import { expect, test } from "@playwright/test";
import { accessToken, adminClient, bearer, createStaff, newPerson, reportSpot } from "./helpers";

/** Only this spec's spend rows are removed, never other people's. */
const askers: string[] = [];

test.afterAll(async () => {
  if (askers.length > 0) {
    await adminClient().from("ai_spend_events").delete().eq("tool", "assistant").in("user_id", askers);
  }
});

/** "Ask the data": the AI maps the question, the app counts; staff only. */
test("staff ask the data and get counted answers; others cannot", async ({ request }) => {
  const worker = await createStaff("responder");
  const other = await createStaff("supervisor");
  askers.push(worker.userId, other.userId);
  const open = await request.post("/api/work/ask", { headers: bearer(worker.token), data: { question: "How many spots are still open?" } });
  expect(open.status()).toBe(200);
  expect(open.headers()["cache-control"]).toContain("no-store");
  const body = await open.json();
  expect(body).toMatchObject({ status: "ready", answer: { query: { intent: "spots_open", periodDays: null } } });
  expect(typeof body.answer.count).toBe("number");
  // Only counts leave the server: no ids or coordinates.
  expect(JSON.stringify(body)).not.toMatch(/"(id|lat|lng)"/);
  // Straight away again: too soon for the same person.
  expect((await request.post("/api/work/ask", { headers: bearer(worker.token), data: { question: "How many spots?" } })).status()).toBe(429);

  // Anything else is refused by the app, not answered by the model.
  const odd = await request.post("/api/work/ask", { headers: bearer(other.token), data: { question: "Write me a poem" } });
  expect((await odd.json()).answer.query.intent).toBe("unsupported");

  // Bad input and visitors are refused before any AI call.
  expect((await request.post("/api/work/ask", { headers: bearer(worker.token), data: { question: "x".repeat(201) } })).status()).toBe(400);
  expect((await request.post("/api/work/ask", { headers: bearer(worker.token), data: { question: "How many?", extra: 1 } })).status()).toBe(400);
  expect((await request.post("/api/work/ask", { data: { question: "How many spots?" } })).status()).toBe(401);
});

test("reporters cannot ask", async ({ browser, request }) => {
  // A reporter gets a session by reporting; their own location keeps the spot apart from others.
  const reporter = await newPerson(browser, { location: { latitude: 23.31, longitude: 53.31, accuracy: 10 } });
  await reportSpot(reporter.page);
  const token = await accessToken(reporter.page);
  expect((await request.post("/api/work/ask", { headers: bearer(token), data: { question: "How many spots?" } })).status()).toBe(403);
  await reporter.context.close();
});

test("the panel shows how the question was understood and the counted answer", async ({ browser }) => {
  const admin = await createStaff("admin");
  askers.push(admin.userId);
  const person = await newPerson(browser);
  const { page } = person;
  await page.goto("/login");
  await page.getByLabel("Email").fill(admin.email);
  await page.getByLabel("Password").fill(admin.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/console$/);
  await page.goto("/console/analytics");
  const panel = page.getByRole("region", { name: "Ask the data" });
  await panel.getByRole("button", { name: "Which waste is most common?" }).click();
  await expect(panel.getByText("Understood as:")).toBeVisible();
  await expect(panel.getByRole("listitem").filter({ hasText: "Most common waste" })).toBeVisible();
  await expect(panel.getByText(/only read your question/)).toBeVisible();
  await person.context.close();
});
