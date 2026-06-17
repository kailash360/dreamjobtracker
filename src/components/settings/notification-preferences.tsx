"use client";

import { useState } from "react";
import type { ProfileRow } from "@/types/db";

type NotificationPreferencesProps = {
  profile: ProfileRow | null;
};

const MIN_NOTIFICATION_SCORE = 5;

export function NotificationPreferences({ profile }: NotificationPreferencesProps) {
  const initialScore = Math.max(profile?.minimum_notification_score ?? 70, MIN_NOTIFICATION_SCORE);
  const [score, setScore] = useState(initialScore);
  const [savedScore, setSavedScore] = useState(initialScore);
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const hasScoreChanged = score !== savedScore;

  async function saveThreshold() {
    if (!hasScoreChanged) return;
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
    if (result.success) {
      setSavedScore(score);
    }
    setMessage(result.success ? "Saved notification threshold." : result.error ?? "Failed to save settings.");
  }

  return (
    <section className="card mt-16">
      <h3>Minimum Match Score: {score}</h3>
      <p className="muted">Only jobs scoring above this threshold will generate email notifications.</p>
      <p className="muted mt-0">Minimum match score cannot be set below 5.</p>
      <input
        type="range"
        min={MIN_NOTIFICATION_SCORE}
        max={100}
        value={score}
        onChange={(event) => setScore(Math.max(Number(event.target.value), MIN_NOTIFICATION_SCORE))}
        className="w-full"
      />
      <div className="actions-row mt-3 justify-end">
        <button
          className="btn btn-track-untracked"
          type="button"
          onClick={saveThreshold}
          disabled={isSaving || !hasScoreChanged}
        >
          {isSaving ? "Saving..." : "Update Threshold"}
        </button>
      </div>
      {message ? <p className="muted">{message}</p> : null}
    </section>
  );
}
