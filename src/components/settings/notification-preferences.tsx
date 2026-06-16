"use client";

import { useState } from "react";
import type { ProfileRow } from "@/types/db";

type NotificationPreferencesProps = {
  profile: ProfileRow | null;
};

const MIN_NOTIFICATION_SCORE = 5;

export function NotificationPreferences({ profile }: NotificationPreferencesProps) {
  const [score, setScore] = useState(Math.max(profile?.minimum_notification_score ?? 70, MIN_NOTIFICATION_SCORE));
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function saveThreshold() {
    setIsSaving(true);
    setMessage(null);
    const response = await fetch("/api/profile", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        minimumNotificationScore: Math.max(score, MIN_NOTIFICATION_SCORE),
      }),
    });
    const result = (await response.json()) as { success?: boolean; error?: string };
    setIsSaving(false);
    setMessage(result.success ? "Saved notification threshold." : result.error ?? "Failed to save settings.");
  }

  return (
    <section className="card mt-16">
      <h3>Minimum Match Score: {score}</h3>
      <p className="muted">Only jobs scoring above this threshold will generate email notifications.</p>
      <p className="muted" style={{ marginTop: 0 }}>Minimum match score cannot be set below 5.</p>
      <input
        type="range"
        min={MIN_NOTIFICATION_SCORE}
        max={100}
        value={score}
        onChange={(event) => setScore(Math.max(Number(event.target.value), MIN_NOTIFICATION_SCORE))}
        style={{ width: "100%" }}
      />
      <div className="actions-row" style={{ justifyContent: "flex-end", marginTop: 12 }}>
        <button className="btn btn-primary" type="button" onClick={saveThreshold} disabled={isSaving}>
          {isSaving ? "Saving..." : "Save Threshold"}
        </button>
      </div>
      {message ? <p className="muted">{message}</p> : null}
    </section>
  );
}
