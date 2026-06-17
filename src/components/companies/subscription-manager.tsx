"use client";

import { useMemo, useState } from "react";
import { CheckCircle2, PlusCircle } from "lucide-react";
import type { CompanyRow } from "@/types/db";

type SubscriptionManagerProps = {
  initialTrackedCompanies: CompanyRow[];
  initialAllCompanies: CompanyRow[];
};

type CompanySearchResponse = {
  success?: boolean;
  error?: string;
  companies?: CompanyRow[];
};

function sortCompaniesByName(companies: CompanyRow[]) {
  return [...companies].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
}

export function SubscriptionManager({ initialTrackedCompanies, initialAllCompanies }: SubscriptionManagerProps) {
  const [trackedCompanies, setTrackedCompanies] = useState<CompanyRow[]>(initialTrackedCompanies);
  const [allCompanies] = useState<CompanyRow[]>(initialAllCompanies);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<CompanyRow[]>([]);
  const [showSearchResults, setShowSearchResults] = useState(false);
  const [trackedSearchQuery, setTrackedSearchQuery] = useState("");
  const [allSearchQuery, setAllSearchQuery] = useState("");
  const [isSearching, setIsSearching] = useState(false);
  const [pendingCompanyId, setPendingCompanyId] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<"track" | "untrack" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const trackedIds = useMemo(() => new Set(trackedCompanies.map((company) => company.id)), [trackedCompanies]);
  const filteredTrackedCompanies = useMemo(() => {
    const query = trackedSearchQuery.trim().toLowerCase();
    if (!query) return trackedCompanies;
    return trackedCompanies.filter((company) => company.name.toLowerCase().includes(query));
  }, [trackedCompanies, trackedSearchQuery]);
  const filteredAllCompanies = useMemo(() => {
    const query = allSearchQuery.trim().toLowerCase();
    if (!query) return allCompanies;
    return allCompanies.filter((company) => company.name.toLowerCase().includes(query));
  }, [allCompanies, allSearchQuery]);
  const popularCompanies = useMemo(() => filteredAllCompanies.slice(0, 8), [filteredAllCompanies]);
  const recentCompanies = useMemo(() => [...filteredAllCompanies].slice(-8).reverse(), [filteredAllCompanies]);

  async function handleSearch() {
    setError(null);
    setIsSearching(true);
    setShowSearchResults(true);
    try {
      const response = await fetch(`/api/company/search?q=${encodeURIComponent(searchQuery.trim())}`);
      const payload = (await response.json()) as CompanySearchResponse;
      if (!response.ok || !payload.success) {
        setError(payload.error ?? "Unable to search companies.");
        return;
      }
      setSearchResults(sortCompaniesByName(payload.companies ?? []));
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to search companies.");
    } finally {
      setIsSearching(false);
    }
  }

  function clearSearch() {
    setSearchQuery("");
    setSearchResults([]);
    setShowSearchResults(false);
    setError(null);
    setIsSearching(false);
  }

  async function subscribe(company: CompanyRow) {
    setError(null);
    setPendingCompanyId(company.id);
    setPendingAction("track");
    try {
      const response = await fetch("/api/company/follow", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ companyId: company.id }),
      });
      const payload = (await response.json()) as { success?: boolean; error?: string };
      if (!response.ok || !payload.success) {
        setError(payload.error ?? "Unable to subscribe.");
        return;
      }
      setTrackedCompanies((previous) => {
        if (previous.some((item) => item.id === company.id)) return previous;
        return sortCompaniesByName([company, ...previous]);
      });
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to subscribe.");
    } finally {
      setPendingCompanyId(null);
      setPendingAction(null);
    }
  }

  async function unsubscribe(companyId: string) {
    setError(null);
    setPendingCompanyId(companyId);
    setPendingAction("untrack");
    try {
      const response = await fetch("/api/company/unfollow", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ companyId }),
      });
      const payload = (await response.json()) as { success?: boolean; error?: string };
      if (!response.ok || !payload.success) {
        setError(payload.error ?? "Unable to unsubscribe.");
        return;
      }
      setTrackedCompanies((previous) => sortCompaniesByName(previous.filter((company) => company.id !== companyId)));
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to unsubscribe.");
    } finally {
      setPendingCompanyId(null);
      setPendingAction(null);
    }
  }

  function renderCompanyCards(title: string, companies: CompanyRow[]) {
    return (
      <section className="card mt-16">
        <h3>{title}</h3>
        {companies.length === 0 ? (
          <p className="muted">No companies found for this section.</p>
        ) : (
          <div className="company-card-grid">
            {companies.map((company) => {
              const isTracked = trackedIds.has(company.id);
              const isPending = pendingCompanyId === company.id;
              const isUnavailable = !company.is_active && !isTracked;
              return (
                <article key={`${title}-${company.id}`} className="card company-card top-match-card">
                  <p className="m-0 font-semibold">{company.name}</p>
                  <button
                    className={`btn ${isTracked ? "btn-secondary" : "btn-track-untracked"}`}
                    type="button"
                    onClick={() => (isTracked ? unsubscribe(company.id) : subscribe(company))}
                    disabled={isPending || isUnavailable}
                  >
                    {isPending ? <span className="spinner" aria-hidden /> : null}
                    {!isPending && isTracked ? <CheckCircle2 size={15} aria-hidden /> : null}
                    {!isPending && !isTracked && !isUnavailable ? <PlusCircle size={15} aria-hidden /> : null}
                    {isPending
                      ? pendingAction === "track"
                        ? "Tracking..."
                        : "Updating..."
                      : isTracked
                        ? "Tracked"
                        : isUnavailable
                          ? "Unavailable"
                          : "Track"}
                  </button>
                </article>
              );
            })}
          </div>
        )}
      </section>
    );
  }

  return (
    <>
      <section className="card">
        <h3 className="mt-0">Find Companies</h3>
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <input
              className="input company-search-input w-full pr-12"
              placeholder="Search companies by name"
              value={searchQuery}
              onChange={(event) => {
                const nextValue = event.target.value;
                setSearchQuery(nextValue);
                if (!nextValue.trim()) {
                  setSearchResults([]);
                  setShowSearchResults(false);
                  setError(null);
                }
              }}
            />
          </div>
          <button
            className="btn btn-track-untracked company-search-btn w-auto whitespace-nowrap px-4"
            style={{ marginLeft: 8 }}
            type="button"
            onClick={handleSearch}
            disabled={isSearching}
          >
            Search
          </button>
        </div>
        {error ? <p className="badge badge-red">{error}</p> : null}
        {showSearchResults ? (
          isSearching ? (
            <div className="mt-16">
              <h3>Search Results</h3>
              <div className="grid place-items-center py-6">
                <span className="spinner" aria-hidden />
                <p className="muted m-0 mt-2">Loading results...</p>
              </div>
            </div>
          ) : searchResults.length > 0 ? (
            <div className="mt-16">
              <h3>Search Results</h3>
              <div className="company-card-grid">
                {searchResults.slice(0, 6).map((company) => {
                  const isTracked = trackedIds.has(company.id);
                  const isPending = pendingCompanyId === company.id;
                  const isUnavailable = !company.is_active && !isTracked;
                  return (
                    <article key={`search-${company.id}`} className="card company-card top-match-card">
                      <p className="m-0 font-semibold">{company.name}</p>
                      <button
                        className={`btn ${isTracked ? "btn-secondary" : "btn-track-untracked"}`}
                        type="button"
                        onClick={() => (isTracked ? unsubscribe(company.id) : subscribe(company))}
                        disabled={isPending || isUnavailable}
                      >
                        {isPending ? <span className="spinner" aria-hidden /> : null}
                        {!isPending && isTracked ? <CheckCircle2 size={15} aria-hidden /> : null}
                        {!isPending && !isTracked && !isUnavailable ? <PlusCircle size={15} aria-hidden /> : null}
                        {isPending
                          ? pendingAction === "track"
                            ? "Tracking..."
                            : "Updating..."
                          : isTracked
                            ? "Tracked"
                            : isUnavailable
                              ? "Unavailable"
                              : "Track"}
                      </button>
                    </article>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="mt-16">
              <h3>Search Results</h3>
              <p className="muted">No companies found for your search.</p>
            </div>
          )
        ) : null}
      </section>

      {renderCompanyCards("Your Companies", filteredTrackedCompanies)}
      {renderCompanyCards("Most Popular", popularCompanies)}
      {renderCompanyCards("Recently Added", recentCompanies)}

      <section className="card mt-16">
        <h3>All Companies</h3>
        <input
          className="input company-search-input"
          placeholder="Search all companies"
          value={allSearchQuery}
          onChange={(event) => setAllSearchQuery(event.target.value)}
        />
        <div className="mt-16">
          {filteredAllCompanies.length === 0 ? (
            <p className="muted">No companies found for this section.</p>
          ) : (
            <div className="company-card-grid">
              {filteredAllCompanies.map((company) => {
                const isTracked = trackedIds.has(company.id);
                const isPending = pendingCompanyId === company.id;
                const isUnavailable = !company.is_active && !isTracked;
                return (
                  <article key={`browse-${company.id}`} className="card company-card top-match-card">
                    <p className="m-0 font-semibold">{company.name}</p>
                    <button
                      className={`btn ${isTracked ? "btn-secondary" : "btn-track-untracked"}`}
                      type="button"
                      onClick={() => (isTracked ? unsubscribe(company.id) : subscribe(company))}
                      disabled={isPending || isUnavailable}
                    >
                      {isPending ? <span className="spinner" aria-hidden /> : null}
                      {!isPending && isTracked ? <CheckCircle2 size={15} aria-hidden /> : null}
                      {!isPending && !isTracked && !isUnavailable ? <PlusCircle size={15} aria-hidden /> : null}
                      {isPending
                        ? pendingAction === "track"
                          ? "Tracking..."
                          : "Updating..."
                        : isTracked
                          ? "Tracked"
                          : isUnavailable
                            ? "Unavailable"
                            : "Track"}
                    </button>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </>
  );
}
