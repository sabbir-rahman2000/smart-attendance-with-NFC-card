import { describe, expect, it } from "vitest";
import {
  attendancePayloadSchema,
  isTimestampFresh,
  normalizeCertificateSerial,
} from "../lib/attendance-validation";

describe("attendance payload validation", () => {
  it("accepts a card UID with a nonce and millisecond timestamp", () => {
    expect(
      attendancePayloadSchema.safeParse({
        cardId: "04A1B2C3",
        nonce: "0123456789abcdef",
        timestamp: 1_800_000_000_000,
      }).success,
    ).toBe(true);
  });

  it("rejects malformed identifiers and stale timestamps", () => {
    expect(attendancePayloadSchema.safeParse({
      cardId: "not-a-uid",
      nonce: "short",
      timestamp: 0,
    }).success).toBe(false);
    expect(isTimestampFresh(1_000, 6_001)).toBe(false);
    expect(isTimestampFresh(1_000, 6_000)).toBe(true);
  });
});

describe("client certificate serial normalization", () => {
  it("normalizes hexadecimal serials and rejects malformed headers", () => {
    expect(normalizeCertificateSerial("00ABCD")).toBe("abcd");
    expect(normalizeCertificateSerial("not-a-serial")).toBeNull();
  });
});
