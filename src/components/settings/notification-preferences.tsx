"use client";

import { useState } from "react";
import type { ProfileRow } from "@/types/db";

type NotificationPreferencesProps = {
  profile: ProfileRow | null;
};

export function NotificationPreferences({ profile }: NotificationPreferencesProps) {
  const [score, setScore] = useState(profile?.minimum_notification_score ?? 70);
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function saveThreshold() {
    setIsSaving(true);
    setMessage(null);
    const response = await fetch("/api/profile", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        minimumNotificationScore: score,
      }),
    });
    const result = (await response.json()) as { success?: boolean; error?: string };
    setIsSaving(false);
    setMessage(result.success ? "Saved notification threshold." : result.error ?? "Failed to save settings.");
  }

  return (
    <section className="card" style={{ marginTop: 16 }}>
      <h3>Minimum Match Score: {score}</h3>
      <p className="muted">Only jobs scoring above this threshold will generate email notifications.</p>
      <input type="range" min={0} max={100} value={score} onChange={(event) => setScore(Number(event.target.value))} style={{ width: "100%" }} />
      <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 12 }}>
        <button className="btn btn-primary" type="button" onClick={saveThreshold} disabled={isSaving}>
          {isSaving ? "Saving..." : "Save Threshold"}
        </button>
      </div>
      {message ? <p className="muted">{message}</p> : null}
    </section>
  );
}
