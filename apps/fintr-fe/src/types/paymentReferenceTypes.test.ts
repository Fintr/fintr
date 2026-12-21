import { describe, expect, it } from "vitest";

import { paymentReferencePayload } from "./paymentReferenceTypes";

describe("paymentReferencePayload", () => {
  it("trims values and omits blanks", () => {
    expect(
      paymentReferencePayload({
        checkNumber: " 001245 ",
        checkBank: "PNB",
        checkDate: "",
        referenceNumber: "  ",
      }),
    ).toEqual({
      checkNumber: "001245",
      checkBank: "PNB",
      checkDate: undefined,
      referenceNumber: undefined,
    });
  });
});
