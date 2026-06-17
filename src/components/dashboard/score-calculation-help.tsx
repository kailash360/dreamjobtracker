"use client";

import { useState } from "react";
import { Calculator, CircleHelp } from "lucide-react";
import { createPortal } from "react-dom";

const MATCH_RULES = [
  {
    title: "Skill Match",
    max: 30,
    how: "Scores skill coverage in bands so partial matches still get strong credit.",
    example: "30% -> decent, 50% -> very good, 70%+ -> near max, 90%+ -> 30/30",
  },
  {
    title: "Role Baseline",
    max: 20,
    how: "Checks whether candidate and job belong to the same broad domain (technical, business, data, etc.).",
    example: "Same domain -> 20/20 | unclear domain -> partial baseline | different domain -> reduced score",
  },
  {
    title: "Experience Match",
    max: 15,
    how: "Uses year-gap bands against required experience.",
    example:
      "Standard: Match/exceed 15, lag1 14, lag2 11, lag3 8 | Edge case (required <=3y): >=3y -> 15, >=2y -> 11, <2y -> 0",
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

const EXAMPLE_TOTAL = 24 + 20 + 12 + 8 + 19;

type ScoreCalculationHelpProps = {
  containerClassName?: string;
  buttonClassName?: string;
};

export function ScoreCalculationHelp({ containerClassName, buttonClassName }: ScoreCalculationHelpProps) {
  const [open, setOpen] = useState(false);
  const canRenderPortal = typeof document !== "undefined";
  const modalContent = open ? (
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
            Example job score = 24 (Skill) + 20 (Role Baseline) + 12 (Experience) + 8 (Location) + 19 (Semantic)
          </p>
          <p className="m-0 mt-2">
            <span className="badge badge-green">Final Match Score: {EXAMPLE_TOTAL}/100 ({EXAMPLE_TOTAL}%)</span>
          </p>
        </article>
      </div>
    </div>
  ) : null;

  return (
    <>
      <div className={containerClassName ?? "actions-row mt-3"} style={containerClassName ? undefined : { justifyContent: "flex-end" }}>
        <button className={buttonClassName ?? "btn btn-track-untracked"} type="button" onClick={() => setOpen(true)}>
          <CircleHelp size={15} />
          <span className="score-help-label">How is score calculated?</span>
        </button>
      </div>

      {canRenderPortal ? createPortal(modalContent, document.body) : modalContent}
    </>
  );
}
