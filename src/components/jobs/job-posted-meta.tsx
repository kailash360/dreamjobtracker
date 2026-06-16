"use client";
import { formatDateTime12Hour } from "@/lib/date-time-format";

type JobPostedMetaProps = {
  location: string | null;
  postedAt: string | null;
};

export function JobPostedMeta({ location, postedAt }: JobPostedMetaProps) {
  const localLocation = location ?? "Remote";

  let postedLabel = "Recently";
  if (postedAt) {
    const parsed = new Date(postedAt);
    if (!Number.isNaN(parsed.getTime())) {
      postedLabel = formatDateTime12Hour(parsed, {
        dateStyle: "medium",
        timeStyle: "short",
      });
    }
  }

  return (
    <p className="muted">
      {localLocation} • {postedLabel}
    </p>
  );
}
