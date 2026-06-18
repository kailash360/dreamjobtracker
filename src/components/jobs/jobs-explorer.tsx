"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Building2, CalendarClock, Loader2, MapPin, Search, SlidersHorizontal, X } from "lucide-react";
import type { JobRow } from "@/types/db";
import { formatDisplayCompanyName } from "@/lib/company-display";

type CompanyOption = { id: string; name: string };
type JobsExplorerProps = { initialJobs: JobRow[]; initialCompanyOptions: CompanyOption[] };

function formatDateTime(value: string | null | undefined) {
  if (!value) return "Recently";
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

export function JobsExplorer({ initialJobs, initialCompanyOptions }: JobsExplorerProps) {
  const router = useRouter();
  const pathname = usePathname();
  const urlParams = useSearchParams();

  const [queryInput, setQueryInput] = useState("");
  const [companyInput, setCompanyInput] = useState("");
  const [selectedCompanyIds, setSelectedCompanyIds] = useState<string[]>([]);
  const [selectedLocation, setSelectedLocation] = useState("");
  const [selectedExperience, setSelectedExperience] = useState("");
  const [selectedScore, setSelectedScore] = useState("");
  const [jobs, setJobs] = useState<JobRow[]>(initialJobs);
  const [companyOptions, setCompanyOptions] = useState<CompanyOption[]>(initialCompanyOptions.slice(0, 6));
  const [showCompanyOptions, setShowCompanyOptions] = useState(false);
  const [isMobileFiltersOpen, setIsMobileFiltersOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [hasMoreJobs, setHasMoreJobs] = useState(initialJobs.length === 6);
  const [isNoMoreVisible, setIsNoMoreVisible] = useState(false);
  const [isCompanySearching, setIsCompanySearching] = useState(false);
  const [hoveredCompanyOptionId, setHoveredCompanyOptionId] = useState<string | null>(null);
  const [hoveredRemoveCompanyId, setHoveredRemoveCompanyId] = useState<string | null>(null);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);
  const pageSize = 6;
  const offBlackButtonStyle = { backgroundColor: "#1f2937", borderColor: "#374151", color: "#f8fafc" };

  function renderJobSkeletons(count: number) {
    return Array.from({ length: count }).map((_, index) => (
      <article className="card top-match-card jobs-result-card" key={`job-skeleton-${index}`}>
        <div className="jobs-result-body">
          <div className="jobs-result-info">
            <div className="skeleton" style={{ height: 20, width: "75%" }} />
            <div className="mt-3 space-y-2">
              <div className="skeleton" style={{ height: 12, width: "66%" }} />
              <div className="skeleton" style={{ height: 12, width: "50%" }} />
              <div className="skeleton" style={{ height: 12, width: "33%" }} />
            </div>
          </div>
          <div className="jobs-result-actions">
            <div className="skeleton" style={{ height: 36, width: 96 }} />
          </div>
        </div>
      </article>
    ));
  }

  const companyNameById = useMemo(
    () => new Map(initialCompanyOptions.map((company) => [company.id, company.name])),
    [initialCompanyOptions],
  );

  function syncUrl(nextState: {
    q: string;
    companyIds: string[];
    location: string;
    experience: string;
    score: string;
  }) {
    const next = new URLSearchParams();
    if (nextState.q) next.set("q", nextState.q);
    if (nextState.companyIds.length > 0) next.set("companyIds", nextState.companyIds.join(","));
    if (nextState.location) next.set("location", nextState.location);
    if (nextState.experience) next.set("experience", nextState.experience);
    if (nextState.score) next.set("score", nextState.score);
    const query = next.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }

  async function runSearch(
    options?: {
      append?: boolean;
      offset?: number;
      overrides?: Partial<{ q: string; companyIds: string[]; location: string; experience: string; score: string }>;
    },
  ) {
    const append = options?.append ?? false;
    const q = (options?.overrides?.q ?? queryInput).trim();
    const companyIds = options?.overrides?.companyIds ?? selectedCompanyIds;
    const location = options?.overrides?.location ?? selectedLocation;
    const experience = options?.overrides?.experience ?? selectedExperience;
    const score = options?.overrides?.score ?? selectedScore;
    const offset = options?.offset ?? (append ? jobs.length : 0);
    if (append) {
      setIsLoadingMore(true);
    } else {
      setIsLoading(true);
      setIsNoMoreVisible(false);
    }
    try {
      const params = new URLSearchParams();
      if (q) params.set("q", q);
      if (companyIds.length > 0) params.set("companyIds", companyIds.join(","));
      if (location) params.set("location", location);
      if (experience) params.set("experience", experience);
      if (score) params.set("score", score);
      params.set("limit", String(pageSize));
      params.set("offset", String(offset));
      const response = await fetch(`/api/jobs?${params.toString()}`, { method: "GET" });
      const payload = (await response.json()) as { jobs?: JobRow[]; hasMore?: boolean };
      const nextJobs = payload.jobs ?? [];
      if (append) {
        setJobs((prev) => [...prev, ...nextJobs]);
      } else {
        setJobs(nextJobs);
      }
      setHasMoreJobs(payload.hasMore ?? nextJobs.length === pageSize);
      if ((payload.hasMore ?? false) === false && (append || nextJobs.length > 0)) {
        setIsNoMoreVisible(true);
      }
      syncUrl({ q, companyIds, location, experience, score });
    } finally {
      setIsLoading(false);
      setIsLoadingMore(false);
    }
  }

  function resetFilters() {
    setQueryInput("");
    setCompanyInput("");
    setSelectedCompanyIds([]);
    setSelectedLocation("");
    setSelectedExperience("");
    setSelectedScore("");
    setCompanyOptions(initialCompanyOptions.slice(0, 6));
    setJobs([]);
    setHasMoreJobs(true);
    setIsNoMoreVisible(false);
    router.replace(pathname, { scroll: false });
    runSearch({
      append: false,
      offset: 0,
      overrides: { q: "", companyIds: [], location: "", experience: "", score: "" },
    });
  }

  useEffect(() => {
    const q = urlParams.get("q") ?? "";
    const companyIdsParam = urlParams.get("companyIds") ?? "";
    const companyIds = companyIdsParam
      .split(",")
      .map((id) => id.trim())
      .filter(Boolean);
    const location = urlParams.get("location") ?? "";
    const experience = urlParams.get("experience") ?? "";
    const score = urlParams.get("score") ?? "";

    setQueryInput(q);
    setSelectedCompanyIds(companyIds);
    setSelectedLocation(location);
    setSelectedExperience(experience);
    setSelectedScore(score);
    setCompanyInput("");
    runSearch({
      append: false,
      offset: 0,
      overrides: { q, companyIds, location, experience, score },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadMoreJobs = useCallback(() => {
    if (isLoading || isLoadingMore || !hasMoreJobs) return;
    runSearch({ append: true, offset: jobs.length });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoading, isLoadingMore, hasMoreJobs, jobs.length, queryInput, selectedCompanyIds, selectedLocation, selectedExperience, selectedScore]);

  useEffect(() => {
    const target = loadMoreRef.current;
    if (!target) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const [entry] = entries;
        if (entry.isIntersecting) loadMoreJobs();
      },
      { rootMargin: "400px 0px 400px 0px", threshold: 0 },
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [loadMoreJobs]);

  useEffect(() => {
    const handle = setTimeout(async () => {
      const q = companyInput.trim();
      if (q.length < 2) {
        setCompanyOptions([]);
        setIsCompanySearching(false);
        return;
      }
      setIsCompanySearching(true);
      try {
        const params = new URLSearchParams();
        params.set("companyQuery", q);
        const response = await fetch(`/api/jobs?${params.toString()}`);
        const payload = (await response.json()) as { companyOptions?: CompanyOption[] };
        const selected = new Set(selectedCompanyIds);
        setCompanyOptions((payload.companyOptions ?? []).filter((option) => !selected.has(option.id)).slice(0, 6));
      } catch {
        setCompanyOptions([]);
      } finally {
        setIsCompanySearching(false);
      }
    }, 500);
    return () => clearTimeout(handle);
  }, [companyInput, initialCompanyOptions, selectedCompanyIds]);

  function renderCompanyFilter(isInModal = false) {
    return (
      <div className="relative" style={{ minWidth: 220, flex: "1 1 220px" }}>
        <label className="muted" style={{ display: "block", marginBottom: 6, fontSize: 12 }}>
          Company
        </label>
        <input
          className="input jobs-filter-input"
          value={companyInput}
          onFocus={() => setShowCompanyOptions(true)}
          onBlur={() => setTimeout(() => setShowCompanyOptions(false), 120)}
          onChange={(event) => {
            setCompanyInput(event.target.value);
          }}
          placeholder="Search companies (min 2 chars)"
          style={{ height: 44 }}
        />
        {showCompanyOptions && companyInput.trim().length >= 2 ? (
          <div
            className="card absolute z-40 mt-1 max-h-56 w-full overflow-auto p-0 border-radius-0"
            style={{ boxShadow: "0 8px 20px rgba(2, 6, 23, 0.18)" }}
          >
            {isCompanySearching ? (
              <div className="p-3" style={{ display: "grid", placeItems: "center", gap: 8 }}>
                <Loader2 size={16} className="animate-spin" />
                <p className="muted m-0 text-sm">Searching</p>
              </div>
            ) : companyOptions.length === 0 ? (
              <p className="muted m-0 p-2 text-sm text-center">No matching companies.</p>
            ) : (
              companyOptions.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  className="w-full px-3 py-2 text-left transition-colors my-2 my-1 cursor-pointer"
                  style={{
                    padding: "8px 16px",
                    backgroundColor: hoveredCompanyOptionId === option.id ? "rgba(100, 116, 139, 0.25)" : "transparent",
                    border: "none",
                    borderRadius: 6,
                  }}
                  onMouseEnter={() => setHoveredCompanyOptionId(option.id)}
                  onMouseLeave={() => setHoveredCompanyOptionId(null)}
                  onClick={() => {
                    if (!selectedCompanyIds.includes(option.id)) {
                      setSelectedCompanyIds((prev) => [...prev, option.id]);
                    }
                    setCompanyInput("");
                    setShowCompanyOptions(false);
                    setHoveredCompanyOptionId(null);
                  }}
                >
                  {option.name}
                </button>
              ))
            )}
          </div>
        ) : null}
        {selectedCompanyIds.length > 0 ? (
          <div className={isInModal ? "mt-4 mb-2" : "mt-3"} style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {selectedCompanyIds.map((companyId) => (
              <span key={companyId} className="badge badge-blue inline-flex items-center gap-0 height-fit" style={{margin: "8px 0px", padding: "8px 16px"}}>
                {companyNameById.get(companyId) ?? "Company"}
                <button
                  type="button"
                  aria-label="Remove company"
                  className="btn btn-secondary background-color-transparent cursor-pointer"
                  style={{
                    padding: "2px 6px",
                    minHeight: "auto",
                    lineHeight: 1,
                    marginRight: "-8px",
                    border: "none",
                    borderRadius: 999,
                    transition: "all 140ms ease",
                    opacity: hoveredRemoveCompanyId === companyId ? 1 : 0.6,
                    transform: hoveredRemoveCompanyId === companyId ? "scale(1.06)" : "scale(1)",
                    backgroundColor:
                      hoveredRemoveCompanyId === companyId ? "rgba(31, 41, 55, 0.75)" : "transparent",
                    color: hoveredRemoveCompanyId === companyId ? "#ffffff" : "inherit",
                  }}
                  onMouseEnter={() => setHoveredRemoveCompanyId(companyId)}
                  onMouseLeave={() => setHoveredRemoveCompanyId(null)}
                  onClick={() => setSelectedCompanyIds((prev) => prev.filter((id) => id !== companyId))}
                >
                  <X size={12} />
                </button>
              </span>
            ))}
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <>
      <section className="card" style={{ position: "sticky", top: 12, zIndex: 30 }}>
        <input
          className="input jobs-filter-input"
          value={queryInput}
          onChange={(event) => setQueryInput(event.target.value)}
          placeholder="Search jobs, skills, technologies, companies"
          style={{ width: "100%", height: 48, marginBottom: 12, borderRadius: 12 }}
        />

        <div className="hidden md:flex mt-3" style={{ gap: 12, alignItems: "center", flexWrap: "wrap" }}>
          {renderCompanyFilter()}
          <div style={{ minWidth: 160 }}>
            <label className="muted" style={{ display: "block", marginBottom: 6, fontSize: 12 }}>
              Location
            </label>
            <select className="select jobs-filter-input" value={selectedLocation} onChange={(e) => setSelectedLocation(e.target.value)} style={{ minWidth: 160, height: 44 }}>
              <option value="">All Locations</option>
              <option value="Remote">Remote</option>
              <option value="Bengaluru">Bangalore</option>
              <option value="Hyderabad">Hyderabad</option>
              <option value="Pune">Pune</option>
              <option value="Chennai">Chennai</option>
            </select>
          </div>
          <div style={{ minWidth: 160 }}>
            <label className="muted" style={{ display: "block", marginBottom: 6, fontSize: 12 }}>
              Experience
            </label>
            <select className="select jobs-filter-input" value={selectedExperience} onChange={(e) => setSelectedExperience(e.target.value)} style={{ minWidth: 160, height: 44 }}>
              <option value="">Any</option>
              <option value="0-1">0-1 Years</option>
              <option value="1-3">1-3 Years</option>
              <option value="3-5">3-5 Years</option>
              <option value="5-8">5-8 Years</option>
              <option value="8+">8+ Years</option>
            </select>
          </div>
          <div style={{ minWidth: 140 }}>
            <label className="muted" style={{ display: "block", marginBottom: 6, fontSize: 12 }}>
              Match Score
            </label>
            <select className="select jobs-filter-input" value={selectedScore} onChange={(e) => setSelectedScore(e.target.value)} style={{ minWidth: 140, height: 44 }}>
              <option value="">Any</option>
              <option value="70">70+</option>
              <option value="80">80+</option>
              <option value="90">90+</option>
            </select>
          </div>
        </div>
        <div className="hidden md:flex mt-5" style={{ justifyContent: "center", gap: 12 }}>
          <button
            className="btn btn-primary"
            type="button"
            onClick={() => runSearch()}
            style={{ ...offBlackButtonStyle, minWidth: 140, height: 44 }}
          >
            <Search size={16} />
            <span style={{ marginLeft: 6 }}>Search</span>
          </button>
          <button className="btn btn-secondary" type="button" onClick={resetFilters} style={{ minWidth: 140, height: 44 }}>
            Reset Filters
          </button>
        </div>

        <div className="md:hidden mt-3" style={{ display: "flex", gap: 8, justifyContent: "center" }}>
          <button
            className="btn btn-secondary width-fit height-fit padding-inline-14"
            type="button"
            onClick={() => setIsMobileFiltersOpen(true)}
          >
            <SlidersHorizontal size={16} style={{ marginRight: 4 }} />
            <span>Filters</span>
          </button>
          <button className="btn btn-secondary" type="button" style={{ height: 44, whiteSpace: "nowrap" }} onClick={resetFilters}>
            Reset
          </button>
          <button
            className="btn btn-primary"
            type="button"
            style={{ ...offBlackButtonStyle, height: 44, whiteSpace: "nowrap" }}
            onClick={() => runSearch()}
          >
            <Search size={16} />
            <span style={{ marginLeft: 6 }}>Search</span>
          </button>
        </div>
      </section>

      <section className="grid grid-3 mt-8">
        {isLoading ? (
          renderJobSkeletons(6)
        ) : jobs.length === 0 ? (
          <article className="card">
            <h3>No jobs match your filters.</h3>
            <p className="muted">Try removing filters, lowering match score, or searching broader keywords.</p>
          </article>
        ) : (
          jobs.map((job) => (
            <article className="card top-match-card jobs-result-card" key={job.id}>
              <div className="jobs-result-body">
                <div className="jobs-result-info">
                  <h4 className="jobs-result-title">{job.title}</h4>
                  <div className="jobs-result-details">
                    <p className="muted jobs-result-meta jobs-result-meta-row">
                      <Building2 size={12} style={{ marginRight: 4 }} />
                      {formatDisplayCompanyName(
                        companyNameById.get(job.company_id) ?? "Unknown Company",
                        job.raw_json ?? null,
                        job.source_provider ?? null,
                      )}
                    </p>
                    <p className="muted jobs-result-meta jobs-result-meta-row">
                      <MapPin size={12} style={{ marginRight: 4 }} />
                      {job.location ?? "Remote"}
                    </p>
                    <p className="muted jobs-result-meta jobs-result-meta-row">
                      <CalendarClock size={12} style={{ marginRight: 4 }} />
                      {formatDateTime(job.posted_at)}
                    </p>
                  </div>
                </div>
                <div className="jobs-result-actions">
                  <a
                    className="btn btn-primary jobs-action-btn"
                    href={job.apply_url}
                    target="_blank"
                    rel="noreferrer"
                    style={offBlackButtonStyle}
                  >
                    Apply
                  </a>
                </div>
              </div>
            </article>
          ))
        )}
      </section>
      <div ref={loadMoreRef} style={{ height: 1 }} />
      {isLoadingMore ? (
        <section className="grid grid-3 mt-4">{renderJobSkeletons(3)}</section>
      ) : null}
      {!hasMoreJobs && isNoMoreVisible && jobs.length > 0 ? (
        <section className="mt-6">
          <p className="muted text-center">No more jobs.</p>
        </section>
      ) : null}

      {isMobileFiltersOpen ? (
        <div
          style={{
            position: "fixed",
            inset: 0,
            backgroundColor: "rgba(15, 23, 42, 0.5)",
            zIndex: 60,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 16,
          }}
          onClick={() => setIsMobileFiltersOpen(false)}
        >
          <div
            className="card"
            style={{ width: "min(560px, 92vw)", maxHeight: "85vh", overflowY: "auto" }}
            onClick={(event) => event.stopPropagation()}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <h3 style={{ margin: 0 }}>Filters</h3>
              <button className="btn btn-secondary" type="button" onClick={() => setIsMobileFiltersOpen(false)}>
                <X size={14} />
              </button>
            </div>
            <div style={{ display: "grid", gap: 10 }}>
              {renderCompanyFilter(true)}
              <div>
                <label className="muted" style={{ display: "block", marginBottom: 6, fontSize: 12 }}>
                  Location
                </label>
                <select className="select jobs-filter-input" value={selectedLocation} onChange={(e) => setSelectedLocation(e.target.value)} style={{ height: 44 }}>
                  <option value="">All Locations</option>
                  <option value="Remote">Remote</option>
                  <option value="Bengaluru">Bangalore</option>
                  <option value="Hyderabad">Hyderabad</option>
                  <option value="Pune">Pune</option>
                  <option value="Chennai">Chennai</option>
                </select>
              </div>
              <div>
                <label className="muted" style={{ display: "block", marginBottom: 6, fontSize: 12 }}>
                  Experience
                </label>
                <select className="select jobs-filter-input" value={selectedExperience} onChange={(e) => setSelectedExperience(e.target.value)} style={{ height: 44 }}>
                  <option value="">Any</option>
                  <option value="0-1">0-1 Years</option>
                  <option value="1-3">1-3 Years</option>
                  <option value="3-5">3-5 Years</option>
                  <option value="5-8">5-8 Years</option>
                  <option value="8+">8+ Years</option>
                </select>
              </div>
              <div>
                <label className="muted" style={{ display: "block", marginBottom: 6, fontSize: 12 }}>
                  Match Score
                </label>
                <select className="select jobs-filter-input" value={selectedScore} onChange={(e) => setSelectedScore(e.target.value)} style={{ height: 44 }}>
                  <option value="">Any</option>
                  <option value="70">70+</option>
                  <option value="80">80+</option>
                  <option value="90">90+</option>
                </select>
              </div>
              <div style={{ display: "flex", justifyContent: "center", gap: 10, flexWrap: "wrap" }}>
                <button className="btn btn-secondary" type="button" onClick={resetFilters}>
                  Reset Filters
                </button>
                <button
                  className="btn btn-primary"
                  type="button"
                  style={offBlackButtonStyle}
                  onClick={() => {
                    runSearch();
                    setIsMobileFiltersOpen(false);
                  }}
                >
                  <Search size={16} />
                  <span style={{ marginLeft: 6 }}>Search</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}

