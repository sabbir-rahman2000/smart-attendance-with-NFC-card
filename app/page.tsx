import AttendanceDashboard from "@/components/attendance-dashboard";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const today = new Date().toISOString().slice(0, 10);
  const [totalStudents, presentToday, recentAttendance] = await Promise.all([
    prisma.student.count(),
    prisma.attendance.count({ where: { date: today, status: "PRESENT" } }),
    prisma.attendance.findMany({
      where: { date: today },
      include: { student: { select: { name: true, cardId: true, studentNumber: true } } },
      orderBy: { id: "desc" },
      take: 20,
    }),
  ]);

  return (
    <main className="page-shell">
      <header className="page-header">
        <div>
          <p className="eyebrow">SECURE EDGE MONITORING</p>
          <h1>Smart Attendance</h1>
          <p className="subtitle">Today&apos;s NFC check-ins, protected by mutual TLS.</p>
        </div>
        <span className="live-indicator"><span /> Live updates</span>
      </header>
      <section className="stats" aria-label="Attendance summary">
        <article className="stat-card">
          <span>Registered cards</span>
          <strong>{totalStudents}</strong>
        </article>
        <article className="stat-card">
          <span>Present today</span>
          <strong>{presentToday}</strong>
        </article>
      </section>
      <AttendanceDashboard
        initialRecords={recentAttendance.map((record) => ({
          id: record.id,
          name: record.student.name,
          cardId: record.student.cardId,
          studentNumber: record.student.studentNumber,
          createdAt: record.createdAt.toISOString(),
        }))}
      />
      <footer>Device submissions require an approved client certificate.</footer>
    </main>
  );
}
