import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const encoder = new TextEncoder();

export async function GET(request: NextRequest) {
  const lastEventId = Number(request.headers.get("last-event-id") ?? 0);
  let cursor = Number.isSafeInteger(lastEventId) && lastEventId > 0 ? lastEventId : 0;

  if (cursor === 0) {
    cursor = await prisma.attendance.aggregate({ _max: { id: true } }).then((result) => result._max.id ?? 0);
  }

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        controller.enqueue(encoder.encode("retry: 3000\n\n"));

        while (!request.signal.aborted) {
          const records = await prisma.attendance.findMany({
            where: { id: { gt: cursor } },
            include: { student: { select: { name: true, cardId: true, studentNumber: true } } },
            orderBy: { id: "asc" },
            take: 50,
          });

          for (const record of records) {
            cursor = record.id;
            const data = {
              id: record.id,
              name: record.student.name,
              cardId: record.student.cardId,
              studentNumber: record.student.studentNumber,
              createdAt: record.createdAt.toISOString(),
            };
            controller.enqueue(
              encoder.encode(`id: ${record.id}\ndata: ${JSON.stringify(data)}\n\n`),
            );
          }

          controller.enqueue(encoder.encode(": keepalive\n\n"));
          await new Promise((resolve) => setTimeout(resolve, 2_000));
        }
      } catch (error) {
        if (!request.signal.aborted) {
          controller.error(error);
        }
      } finally {
        if (!request.signal.aborted) {
          controller.close();
        }
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
