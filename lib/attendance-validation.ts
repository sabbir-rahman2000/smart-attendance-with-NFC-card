import { z } from "zod";

export const attendancePayloadSchema = z.object({
  cardId: z.string().regex(/^[0-9a-fA-F]{8,20}$/),
  timestamp: z.number().int().positive(),
  nonce: z.string().regex(/^[0-9a-fA-F]{16,64}$/),
});

export type AttendancePayload = z.infer<typeof attendancePayloadSchema>;

export function isTimestampFresh(timestamp: number, now = Date.now()): boolean {
  return Math.abs(now - timestamp) <= 5_000;
}

export function normalizeCertificateSerial(serial: string): string | null {
  if (!/^[0-9a-fA-F]{1,40}$/.test(serial)) {
    return null;
  }

  return serial.toLowerCase().replace(/^0+(?=[0-9a-f])/, "");
}
