#!/usr/bin/env node
/**
 * Creates (or resets) the three shared test logins shown on the sign-in page: a worker, a worker
 * admin and an admin. Run it yourself, in your own terminal:
 *
 *   npm run demo-logins
 *
 * It reads NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY from the environment or
 * .env.local, gives each account a new random password, and writes the DEMO_LOGINS value to
 * .env.demo-logins.local (git-ignored). Running it again changes all three passwords, which is
 * how to lock testers out after the field test. Passwords are never printed.
 */
import { createClient } from "@supabase/supabase-js";
import { randomBytes } from "node:crypto";
import { chmodSync, writeFileSync } from "node:fs";
import { userInfo } from "node:os";
import { createInterface } from "node:readline/promises";

const OUTPUT_FILE = ".env.demo-logins.local";
const ACCOUNTS = [
  { role: "responder", email: "tester.worker@example.com", nickname: "Test worker" },
  { role: "supervisor", email: "tester.workeradmin@example.com", nickname: "Test worker admin" },
  { role: "admin", email: "tester.admin@example.com", nickname: "Test admin" },
];

async function findUserByEmail(db, email) {
  for (let page = 1; page <= 50; page += 1) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw new Error(`Could not list users: ${error.message}`);
    const match = data.users.find((user) => user.email?.toLowerCase() === email);
    if (match) return match;
    if (data.users.length < 200) return null;
  }
  return null;
}

// Server-only marker: the app limits what these shared accounts may change (lib/admin/test-accounts.ts).
const APP_METADATA = { staff_provisioned: true, test_login: true };

async function provision(db, account, password) {
  let user = await findUserByEmail(db, account.email);
  if (user && user.app_metadata?.staff_provisioned !== true) {
    // Someone saved a reporter account under this email; never give it staff rights.
    throw new Error(`${account.email} is a self-made reporter account. Delete it in Supabase (Authentication > Users) and run this again.`);
  }
  if (user) {
    // Also lifts a sign-in ban left by a tester who disabled this account.
    const { error } = await db.auth.admin.updateUserById(user.id, { password, ban_duration: "none", app_metadata: APP_METADATA });
    if (error) throw new Error(`Could not reset the password of ${account.email}: ${error.message}`);
  } else {
    const { data, error } = await db.auth.admin.createUser({
      email: account.email,
      password,
      email_confirm: true,
      app_metadata: APP_METADATA,
    });
    if (error || !data.user) throw new Error(`Could not create ${account.email}: ${error?.message ?? "no user returned"}`);
    user = data.user;
  }
  const { data: previousRole, error: roleError } = await db.rpc("set_role_audited", {
    p_subject: user.id,
    p_role: account.role,
    p_actor: null,
    p_note: `demo-logins script (${userInfo().username})`,
  });
  if (roleError || previousRole === null) throw new Error(`Could not set the role of ${account.email}: ${roleError?.message ?? "profile missing"}`);
  const { error: profileError } = await db.from("profiles").update({ is_disabled: false, nickname: account.nickname }).eq("id", user.id);
  if (profileError) throw new Error(`Could not enable ${account.email}: ${profileError.message}`);
}

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    console.error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (for example in .env.local).");
    process.exit(1);
  }
  const host = new URL(url).host;
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await rl.question(
    `Project ${host}: create or reset ${ACCOUNTS.map((account) => account.email).join(", ")} with NEW passwords that anyone with the site link will see. Type "yes" to continue: `,
  );
  rl.close();
  if (answer.trim().toLowerCase() !== "yes") {
    console.log("Nothing changed.");
    return;
  }
  const db = createClient(url, serviceKey, { auth: { persistSession: false } });
  const logins = ACCOUNTS.map((account) => ({ role: account.role, email: account.email, password: randomBytes(12).toString("base64url") }));
  // Written before any account changes, so the file always holds the newest passwords.
  // Only the raw value, so it can be piped straight into `vercel env add`.
  writeFileSync(OUTPUT_FILE, JSON.stringify(logins), { mode: 0o600 });
  chmodSync(OUTPUT_FILE, 0o600);
  for (const [index, account] of ACCOUNTS.entries()) {
    try {
      await provision(db, account, logins[index].password);
    } catch (error) {
      throw new Error(`${error instanceof Error ? error.message : error}\nSome passwords may have changed already: fix the problem and run this script again.`);
    }
    console.log(`Ready: ${account.email} (${account.role})`);
  }
  console.log(`\nSaved DEMO_LOGINS to ${OUTPUT_FILE} (git-ignored). Put it on Vercel and redeploy:`);
  console.log(`  npx vercel env rm DEMO_LOGINS production --yes   # only if it already exists`);
  console.log(`  npx vercel env add DEMO_LOGINS production < ${OUTPUT_FILE}`);
  console.log(`  npx vercel deploy --prod --archive=tgz`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
