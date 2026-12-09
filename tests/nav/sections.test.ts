import { describe, expect, it } from "vitest";
import { consoleSectionsFor, isCurrentPath, rolesForConsolePath, SITE_NAV } from "@/lib/nav/sections";

const hrefs = (role: Parameters<typeof consoleSectionsFor>[0]) => consoleSectionsFor(role).map((section) => section.href);

describe("console sections", () => {
  it("gives workers only overview, their work and analytics", () => {
    expect(hrefs("responder")).toEqual(["/console", "/console/work", "/console/analytics"]);
  });

  it("gives worker admins review, assign and team but no clean-up list, and not accounts or activity", () => {
    expect(hrefs("supervisor")).toEqual(["/console", "/console/review", "/console/assign", "/console/team", "/console/hotspots", "/console/analytics"]);
  });

  it("shows admins every section except the clean-up list", () => {
    expect(hrefs("admin")).toHaveLength(8);
    expect(hrefs("admin")).toContain("/console/accounts");
    expect(hrefs("admin")).not.toContain("/console/work");
  });

  it("shows reporters nothing", () => {
    expect(consoleSectionsFor("reporter")).toEqual([]);
  });

  it("knows who may open a path, and nothing about unknown paths", () => {
    expect(rolesForConsolePath("/console/accounts")).toEqual(["admin"]);
    expect(rolesForConsolePath("/console/review")).not.toContain("responder");
    expect(rolesForConsolePath("/console/nope")).toBeNull();
  });
});

describe("current page", () => {
  it("matches home and the console root exactly", () => {
    expect(isCurrentPath("/", "/")).toBe(true);
    expect(isCurrentPath("/map", "/")).toBe(false);
    expect(isCurrentPath("/console/work", "/console")).toBe(false);
  });

  it("matches sub-pages for other items, not look-alike prefixes", () => {
    expect(isCurrentPath("/console/work", "/console/work")).toBe(true);
    expect(isCurrentPath("/report/extra", "/report")).toBe(true);
    expect(isCurrentPath("/reports", "/report")).toBe(false);
  });

  it("keeps Report in the middle of the five public places", () => {
    expect(SITE_NAV).toHaveLength(5);
    expect(SITE_NAV[2].href).toBe("/report");
  });
});
