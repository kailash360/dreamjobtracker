"use client";

import { useMemo, useState } from "react";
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
  const [trackedSearchQuery, setTrackedSearchQuery] = useState("");
  const [allSearchQuery, setAllSearchQuery] = useState("");
  const [isSearching, setIsSearching] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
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

  async function handleSearch() {
    setError(null);
    setIsSearching(true);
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

  async function subscribe(company: CompanyRow) {
    setError(null);
    setIsSaving(true);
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
      setIsSaving(false);
    }
  }

  async function unsubscribe(companyId: string) {
    setError(null);
    setIsSaving(true);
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
      setIsSaving(false);
    }
  }

  return (
    <>
      <section className="card">
        <h3 style={{ marginTop: 0 }}>Find and Subscribe</h3>
        <div className="grid" style={{ gridTemplateColumns: "1fr auto" }}>
          <input
            className="input"
            placeholder="Search companies by name"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
          />
          <button className="btn btn-primary" type="button" onClick={handleSearch} disabled={isSearching}>
            {isSearching ? "Searching..." : "Search"}
          </button>
        </div>
        {error ? <p className="badge badge-red">{error}</p> : null}
        {searchResults.length > 0 ? (
          <div className="table-wrap" style={{ marginTop: 12 }}>
            <table className="table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Provider</th>
                  <th>Career URL</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {searchResults.map((company) => {
                  const isTracked = trackedIds.has(company.id);
                  return (
                    <tr key={company.id}>
                      <td>{company.name}</td>
                      <td>{company.ats_provider}</td>
                      <td>
                        <a href={company.career_url} target="_blank" rel="noreferrer">
                          {company.career_url}
                        </a>
                      </td>
                      <td>
                        {isTracked ? (
                          <button className="btn btn-secondary" type="button" disabled>
                            Subscribed
                          </button>
                        ) : (
                          <button className="btn btn-primary" type="button" onClick={() => subscribe(company)} disabled={isSaving}>
                            Subscribe
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : null}
      </section>

      <section className="card" style={{ marginTop: 16 }}>
        <details open>
          <summary style={{ cursor: "pointer", fontWeight: 600 }}>
            Subscribed Companies ({trackedCompanies.length})
          </summary>
          <p className="muted" style={{ marginTop: 10 }}>
            Companies you are currently subscribed to.
          </p>
          <input
            className="input"
            placeholder="Search subscribed companies"
            value={trackedSearchQuery}
            onChange={(event) => setTrackedSearchQuery(event.target.value)}
            style={{ marginTop: 10, marginBottom: 10 }}
          />
          {trackedCompanies.length === 0 ? (
            <p className="muted" style={{ marginTop: 10 }}>
              No subscriptions yet. Search above and subscribe to get updates.
            </p>
          ) : filteredTrackedCompanies.length === 0 ? (
            <p className="muted" style={{ marginTop: 10 }}>
              No subscribed companies match your search.
            </p>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Provider</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredTrackedCompanies.map((company) => (
                    <tr key={`tracked-${company.id}`}>
                      <td>{company.name}</td>
                      <td>{company.ats_provider}</td>
                      <td>
                        <span className="badge badge-green">Subscribed</span>
                      </td>
                      <td>
                        <button
                          className="btn btn-secondary"
                          type="button"
                          onClick={() => unsubscribe(company.id)}
                          disabled={isSaving}
                        >
                          Unsubscribe
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </details>
      </section>

      <section className="card" style={{ marginTop: 16 }}>
        <details>
          <summary style={{ cursor: "pointer", fontWeight: 600 }}>
            All Available Companies ({allCompanies.length})
          </summary>
          <p className="muted" style={{ marginTop: 10 }}>
            Browse all companies in the database and subscribe quickly.
          </p>
          <input
            className="input"
            placeholder="Search all companies"
            value={allSearchQuery}
            onChange={(event) => setAllSearchQuery(event.target.value)}
            style={{ marginTop: 10, marginBottom: 10 }}
          />
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Provider</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {allCompanies.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="muted">
                      No companies available in database.
                    </td>
                  </tr>
                ) : filteredAllCompanies.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="muted">
                      No companies match your search.
                    </td>
                  </tr>
                ) : (
                  filteredAllCompanies.map((company) => {
                    const isTracked = trackedIds.has(company.id);
                    const isActive = company.is_active;
                    return (
                      <tr key={`all-${company.id}`}>
                        <td>{company.name}</td>
                        <td>{company.ats_provider}</td>
                        <td>
                          <span className={`badge ${isActive ? "badge-green" : "badge-red"}`}>
                            {isActive ? "Active" : "Inactive"}
                          </span>
                        </td>
                        <td>
                          {isTracked ? (
                            <button
                              className="btn btn-secondary"
                              type="button"
                              onClick={() => unsubscribe(company.id)}
                              disabled={isSaving}
                            >
                              Unsubscribe
                            </button>
                          ) : (
                            <button
                              className="btn btn-primary"
                              type="button"
                              onClick={() => subscribe(company)}
                              disabled={isSaving || !isActive}
                            >
                              {isActive ? "Subscribe" : "Unavailable"}
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </details>
      </section>
    </>
  );
}
