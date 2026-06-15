"use client";

import { useMemo, useState } from "react";
import type { CompanyRow } from "@/types/db";

type CompanyManagerProps = {
  initialCompanies: CompanyRow[];
};

type EditableCompany = {
  id: string;
  name: string;
  atsProvider: string;
  providerType: string;
  syncIntervalMinutes: number;
  adapterKey: string;
  careerUrl: string;
  isActive: boolean;
};

function toEditableCompany(company: CompanyRow): EditableCompany {
  const providerConfig =
    company.provider_config && typeof company.provider_config === "object"
      ? (company.provider_config as Record<string, unknown>)
      : {};
  return {
    id: company.id,
    name: company.name,
    atsProvider: company.ats_provider,
    providerType: String(company.provider_type ?? company.ats_provider ?? "greenhouse"),
    syncIntervalMinutes: Number(company.sync_interval_minutes ?? 15),
    adapterKey: String(providerConfig.adapter ?? ""),
    careerUrl: company.career_url,
    isActive: company.is_active,
  };
}

export function CompanyManager({ initialCompanies }: CompanyManagerProps) {
  const [companies, setCompanies] = useState<CompanyRow[]>(initialCompanies);
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<EditableCompany | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filteredCompanies = useMemo(() => {
    const lowered = search.trim().toLowerCase();
    if (!lowered) return companies;
    return companies.filter((company) => {
      return (
        company.name.toLowerCase().includes(lowered) ||
        company.ats_provider.toLowerCase().includes(lowered) ||
        company.career_url.toLowerCase().includes(lowered)
      );
    });
  }, [companies, search]);

  async function saveCompany() {
    if (!editing) return;
    setIsSaving(true);
    setError(null);

    try {
      const response = await fetch("/api/admin/companies", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...editing,
          providerConfig: {
            career_url: editing.careerUrl,
            ...(editing.adapterKey ? { adapter: editing.adapterKey } : {}),
          },
        }),
      });
      const payload = (await response.json()) as {
        success?: boolean;
        error?: string;
        company?: CompanyRow;
      };
      if (!response.ok || !payload.success || !payload.company) {
        setError(payload.error ?? "Unable to update company.");
        return;
      }

      setCompanies((previous) => previous.map((company) => (company.id === payload.company?.id ? payload.company : company)));
      setEditing(null);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to update company.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <section className="card" style={{ marginTop: 16 }}>
      <h3>Companies</h3>
      <p className="muted">Search and edit company details used for ingestion.</p>
      <input
        className="input"
        type="search"
        placeholder="Search by name, provider, or URL"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        style={{ marginBottom: 12, maxWidth: 420 }}
      />
      <div className="table-wrap" style={{ maxHeight: 600, overflow: "auto", border: "1px solid var(--border)", borderRadius: 12 }}>
        <table className="table" style={{ paddingLeft: 8 }}>
          <thead>
            <tr>
              <th style={{ paddingLeft: 14, position: "sticky", top: 0, background: "var(--surface)", zIndex: 1 }}>Name</th>
              <th style={{ paddingLeft: 14, position: "sticky", top: 0, background: "var(--surface)", zIndex: 1 }}>Provider</th>
              <th style={{ paddingLeft: 14, position: "sticky", top: 0, background: "var(--surface)", zIndex: 1 }}>Type</th>
              <th style={{ paddingLeft: 14, position: "sticky", top: 0, background: "var(--surface)", zIndex: 1 }}>Sync (m)</th>
              <th style={{ paddingLeft: 14, position: "sticky", top: 0, background: "var(--surface)", zIndex: 1 }}>Career URL</th>
              <th style={{ paddingLeft: 14, position: "sticky", top: 0, background: "var(--surface)", zIndex: 1 }}>Status</th>
              <th style={{ paddingLeft: 14, position: "sticky", top: 0, background: "var(--surface)", zIndex: 1 }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filteredCompanies.length === 0 ? (
              <tr>
                <td colSpan={7} className="muted">
                  No companies match your search.
                </td>
              </tr>
            ) : (
              filteredCompanies.map((company) => (
                <tr key={company.id}>
                  <td style={{ paddingLeft: 14 }}>{company.name}</td>
                  <td style={{ paddingLeft: 14 }}>{company.ats_provider}</td>
                <td style={{ paddingLeft: 14 }}>{company.provider_type ?? company.ats_provider}</td>
                <td style={{ paddingLeft: 14 }}>{company.sync_interval_minutes ?? 15}</td>
                  <td>
                    <a href={company.career_url} target="_blank" rel="noreferrer">
                      {company.career_url}
                    </a>
                  </td>
                  <td>
                    <span className={`badge ${company.is_active ? "badge-green" : "badge-red"}`}>
                      {company.is_active ? "Active" : "Inactive"}
                    </span>
                  </td>
                  <td>
                    <button className="btn btn-secondary" type="button" onClick={() => setEditing(toEditableCompany(company))}>
                      Edit
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {editing ? (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15, 23, 42, 0.45)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 50,
          }}
        >
          <div className="card" style={{ width: "min(640px, 92vw)" }}>
            <h3 style={{ marginTop: 0 }}>Edit Company</h3>
            <div style={{ display: "grid", gap: 8 }}>
              <label htmlFor="edit-company-name">Company Name</label>
              <input
                id="edit-company-name"
                className="input"
                value={editing.name}
                onChange={(event) => setEditing((previous) => (previous ? { ...previous, name: event.target.value } : previous))}
              />
              <label htmlFor="edit-company-provider">ATS Provider</label>
              <select
                id="edit-company-provider"
                className="select"
                value={editing.atsProvider}
                onChange={(event) =>
                  setEditing((previous) =>
                    previous
                      ? { ...previous, atsProvider: event.target.value, providerType: event.target.value }
                      : previous,
                  )
                }
              >
                <option value="greenhouse">Greenhouse</option>
                <option value="lever">Lever</option>
                <option value="ashby">Ashby</option>
                <option value="workday">Workday</option>
                <option value="custom">Custom Career Site</option>
              </select>
              <label htmlFor="edit-company-sync">Sync Interval (minutes)</label>
              <input
                id="edit-company-sync"
                className="input"
                type="number"
                min={1}
                value={editing.syncIntervalMinutes}
                onChange={(event) =>
                  setEditing((previous) =>
                    previous ? { ...previous, syncIntervalMinutes: Number(event.target.value || 1) } : previous,
                  )
                }
              />
              <label htmlFor="edit-company-adapter" style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <span>Custom Adapter Key</span>
                <span className="tooltip">
                  <button
                    type="button"
                    className="tooltip-trigger"
                    aria-label="What is custom adapter key?"
                  >
                    ?
                  </button>
                  <span className="tooltip-content">
                    Maps this company to a custom scraper/parser adapter. Example values: uber, google, microsoft.
                    Required when ATS Provider is Custom Career Site.
                  </span>
                </span>
              </label>
              <input
                id="edit-company-adapter"
                className="input"
                value={editing.adapterKey}
                onChange={(event) =>
                  setEditing((previous) => (previous ? { ...previous, adapterKey: event.target.value } : previous))
                }
                placeholder="e.g. uber, google, microsoft"
              />
              <label htmlFor="edit-company-url">Career URL</label>
              <input
                id="edit-company-url"
                className="input"
                type="url"
                value={editing.careerUrl}
                onChange={(event) =>
                  setEditing((previous) => (previous ? { ...previous, careerUrl: event.target.value } : previous))
                }
              />
              <label htmlFor="edit-company-status">Status</label>
              <select
                id="edit-company-status"
                className="select"
                value={editing.isActive ? "active" : "inactive"}
                onChange={(event) =>
                  setEditing((previous) =>
                    previous ? { ...previous, isActive: event.target.value === "active" } : previous,
                  )
                }
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
            {error ? <p className="badge badge-red">{error}</p> : null}
            <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
              <button className="btn btn-primary" type="button" onClick={saveCompany} disabled={isSaving}>
                {isSaving ? "Saving..." : "Save"}
              </button>
              <button className="btn btn-secondary" type="button" onClick={() => setEditing(null)} disabled={isSaving}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
