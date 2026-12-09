#!/usr/bin/env node
/**
 * Runs the Playwright suite against the LOCAL Supabase stack in demo mode (mock AI).
 * Refuses to run against anything but localhost, and resets the local database first
 * so every run starts from the same state. Usage: npm run test:e2e [-- playwright args]
 */
import { execFileSync, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";

function localSupabaseEnv() {
  let output;
  try {
    output = execFileSync("npx", ["supabase", "status", "-o", "env"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  } catch {
    console.error("Local Supabase is not running. Start Docker, then: npx supabase start");
    process.exit(1);
  }
  const env = {};
  for (const line of output.split("\n")) {
    const match = line.match(/^([A-Z_]+)="?(.*?)"?$/);
    if (match) {
      env[match[1]] = match[2];
    }
  }
  return env;
}

const local = localSupabaseEnv();
if (!local.API_URL || !local.ANON_KEY || !local.SERVICE_ROLE_KEY) {
  console.error("`supabase status` did not report a local API URL and keys; is the local stack running?");
  process.exit(1);
}
const apiUrl = new URL(local.API_URL);
if (!["127.0.0.1", "localhost"].includes(apiUrl.hostname)) {
  console.error(`Refusing to run E2E tests against a non-local database: ${apiUrl.hostname}`);
  process.exit(1);
}

console.log("Resetting the local database…");
execFileSync("npx", ["supabase", "db", "reset", "--no-seed"], { stdio: ["ignore", "ignore", "inherit"] });

// Process env wins over .env.local in Next.js, so these values override the real ones.
// Production-only secrets are blanked so the test server can never use them.
const childEnv = {
  ...process.env,
  NEXT_PUBLIC_SUPABASE_URL: local.API_URL,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: local.ANON_KEY,
  SUPABASE_SERVICE_ROLE_KEY: local.SERVICE_ROLE_KEY,
  E2E_SUPABASE_URL: local.API_URL,
  E2E_SERVICE_ROLE_KEY: local.SERVICE_ROLE_KEY,
  E2E_ANON_KEY: local.ANON_KEY,
  DEMO_MODE: "true",
  PUBLIC_CACHE_SECONDS: "0",
  RESPONDER_INVITE_CODE: "e2e-responder-code-0001",
  E2E_RESPONDER_CODE: "e2e-responder-code-0001",
  AI_API_KEY: "",
  VERCEL_OIDC_TOKEN: "",
  // Test logins for the sign-in page; e2e/demo-logins.spec.ts creates the accounts. Fresh passwords each run.
  DEMO_LOGINS: JSON.stringify(
    ["responder", "supervisor", "admin"].map((role) => ({ role, email: `e2e-demo-${role}@example.test`, password: randomBytes(12).toString("base64url") })),
  ),
};
if (childEnv.NEXT_PUBLIC_SUPABASE_URL !== local.API_URL || childEnv.DEMO_MODE !== "true") {
  console.error("E2E environment is not pointing at the local stack in demo mode; aborting.");
  process.exit(1);
}

const result = spawnSync("npx", ["playwright", "test", ...process.argv.slice(2)], { stdio: "inherit", env: childEnv });
process.exit(result.status ?? 1);
