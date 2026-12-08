#!/usr/bin/env node
/**
 * Fills the database with sample users, workers and six weeks of history, so the console,
 * map and insights have something to show in the hackathon demo. Every sample row is marked
 * `is_demo` (spots, reports, clean-ups) or `app_metadata.demo` (accounts). Sample AI descriptions are
 * stored with model "sample-data" and disappear with their reports (on delete cascade).
 *
 *   npm run seed:demo                           # local stack (refuses any other host)
 *   npm run seed:demo -- --remote=<host>        # another project: name its host exactly
 *   npm run seed:demo -- --remove [--remote=…]  # delete all sample data, keep real data
 *
 * Seeding first removes earlier sample data, so it can be run again. Sample accounts get
 * random passwords that are never printed or stored: nobody can sign in as them.
 */
import { createClient } from "@supabase/supabase-js";
import { randomBytes, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { DEMO_AFTER_PHOTO, DEMO_AI_MODEL, DEMO_PHOTOS, DEMO_REPORTER_COUNT, DEMO_SUPERVISOR_NAMES, DEMO_WORKER_NAMES, planDemo } from "../lib/demo/plan.ts";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);
const EMAIL_DOMAIN = "example.com"; // reserved for examples (RFC 2606): never a real inbox
const CHUNK = 200;

function parseArgs(argv) {
  const remote = argv.find((arg) => arg.startsWith("--remote="))?.slice("--remote=".length) ?? null;
  return { remote, isRemove: argv.includes("--remove") };
}

/** Refuses a non-local database unless its host was named on the command line. */
function checkTarget(url, remote) {
  const host = new URL(url).host;
  const hostname = new URL(url).hostname;
  if (LOCAL_HOSTS.has(hostname)) {
    return host;
  }
  if (remote !== host) {
    throw new Error(`Refusing to touch ${host}. To use it, run again with --remote=${host}`);
  }
  return host;
}

function chunks(items, size = CHUNK) {
  const out = [];
  for (let index = 0; index < items.length; index += size) out.push(items.slice(index, index + size));
  return out;
}

async function must(promise, what) {
  const { data, error } = await promise;
  if (error) throw new Error(`${what}: ${error.message}`);
  return data;
}

async function listDemoUsers(db) {
  const found = [];
  for (let page = 1; page <= 100; page += 1) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw new Error(`Could not list users: ${error.message}`);
    found.push(...data.users.filter((user) => user.app_metadata?.demo === true));
    if (data.users.length < 200) break;
  }
  return found;
}

/**
 * Refuses to remove anything if real data hangs off sample data: a real report merged into a
 * sample spot (before dedup ignored them) or a real clean-up by a sample worker. Deleting would
 * orphan or delete real rows, so a person must look first.
 */
async function countRealDataOnSamples(db, demoUserIds) {
  const count = async (query, what) => {
    const { count: found, error } = await query;
    if (error) throw new Error(`${what}: ${error.message}`);
    return found ?? 0;
  };
  let total = 0;
  total += await count(
    db.from("reports").select("id, spots!inner(is_demo)", { count: "exact", head: true }).eq("is_demo", false).eq("spots.is_demo", true),
    "check real reports on sample spots",
  );
  total += await count(
    db.from("cleanups").select("id, spots!inner(is_demo)", { count: "exact", head: true }).eq("is_demo", false).eq("spots.is_demo", true),
    "check real clean-ups on sample spots",
  );
  for (const ids of chunks(demoUserIds)) {
    total += await count(db.from("cleanups").select("id", { count: "exact", head: true }).eq("is_demo", false).in("responder_id", ids), "check clean-ups by sample workers");
  }
  return total;
}

/** Deletes sample rows and accounts only; real rows have is_demo = false and no demo flag. */
async function removeDemo(db) {
  const users = await listDemoUsers(db);
  const userIds = users.map((user) => user.id);
  const attached = await countRealDataOnSamples(db, userIds);
  if (attached > 0) {
    throw new Error(`${attached} real report(s) or clean-up(s) are attached to sample data. Nothing was removed; check them first.`);
  }
  // After photos that staff took on sample spots while trying the demo: real files, sample rows.
  const strayPhotos = await must(
    db.from("cleanups").select("after_photo_path").eq("is_demo", true).neq("after_photo_path", DEMO_AFTER_PHOTO),
    "list sample clean-up photos",
  );
  const spots = await must(db.from("spots").delete().eq("is_demo", true).select("id"), "delete sample spots");
  const reports = await must(db.from("reports").delete().eq("is_demo", true).select("id"), "delete sample reports");
  for (const ids of chunks(userIds)) {
    // Real spots might have been claimed or assigned by a sample worker in the demo: let go first.
    await must(db.from("spots").update({ claimed_by: null, claimed_at: null }).in("claimed_by", ids), "release claims");
    await must(db.from("cleanups").delete().in("responder_id", ids).eq("is_demo", true), "delete sample clean-ups");
  }
  for (const user of users) {
    const { error } = await db.auth.admin.deleteUser(user.id);
    if (error) throw new Error(`delete sample account: ${error.message}`);
  }
  await db.storage.from("photos").remove([...DEMO_PHOTOS, DEMO_AFTER_PHOTO, ...strayPhotos.map((row) => row.after_photo_path)]);
  console.log(
    `Removed ${spots.length} sample spots, ${reports.length} sample reports, ${users.length} sample accounts` +
      (strayPhotos.length > 0 ? ` and ${strayPhotos.length} staff photo(s) taken on sample spots.` : "."),
  );
}

async function createAccount(db, email, role, nickname) {
  const { data, error } = await db.auth.admin.createUser({
    email,
    password: randomBytes(24).toString("base64url"), // never stored or shown
    email_confirm: true,
    app_metadata: { demo: true },
  });
  if (error || !data.user) throw new Error(`create ${email}: ${error?.message ?? "no user"}`);
  await must(db.from("profiles").update({ role, nickname }).eq("id", data.user.id), `set role for ${email}`);
  return data.user.id;
}

const point = (lat, lng) => `SRID=4326;POINT(${lng} ${lat})`;

async function seed(db) {
  await removeDemo(db);
  const plan = planDemo(new Date());

  // Photos: four sample images in the private bucket, shared by every sample report.
  const assets = fileURLToPath(new URL("./seed-assets/", import.meta.url));
  for (const path of [...DEMO_PHOTOS, DEMO_AFTER_PHOTO]) {
    const bytes = await readFile(`${assets}${path.replace("demo/", "")}`);
    const { error } = await db.storage.from("photos").upload(path, bytes, { contentType: "image/jpeg", upsert: true });
    if (error) throw new Error(`upload ${path}: ${error.message}`);
  }

  const reporters = [];
  for (let index = 0; index < DEMO_REPORTER_COUNT; index += 1) {
    reporters.push(await createAccount(db, `demo-reporter-${String(index + 1).padStart(2, "0")}@${EMAIL_DOMAIN}`, "reporter", null));
  }
  const workers = [];
  for (const name of DEMO_WORKER_NAMES) workers.push(await createAccount(db, `demo-worker-${name}@${EMAIL_DOMAIN}`, "responder", name));
  const supervisors = [];
  for (const name of DEMO_SUPERVISOR_NAMES) supervisors.push(await createAccount(db, `demo-supervisor-${name}@${EMAIL_DOMAIN}`, "supervisor", name));

  const spotRows = plan.spots.map((spot) => ({
    location: point(spot.lat, spot.lng),
    status: spot.status,
    waste_types: spot.wasteTypes,
    amount: spot.amount,
    animal_risk: spot.animalRisk,
    priority_level: spot.level,
    priority_score: spot.score,
    needs_review: spot.needsReview,
    is_hazard: spot.isHazard,
    report_count: spot.reports.length,
    claimed_by: spot.claimedBy === null ? null : workers[spot.claimedBy],
    claimed_at: spot.claimedAt,
    assigned_to: spot.assignedTo === null ? null : workers[spot.assignedTo],
    assigned_at: spot.assignedTo === null ? null : spot.claimedAt ?? spot.firstReportedAt,
    first_reported_at: spot.firstReportedAt,
    last_reported_at: spot.lastReportedAt,
    cleaned_at: spot.cleanedAt,
    kg_removed: spot.cleanup?.decidedAt ? spot.cleanup.kgRemoved : null,
    bags_filled: spot.cleanup?.decidedAt ? spot.cleanup.bagsFilled : null,
    is_demo: true,
  }));
  const spotIds = [];
  for (const rows of chunks(spotRows)) {
    const inserted = await must(db.from("spots").insert(rows).select("id"), "insert sample spots");
    spotIds.push(...inserted.map((row) => row.id));
  }

  const reportRows = plan.spots.flatMap((spot, index) =>
    spot.reports.map((report) => ({
      id: randomUUID(),
      spot_id: spotIds[index],
      reporter_id: reporters[report.reporter],
      photo_path: report.photo,
      captured_at: report.createdAt,
      gps_accuracy_m: report.gpsAccuracyM,
      location: point(report.lat, report.lng),
      channel: report.channel,
      ui_language: report.uiLanguage,
      confirmed_at: report.createdAt,
      created_at: report.createdAt,
      is_demo: true,
    })),
  );
  for (const rows of chunks(reportRows)) await must(db.from("reports").insert(rows), "insert sample reports");

  // What the AI "said" about each sample photo, so spot pages show a description like real reports do.
  const analyses = plan.spots.flatMap((spot) => spot.reports);
  const analysisRows = analyses.map((report, index) => ({
    report_id: reportRows[index].id,
    kind: "vision",
    model: DEMO_AI_MODEL,
    prompt_version: "sample",
    output: report.ai,
    created_at: report.createdAt,
  }));
  for (const rows of chunks(analysisRows)) await must(db.from("ai_analyses").insert(rows), "insert sample AI descriptions");

  const cleanupRows = plan.spots.flatMap((spot, index) =>
    spot.cleanup
      ? [
          {
            spot_id: spotIds[index],
            responder_id: workers[spot.cleanup.worker],
            after_photo_path: DEMO_AFTER_PHOTO,
            ai_verdict: spot.cleanup.aiVerdict,
            human_verdict: spot.cleanup.decidedAt ? "confirmed" : null,
            kg_removed: spot.cleanup.kgRemoved,
            bags_filled: spot.cleanup.bagsFilled,
            decided_at: spot.cleanup.decidedAt,
            created_at: spot.cleanup.createdAt,
            is_demo: true,
          },
        ]
      : [],
  );
  for (const rows of chunks(cleanupRows)) await must(db.from("cleanups").insert(rows), "insert sample clean-ups");

  // Audit trail, so the activity feed and per-spot history look like real use.
  const auditRows = plan.spots.flatMap((spot, index) => {
    const spotId = spotIds[index];
    const rows = [{ spot_id: spotId, actor_id: reporters[spot.reports[0].reporter], from_status: null, to_status: "open", note: "sample data", created_at: spot.firstReportedAt }];
    if (spot.assignedTo !== null) {
      rows.push({ spot_id: spotId, actor_id: supervisors[index % supervisors.length], from_status: "assign:none", to_status: `assign:${workers[spot.assignedTo]}`, note: "sample data", created_at: spot.claimedAt ?? spot.firstReportedAt });
    }
    const worker = spot.cleanup?.worker ?? spot.claimedBy;
    if (worker !== null && spot.claimedAt) {
      rows.push({ spot_id: spotId, actor_id: workers[worker], from_status: "open", to_status: "claimed", note: "sample data", created_at: spot.claimedAt });
    }
    if (spot.cleanup) {
      rows.push({ spot_id: spotId, actor_id: workers[spot.cleanup.worker], from_status: "claimed", to_status: "pending_review", note: "sample data", created_at: spot.cleanup.createdAt });
      if (spot.cleanup.decidedAt) {
        rows.push({ spot_id: spotId, actor_id: workers[spot.cleanup.worker], from_status: "pending_review", to_status: "cleaned", note: "sample data", created_at: spot.cleanup.decidedAt });
      }
    }
    return rows;
  });
  for (const rows of chunks(auditRows)) await must(db.from("audit_events").insert(rows), "insert sample audit trail");

  for (const [index, points] of plan.reporterPoints.entries()) {
    if (points > 0) await must(db.from("profiles").update({ points }).eq("id", reporters[index]), "set reporter points");
  }
  for (const [index, points] of plan.workerPoints.entries()) {
    await must(db.from("profiles").update({ points }).eq("id", workers[index]), "set worker points");
  }

  console.log(
    `Seeded ${spotRows.length} spots, ${reportRows.length} reports, ${cleanupRows.length} clean-ups and ` +
      `${reporters.length + workers.length + supervisors.length} sample accounts (all marked as sample data).`,
  );
}

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    throw new Error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (for example in .env.local).");
  }
  const { remote, isRemove } = parseArgs(process.argv.slice(2));
  const host = checkTarget(url, remote);
  console.log(`${isRemove ? "Removing" : "Seeding"} sample data on ${host}…`);
  const db = createClient(url, serviceKey, { auth: { persistSession: false } });
  await (isRemove ? removeDemo(db) : seed(db));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
