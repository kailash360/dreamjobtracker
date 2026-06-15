"use client";

import { useMemo, useState } from "react";
import type { CompanyRow } from "@/types/db";

type SubscriptionManagerProps = {
  initialTrackedCompanies: CompanyRow[];
};

type CompanySearchResponse = {
  success?: boolean;
  error?: string;
  companies?: CompanyRow[];
};

export function SubscriptionManager({ initialTrackedCompanies }: SubscriptionManagerProps) {
  const [trackedCompanies, setTrackedCompanies] = useState<CompanyRow[]>(initialTrackedCompanies);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<CompanyRow[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const trackedIds = useMemo(() => new Set(trackedCompanies.map((company) => company.id)), [trackedCompanies]);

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
      setSearchResults(payload.companies ?? []);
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
        return [company, ...previous];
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
      setTrackedCompanies((previous) => previous.filter((company) => company.id !== companyId));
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

      <section className="grid grid-3" style={{ marginTop: 16 }}>
        {trackedCompanies.length === 0 ? (
          <article className="card">
            <h3>Start subscribing to companies.</h3>
            <p className="muted">Search for a company above and click Subscribe.</p>
          </article>
        ) : (
          trackedCompanies.map((company) => (
            <article className="card" key={company.id}>
              <h3>{company.name}</h3>
              <p className="muted">Provider: {company.ats_provider}</p>
              <p className="muted">Subscription: Active</p>
              <button className="btn btn-secondary" type="button" onClick={() => unsubscribe(company.id)} disabled={isSaving}>
                Unsubscribe
              </button>
            </article>
          ))
        )}
      </section>
    </>
  );
}
