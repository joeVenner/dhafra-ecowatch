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
import { userInfo } from "node:os";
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
      // Passwords are kept exactly as typed: /login sends them untrimmed.
      return hidden ? line : line.trim();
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
  if (user && user.app_metadata?.staff_provisioned !== true) {
    // Reporters can save an account with any email without proving it is theirs. Promoting
    // such an account would hand admin rights to whoever chose its password.
    const { data: profile } = await db.from("profiles").select("role").eq("id", user.id).maybeSingle();
    if (!profile || profile.role === "reporter") {
      prompter.close();
      console.error(
        "This email belongs to a self-made reporter account, which cannot be made admin. Use another email, " +
          "or delete that account in the Supabase dashboard (Authentication > Users) if it is yours, then run this again.",
      );
      process.exit(1);
    }
  }
  const action = user ? "PROMOTE the existing account (it keeps its password)" : "CREATE a new account";
  const answer = await ask(`Project ${new URL(url).host}: ${action} ${email} as admin. Type "yes" to continue: `);
  if (answer.toLowerCase() !== "yes") {
    prompter.close();
    console.log("Nothing changed.");
    return;
  }
  if (!user) {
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
    const { data, error } = await db.auth.admin.createUser({ email, password, email_confirm: true, app_metadata: { staff_provisioned: true } });
    if (error || !data.user) {
      console.error(`Could not create the account: ${error?.message ?? "no user returned"}`);
      process.exit(1);
    }
    user = data.user;
  }

  if (user.app_metadata?.staff_provisioned !== true) {
    const { error: markError } = await db.auth.admin.updateUserById(user.id, { app_metadata: { staff_provisioned: true } });
    if (markError) {
      console.error(`Could not mark the account as staff: ${markError.message}`);
      process.exit(1);
    }
  }

  // Role and audit row are written together by one database function.
  const { data: previousRole, error: roleError } = await db.rpc("set_role_audited", {
    p_subject: user.id,
    p_role: "admin",
    p_actor: null,
    p_note: `create-admin script (${userInfo().username})`,
  });
  if (roleError || previousRole === null) {
    console.error(`Could not make the account an admin: ${roleError?.message ?? "profile missing"}. Running the script again is safe.`);
    process.exit(1);
  }
  const { error: enableError } = await db.from("profiles").update({ is_disabled: false }).eq("id", user.id);
  if (enableError) {
    console.error(`Admin set, but re-enabling the account failed: ${enableError.message}`);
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
