import {
  require_nodemailer
} from "../chunk-75LTUUIH.mjs";
import {
  createClient,
  dist_exports
} from "../chunk-YLGAXYIY.mjs";
import {
  schedules_exports,
  tasks
} from "../chunk-HIKB5TGB.mjs";
import "../chunk-KFWUORR2.mjs";
import "../chunk-SFS4VZXY.mjs";
import {
  logger
} from "../chunk-GVOEL42O.mjs";
import "../chunk-63VEDX44.mjs";
import {
  __name,
  __toESM,
  init_esm
} from "../chunk-IQEFHCNE.mjs";

// trigger/ingestion.mjs
init_esm();

// scripts/ingest-jobs.mjs
init_esm();
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
var import_nodemailer = __toESM(require_nodemailer(), 1);
var SUPPORTED_PROVIDERS = /* @__PURE__ */ new Set(["greenhouse", "lever", "ashby", "workday", "custom"]);
var DEFAULT_SYNC_INTERVAL_MINUTES = 15;
var CUSTOM_PROVIDER_MIN_DELAY_MS = 1e4;
var SHARED_USER_AGENT = "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36";
function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
__name(sleep, "sleep");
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
__name(loadDotEnvFiles, "loadDotEnvFiles");
function getEnv(name) {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing environment variable: ${name}`);
  }
  return value;
}
__name(getEnv, "getEnv");
function parsePositiveIntEnv(name, fallback) {
  const raw = process.env[name];
  if (raw == null || raw.trim() === "") return fallback;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  return Math.floor(parsed);
}
__name(parsePositiveIntEnv, "parsePositiveIntEnv");
function safeText(value, fallback = "") {
  return typeof value === "string" ? value.trim() : fallback;
}
__name(safeText, "safeText");
function getProviderType(company) {
  const fromProviderType = safeText(company.provider_type, "").toLowerCase();
  if (SUPPORTED_PROVIDERS.has(fromProviderType)) {
    return fromProviderType;
  }
  const fromAts = safeText(company.ats_provider, "").toLowerCase();
  if (SUPPORTED_PROVIDERS.has(fromAts)) {
    return fromAts;
  }
  return "custom";
}
__name(getProviderType, "getProviderType");
function getProviderConfig(company) {
  if (company.provider_config && typeof company.provider_config === "object") {
    return company.provider_config;
  }
  return {
    career_url: company.career_url
  };
}
__name(getProviderConfig, "getProviderConfig");
function getBoardTokenFromUrl(careerUrl) {
  try {
    const parsed = new URL(careerUrl);
    const fromQuery = parsed.searchParams.get("for");
    if (parsed.hostname.toLowerCase() === "job-boards.greenhouse.io" && fromQuery?.trim()) {
      return fromQuery.trim();
    }
    const segments = parsed.pathname.split("/").filter(Boolean);
    return segments.at(-1) ?? null;
  } catch {
    return null;
  }
}
__name(getBoardTokenFromUrl, "getBoardTokenFromUrl");
function stableExternalId(job) {
  if (job.externalJobId) return String(job.externalJobId);
  const raw = `${job.title ?? ""}|${job.applyUrl ?? ""}|${job.location ?? ""}`;
  return `generated_${crypto.createHash("sha1").update(raw).digest("hex").slice(0, 16)}`;
}
__name(stableExternalId, "stableExternalId");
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
__name(stringifyError, "stringifyError");
async function runJobAiPipeline(jobId, description) {
  if (!process.env.TRIGGER_SECRET_KEY) {
    return;
  }
  if (!description || !description.trim()) {
    return;
  }
  const handle = await tasks.trigger("process-job-ai-task", {
    jobId,
    description
  });
  console.info(`[ai-pipeline] queued process-job-ai-task runId=${handle.id} jobId=${jobId}`);
}
__name(runJobAiPipeline, "runJobAiPipeline");
async function upsertJobByNaturalKey(db, payload) {
  const { data: existing, error: existingError } = await db.from("jobs").select("id").eq("company_id", payload.company_id).eq("source_provider", payload.source_provider).eq("external_job_id", payload.external_job_id).maybeSingle();
  if (existingError) throw existingError;
  if (existing?.id) {
    const { error: updateError } = await db.from("jobs").update(payload).eq("id", existing.id);
    if (updateError) throw updateError;
    return { id: existing.id, isNew: false };
  }
  const { data: inserted, error: insertError } = await db.from("jobs").insert(payload).select("id").single();
  if (insertError) {
    const { data: fallback, error: fallbackError } = await db.from("jobs").select("id").eq("company_id", payload.company_id).eq("source_provider", payload.source_provider).eq("external_job_id", payload.external_job_id).maybeSingle();
    if (fallbackError) throw fallbackError;
    if (fallback?.id) return { id: fallback.id, isNew: false };
    throw insertError;
  }
  return { id: inserted.id, isNew: true };
}
__name(upsertJobByNaturalKey, "upsertJobByNaturalKey");
async function listSubscriberEmailsForCompany(db, companyId) {
  const { data: subscriptions, error: subscriptionError } = await db.from("user_companies").select("user_id").eq("company_id", companyId);
  if (subscriptionError) throw subscriptionError;
  const userIds = [...new Set((subscriptions ?? []).map((row) => row.user_id).filter(Boolean))];
  if (userIds.length === 0) return [];
  const { data: users, error: userError } = await db.from("users").select("id,email").in("id", userIds);
  if (userError) throw userError;
  return (users ?? []).filter((row) => typeof row.email === "string" && row.email.trim().length > 0).map((row) => ({ userId: row.id, email: row.email.trim() }));
}
__name(listSubscriberEmailsForCompany, "listSubscriberEmailsForCompany");
async function createOrGetJobNotification(db, userId, jobId) {
  const dedupKey = `new-job:${userId}:${jobId}`;
  const { data: existing, error: existingError } = await db.from("notifications").select("id,status").eq("dedup_key", dedupKey).maybeSingle();
  if (existingError) throw existingError;
  if (existing?.id) return { notificationId: existing.id, deduped: true };
  const { data: created, error: createError } = await db.from("notifications").insert({
    user_id: userId,
    job_id: jobId,
    status: "pending",
    dedup_key: dedupKey
  }).select("id").single();
  if (createError) throw createError;
  return { notificationId: created.id, deduped: false };
}
__name(createOrGetJobNotification, "createOrGetJobNotification");
async function sendNewJobEmails(input) {
  const {
    db,
    company,
    jobRecord,
    smtpConfig,
    stats,
    ingestionRunId
  } = input;
  const subscribers = await listSubscriberEmailsForCompany(db, company.id);
  if (subscribers.length === 0) return;
  const transporter = smtpConfig.smtpHost && smtpConfig.smtpUser && smtpConfig.smtpPass && smtpConfig.smtpFrom ? import_nodemailer.default.createTransport({
    host: smtpConfig.smtpHost,
    port: smtpConfig.smtpPort,
    secure: smtpConfig.smtpPort === 465,
    auth: { user: smtpConfig.smtpUser, pass: smtpConfig.smtpPass }
  }) : null;
  for (const subscriber of subscribers) {
    const { notificationId, deduped } = await createOrGetJobNotification(db, subscriber.userId, jobRecord.jobId);
    if (deduped) continue;
    try {
      if (!transporter) {
        await db.from("notifications").update({
          status: "pending",
          error_message: "SMTP not configured in ingestion environment"
        }).eq("id", notificationId);
      } else {
        const emailResult = await transporter.sendMail({
          from: smtpConfig.smtpFrom,
          to: subscriber.email,
          subject: `New job at ${company.name}: ${jobRecord.title}`,
          text: `A new role was posted by ${company.name}.

Role: ${jobRecord.title}
Location: ${jobRecord.location ?? "Not specified"}
Posted At: ${jobRecord.postedAt ?? "Recently"}
Apply Link: ${jobRecord.applyUrl}

You are receiving this email because you subscribed to ${company.name}.`
        });
        await db.from("notifications").update({
          status: "sent",
          sent_at: (/* @__PURE__ */ new Date()).toISOString(),
          provider_message_id: emailResult.messageId ?? null,
          error_message: null
        }).eq("id", notificationId);
        stats.totalEmailsSent += 1;
      }
      await db.from("job_logs").insert({
        job_id: jobRecord.jobId,
        company_id: company.id,
        source_provider: getProviderType(company),
        external_job_id: jobRecord.externalJobId,
        ingestion_run_id: ingestionRunId,
        event_type: "subscriber_notified",
        payload: { user_id: subscriber.userId, email: subscriber.email }
      });
    } catch (notifyError) {
      await db.from("notifications").update({
        status: "failed",
        error_message: stringifyError(notifyError)
      }).eq("id", notificationId);
      stats.totalEmailFailures += 1;
    }
  }
}
__name(sendNewJobEmails, "sendNewJobEmails");
function isWithinLookback(postedAt, lookbackStartMs) {
  if (!postedAt) return false;
  const postedMs = Date.parse(postedAt);
  if (Number.isNaN(postedMs)) return false;
  return postedMs >= lookbackStartMs;
}
__name(isWithinLookback, "isWithinLookback");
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
    rawJson: job
  }));
}
__name(fetchGreenhouseJobs, "fetchGreenhouseJobs");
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
    rawJson: job
  }));
}
__name(fetchLeverJobs, "fetchLeverJobs");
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
    rawJson: { externalId, title }
  }));
}
__name(fetchAshbyJobs, "fetchAshbyJobs");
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
    rawJson: { title, externalPath }
  }));
}
__name(fetchWorkdayJobs, "fetchWorkdayJobs");
function parseJsonLdBlocks(html) {
  const blocks = [...html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
  return blocks.map((match) => match[1]).map((raw) => {
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }).filter(Boolean);
}
__name(parseJsonLdBlocks, "parseJsonLdBlocks");
function flattenJsonLdJobs(entry) {
  if (!entry) return [];
  if (Array.isArray(entry)) {
    return entry.flatMap((item) => flattenJsonLdJobs(item));
  }
  if (entry["@graph"]) {
    return flattenJsonLdJobs(entry["@graph"]);
  }
  if (entry["@type"] === "JobPosting") {
    return [entry];
  }
  return [];
}
__name(flattenJsonLdJobs, "flattenJsonLdJobs");
function normalizeJobFromJsonLd(jobPosting, fallbackApplyUrl, fallbackExternalId) {
  const externalId = safeText(jobPosting.identifier?.value, "") || safeText(jobPosting.url, "") || fallbackExternalId;
  const postedAt = safeText(jobPosting.datePosted, "") || null;
  return {
    externalJobId: externalId,
    title: safeText(jobPosting.title, "Untitled role"),
    location: safeText(jobPosting.jobLocation?.address?.addressLocality, "") || safeText(jobPosting.jobLocation?.address?.addressRegion, "") || null,
    description: safeText(jobPosting.description, ""),
    applyUrl: safeText(jobPosting.url, fallbackApplyUrl),
    postedAt,
    rawJson: jobPosting
  };
}
__name(normalizeJobFromJsonLd, "normalizeJobFromJsonLd");
async function fetchUberCustomJobs(company) {
  const providerConfig = getProviderConfig(company);
  const careerUrl = safeText(providerConfig.career_url, company.career_url);
  const response = await fetch(careerUrl, {
    headers: { "user-agent": SHARED_USER_AGENT, accept: "text/html,application/json" }
  });
  if (!response.ok) {
    throw new Error(`Uber custom request failed (${response.status})`);
  }
  const html = await response.text();
  const jsonLdEntries = parseJsonLdBlocks(html);
  const jobPostings = jsonLdEntries.flatMap((entry) => flattenJsonLdJobs(entry));
  if (jobPostings.length > 0) {
    return jobPostings.map(
      (posting, index) => normalizeJobFromJsonLd(posting, careerUrl, `uber-${crypto.createHash("sha1").update(String(index)).digest("hex")}`)
    );
  }
  const heuristicMatches = [...html.matchAll(/"title":"([^"]+)".*?"url":"([^"]+)".*?"datePosted":"([^"]+)"/g)];
  return heuristicMatches.map(([, title, url, datePosted]) => ({
    externalJobId: `uber-${crypto.createHash("sha1").update(`${title}|${url}`).digest("hex").slice(0, 16)}`,
    title: safeText(title, "Untitled role"),
    location: null,
    description: "",
    applyUrl: safeText(url, careerUrl),
    postedAt: safeText(datePosted, null),
    rawJson: { title, url, datePosted, parser: "heuristic" }
  }));
}
__name(fetchUberCustomJobs, "fetchUberCustomJobs");
async function fetchGenericCustomJobs(company) {
  const providerConfig = getProviderConfig(company);
  const careerUrl = safeText(providerConfig.career_url, company.career_url);
  const response = await fetch(careerUrl, {
    headers: { "user-agent": SHARED_USER_AGENT, accept: "text/html,application/json" }
  });
  if (!response.ok) {
    throw new Error(`Custom provider request failed (${response.status})`);
  }
  const html = await response.text();
  const jsonLdEntries = parseJsonLdBlocks(html);
  const jobPostings = jsonLdEntries.flatMap((entry) => flattenJsonLdJobs(entry));
  return jobPostings.map(
    (posting, index) => normalizeJobFromJsonLd(
      posting,
      careerUrl,
      `custom-${crypto.createHash("sha1").update(`${company.id}|${index}`).digest("hex").slice(0, 16)}`
    )
  );
}
__name(fetchGenericCustomJobs, "fetchGenericCustomJobs");
function resolveCustomAdapter(company) {
  const providerConfig = getProviderConfig(company);
  const adapterKey = safeText(providerConfig.adapter, "").toLowerCase() || safeText(providerConfig.company_key, "").toLowerCase() || safeText(company.name, "").toLowerCase().replace(/\s+/g, "");
  if (adapterKey.includes("uber")) {
    return fetchUberCustomJobs;
  }
  return fetchGenericCustomJobs;
}
__name(resolveCustomAdapter, "resolveCustomAdapter");
async function scrapeJobs(company, providerType) {
  switch (providerType) {
    case "greenhouse":
      return fetchGreenhouseJobs(company);
    case "lever":
      return fetchLeverJobs(company);
    case "ashby":
      return fetchAshbyJobs(company);
    case "workday":
      return fetchWorkdayJobs(company);
    case "custom": {
      const adapter = resolveCustomAdapter(company);
      await sleep(CUSTOM_PROVIDER_MIN_DELAY_MS);
      try {
        return await adapter(company);
      } catch {
        await sleep(CUSTOM_PROVIDER_MIN_DELAY_MS);
        return adapter(company);
      }
    }
    default:
      return [];
  }
}
__name(scrapeJobs, "scrapeJobs");
async function runIngestionJob() {
  loadDotEnvFiles();
  const supabaseUrl = getEnv("NEXT_PUBLIC_SUPABASE_URL");
  const serviceRoleKey = getEnv("SUPABASE_SERVICE_ROLE_KEY");
  const maxCompanies = parsePositiveIntEnv("INGEST_MAX_COMPANIES", 100);
  const lookbackMinutes = parsePositiveIntEnv("INGEST_LOOKBACK_MINUTES", 60);
  const lookbackStartMs = Date.now() - lookbackMinutes * 60 * 1e3;
  const smtpHost = process.env.SMTP_HOST ?? null;
  const smtpPort = Number(process.env.SMTP_PORT ?? "587");
  const smtpUser = process.env.SMTP_USER ?? null;
  const smtpPass = process.env.SMTP_PASS ?? null;
  const smtpFrom = process.env.SMTP_FROM ?? null;
  const db = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false }
  });
  const { data: companies, error: companyError } = await db.from("companies").select("id,name,career_url,ats_provider,provider_type,provider_config,sync_interval_minutes,last_sync_at,is_active").limit(maxCompanies);
  if (companyError) {
    throw companyError;
  }
  const allCompanies = companies ?? [];
  const runStatsByCompany = [];
  const activeCompanies = allCompanies.filter((company) => Boolean(company.is_active));
  const dueCompanies = activeCompanies.filter((company) => {
    const providerType = getProviderType(company);
    if (!SUPPORTED_PROVIDERS.has(providerType)) {
      runStatsByCompany.push({
        company: company.name,
        provider: providerType,
        status: "skipped_unsupported_provider",
        scanned: 0,
        recent: 0,
        written: 0,
        new: 0
      });
      return false;
    }
    const syncIntervalMinutes = Number(company.sync_interval_minutes ?? DEFAULT_SYNC_INTERVAL_MINUTES);
    const intervalMs = Math.max(syncIntervalMinutes, 1) * 60 * 1e3;
    if (!company.last_sync_at) return true;
    const lastSyncMs = Date.parse(company.last_sync_at);
    if (Number.isNaN(lastSyncMs)) return true;
    const isDue = Date.now() - lastSyncMs >= intervalMs;
    if (!isDue) {
      runStatsByCompany.push({
        company: company.name,
        provider: providerType,
        status: "skipped_not_due",
        scanned: 0,
        recent: 0,
        written: 0,
        new: 0
      });
    }
    return isDue;
  });
  for (const company of allCompanies) {
    if (!company.is_active) {
      runStatsByCompany.push({
        company: company.name,
        provider: getProviderType(company),
        status: "skipped_inactive",
        scanned: 0,
        recent: 0,
        written: 0,
        new: 0
      });
    }
  }
  let totalUpserted = 0;
  let totalNewJobs = 0;
  const notificationStats = { totalEmailsSent: 0, totalEmailFailures: 0 };
  const failures = [];
  const notDueCount = runStatsByCompany.filter((stat) => stat.status === "skipped_not_due").length;
  console.log(`Found ${activeCompanies.length} active companies`);
  console.log(`Due for ingestion now: ${dueCompanies.length} (skipped_not_due=${notDueCount})`);
  console.log(`Filtering jobs posted in last ${lookbackMinutes} minutes`);
  for (const company of dueCompanies) {
    const providerType = getProviderType(company);
    let connectorRunId = null;
    let providerSyncLogId = null;
    const startedAt = (/* @__PURE__ */ new Date()).toISOString();
    const { data: runRow } = await db.from("connector_runs").insert({
      company_id: company.id,
      provider: providerType,
      status: "running",
      started_at: startedAt
    }).select("id").single();
    connectorRunId = runRow?.id ?? null;
    const { data: providerSyncRow } = await db.from("provider_sync_logs").insert({
      company_id: company.id,
      provider: providerType,
      status: "running",
      started_at: startedAt
    }).select("id").single();
    providerSyncLogId = providerSyncRow?.id ?? null;
    try {
      const jobs = await scrapeJobs(company, providerType);
      const recentJobs = jobs.filter((job) => isWithinLookback(job.postedAt, lookbackStartMs));
      let companyUpserted = 0;
      let companyNewJobs = 0;
      for (const job of recentJobs) {
        const rawHtml = typeof job.description === "string" ? job.description : "";
        const payload = {
          company_id: company.id,
          title: safeText(job.title, "Untitled role"),
          location: job.location ?? null,
          description: rawHtml,
          raw_html: rawHtml,
          apply_url: safeText(job.applyUrl, company.career_url),
          posted_at: job.postedAt ?? (/* @__PURE__ */ new Date()).toISOString(),
          raw_json: job.rawJson ?? {},
          source_provider: providerType,
          external_job_id: stableExternalId(job),
          status: "active",
          normalization_status: "pending",
          embedding_status: "pending",
          updated_at: (/* @__PURE__ */ new Date()).toISOString()
        };
        const writeResult = await upsertJobByNaturalKey(db, payload);
        try {
          await runJobAiPipeline(writeResult.id, rawHtml);
        } catch (aiError) {
          console.warn(`[${company.name}] ai-pipeline failed for job ${writeResult.id}: ${stringifyError(aiError)}`);
        }
        companyUpserted += 1;
        if (writeResult.isNew) {
          companyNewJobs += 1;
          if (connectorRunId) {
            await db.from("job_logs").insert({
              job_id: writeResult.id,
              company_id: company.id,
              source_provider: providerType,
              external_job_id: payload.external_job_id,
              ingestion_run_id: connectorRunId,
              event_type: "new_job_detected",
              payload: job.rawJson ?? {}
            });
          }
          await sendNewJobEmails({
            db,
            company,
            ingestionRunId: connectorRunId,
            jobRecord: {
              jobId: writeResult.id,
              externalJobId: payload.external_job_id,
              title: payload.title,
              location: payload.location,
              postedAt: payload.posted_at,
              applyUrl: payload.apply_url
            },
            smtpConfig: {
              smtpHost,
              smtpPort,
              smtpUser,
              smtpPass,
              smtpFrom
            },
            stats: notificationStats
          });
        }
        if (connectorRunId) {
          await db.from("job_logs").insert({
            job_id: writeResult.id,
            company_id: company.id,
            source_provider: providerType,
            external_job_id: payload.external_job_id,
            ingestion_run_id: connectorRunId,
            event_type: "job_synced",
            payload: job.rawJson ?? {}
          });
        }
      }
      totalUpserted += companyUpserted;
      totalNewJobs += companyNewJobs;
      runStatsByCompany.push({
        company: company.name,
        provider: providerType,
        status: "processed",
        scanned: jobs.length,
        recent: recentJobs.length,
        written: companyUpserted,
        new: companyNewJobs
      });
      if (connectorRunId) {
        await db.from("connector_runs").update({
          status: "success",
          synced_count: companyUpserted,
          finished_at: (/* @__PURE__ */ new Date()).toISOString()
        }).eq("id", connectorRunId);
      }
      if (providerSyncLogId) {
        await db.from("provider_sync_logs").update({
          status: "success",
          jobs_found: jobs.length,
          jobs_added: companyNewJobs,
          jobs_updated: Math.max(companyUpserted - companyNewJobs, 0),
          jobs_removed: 0,
          finished_at: (/* @__PURE__ */ new Date()).toISOString(),
          error_message: null
        }).eq("id", providerSyncLogId);
      }
      await db.from("companies").update({ last_sync_at: (/* @__PURE__ */ new Date()).toISOString() }).eq("id", company.id);
      console.log(
        `[${company.name}] scanned=${jobs.length} recent=${recentJobs.length} written=${companyUpserted} new=${companyNewJobs}`
      );
    } catch (error) {
      const message = stringifyError(error);
      failures.push({ company: company.name, provider: providerType, message });
      runStatsByCompany.push({
        company: company.name,
        provider: providerType,
        status: "failed",
        scanned: 0,
        recent: 0,
        written: 0,
        new: 0,
        error: message
      });
      if (connectorRunId) {
        await db.from("connector_errors").insert({
          connector_run_id: connectorRunId,
          company_id: company.id,
          provider: providerType,
          error_type: "ingestion_failed",
          error_message: message,
          is_retryable: true
        });
        await db.from("connector_runs").update({
          status: "failed",
          error_count: 1,
          finished_at: (/* @__PURE__ */ new Date()).toISOString()
        }).eq("id", connectorRunId);
      }
      await db.from("custom_provider_errors").insert({
        company_id: company.id,
        provider: providerType,
        error_message: message
      });
      if (providerSyncLogId) {
        await db.from("provider_sync_logs").update({
          status: "failed",
          finished_at: (/* @__PURE__ */ new Date()).toISOString(),
          error_message: message
        }).eq("id", providerSyncLogId);
      }
      console.error(`[${company.name}] failed: ${message}`);
    }
  }
  console.log(
    `Ingestion finished. Total written jobs: ${totalUpserted}. Total new jobs detected: ${totalNewJobs}. Emails sent: ${notificationStats.totalEmailsSent}. Email failures: ${notificationStats.totalEmailFailures}`
  );
  if (runStatsByCompany.length > 0) {
    console.log("Per-company stats:");
    for (const stat of runStatsByCompany) {
      const suffix = stat.error ? ` error=${stat.error}` : "";
      console.log(
        `- ${stat.company} [${stat.provider}] status=${stat.status} scanned=${stat.scanned} recent=${stat.recent} written=${stat.written} new=${stat.new}${suffix}`
      );
    }
  }
  if (failures.length > 0) {
    console.log("Company-level failures (non-fatal):");
    for (const failure of failures) {
      console.log(`- ${failure.company} (${failure.provider}): ${failure.message}`);
    }
  }
}
__name(runIngestionJob, "runIngestionJob");
var isDirectExecution = typeof process.argv[1] === "string" && import.meta.url === new URL(process.argv[1], "file://").href;
if (isDirectExecution) {
  runIngestionJob().catch((error) => {
    const message = error instanceof Error ? `${error.message}
${error.stack ?? ""}` : typeof error === "string" ? error : JSON.stringify(error, null, 2);
    console.error(`Ingestion failed: ${message}`);
    process.exit(1);
  });
}

// trigger/ingestion.mjs
var scheduledIngestion = schedules_exports.task({
  id: "scheduled-ingestion",
  cron: "*/5 * * * *",
  run: /* @__PURE__ */ __name(async (payload) => {
    logger.info("Starting scheduled ingestion", {
      timestamp: payload.timestamp.toISOString(),
      timezone: payload.timezone
    });
    await runIngestionJob();
    logger.info("Scheduled ingestion completed");
  }, "run")
});
export {
  scheduledIngestion
};
//# sourceMappingURL=ingestion.mjs.map
