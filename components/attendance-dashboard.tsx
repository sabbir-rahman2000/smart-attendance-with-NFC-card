"use client";

import { useEffect, useState } from "react";

type AttendanceRecord = {
  id: number;
  name: string;
  cardId: string;
  studentNumber: string | null;
  createdAt: string;
};

export default function AttendanceDashboard({
  initialRecords,
}: {
  initialRecords: AttendanceRecord[];
}) {
  const [records, setRecords] = useState(initialRecords);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    const stream = new EventSource("/api/attendance/stream");
    stream.onopen = () => setConnected(true);
    stream.onerror = () => setConnected(false);
    stream.onmessage = (event) => {
      const record = JSON.parse(event.data) as AttendanceRecord;
      setRecords((current) =>
        [record, ...current.filter((entry) => entry.id !== record.id)].slice(0, 20),
      );
    };

    return () => stream.close();
  }, []);

  return (
    <section className="attendance-panel">
      <div className="section-heading">
        <div>
          <p className="eyebrow">ATTENDANCE LOG</p>
          <h2>Recent check-ins</h2>
        </div>
        <span className={connected ? "connection-status connected" : "connection-status"}>
          {connected ? "Connected" : "Reconnecting"}
        </span>
      </div>
      {records.length === 0 ? (
        <p className="empty-state">No check-ins recorded today.</p>
      ) : (
        <div className="table-scroll">
          <table>
            <thead>
              <tr><th>Student</th><th>Student ID</th><th>Card UID</th><th>Time</th></tr>
            </thead>
            <tbody>
              {records.map((record) => (
                <tr key={record.id}>
                  <td>{record.name}</td>
                  <td>{record.studentNumber ?? "—"}</td>
                  <td><code>{record.cardId}</code></td>
                  <td>{new Date(record.createdAt).toLocaleTimeString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
