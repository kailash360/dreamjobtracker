"use client";

import { useMemo, useState } from "react";
import { Building2 } from "lucide-react";
import { getMatchScoreMeta } from "@/lib/matching/match-score-meta";
import { formatDisplayCompanyName } from "@/lib/company-display";
import type { Json } from "@/types/db";

type MatchLike = {
  id: string;
  score?: number | string | null;
  match_score?: number | string | null;
  explanation?: string | null;
  skill_score?: number | string | null;
  role_score?: number | string | null;
  experience_score?: number | string | null;
  location_score?: number | string | null;
  score_breakdown?: Record<string, unknown> | null;
  jobs?: {
    title?: string | null;
    location?: string | null;
    apply_url?: string | null;
    posted_at?: string | null;
    description?: string | null;
    company_id?: string | null;
    raw_json?: Json | null;
    source_provider?: string | null;
  } | null;
};

type TopMatchesGridProps = {
  matches: MatchLike[];
  companyNameById: Record<string, string>;
};

function toNumber(value: unknown) {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function formatDateTime(value: string | null | undefined) {
  if (!value) return "Not available";
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

function getBreakdown(match?: MatchLike | null) {
  const breakdown = (match?.score_breakdown && typeof match.score_breakdown === "object" ? match.score_breakdown : {}) as Record<
    string,
    unknown
  >;
  const skill = toNumber(match?.skill_score) ?? toNumber(breakdown.skillScore);
  const role = toNumber(match?.role_score) ?? toNumber(breakdown.roleScore);
  const experience = toNumber(match?.experience_score) ?? toNumber(breakdown.experienceScore);
  const location = toNumber(match?.location_score) ?? toNumber(breakdown.locationScore);
  const semantic = toNumber(breakdown.semanticScore);
  return [
    { metric: "Skill Match", score: skill, max: 30 },
    { metric: "Role Match", score: role, max: 20 },
    { metric: "Experience Match", score: experience, max: 15 },
    { metric: "Location Match", score: location, max: 10 },
    { metric: "Semantic Match", score: semantic, max: 25 },
  ];
}

export function TopMatchesGrid({ matches, companyNameById }: TopMatchesGridProps) {
  const [selected, setSelected] = useState<MatchLike | null>(null);

  const topMatches = useMemo(() => matches.slice(0, 6), [matches]);

  return (
    <>
      <section className="card mt-16">
        <h3>Top Matches</h3>
        <div className="grid grid-3">
          {topMatches.length === 0 ? (
            <article className="card">
              <p className="muted">No matches yet. Add more companies to improve recommendations.</p>
            </article>
          ) : (
            topMatches.map((match) => {
              const companyId = match.jobs?.company_id ?? null;
              const baseCompanyName = companyId ? (companyNameById[companyId] ?? "Tracked company") : "Tracked company";
              const companyName = formatDisplayCompanyName(
                baseCompanyName,
                match.jobs?.raw_json ?? null,
                match.jobs?.source_provider ?? null,
              );
              const score = Number(match.score ?? 0);
              const { tone, label } = getMatchScoreMeta(score);
              return (
                <article
                  className="card top-match-card cursor-pointer"
                  key={match.id}
                  onClick={() => setSelected(match)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      setSelected(match);
                    }
                  }}
                  role="button"
                  tabIndex={0}
                >
                  <div style={{ display: "flex", justifyContent: "flex-start", marginBottom: 0 }}>
                    <span className={`badge ${tone}`} style={{ paddingLeft: 12, paddingRight: 12, marginLeft: -4 }}>
                      {label}
                    </span>
                  </div>
                  <h3 style={{ marginTop: 4 }}>{Math.round(score)}%</h3>
                  <p className="m-0 text-base font-semibold" style={{ marginBottom: 4 }}>
                    {match.jobs?.title ?? "Role"}
                  </p>
                  <p className="muted m-0 inline-flex items-center gap-1 text-[14px]">
                    <Building2 size={12} />
                    <span style={{ marginLeft: 4 }}>{companyName}</span>
                  </p>
                </article>
              );
            })
          )}
        </div>
      </section>

      {selected ? (
        <div role="dialog" aria-modal="true" className="modal-overlay" onClick={() => setSelected(null)}>
          <div className="card modal-card" onClick={(event) => event.stopPropagation()} style={{ width: "min(920px, 100%)" }}>
            <div className="actions-row" style={{ justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <div style={{ marginLeft: 12 }}>
                <h3 style={{ margin: 0 }}>Match Analysis</h3>
                <p className="muted" style={{ margin: "6px 0 0" }}>
                  Full breakdown for this opportunity.
                </p>
              </div>
              <button className="btn btn-secondary" type="button" onClick={() => setSelected(null)}>
                Close
              </button>
            </div>

            <div className="grid" style={{ marginBottom: 16 }}>
              <article className="card">
                <p className="muted" style={{ margin: 0 }}>Role</p>
                <p style={{ margin: "4px 0 0", fontWeight: 600 }}>{selected.jobs?.title ?? "Unknown role"}</p>
              </article>
              <article className="card text-[14px]">
                <p className="muted" style={{ margin: 0 }}>Company</p>
                <p style={{ margin: "0", fontWeight: 600 }}>
                  {formatDisplayCompanyName(
                    selected.jobs?.company_id ? (companyNameById[selected.jobs.company_id] ?? "Tracked company") : "Tracked company",
                    selected.jobs?.raw_json ?? null,
                    selected.jobs?.source_provider ?? null,
                  )}
                </p>
              </article>
              <article className="card">
                <p className="muted" style={{ margin: 0 }}>Date</p>
                <p style={{ margin: "0", fontWeight: 600 }}>{formatDateTime(selected.jobs?.posted_at)}</p>
              </article>
              <article className="card">
                <p className="muted" style={{ margin: 0 }}>Apply Link</p>
                <p style={{ margin: "4px 0 0", fontWeight: 600 }}>
                  {selected.jobs?.apply_url ? (
                    <a href={selected.jobs.apply_url} target="_blank" rel="noreferrer">
                      Open job
                    </a>
                  ) : (
                    "Not available"
                  )}
                </p>
              </article>
              <article className="card">
                <p className="muted" style={{ margin: 0 }}>Match Score</p>
                <p style={{ margin: "4px 0 0" }}>
                  <span className={`badge ${getMatchScoreMeta(Number(toNumber(selected.match_score) ?? toNumber(selected.score) ?? 0)).tone}`}>
                    {getMatchScoreMeta(Number(toNumber(selected.match_score) ?? toNumber(selected.score) ?? 0)).label}{" "}
                    {Math.round(Number(toNumber(selected.match_score) ?? toNumber(selected.score) ?? 0))}%
                  </span>
                </p>
              </article>
            </div>

            <h3 style={{ marginTop: 0, marginBottom: 10, marginLeft: 12 }}>Score Breakdown</h3>
            <div className="grid form-grid-2" style={{ marginBottom: 16 }}>
              {getBreakdown(selected).map((row) => (
                <article className="card" key={row.metric}>
                  <p className="muted" style={{ margin: 0 }}>{row.metric}</p>
                  <p style={{ margin: "4px 0 0", fontWeight: 700 }}>{row.score != null ? `${row.score}/${row.max}` : "N/A"}</p>
                </article>
              ))}
            </div>

            <h4 style={{ marginTop: 0, marginLeft: 12 }}>Why This Matched</h4>
            <p className="muted" style={{ margin: 0, marginLeft: 12, lineHeight: 1.5 }}>
              {selected.explanation ?? "Explanation is not available yet for this match."}
            </p>
          </div>
        </div>
      ) : null}
    </>
  );
}
