import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

const SUPPORTED_PROVIDERS = new Set(["greenhouse", "lever", "ashby", "workday"]);

function loadDotEnvFiles() {
  const cwd = process.cwd();
  const envFiles = [".env.local", ".env"];
  for (const fileName of envFiles) {
    const fullPath = path.join(cwd, fileName);
    if (!fs.existsSync(fullPath)) continue;
    const content = fs.readFileSync(fullPath, "utf8");
    const lines = content.split(/\r?\n/);
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const separatorIdx = trimmed.indexOf("=");
      if (separatorIdx <= 0) continue;
      const key = trimmed.slice(0, separatorIdx).trim();
      const rawValue = trimmed.slice(separatorIdx + 1).trim();
      const value = rawValue.replace(/^['"]|['"]$/g, "");
      if (!process.env[key]) {
        process.env[key] = value;
      }
    }
  }
}

function getEnv(name) {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing environment variable: ${name}`);
  }
  return value;
}

function safeText(value, fallback = "") {
  return typeof value === "string" ? value.trim() : fallback;
}

function getBoardTokenFromUrl(careerUrl) {
  try {
    const parsed = new URL(careerUrl);
    const segments = parsed.pathname.split("/").filter(Boolean);
    return segments.at(-1) ?? null;
  } catch {
    return null;
  }
}

function stableExternalId(job) {
  if (job.externalJobId) return String(job.externalJobId);
  const raw = `${job.title ?? ""}|${job.applyUrl ?? ""}|${job.location ?? ""}`;
  return `generated_${crypto.createHash("sha1").update(raw).digest("hex").slice(0, 16)}`;
}

function stringifyError(error) {
  if (error instanceof Error) return error.message;
  if (typeof error === "string") return error;
  if (error && typeof error === "object") {
    const candidate = error;
    if (typeof candidate.message === "string" && candidate.message.length > 0) {
      return candidate.message;
    }
    try {
      return JSON.stringify(candidate);
    } catch {
      return "Unknown ingestion error";
    }
  }
  return "Unknown ingestion error";
}

async function upsertJobByNaturalKey(db, payload) {
  const { data: existing, error: existingError } = await db
    .from("jobs")
    .select("id")
    .eq("company_id", payload.company_id)
    .eq("source_provider", payload.source_provider)
    .eq("external_job_id", payload.external_job_id)
    .maybeSingle();
  if (existingError) throw existingError;

  if (existing?.id) {
    const { error: updateError } = await db.from("jobs").update(payload).eq("id", existing.id);
    if (updateError) throw updateError;
    return { id: existing.id, isNew: false };
  }

  const { data: inserted, error: insertError } = await db.from("jobs").insert(payload).select("id").single();
  if (insertError) {
    // Handle race conditions where another ingestion run inserted first.
    const { data: fallback, error: fallbackError } = await db
      .from("jobs")
      .select("id")
      .eq("company_id", payload.company_id)
      .eq("source_provider", payload.source_provider)
      .eq("external_job_id", payload.external_job_id)
      .maybeSingle();
    if (fallbackError) throw fallbackError;
    if (fallback?.id) return { id: fallback.id, isNew: false };
    throw insertError;
  }
  return { id: inserted.id, isNew: true };
}

function isWithinLookback(postedAt, lookbackStartMs) {
  if (!postedAt) return false;
  const postedMs = Date.parse(postedAt);
  if (Number.isNaN(postedMs)) return false;
  return postedMs >= lookbackStartMs;
}

async function fetchGreenhouseJobs(company) {
  const token = getBoardTokenFromUrl(company.career_url);
  if (!token) return [];
  const endpoint = `https://boards-api.greenhouse.io/v1/boards/${token}/jobs?content=true`;
  const response = await fetch(endpoint);
  if (!response.ok) {
    throw new Error(`Greenhouse request failed (${response.status})`);
  }
  const payload = await response.json();
  return (payload.jobs ?? []).map((job) => ({
    externalJobId: String(job.id),
    title: safeText(job.title, "Untitled role"),
    location: safeText(job.location?.name, null),
    description: safeText(job.content, ""),
    applyUrl: safeText(job.absolute_url, company.career_url),
    postedAt: job.updated_at ?? null,
    rawJson: job,
  }));
}

async function fetchLeverJobs(company) {
  const token = getBoardTokenFromUrl(company.career_url);
  if (!token) return [];
  const endpoint = `https://api.lever.co/v0/postings/${token}?mode=json`;
  const response = await fetch(endpoint);
  if (!response.ok) {
    throw new Error(`Lever request failed (${response.status})`);
  }
  const payload = await response.json();
  return (payload ?? []).map((job) => ({
    externalJobId: String(job.id),
    title: safeText(job.text, "Untitled role"),
    location: safeText(job.categories?.location, null),
    description: safeText(job.descriptionPlain, ""),
    applyUrl: safeText(job.hostedUrl, company.career_url),
    postedAt: job.createdAt ? new Date(job.createdAt).toISOString() : null,
    rawJson: job,
  }));
}

async function fetchAshbyJobs(company) {
  const response = await fetch(company.career_url);
  if (!response.ok) {
    throw new Error(`Ashby request failed (${response.status})`);
  }
  const html = await response.text();
  const matches = [...html.matchAll(/"jobPostingId":"([^"]+)","title":"([^"]+)"/g)];
  return matches.map(([, externalId, title]) => ({
    externalJobId: externalId,
    title: safeText(title, "Untitled role"),
    location: null,
    description: "",
    applyUrl: company.career_url,
    postedAt: null,
    rawJson: { externalId, title },
  }));
}

async function fetchWorkdayJobs(company) {
  const response = await fetch(company.career_url);
  if (!response.ok) {
    throw new Error(`Workday request failed (${response.status})`);
  }
  const text = await response.text();
  const matches = [...text.matchAll(/"title":"([^"]+)".*?"externalPath":"([^"]+)"/g)];
  return matches.map(([, title, externalPath]) => ({
    externalJobId: externalPath,
    title: safeText(title, "Untitled role"),
    location: null,
    description: "",
    applyUrl: `${company.career_url.replace(/\/$/, "")}/${externalPath}`,
    postedAt: null,
    rawJson: { title, externalPath },
  }));
}

async function scrapeJobs(company) {
  switch (company.ats_provider) {
    case "greenhouse":
      return fetchGreenhouseJobs(company);
    case "lever":
      return fetchLeverJobs(company);
    case "ashby":
      return fetchAshbyJobs(company);
    case "workday":
      return fetchWorkdayJobs(company);
    default:
      return [];
  }
}

async function main() {
  loadDotEnvFiles();

  const supabaseUrl = getEnv("NEXT_PUBLIC_SUPABASE_URL");
  const serviceRoleKey = getEnv("SUPABASE_SERVICE_ROLE_KEY");
  const maxCompanies = Number(process.env.INGEST_MAX_COMPANIES ?? "100");
  const lookbackMinutes = Number(process.env.INGEST_LOOKBACK_MINUTES ?? "60");
  const lookbackStartMs = Date.now() - lookbackMinutes * 60 * 1000;

  const db = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: companies, error: companyError } = await db
    .from("companies")
    .select("id,name,career_url,ats_provider,is_active")
    .eq("is_active", true)
    .limit(maxCompanies);

  if (companyError) {
    throw companyError;
  }

  const activeCompanies = (companies ?? []).filter((company) => SUPPORTED_PROVIDERS.has(company.ats_provider));
  let totalUpserted = 0;
  let totalNewJobs = 0;
  const failures = [];

  console.log(`Found ${activeCompanies.length} active companies to ingest`);
  console.log(`Filtering jobs posted in last ${lookbackMinutes} minutes`);

  for (const company of activeCompanies) {
    let connectorRunId = null;
    const startedAt = new Date().toISOString();
    const { data: runRow } = await db
      .from("connector_runs")
      .insert({
        company_id: company.id,
        provider: company.ats_provider,
        status: "running",
        started_at: startedAt,
      })
      .select("id")
      .single();
    connectorRunId = runRow?.id ?? null;

    try {
      const jobs = await scrapeJobs(company);
      const recentJobs = jobs.filter((job) => isWithinLookback(job.postedAt, lookbackStartMs));
      let companyUpserted = 0;
      let companyNewJobs = 0;

      for (const job of recentJobs) {
        const payload = {
          company_id: company.id,
          title: safeText(job.title, "Untitled role"),
          location: job.location ?? null,
          description: job.description ?? "",
          apply_url: safeText(job.applyUrl, company.career_url),
          posted_at: job.postedAt ?? new Date().toISOString(),
          raw_json: job.rawJson ?? {},
          source_provider: company.ats_provider,
          external_job_id: stableExternalId(job),
          status: "active",
          normalization_status: "pending",
          embedding_status: "pending",
          updated_at: new Date().toISOString(),
        };

        const writeResult = await upsertJobByNaturalKey(db, payload);

        companyUpserted += 1;
        if (writeResult.isNew) {
          companyNewJobs += 1;
          if (connectorRunId) {
            await db.from("job_logs").insert({
              job_id: writeResult.id,
              company_id: company.id,
              source_provider: company.ats_provider,
              external_job_id: payload.external_job_id,
              ingestion_run_id: connectorRunId,
              event_type: "new_job_detected",
              payload: job.rawJson ?? {},
            });
          }
        }
        if (connectorRunId) {
          await db.from("job_logs").insert({
            job_id: writeResult.id,
            company_id: company.id,
            source_provider: company.ats_provider,
            external_job_id: payload.external_job_id,
            ingestion_run_id: connectorRunId,
            event_type: "job_synced",
            payload: job.rawJson ?? {},
          });
        }
      }

      totalUpserted += companyUpserted;
      totalNewJobs += companyNewJobs;
      if (connectorRunId) {
        await db
          .from("connector_runs")
          .update({
            status: "success",
            synced_count: companyUpserted,
            finished_at: new Date().toISOString(),
          })
          .eq("id", connectorRunId);
      }
      console.log(
        `[${company.name}] scanned=${jobs.length} recent=${recentJobs.length} written=${companyUpserted} new=${companyNewJobs}`,
      );
    } catch (error) {
      const message = stringifyError(error);
      failures.push({ company: company.name, provider: company.ats_provider, message });
      if (connectorRunId) {
        await db.from("connector_errors").insert({
          connector_run_id: connectorRunId,
          company_id: company.id,
          provider: company.ats_provider,
          error_type: "ingestion_failed",
          error_message: message,
          is_retryable: true,
        });
        await db
          .from("connector_runs")
          .update({
            status: "failed",
            error_count: 1,
            finished_at: new Date().toISOString(),
          })
          .eq("id", connectorRunId);
      }
      console.error(`[${company.name}] failed: ${message}`);
    }
  }

  console.log(`Ingestion finished. Total written jobs: ${totalUpserted}. Total new jobs detected: ${totalNewJobs}`);
  if (failures.length > 0) {
    console.log("Failures:");
    for (const failure of failures) {
      console.log(`- ${failure.company} (${failure.provider}): ${failure.message}`);
    }
    process.exitCode = 1;
  }
}

main().catch((error) => {
  const message =
    error instanceof Error
      ? `${error.message}\n${error.stack ?? ""}`
      : typeof error === "string"
        ? error
        : JSON.stringify(error, null, 2);
  console.error(`Ingestion failed: ${message}`);
  process.exit(1);
});
