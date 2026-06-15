"use client";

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
      postedLabel = new Intl.DateTimeFormat(undefined, {
        dateStyle: "medium",
        timeStyle: "short",
        hour12: true,
      }).format(parsed);
    }
  }

  return (
    <p className="muted">
      {localLocation} • {postedLabel}
    </p>
  );
}
