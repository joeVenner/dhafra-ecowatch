#!/usr/bin/env node
/**
 * Creates (or promotes) the first admin account. Run it yourself, once, in your own terminal:
 *
 *   npm run create-admin
 *
 * It reads NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY from the environment or
 * .env.local, asks for the email and a password (typed hidden, never printed or logged), and
 * writes an audit row. An existing account with that email keeps its password and is promoted.
 */
import { createClient } from "@supabase/supabase-js";
import { createInterface } from "node:readline";

const MIN_PASSWORD_LENGTH = 12;

/**
 * One reader for the whole run (several readers on one stdin lose piped lines).
 * While `hidden` is set, typed characters are not echoed.
 */
function createPrompter() {
  const isTerminal = process.stdin.isTTY === true;
  const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: isTerminal });
  const queued = [];
  const waiting = [];
  let isClosed = false;
  let isMuted = false;
  rl._writeToOutput = (text) => {
    if (!isMuted) rl.output.write(text);
  };
  rl.on("line", (line) => (waiting.length > 0 ? waiting.shift()(line) : queued.push(line)));
  rl.on("close", () => {
    isClosed = true;
    while (waiting.length > 0) waiting.shift()(null);
  });
  return {
    async ask(question, { hidden = false } = {}) {
      process.stdout.write(question);
      isMuted = hidden;
      const line = queued.length > 0 ? queued.shift() : isClosed ? null : await new Promise((resolve) => waiting.push(resolve));
      isMuted = false;
      if (hidden || !isTerminal) process.stdout.write("\n");
      if (line === null) throw new Error("Input ended before all answers were given.");
      return line.trim();
    },
    close: () => rl.close(),
  };
}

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

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    console.error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (for example in .env.local).");
    process.exit(1);
  }
  console.log(`Supabase project: ${new URL(url).host}`);

  const prompter = createPrompter();
  const ask = (question, options) => prompter.ask(question, options);
  const email = (await ask("Admin email: ")).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    console.error("That does not look like an email address.");
    process.exit(1);
  }

  const db = createClient(url, serviceKey, { auth: { persistSession: false } });
  let user = await findUserByEmail(db, email);
  if (user) {
    console.log("An account with this email exists: it will be promoted to admin and keep its password.");
  } else {
    const password = await ask(`Password (at least ${MIN_PASSWORD_LENGTH} characters, hidden): `, { hidden: true });
    if (password.length < MIN_PASSWORD_LENGTH) {
      console.error(`The password must have at least ${MIN_PASSWORD_LENGTH} characters.`);
      process.exit(1);
    }
    const again = await ask("Repeat the password: ", { hidden: true });
    if (again !== password) {
      console.error("The passwords do not match.");
      process.exit(1);
    }
    const { data, error } = await db.auth.admin.createUser({ email, password, email_confirm: true });
    if (error || !data.user) {
      console.error(`Could not create the account: ${error?.message ?? "no user returned"}`);
      process.exit(1);
    }
    user = data.user;
  }

  const { data: before, error: readError } = await db.from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (readError || !before) {
    console.error(`Could not read the profile: ${readError?.message ?? "missing"}`);
    process.exit(1);
  }
  const { error: updateError } = await db.from("profiles").update({ role: "admin", is_disabled: false }).eq("id", user.id);
  if (updateError) {
    console.error(`Could not make the account an admin: ${updateError.message}`);
    process.exit(1);
  }
  const { error: auditError } = await db.from("audit_events").insert({
    actor_id: null,
    subject_id: user.id,
    from_status: `role:${before.role}`,
    to_status: "role:admin",
    note: "create-admin script",
  });
  if (auditError) {
    console.error(`Admin set, but the audit row failed: ${auditError.message}`);
    process.exit(1);
  }
  prompter.close();
  console.log("Done. Sign in at /login with this email.");
}

main().catch((error) => {
  process.exitCode = 1;
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
