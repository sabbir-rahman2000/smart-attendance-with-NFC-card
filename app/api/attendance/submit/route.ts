import { Prisma } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import {
  attendancePayloadSchema,
  isTimestampFresh,
  normalizeCertificateSerial,
} from "@/lib/attendance-validation";

export const runtime = "nodejs";

const MAX_BODY_BYTES = 1_024;

export async function POST(request: NextRequest) {
  if (request.headers.get("x-client-verify") !== "SUCCESS") {
    return NextResponse.json({ error: "A verified client certificate is required." }, { status: 403 });
  }

  const serialHeader = request.headers.get("x-client-serial");
  const certificateSerial = serialHeader
    ? normalizeCertificateSerial(serialHeader)
    : null;
  if (!certificateSerial) {
    return NextResponse.json({ error: "Invalid client certificate identity." }, { status: 403 });
  }

  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > MAX_BODY_BYTES) {
    return NextResponse.json({ error: "Request body is too large." }, { status: 413 });
  }

  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    return NextResponse.json({ error: "Content-Type must be application/json." }, { status: 415 });
  }

  const body = await request.text();
  if (new TextEncoder().encode(body).byteLength > MAX_BODY_BYTES) {
    return NextResponse.json({ error: "Request body is too large." }, { status: 413 });
  }

  let input: unknown;
  try {
    input = JSON.parse(body);
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }

  const parsed = attendancePayloadSchema.safeParse(input);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid attendance payload." }, { status: 400 });
  }

  const { cardId, timestamp, nonce } = parsed.data;
  if (!isTimestampFresh(timestamp)) {
    return NextResponse.json({ error: "Timestamp is outside the 5-second acceptance window." }, { status: 409 });
  }

  const device = await prisma.device.findUnique({
    where: { certificateSerial },
    select: { id: true, enabled: true },
  });
  if (!device?.enabled) {
    return NextResponse.json({ error: "Device is not registered or has been disabled." }, { status: 403 });
  }

  const date = new Date().toISOString().slice(0, 10);
  try {
    const result = await prisma.$transaction(async (transaction) => {
      await transaction.deviceNonce.create({
        data: { nonce: nonce.toLowerCase(), deviceId: device.id, issuedAt: new Date(timestamp) },
      });
      await transaction.deviceNonce.deleteMany({
        where: { createdAt: { lt: new Date(Date.now() - 7 * 24 * 60 * 60 * 1_000) } },
      });

      const student = await transaction.student.upsert({
        where: { cardId: cardId.toUpperCase() },
        create: { cardId: cardId.toUpperCase() },
        update: {},
      });
      const existingAttendance = await transaction.attendance.findUnique({
        where: { studentId_date: { studentId: student.id, date } },
        select: { id: true },
      });
      const attendance = await transaction.attendance.upsert({
        where: { studentId_date: { studentId: student.id, date } },
        create: { studentId: student.id, date },
        update: {},
      });

      await transaction.device.update({
        where: { id: device.id },
        data: { lastSeenAt: new Date() },
      });

      return {
        attendance,
        duplicate: existingAttendance !== null,
        student: {
          name: student.name,
          cardId: student.cardId,
          studentNumber: student.studentNumber,
        },
      };
    });

    return NextResponse.json({
      success: true,
      duplicate: result.duplicate,
      attendance: {
        id: result.attendance.id,
        date: result.attendance.date,
        createdAt: result.attendance.createdAt.toISOString(),
        ...result.student,
      },
    }, { status: result.duplicate ? 200 : 201 });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return NextResponse.json({ error: "Nonce has already been used." }, { status: 409 });
    }

    throw error;
  }
}
