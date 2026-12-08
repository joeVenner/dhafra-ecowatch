import { describe, expect, it } from "vitest";
import { ADMIN_ROLES, homePathFor, isRole, REVIEW_ROLES, ROLES, STAFF_ROLES, WORKER_ROLES } from "@/lib/auth/roles";

describe("roles", () => {
  it("recognises only known roles", () => {
    for (const role of ROLES) expect(isRole(role)).toBe(true);
    for (const value of ["", "Admin", "worker", null, undefined, 1, {}]) expect(isRole(value)).toBe(false);
  });

  it("nests permissions: admin ⊃ worker admin ⊃ worker; users have none", () => {
    expect(WORKER_ROLES).toEqual(["responder", "supervisor", "admin"]);
    expect(REVIEW_ROLES).toEqual(["supervisor", "admin"]);
    expect(ADMIN_ROLES).toEqual(["admin"]);
    for (const group of [WORKER_ROLES, REVIEW_ROLES, ADMIN_ROLES]) expect(group).not.toContain("reporter");
  });

  it("never lets an admin hand out the reporter role as a staff role", () => {
    expect(STAFF_ROLES).not.toContain("reporter");
  });

  it("sends each role to its own panel", () => {
    expect(ROLES.map(homePathFor)).toEqual(["/me", "/console/work", "/console", "/console"]);
  });
});
