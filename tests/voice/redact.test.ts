import { describe, expect, it } from "vitest";
import { REDACTED, redactContactDetails } from "@/lib/voice/redact";

describe("redactContactDetails", () => {
  it.each([
    ["call me on +971 50 123 4567 please", `call me on ${REDACTED} please`],
    ["رقمي ٠٥٠١٢٣٤٥٦٧ شكراً", `رقمي ${REDACTED} شكراً`],
    ["050-123-4567", REDACTED],
    ["mail ali.k@example.ae now", `mail ${REDACTED} now`],
  ])("redacts %s", (input, expected) => {
    expect(redactContactDetails(input)).toBe(expected);
  });

  it.each(["about 20 bags since 2024", "5 camels, 3 goats", "There are bags near the camels."])("keeps %s", (input) => {
    expect(redactContactDetails(input)).toBe(input);
  });
});
