"use client";

import { useState } from "react";
import { Calculator, CircleHelp } from "lucide-react";

const MATCH_RULES = [
  {
    title: "Skill Match",
    max: 30,
    how: "Checks overlap between your profile skills and required job skills.",
    example: "You match 8 of 10 required skills -> 24/30",
  },
  {
    title: "Role Match",
    max: 20,
    how: "Compares your preferred/current role with the job title (including common role synonyms).",
    example: "Preferred role aligns with job family -> 16/20",
  },
  {
    title: "Experience Match",
    max: 15,
    how: "Compares your years of experience to required experience (with tolerance in scoring logic).",
    example: "You are close to required experience -> 12/15",
  },
  {
    title: "Location Match",
    max: 10,
    how: "Checks match between preferred locations/work mode and job location.",
    example: "Location is preferred/acceptable -> 8/10",
  },
  {
    title: "Semantic Match",
    max: 25,
    how: "Uses embedding similarity between your profile/resume context and job description.",
    example: "High contextual relevance -> 19/25",
  },
] as const;

const EXAMPLE_TOTAL = 24 + 16 + 12 + 8 + 19;

export function ScoreCalculationHelp() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <div className="actions-row mt-3" style={{ justifyContent: "flex-end" }}>
        <button className="btn btn-track-untracked" type="button" onClick={() => setOpen(true)}>
          <CircleHelp size={15} />
          How is score calculated?
        </button>
      </div>

      {open ? (
        <div role="dialog" aria-modal="true" className="modal-overlay" onClick={() => setOpen(false)}>
          <div className="card modal-card score-help-modal" onClick={(event) => event.stopPropagation()}>
            <div className="actions-row score-help-header">
              <div>
                <h3 className="m-0 inline-flex items-center gap-2">
                  <Calculator size={18} />
                  Match Score Calculation
                </h3>
                <p className="muted m-0 mt-1">Total score is out of 100 using weighted components.</p>
              </div>
              <button className="btn btn-secondary" type="button" onClick={() => setOpen(false)}>
                Close
              </button>
            </div>

            <div className="grid score-help-grid mt-3">
              {MATCH_RULES.map((rule) => (
                <article className="card score-help-rule" key={rule.title}>
                  <div className="actions-row" style={{ justifyContent: "space-between", alignItems: "center" }}>
                    <p className="m-0 font-semibold">{rule.title}</p>
                    <span className="badge badge-blue">Max {rule.max}</span>
                  </div>
                  <p className="muted m-0 mt-2">{rule.how}</p>
                  <p className="m-0 mt-2 text-sm">{rule.example}</p>
                </article>
              ))}
            </div>

            <article className="card mt-16 score-help-example">
              <p className="m-0 font-semibold">Worked Example</p>
              <p className="muted m-0 mt-2">
                Example job score = 24 (Skill) + 16 (Role) + 12 (Experience) + 8 (Location) + 19 (Semantic)
              </p>
              <p className="m-0 mt-2">
                <span className="badge badge-green">Final Match Score: {EXAMPLE_TOTAL}/100 ({EXAMPLE_TOTAL}%)</span>
              </p>
            </article>
          </div>
        </div>
      ) : null}
    </>
  );
}
