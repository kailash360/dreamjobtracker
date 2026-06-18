import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import nodemailer from "nodemailer";
import { tasks } from "@trigger.dev/sdk";

const SUPPORTED_PROVIDERS = new Set(["greenhouse", "lever", "ashby", "workday", "custom"]);
const DEFAULT_SYNC_INTERVAL_MINUTES = 15;
const CUSTOM_PROVIDER_MIN_DELAY_MS = 10_000;
const CUSTOM_NEW_JOB_WINDOW_MS = 90 * 60 * 1000;
const TECH_ONLY_DEFAULT = true;
const SHARED_USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36";

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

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

function parsePositiveIntEnv(name, fallback) {
  const raw = process.env[name];
  if (raw == null || raw.trim() === "") return fallback;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  return Math.floor(parsed);
}

function parseBooleanEnv(value, fallback) {
  if (value == null) return fallback;
  const normalized = String(value).trim().toLowerCase();
  if (["1", "true", "yes", "on"].includes(normalized)) return true;
  if (["0", "false", "no", "off"].includes(normalized)) return false;
  return fallback;
}

function safeText(value, fallback = "") {
  return typeof value === "string" ? value.trim() : fallback;
}

function dedupeNonEmpty(values) {
  const unique = new Set();
  for (const value of values ?? []) {
    const text = safeText(value, "");
    if (!text) continue;
    unique.add(text);
  }
  return [...unique];
}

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

function getProviderConfig(company) {
  if (company.provider_config && typeof company.provider_config === "object") {
    return company.provider_config;
  }
  return {
    career_url: company.career_url,
  };
}

function getCustomAdapterKey(company) {
  const providerConfig = getProviderConfig(company);
  return (
    safeText(providerConfig.adapter, "").toLowerCase() ||
    safeText(providerConfig.company_key, "").toLowerCase() ||
    safeText(company.name, "").toLowerCase().replace(/\s+/g, "")
  );
}

function isUberCustomCompany(company) {
  if (getProviderType(company) !== "custom") return false;
  return getCustomAdapterKey(company).includes("uber");
}

function isGoldmanSachsCustomCompany(company) {
  if (getProviderType(company) !== "custom") return false;
  const adapterKey = getCustomAdapterKey(company);
  return adapterKey.includes("goldmansachs") || adapterKey.includes("goldman");
}

function isSliceCustomCompany(company) {
  if (getProviderType(company) !== "custom") return false;
  const adapterKey = getCustomAdapterKey(company);
  return adapterKey.includes("slice");
}

function isSwiggyCustomCompany(company) {
  if (getProviderType(company) !== "custom") return false;
  const adapterKey = getCustomAdapterKey(company);
  return adapterKey.includes("swiggy");
}

function isNutanixCustomCompany(company) {
  if (getProviderType(company) !== "custom") return false;
  const adapterKey = getCustomAdapterKey(company);
  return adapterKey.includes("nutanix");
}

function isAmazonCustomCompany(company) {
  if (getProviderType(company) !== "custom") return false;
  const adapterKey = getCustomAdapterKey(company);
  return adapterKey.includes("amazon");
}

function isMicrosoftCustomCompany(company) {
  if (getProviderType(company) !== "custom") return false;
  const adapterKey = getCustomAdapterKey(company);
  return adapterKey.includes("microsoft");
}

function isGoogleCustomCompany(company) {
  if (getProviderType(company) !== "custom") return false;
  const adapterKey = getCustomAdapterKey(company);
  return adapterKey.includes("google");
}

function isIntuitCustomCompany(company) {
  if (getProviderType(company) !== "custom") return false;
  const adapterKey = getCustomAdapterKey(company);
  return adapterKey.includes("intuit");
}

function isMetaCustomCompany(company) {
  if (getProviderType(company) !== "custom") return false;
  const adapterKey = getCustomAdapterKey(company);
  return adapterKey.includes("meta");
}

function isJpmorganChaseCustomCompany(company) {
  if (getProviderType(company) !== "custom") return false;
  const adapterKey = getCustomAdapterKey(company);
  return adapterKey.includes("jpmorganchase") || adapterKey.includes("jpmc") || adapterKey.includes("chase");
}

function isYCombinatorCustomCompany(company) {
  if (getProviderType(company) !== "custom") return false;
  const adapterKey = getCustomAdapterKey(company);
  return adapterKey.includes("ycombinator") || adapterKey === "yc";
}

function isMorganStanleyCustomCompany(company) {
  if (getProviderType(company) !== "custom") return false;
  const adapterKey = getCustomAdapterKey(company);
  return adapterKey.includes("morganstanley") || adapterKey.includes("morgan");
}

function getCustomNewJobWindowMs() {
  return CUSTOM_NEW_JOB_WINDOW_MS;
}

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

function normalizeRoleText(input) {
  return safeText(input, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s/+.-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const TECH_POSITIVE_PATTERNS = [
  /\bsoftware\b/,
  /\bengineer\b/,
  /\bdeveloper\b/,
  /\bfull\s*stack\b/,
  /\bbackend\b/,
  /\bfront\s*end\b/,
  /\bfrontend\b/,
  /\bmobile\b/,
  /\bandroid\b/,
  /\bios\b/,
  /\bweb\b/,
  /\bplatform\b/,
  /\bdevops\b/,
  /\bsre\b/,
  /\bsite reliability\b/,
  /\bsecurity\b/,
  /\bqa\b/,
  /\bsdet\b/,
  /\btest automation\b/,
  /\bdata engineer\b/,
  /\bdata science\b/,
  /\bdata scientist\b/,
  /\bmachine learning\b/,
  /\bml engineer\b/,
  /\bai engineer\b/,
  /\binfrastructure\b/,
  /\bcloud\b/,
];

const NON_TECH_STRONG_NEGATIVE_PATTERNS = [
  /\bsales\b/,
  /\baccount executive\b/,
  /\bbusiness development\b/,
  /\bcustomer success\b/,
  /\bcustomer support\b/,
  /\brecruiter\b/,
  /\btalent acquisition\b/,
  /\bhuman resources\b/,
  /\bhr\b/,
  /\blegal\b/,
  /\bfinance\b/,
  /\baccounting\b/,
  /\bmarketing\b/,
  /\boperations\b/,
];

function isLikelyTechJob(job) {
  const title = normalizeRoleText(job?.title);
  const description = normalizeRoleText(job?.description);
  const corpus = `${title} ${description}`.trim();
  if (!corpus) return false;

  const hasTechSignal = TECH_POSITIVE_PATTERNS.some((pattern) => pattern.test(corpus));
  if (!hasTechSignal) return false;

  const titleHasStrongNegative = NON_TECH_STRONG_NEGATIVE_PATTERNS.some((pattern) => pattern.test(title));
  if (titleHasStrongNegative) return false;

  return true;
}

async function runJobAiPipeline(jobId, description) {
  if (!process.env.TRIGGER_SECRET_KEY) {
    return;
  }
  if (!description || !description.trim()) {
    return;
  }

  const handle = await tasks.trigger("process-job-ai-task", {
    jobId,
    description,
  });
  console.info(`[ai-pipeline] queued process-job-ai-task runId=${handle.id} jobId=${jobId}`);
}

async function runJobAiPipelineInBatches(queue, batchSize) {
  if (!Array.isArray(queue) || queue.length === 0) return;
  const size = Math.max(1, batchSize);
  for (let idx = 0; idx < queue.length; idx += size) {
    const batch = queue.slice(idx, idx + size);
    await Promise.all(
      batch.map(async (item) => {
        try {
          await runJobAiPipeline(item.jobId, item.description);
        } catch (error) {
          console.warn(`[${item.companyName}] ai-pipeline failed for job ${item.jobId}: ${stringifyError(error)}`);
        }
      }),
    );
    console.info(`[ai-pipeline] queued batch ${Math.min(idx + size, queue.length)}/${queue.length}`);
  }
}

function toIsoOrNull(value) {
  if (value == null || value === "") return null;
  if (typeof value === "number" && Number.isFinite(value)) {
    // APIs like Microsoft/Morgan Stanley return unix seconds for postedTs/creationTs.
    const millis = value < 1_000_000_000_000 ? value * 1000 : value;
    const date = new Date(millis);
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return null;
    if (/^\d+$/.test(trimmed)) {
      const asNumber = Number(trimmed);
      if (Number.isFinite(asNumber)) {
        const millis = asNumber < 1_000_000_000_000 ? asNumber * 1000 : asNumber;
        const date = new Date(millis);
        return Number.isNaN(date.getTime()) ? null : date.toISOString();
      }
    }
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

async function upsertJobByNaturalKey(db, payload) {
  const { data: existing, error: existingError } = await db
    .from("jobs")
    .select("id,ai_input_hash,normalization_status,embedding_status")
    .eq("company_id", payload.company_id)
    .eq("source_provider", payload.source_provider)
    .eq("external_job_id", payload.external_job_id)
    .maybeSingle();
  if (existingError) throw existingError;

  if (existing?.id) {
    const sameAiInputHash =
      Boolean(existing.ai_input_hash) &&
      Boolean(payload.ai_input_hash) &&
      existing.ai_input_hash === payload.ai_input_hash;
    const updatePayload = { ...payload };
    if (sameAiInputHash) {
      delete updatePayload.normalization_status;
      delete updatePayload.embedding_status;
    }
    const { error: updateError } = await db.from("jobs").update(updatePayload).eq("id", existing.id);
    if (updateError) throw updateError;
    const shouldQueueAi =
      !sameAiInputHash ||
      existing.normalization_status !== "completed" ||
      existing.embedding_status !== "completed";
    return { id: existing.id, isNew: false, shouldQueueAi };
  }

  const { data: inserted, error: insertError } = await db.from("jobs").insert(payload).select("id").single();
  if (insertError) {
    // Handle race conditions where another ingestion run inserted first.
    const { data: fallback, error: fallbackError } = await db
      .from("jobs")
      .select("id,ai_input_hash,normalization_status,embedding_status")
      .eq("company_id", payload.company_id)
      .eq("source_provider", payload.source_provider)
      .eq("external_job_id", payload.external_job_id)
      .maybeSingle();
    if (fallbackError) throw fallbackError;
    if (fallback?.id) {
      const sameAiInputHash =
        Boolean(fallback.ai_input_hash) &&
        Boolean(payload.ai_input_hash) &&
        fallback.ai_input_hash === payload.ai_input_hash;
      const shouldQueueAi =
        !sameAiInputHash ||
        fallback.normalization_status !== "completed" ||
        fallback.embedding_status !== "completed";
      return { id: fallback.id, isNew: false, shouldQueueAi };
    }
    throw insertError;
  }
  return { id: inserted.id, isNew: true, shouldQueueAi: true };
}

async function listSubscriberEmailsForCompany(db, companyId) {
  const { data: subscriptions, error: subscriptionError } = await db
    .from("user_companies")
    .select("user_id")
    .eq("company_id", companyId);
  if (subscriptionError) throw subscriptionError;
  const userIds = [...new Set((subscriptions ?? []).map((row) => row.user_id).filter(Boolean))];
  if (userIds.length === 0) return [];

  const { data: users, error: userError } = await db.from("users").select("id,email").in("id", userIds);
  if (userError) throw userError;

  return (users ?? [])
    .filter((row) => typeof row.email === "string" && row.email.trim().length > 0)
    .map((row) => ({ userId: row.id, email: row.email.trim() }));
}

async function createOrGetJobNotification(db, userId, jobId) {
  const dedupKey = `new-job:${userId}:${jobId}`;
  const { data: existing, error: existingError } = await db
    .from("notifications")
    .select("id,status")
    .eq("dedup_key", dedupKey)
    .maybeSingle();
  if (existingError) throw existingError;
  if (existing?.id) return { notificationId: existing.id, deduped: true };

  const { data: created, error: createError } = await db
    .from("notifications")
    .insert({
      user_id: userId,
      job_id: jobId,
      status: "pending",
      dedup_key: dedupKey,
    })
    .select("id")
    .single();
  if (createError) throw createError;
  return { notificationId: created.id, deduped: false };
}

async function sendNewJobEmails(input) {
  const {
    db,
    company,
    jobRecord,
    smtpConfig,
    stats,
    ingestionRunId,
  } = input;

  const subscribers = await listSubscriberEmailsForCompany(db, company.id);
  if (subscribers.length === 0) return;

  const transporter =
    smtpConfig.smtpHost && smtpConfig.smtpUser && smtpConfig.smtpPass && smtpConfig.smtpFrom
      ? nodemailer.createTransport({
          host: smtpConfig.smtpHost,
          port: smtpConfig.smtpPort,
          secure: smtpConfig.smtpPort === 465,
          auth: { user: smtpConfig.smtpUser, pass: smtpConfig.smtpPass },
        })
      : null;

  for (const subscriber of subscribers) {
    const { notificationId, deduped } = await createOrGetJobNotification(db, subscriber.userId, jobRecord.jobId);
    if (deduped) continue;

    try {
      if (!transporter) {
        await db
          .from("notifications")
          .update({
            status: "pending",
            error_message: "SMTP not configured in ingestion environment",
          })
          .eq("id", notificationId);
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

You are receiving this email because you subscribed to ${company.name}.`,
        });

        await db
          .from("notifications")
          .update({
            status: "sent",
            sent_at: new Date().toISOString(),
            provider_message_id: emailResult.messageId ?? null,
            error_message: null,
          })
          .eq("id", notificationId);
        stats.totalEmailsSent += 1;
      }

      await db.from("job_logs").insert({
        job_id: jobRecord.jobId,
        company_id: company.id,
        source_provider: getProviderType(company),
        external_job_id: jobRecord.externalJobId,
        ingestion_run_id: ingestionRunId,
        event_type: "subscriber_notified",
        payload: { user_id: subscriber.userId, email: subscriber.email },
      });
    } catch (notifyError) {
      await db
        .from("notifications")
        .update({
          status: "failed",
          error_message: stringifyError(notifyError),
        })
        .eq("id", notificationId);
      stats.totalEmailFailures += 1;
    }
  }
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
  const endpointWithContent = `https://boards-api.greenhouse.io/v1/boards/${token}/jobs?content=true`;
  const endpointBasic = `https://boards-api.greenhouse.io/v1/boards/${token}/jobs`;

  let response = await fetch(endpointWithContent, {
    headers: { "user-agent": SHARED_USER_AGENT, accept: "application/json" },
  });
  if (!response.ok) {
    response = await fetch(endpointBasic, {
      headers: { "user-agent": SHARED_USER_AGENT, accept: "application/json" },
    });
  }
  if (!response.ok) throw new Error(`Greenhouse request failed (${response.status})`);

  const payload = await response.json();
  const jobs = (payload.jobs ?? []).map((job) => ({
    externalJobId: String(job.id),
    title: safeText(job.title, "Untitled role"),
    location: safeText(job.location?.name, null),
    description: safeText(job.content, ""),
    applyUrl: safeText(job.absolute_url, company.career_url),
    postedAt: job.updated_at ?? null,
    rawJson: job,
  }));
  return Promise.all(
    jobs.map(async (job) => {
      if (job.description && job.description.trim().length > 120) return job;
      const detailHtml = await fetchDetailHtml(job.applyUrl);
      if (!detailHtml.trim()) return job;
      return {
        ...job,
        description: detailHtml,
        rawJson: { ...(job.rawJson ?? {}), detail_fetch: "success" },
      };
    }),
  );
}

async function fetchLeverJobs(company) {
  const token = getBoardTokenFromUrl(company.career_url);
  if (!token) return [];
  const endpoint = `https://api.lever.co/v0/postings/${token}?mode=json`;
  const response = await fetch(endpoint, {
    headers: { "user-agent": SHARED_USER_AGENT, accept: "application/json" },
  });
  if (!response.ok) {
    throw new Error(`Lever request failed (${response.status})`);
  }
  const payload = await response.json();
  const jobs = (payload ?? []).map((job) => ({
    externalJobId: String(job.id),
    title: safeText(job.text, "Untitled role"),
    location: safeText(job.categories?.location, null),
    description: safeText(job.descriptionPlain, ""),
    applyUrl: safeText(job.hostedUrl, company.career_url),
    postedAt: job.createdAt ? new Date(job.createdAt).toISOString() : null,
    rawJson: job,
  }));
  return Promise.all(
    jobs.map(async (job) => {
      const detailHtml = await fetchDetailHtml(job.applyUrl);
      if (!detailHtml.trim()) return job;
      return {
        ...job,
        description: detailHtml,
        rawJson: { ...(job.rawJson ?? {}), detail_fetch: "success" },
      };
    }),
  );
}

async function fetchAshbyJobs(company) {
  const careerUrl = safeText(company.career_url, "");
  const boardToken = getBoardTokenFromUrl(careerUrl);
  const response = await fetch(careerUrl, {
    headers: {
      "user-agent": SHARED_USER_AGENT,
      accept: "text/html,application/json",
    },
  });
  if (!response.ok) {
    throw new Error(`Ashby request failed (${response.status})`);
  }
  const html = await response.text();
  const jobsById = new Map();
  const locationByPostingId = new Map();
  for (const [, locationName, postingId] of html.matchAll(
    /"locationName":"([^"]+)"[\s\S]{0,240}?"jobPostingId":"([^"]+)"/g,
  )) {
    const id = safeText(postingId, "");
    if (!id || locationByPostingId.has(id)) continue;
    locationByPostingId.set(id, safeText(locationName, null));
  }

  const objectMatches = [...html.matchAll(/"id":"([^"]+)","title":"([^"]+)","updatedAt":"([^"]+)","suppressDescriptionOpening"/g)];
  for (const match of objectMatches) {
    const externalId = safeText(match[1], "");
    if (!externalId || jobsById.has(externalId)) continue;
    const title = safeText(match[2], "Untitled role");
    const postedAt = toIsoOrNull(match[3]);
    const applyUrl = boardToken
      ? `https://jobs.ashbyhq.com/${boardToken}/job/${encodeURIComponent(externalId)}`
      : careerUrl;
    jobsById.set(externalId, {
      externalJobId: externalId,
      title,
      location: locationByPostingId.get(externalId) ?? null,
      description: "",
      applyUrl,
      postedAt,
      rawJson: { externalId, title, parser: "ashby-object" },
    });
  }

  const jobs = [...jobsById.values()];
  if (jobs.length === 0) return [];

  // Enrich with per-role detail HTML so AI parsing gets full context.
  const enrichedJobs = await Promise.all(
    jobs.map(async (job) => {
      const detailHtml = await fetchDetailHtml(job.applyUrl);
      if (!detailHtml.trim()) return job;
      return {
        ...job,
        description: detailHtml,
        rawJson: {
          ...(job.rawJson ?? {}),
          detail_fetch: "success",
        },
      };
    }),
  );
  return enrichedJobs;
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

function parseJsonLdBlocks(html) {
  const blocks = [...html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
  return blocks
    .map((match) => match[1])
    .map((raw) => {
      try {
        return JSON.parse(raw);
      } catch {
        return null;
      }
    })
    .filter(Boolean);
}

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

function normalizeJobFromJsonLd(jobPosting, fallbackApplyUrl, fallbackExternalId) {
  const externalId = safeText(jobPosting.identifier?.value, "") || safeText(jobPosting.url, "") || fallbackExternalId;
  const postedAt = safeText(jobPosting.datePosted, "") || null;
  return {
    externalJobId: externalId,
    title: safeText(jobPosting.title, "Untitled role"),
    location:
      safeText(jobPosting.jobLocation?.address?.addressLocality, "") ||
      safeText(jobPosting.jobLocation?.address?.addressRegion, "") ||
      null,
    description: safeText(jobPosting.description, ""),
    applyUrl: safeText(jobPosting.url, fallbackApplyUrl),
    postedAt,
    rawJson: jobPosting,
  };
}

function absoluteUrlOrFallback(url, fallback) {
  const safeFallback = safeText(fallback, "");
  const safeUrl = safeText(url, "");
  if (!safeUrl) return safeFallback;
  try {
    return new URL(safeUrl, safeFallback).toString();
  } catch {
    return safeFallback;
  }
}

async function fetchDetailHtml(url) {
  const safeUrl = safeText(url, "");
  if (!safeUrl) return "";
  try {
    const response = await fetch(safeUrl, {
      headers: { "user-agent": SHARED_USER_AGENT, accept: "text/html,application/xhtml+xml" },
    });
    if (!response.ok) return "";
    return await response.text();
  } catch {
    return "";
  }
}

async function fetchNutanixJobDetailHtml(url) {
  const safeUrl = safeText(url, "");
  if (!safeUrl) return "";
  try {
    const response = await fetch(safeUrl, {
      headers: {
        "user-agent": SHARED_USER_AGENT,
        accept: "text/html,application/xhtml+xml,application/json",
        "accept-language": "en-US,en;q=0.9",
        referer: "https://careers.nutanix.com/en/jobs/",
        "upgrade-insecure-requests": "1",
      },
    });
    if (!response.ok) return "";
    return await response.text();
  } catch {
    return "";
  }
}

function extractJobsFromCareerDom(html, fallbackCareerUrl, idPrefix) {
  const anchorMatches = [...html.matchAll(/<a[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)];
  const jobs = [];
  for (const [rawAnchor, href, anchorBody] of anchorMatches) {
    const normalizedHref = absoluteUrlOrFallback(href, fallbackCareerUrl);
    const looksLikeJob =
      /\/jobs?\//i.test(normalizedHref) ||
      /\/careers?\//i.test(normalizedHref) ||
      /jobid=|job_id=|gh_jid=|lever\.co/i.test(normalizedHref);
    if (!looksLikeJob) continue;

    const titleFromAttr = /aria-label=["']([^"']+)["']/i.exec(rawAnchor)?.[1] ?? "";
    const titleFromBody = anchorBody.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    const title = safeText(titleFromAttr || titleFromBody, "");
    if (!title || title.length < 3) continue;

    const idMatch =
      /jobs?\/([^/?#]+)/i.exec(normalizedHref)?.[1] ||
      /jobid=([^&#]+)/i.exec(normalizedHref)?.[1] ||
      /job_id=([^&#]+)/i.exec(normalizedHref)?.[1] ||
      /gh_jid=([^&#]+)/i.exec(normalizedHref)?.[1] ||
      null;
    const externalId =
      idMatch ??
      `${idPrefix}-${crypto.createHash("sha1").update(`${title}|${normalizedHref}`).digest("hex").slice(0, 16)}`;

    jobs.push({
      externalJobId: externalId,
      title,
      location: null,
      description: "",
      applyUrl: normalizedHref,
      postedAt: null,
      rawJson: { href: normalizedHref, title, parser: "dom-anchor" },
    });
  }

  const dedup = new Map();
  for (const job of jobs) {
    if (!dedup.has(job.externalJobId)) dedup.set(job.externalJobId, job);
  }
  return [...dedup.values()];
}

async function fetchUberCustomJobs(company) {
  const providerConfig = getProviderConfig(company);
  const careerUrl = safeText(providerConfig.career_url, company.career_url);
  const response = await fetch(careerUrl, {
    headers: { "user-agent": SHARED_USER_AGENT, accept: "text/html,application/json" },
  });
  if (!response.ok) {
    throw new Error(`Uber custom request failed (${response.status})`);
  }
  const html = await response.text();
  const jsonLdEntries = parseJsonLdBlocks(html);
  const jobPostings = jsonLdEntries.flatMap((entry) => flattenJsonLdJobs(entry));

  if (jobPostings.length > 0) {
    return jobPostings.map((posting, index) =>
      normalizeJobFromJsonLd(posting, careerUrl, `uber-${crypto.createHash("sha1").update(String(index)).digest("hex")}`),
    );
  }

  // Fallback heuristic parser for JSON snippets.
  const heuristicMatches = [...html.matchAll(/"title":"([^"]+)".*?"url":"([^"]+)".*?"datePosted":"([^"]+)"/g)];
  const heuristicJobs = heuristicMatches.map(([, title, url, datePosted]) => ({
    externalJobId: `uber-${crypto.createHash("sha1").update(`${title}|${url}`).digest("hex").slice(0, 16)}`,
    title: safeText(title, "Untitled role"),
    location: null,
    description: "",
    applyUrl: safeText(url, careerUrl),
    postedAt: safeText(datePosted, null),
    rawJson: { title, url, datePosted, parser: "heuristic" },
  }));
  if (heuristicJobs.length > 0) return heuristicJobs;
  return extractJobsFromCareerDom(html, careerUrl, "uber-dom");
}

function extractGoldmanRoleId(value) {
  const safeValue = safeText(value, "");
  if (!safeValue) return null;
  const match = /\/roles\/(\d+)/i.exec(safeValue);
  return match?.[1] ?? null;
}

async function fetchGoldmanSachsCustomJobs(company) {
  const providerConfig = getProviderConfig(company);
  const careerUrl = safeText(providerConfig.career_url, company.career_url);
  const divisionFilter = safeText(providerConfig.division_filter, "Engineering Division");
  const apiQuery = `
    query GetRoles($searchQueryInput: RoleSearchQueryInput!) {
      roleSearch(searchQueryInput: $searchQueryInput) {
        totalCount
        items {
          roleId
          jobTitle
          jobFunction
          division
          lastPostedDate
          descriptionHtml
          locations {
            city
            country
            state
          }
          externalSource {
            sourceId
          }
        }
      }
    }
  `;

  const pageSize = 20;
  const maxPages = 1;
  const jobs = [];

  for (let pageOffset = 0; pageOffset < maxPages; pageOffset += 1) {
    const response = await fetch("https://api-higher.gs.com/gateway/api/v1/graphql", {
      method: "POST",
      headers: {
        "user-agent": SHARED_USER_AGENT,
        accept: "application/json",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        operationName: "GetRoles",
        query: apiQuery,
        variables: {
          searchQueryInput: {
            page: {
              pageSize,
              pageNumber: pageOffset,
            },
            sort: {
              sortStrategy: "POSTED_DATE",
              sortOrder: "DESC",
            },
            experiences: ["PROFESSIONAL", "EARLY_CAREER"],
            filters: [
              {
                filterCategoryType: "DIVISION",
                filters: [
                  {
                    filter: divisionFilter,
                    subFilters: [],
                  },
                ],
              },
            ],
            searchTerm: "",
          },
        },
      }),
    });
    if (!response.ok) {
      throw new Error(`Goldman Sachs API request failed (${response.status})`);
    }

    const payload = await response.json();
    const gqlErrors = payload?.errors;
    if (Array.isArray(gqlErrors) && gqlErrors.length > 0) {
      const message = safeText(gqlErrors[0]?.message, "Unknown Goldman API error");
      throw new Error(`Goldman Sachs API error: ${message}`);
    }

    const pageItems = payload?.data?.roleSearch?.items ?? [];
    if (!Array.isArray(pageItems) || pageItems.length === 0) break;

    for (const role of pageItems) {
      const sourceId = safeText(role?.externalSource?.sourceId, "") || extractGoldmanRoleId(role?.roleId);
      if (!sourceId) continue;
      const applyUrl = absoluteUrlOrFallback(`/roles/${sourceId}`, careerUrl);
      const primaryLocation = Array.isArray(role?.locations) ? role.locations.find((loc) => Boolean(loc?.city || loc?.country)) : null;
      const location = [safeText(primaryLocation?.city, ""), safeText(primaryLocation?.state, ""), safeText(primaryLocation?.country, "")]
        .filter(Boolean)
        .join(", ");
      jobs.push({
        externalJobId: sourceId,
        title: safeText(role?.jobTitle, "Untitled role"),
        location: location || null,
        description: safeText(role?.descriptionHtml, ""),
        applyUrl,
        postedAt: safeText(role?.lastPostedDate, null),
        rawJson: {
          roleId: role?.roleId ?? null,
          sourceId,
          jobFunction: role?.jobFunction ?? null,
          division: role?.division ?? null,
          parser: "goldman-graphql",
        },
      });
    }

    if (pageItems.length < pageSize) break;
  }

  if (jobs.length > 0) return jobs;

  // Last-resort fallback: page HTML parsing.
  const fallbackResponse = await fetch(careerUrl, {
    headers: { "user-agent": SHARED_USER_AGENT, accept: "text/html,application/json" },
  });
  if (!fallbackResponse.ok) {
    throw new Error(`Goldman Sachs custom request failed (${fallbackResponse.status})`);
  }
  const html = await fallbackResponse.text();
  const domJobs = extractJobsFromCareerDom(html, careerUrl, "goldmansachs-dom");
  return domJobs.map((job) => {
    const roleId = extractGoldmanRoleId(job.applyUrl) ?? extractGoldmanRoleId(job.externalJobId);
    return {
      ...job,
      externalJobId:
        roleId ?? `goldmansachs-${crypto.createHash("sha1").update(job.applyUrl).digest("hex").slice(0, 16)}`,
      rawJson: {
        ...(job.rawJson ?? {}),
        roleId,
      },
    };
  });
}

function isSliceRoleUrl(url, listingUrl) {
  const safeUrl = safeText(url, "");
  if (!safeUrl) return false;
  const normalizedListing = safeText(listingUrl, "").replace(/\/+$/, "");
  if (safeUrl.replace(/\/+$/, "") === normalizedListing) return false;
  return /slice\.bank\.in/i.test(safeUrl) && /\/careers\/open-positions/i.test(safeUrl);
}

async function fetchSliceCustomJobs(company) {
  const providerConfig = getProviderConfig(company);
  const careerUrl = safeText(providerConfig.career_url, company.career_url);
  const response = await fetch(careerUrl, {
    headers: { "user-agent": SHARED_USER_AGENT, accept: "text/html,application/json" },
  });
  if (!response.ok) {
    throw new Error(`Slice custom request failed (${response.status})`);
  }
  const html = await response.text();

  const jobs = [];
  const anchorMatches = [...html.matchAll(/<a[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)];
  for (const [, href, anchorBody] of anchorMatches) {
    const applyUrl = absoluteUrlOrFallback(href, careerUrl);
    if (!isSliceRoleUrl(applyUrl, careerUrl)) continue;
    const rawTitle = anchorBody.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    const titleCandidate = rawTitle.replace(/click to view.*/i, "").trim();
    const title =
      safeText(titleCandidate, "") ||
      safeText(/title=["']([^"']+)["']/i.exec(anchorBody)?.[1], "") ||
      "Untitled role";
    const pathPart = /\/careers\/open-positions\/([^/?#]+)/i.exec(applyUrl)?.[1];
    const externalJobId =
      pathPart ||
      `slice-${crypto.createHash("sha1").update(`${title}|${applyUrl}`).digest("hex").slice(0, 16)}`;
    jobs.push({
      externalJobId,
      title,
      location: null,
      description: "",
      applyUrl,
      postedAt: null,
      rawJson: { href: applyUrl, title, parser: "slice-anchor" },
    });
  }

  if (jobs.length > 0) {
    const dedup = new Map();
    for (const job of jobs) {
      if (!dedup.has(job.externalJobId)) dedup.set(job.externalJobId, job);
    }
    return [...dedup.values()];
  }

  return extractJobsFromCareerDom(html, careerUrl, "slice-dom");
}

async function fetchSwiggyCustomJobs(company) {
  const providerConfig = getProviderConfig(company);
  const careerUrl = safeText(providerConfig.career_url, company.career_url);
  const response = await fetch("https://swiggy.mynexthire.com/employer/careers/reqlist/get", {
    method: "POST",
    headers: {
      accept: "application/json, text/plain, */*",
      "content-type": "application/json",
      origin: "https://swiggy.mynexthire.com",
      "user-agent": SHARED_USER_AGENT,
    },
    body: JSON.stringify({
      source: "careers",
      code: "",
      filterByBuId: -1,
    }),
  });
  if (!response.ok) {
    throw new Error(`Swiggy custom request failed (${response.status})`);
  }
  const payload = await response.json();
  const list = Array.isArray(payload?.reqDetailsBOList) ? payload.reqDetailsBOList : [];
  return list
    .map((item) => {
      const reqId = item?.reqId != null ? String(item.reqId).trim() : "";
      if (!reqId) return null;
      const title = safeText(item?.reqTitle, "Untitled role");
      const location = safeText(item?.location || item?.locationAddress, null);
      const description = safeText(item?.jdDisplay, "");
      const applyUrl = `${careerUrl.replace(/\/+$/, "")}?jobId=${encodeURIComponent(reqId)}`;
      const postedAt = toIsoOrNull(item?.approvedOn);
      return {
        externalJobId: reqId,
        title,
        location,
        description,
        applyUrl,
        postedAt,
        rawJson: {
          reqId,
          buName: item?.buName ?? null,
          roleName: item?.roleName ?? null,
          employmentType: item?.employmentType ?? null,
          location: item?.location ?? null,
          parser: "swiggy-api",
        },
      };
    })
    .filter(Boolean);
}

async function fetchSwiggyJobDetail(reqId) {
  const safeReqId = Number(reqId);
  if (!Number.isFinite(safeReqId) || safeReqId <= 0) return null;
  const response = await fetch("https://swiggy.prod.us1.mynexthire.io/d17/careers/requisition/object", {
    method: "POST",
    headers: {
      accept: "application/json, text/plain, */*",
      "content-type": "application/json;charset=UTF-8",
      origin: "https://swiggy.mynexthire.com",
      referer: "https://swiggy.mynexthire.com/",
      "user-agent": SHARED_USER_AGENT,
    },
    body: JSON.stringify({
      source: "careers",
      id: "",
      code: "",
      reqId: safeReqId,
    }),
  });
  if (!response.ok) return null;
  const payload = await response.json();
  return payload?.data?.reqDetailsBO ?? null;
}

function normalizeNutanixApplyUrl(url, fallbackCareerUrl) {
  const absolute = absoluteUrlOrFallback(url, fallbackCareerUrl);
  return absolute.replace(/#.*$/, "");
}

function parseNutanixJobsFromHtml(html, careerUrl) {
  const jobs = [];

  // Anchor-based extraction for pages that render job cards directly in HTML.
  const roleAnchors = [...html.matchAll(/<a[^>]*href=["']([^"']*\/en\/jobs\/\d+\/[^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi)];
  for (const [, href, body] of roleAnchors) {
    const applyUrl = normalizeNutanixApplyUrl(href, careerUrl);
    const roleId = /\/en\/jobs\/(\d+)\//i.exec(applyUrl)?.[1] ?? null;
    const title = body.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    if (!roleId) continue;
    jobs.push({
      externalJobId: roleId,
      title: safeText(title, `Nutanix Role ${roleId}`),
      location: null,
      description: "",
      applyUrl,
      postedAt: null,
      rawJson: { roleId, parser: "nutanix-anchor" },
    });
  }

  // Embedded JSON fallback where links/titles are serialized in scripts.
  const scriptMatches = [...html.matchAll(/\/en\/jobs\/(\d+)\/([a-z0-9-]+)\//gi)];
  for (const [, roleId, slug] of scriptMatches) {
    const applyUrl = normalizeNutanixApplyUrl(`/en/jobs/${roleId}/${slug}/`, careerUrl);
    jobs.push({
      externalJobId: roleId,
      title: slug.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
      location: null,
      description: "",
      applyUrl,
      postedAt: null,
      rawJson: { roleId, slug, parser: "nutanix-script" },
    });
  }

  const dedup = new Map();
  for (const job of jobs) {
    if (!dedup.has(job.externalJobId)) dedup.set(job.externalJobId, job);
  }
  return [...dedup.values()];
}

function parseXmlLocEntries(xml) {
  if (!xml || typeof xml !== "string") return [];
  return [...xml.matchAll(/<loc>([^<]+)<\/loc>/gi)].map((match) => safeText(match[1], "")).filter(Boolean);
}

function parseNutanixJobsFromUrls(urls, careerUrl) {
  const jobs = [];
  for (const rawUrl of urls) {
    const applyUrl = normalizeNutanixApplyUrl(rawUrl, careerUrl);
    const roleId = /\/en\/jobs\/(\d+)\//i.exec(applyUrl)?.[1] ?? null;
    const slug = /\/en\/jobs\/\d+\/([^/?#]+)/i.exec(applyUrl)?.[1] ?? "";
    if (!roleId) continue;
    jobs.push({
      externalJobId: roleId,
      title: slug ? slug.replace(/-/g, " ").replace(/\b\w/g, (char) => char.toUpperCase()) : `Nutanix Role ${roleId}`,
      location: null,
      description: "",
      applyUrl,
      postedAt: null,
      rawJson: { roleId, slug, parser: "nutanix-sitemap" },
    });
  }

  const dedup = new Map();
  for (const job of jobs) {
    if (!dedup.has(job.externalJobId)) dedup.set(job.externalJobId, job);
  }
  return [...dedup.values()];
}

async function fetchNutanixJobsFromSitemap(careerUrl) {
  const baseUrl = new URL(careerUrl);
  const sitemapUrl = `${baseUrl.origin.replace(/\/+$/, "")}/sitemap.xml`;
  const rootResponse = await fetch(sitemapUrl, {
    headers: {
      "user-agent": SHARED_USER_AGENT,
      accept: "application/xml,text/xml;q=0.9,*/*;q=0.8",
      "accept-language": "en-US,en;q=0.9",
    },
  });
  if (!rootResponse.ok) return [];

  const rootXml = await rootResponse.text();
  const sitemapEntries = parseXmlLocEntries(rootXml);
  const nestedSitemapUrls = sitemapEntries.filter((entry) => /sitemap/i.test(entry));
  const directJobUrls = sitemapEntries.filter((entry) => /\/en\/jobs\/\d+\//i.test(entry));
  if (directJobUrls.length > 0) {
    return parseNutanixJobsFromUrls(directJobUrls, careerUrl);
  }

  const collectedJobUrls = [];
  for (const nestedUrl of nestedSitemapUrls.slice(0, 8)) {
    try {
      const nestedResponse = await fetch(nestedUrl, {
        headers: {
          "user-agent": SHARED_USER_AGENT,
          accept: "application/xml,text/xml;q=0.9,*/*;q=0.8",
          "accept-language": "en-US,en;q=0.9",
        },
      });
      if (!nestedResponse.ok) continue;
      const nestedXml = await nestedResponse.text();
      const nestedEntries = parseXmlLocEntries(nestedXml);
      for (const entry of nestedEntries) {
        if (/\/en\/jobs\/\d+\//i.test(entry)) {
          collectedJobUrls.push(entry);
        }
      }
    } catch {
      // Ignore nested sitemap fetch errors and continue.
    }
  }
  return parseNutanixJobsFromUrls(collectedJobUrls, careerUrl);
}

async function fetchNutanixCustomJobs(company) {
  const providerConfig = getProviderConfig(company);
  const careerUrl = safeText(providerConfig.career_url, company.career_url);
  const response = await fetch(careerUrl, {
    headers: {
      "user-agent": SHARED_USER_AGENT,
      accept: "text/html,application/xhtml+xml,application/json",
      "accept-language": "en-US,en;q=0.9",
      "cache-control": "max-age=0",
      "upgrade-insecure-requests": "1",
    },
  });
  if (!response.ok) {
    const sitemapJobs = await fetchNutanixJobsFromSitemap(careerUrl);
    if (sitemapJobs.length > 0) {
      return sitemapJobs;
    }
    throw new Error(`Nutanix custom request failed (${response.status})`);
  }
  const html = await response.text();
  const htmlJobs = parseNutanixJobsFromHtml(html, careerUrl);
  if (htmlJobs.length > 0) return htmlJobs;

  const sitemapJobs = await fetchNutanixJobsFromSitemap(careerUrl);
  if (sitemapJobs.length > 0) return sitemapJobs;
  return [];
}

async function fetchAmazonCustomJobs(company) {
  const providerConfig = getProviderConfig(company);
  const careerUrl = safeText(providerConfig.career_url, company.career_url);
  const parsedUrl = new URL(careerUrl);
  const origin = `${parsedUrl.protocol}//${parsedUrl.host}`;
  const searchParams = parsedUrl.searchParams;

  const resultLimit = Math.max(1, Number(searchParams.get("result_limit") ?? "50"));
  const offset = Math.max(0, Number(searchParams.get("offset") ?? "0"));
  const sort = safeText(searchParams.get("sort"), "recent");
  const endpoint = `${origin}/en/search.json?offset=${offset}&result_limit=${resultLimit}&sort=${encodeURIComponent(sort)}`;

  const response = await fetch(endpoint, {
    headers: {
      "user-agent": SHARED_USER_AGENT,
      accept: "application/json",
      "accept-language": "en-US,en;q=0.9",
      referer: `${origin}/en/`,
    },
  });
  if (!response.ok) {
    throw new Error(`Amazon custom request failed (${response.status})`);
  }
  const payload = await response.json();
  const jobs = Array.isArray(payload?.jobs) ? payload.jobs : [];
  return jobs
    .map((job) => {
      const externalId = safeText(job?.id, "") || safeText(job?.id_icims, "") || safeText(job?.job_path, "");
      if (!externalId) return null;
      const applyPath = safeText(job?.job_path, "");
      const applyUrl = applyPath ? absoluteUrlOrFallback(applyPath, origin) : careerUrl;
      const location =
        safeText(job?.location, "") ||
        [safeText(job?.city, ""), safeText(job?.state, ""), safeText(job?.country_code, "")]
          .filter(Boolean)
          .join(", ") ||
        null;
      return {
        externalJobId: externalId,
        title: safeText(job?.title, "Untitled role"),
        location,
        description: safeText(job?.description, "") || safeText(job?.description_short, ""),
        applyUrl,
        // Prefer precise timestamp for recency filtering; posted_date is often date-only.
        postedAt: toIsoOrNull(job?.updated_time) ?? toIsoOrNull(job?.posted_date),
        rawJson: {
          id: job?.id ?? null,
          id_icims: job?.id_icims ?? null,
          source_system: job?.source_system ?? null,
          parser: "amazon-search-json",
        },
      };
    })
    .filter(Boolean);
}

async function fetchIBMCustomJobs(company) {
  const providerConfig = getProviderConfig(company);
  const careerUrl = safeText(providerConfig.career_url, company.career_url);
  const pageSize = Math.max(1, Number(providerConfig.page_size ?? 30));
  const endpoints = dedupeNonEmpty([
    safeText(providerConfig.search_endpoint, ""),
    "https://www.ibm.com/search/api/v2",
    "https://www-api.ibm.com/search/api/v2",
  ]);
  const payloadVariants = [
    {
      appId: "careers",
      scopes: ["careers2"],
      query: { bool: { must: [] } },
      aggs: {
        field_keyword_172: {
          filter: { match_all: {} },
          aggs: {
            field_keyword_17: { terms: { field: "field_keyword_17", size: 6 } },
            field_keyword_17_count: { cardinality: { field: "field_keyword_17" } },
          },
        },
        field_keyword_083: {
          filter: { match_all: {} },
          aggs: {
            field_keyword_08: { terms: { field: "field_keyword_08", size: 6 } },
            field_keyword_08_count: { cardinality: { field: "field_keyword_08" } },
          },
        },
        field_keyword_184: {
          filter: { match_all: {} },
          aggs: {
            field_keyword_18: { terms: { field: "field_keyword_18", size: 6 } },
            field_keyword_18_count: { cardinality: { field: "field_keyword_18" } },
          },
        },
        field_keyword_055: {
          filter: { match_all: {} },
          aggs: {
            field_keyword_05: { terms: { field: "field_keyword_05", size: 1000 } },
            field_keyword_05_count: { cardinality: { field: "field_keyword_05" } },
          },
        },
      },
      size: pageSize,
      sort: [{ dcdate: "desc" }, { _score: "desc" }],
      lang: "zz",
      localeSelector: {},
      sm: { query: "", lang: "zz" },
      _source: [
        "_id",
        "title",
        "url",
        "description",
        "language",
        "entitled",
        "field_keyword_17",
        "field_keyword_08",
        "field_keyword_18",
        "field_keyword_19",
      ],
    },
    {
      appId: "careers2",
      scopes: ["careers", "careers2"],
      query: { bool: { must: [] } },
      size: pageSize,
      sort: [{ dcdate: "desc" }, { _score: "desc" }],
      lang: "en",
      localeSelector: {},
      sm: { query: "", lang: "en" },
      _source: [
        "_id",
        "title",
        "url",
        "description",
        "field_keyword_17",
        "field_keyword_08",
        "field_keyword_18",
        "field_keyword_19",
        "dcdate",
      ],
    },
  ];

  let records = [];
  let lastStatus = 0;

  for (const endpoint of endpoints) {
    for (const payload of payloadVariants) {
      try {
        const response = await fetch(endpoint, {
          method: "POST",
          headers: {
            "user-agent": SHARED_USER_AGENT,
            accept: "application/json, text/plain, */*",
            "content-type": "application/json",
            origin: "https://www.ibm.com",
            referer: "https://www.ibm.com/",
          },
          body: JSON.stringify(payload),
        });
        lastStatus = response.status;
        if (!response.ok) continue;
        const data = await response.json();
        const candidate = Array.isArray(data?.results)
          ? data.results
          : Array.isArray(data?.data?.results)
            ? data.data.results
            : Array.isArray(data?.hits?.hits)
              ? data.hits.hits.map((item) => (item?._source && typeof item._source === "object" ? { ...item._source, _id: item._id } : item))
              : [];
        if (candidate.length > 0) {
          records = candidate;
          break;
        }
      } catch {
        // try next endpoint/payload variant
      }
    }
    if (records.length > 0) break;
  }

  const mappedJobs = records
    .map((record) => {
      const rawUrl = safeText(record?.url, "");
      const jobIdFromUrl = rawUrl.match(/[?&]jobId=([^&]+)/i)?.[1] ?? "";
      const externalJobId = jobIdFromUrl || safeText(record?._id, "") || rawUrl;
      if (!externalJobId) return null;
      const applyUrl = absoluteUrlOrFallback(rawUrl, "https://careers.ibm.com");
      const detailUrl = jobIdFromUrl
        ? `https://careers.ibm.com/en_US/careers/JobDetail?jobId=${encodeURIComponent(jobIdFromUrl)}`
        : applyUrl;
      return {
        externalJobId,
        title: safeText(record?.title, "Untitled role"),
        location: safeText(record?.field_keyword_19, null),
        description: safeText(record?.description, ""),
        applyUrl: detailUrl || applyUrl || careerUrl,
        postedAt: toIsoOrNull(record?.dcdate),
        rawJson: {
          parser: "ibm-search-api",
          _id: record?._id ?? null,
          field_keyword_08: record?.field_keyword_08 ?? null,
          field_keyword_18: record?.field_keyword_18 ?? null,
          field_keyword_17: record?.field_keyword_17 ?? null,
          field_keyword_19: record?.field_keyword_19 ?? null,
        },
      };
    })
    .filter(Boolean);

  if (mappedJobs.length > 0) {
    const enriched = await Promise.all(
      mappedJobs.map(async (job) => {
        try {
          const response = await fetch(job.applyUrl, {
            headers: {
              "user-agent": SHARED_USER_AGENT,
              accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
              "accept-language": "en-US,en;q=0.9",
              referer: "https://careers.ibm.com/en_US/careers/OpenJobs",
            },
          });
          if (!response.ok) return job;
          const detailHtml = await response.text();
          const parsed = parseHtmlJobDescription(detailHtml);
          if (!parsed || !parsed.trim()) return job;
          return {
            ...job,
            description: parsed,
            rawJson: {
              ...(job.rawJson ?? {}),
              detail_fetch: "ibm-job-detail-html",
            },
          };
        } catch {
          return job;
        }
      }),
    );
    return enriched;
  }

  const htmlFallbackCandidates = dedupeNonEmpty([careerUrl, "https://www.ibm.com/careers/search"]);

  // IBM also serves jobs via a form-post HTML endpoint.
  const openJobsUrl = safeText(providerConfig.open_jobs_url, "https://careers.ibm.com/en_US/careers/OpenJobs");
  const openJobsBody = new URLSearchParams({
    jobSort: safeText(providerConfig.job_sort, "postedDate"),
    jobSortDirection: safeText(providerConfig.job_sort_direction, "DESC"),
    listFilterMode: safeText(providerConfig.list_filter_mode, "true"),
    search: safeText(providerConfig.search, ""),
    timeZone: safeText(providerConfig.time_zone, "Asia/Kolkata"),
  });
  try {
    const response = await fetch(openJobsUrl, {
      method: "POST",
      headers: {
        "user-agent": SHARED_USER_AGENT,
        accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "content-type": "application/x-www-form-urlencoded",
        origin: "https://careers.ibm.com",
        referer: "https://careers.ibm.com/en_US/careers/OpenJobs",
      },
      body: openJobsBody.toString(),
    });
    if (response.ok) {
      const html = await response.text();
      const openJobsDom = extractJobsFromCareerDom(html, "https://careers.ibm.com", "ibm-openjobs-dom");
      if (openJobsDom.length > 0) return openJobsDom;
    } else {
      lastStatus = response.status;
    }
  } catch {
    // continue to next fallback strategy
  }

  for (const fallbackUrl of htmlFallbackCandidates) {
    try {
      const response = await fetch(fallbackUrl, {
        headers: {
          "user-agent": SHARED_USER_AGENT,
          accept: "text/html,application/xhtml+xml,application/json",
          "accept-language": "en-US,en;q=0.9",
        },
      });
      if (!response.ok) {
        lastStatus = response.status;
        continue;
      }
      const html = await response.text();
      const domJobs = extractJobsFromCareerDom(html, fallbackUrl, "ibm-dom-fallback");
      if (domJobs.length > 0) return domJobs;
    } catch {
      // continue to next fallback url
    }
  }

  if (lastStatus > 0) {
    throw new Error(`IBM custom request failed (${lastStatus})`);
  }
  return [];
}

async function fetchMicrosoftCustomJobs(company) {
  const providerConfig = getProviderConfig(company);
  const careerUrl = safeText(providerConfig.career_url, company.career_url);
  const parsedCareerUrl = new URL(careerUrl);
  const domain = safeText(parsedCareerUrl.searchParams.get("domain"), "microsoft.com");
  const hl = safeText(parsedCareerUrl.searchParams.get("hl"), "en");
  const pageStarts = [0, 10];
  const mergedJobs = [];

  for (const start of pageStarts) {
    const pageUrl = new URL(parsedCareerUrl.toString());
    pageUrl.searchParams.set("start", String(start));
    const response = await fetch(pageUrl.toString(), {
      headers: {
        "user-agent": SHARED_USER_AGENT,
        accept: "application/json",
        "accept-language": "en-US,en;q=0.9",
        referer: "https://jobs.careers.microsoft.com/",
      },
    });
    if (!response.ok) {
      throw new Error(`Microsoft custom request failed (${response.status})`);
    }
    const payload = await response.json();
    const positions = Array.isArray(payload?.data?.positions) ? payload.data.positions : [];
    for (const job of positions) {
      const externalJobId = toJpmcText(job?.id) || safeText(job?.displayJobId, "") || safeText(job?.atsJobId, "");
      if (!externalJobId) continue;
      const locationList = Array.isArray(job?.locations) ? job.locations : [];
      const location = locationList.length > 0 ? safeText(locationList[0], null) : null;
      const applyUrl = absoluteUrlOrFallback(safeText(job?.positionUrl, ""), "https://jobs.careers.microsoft.com/");
      mergedJobs.push({
        externalJobId,
        title: safeText(job?.name, "Untitled role"),
        location,
        description: "",
        applyUrl,
        postedAt: toIsoOrNull(job?.postedTs) ?? toIsoOrNull(job?.creationTs),
        rawJson: {
          id: job?.id ?? null,
          displayJobId: job?.displayJobId ?? null,
          atsJobId: job?.atsJobId ?? null,
          parser: "microsoft-pcsx-search",
          start,
        },
      });
    }
  }

  const dedup = new Map();
  for (const job of mergedJobs) {
    if (!dedup.has(job.externalJobId)) dedup.set(job.externalJobId, job);
  }
  const listJobs = [...dedup.values()];

  const detailEnriched = await Promise.all(
    listJobs.map(async (job) => {
      const positionId = safeText(job.externalJobId, "");
      if (!positionId) return job;

      const detailUrl = `https://apply.careers.microsoft.com/api/pcsx/position_details?position_id=${encodeURIComponent(positionId)}&domain=${encodeURIComponent(domain)}&hl=${encodeURIComponent(hl)}`;
      try {
        const response = await fetch(detailUrl, {
          headers: {
            "user-agent": SHARED_USER_AGENT,
            accept: "application/json",
            "accept-language": "en-US,en;q=0.9",
            referer: "https://jobs.careers.microsoft.com/",
          },
        });
        if (!response.ok) return job;
        const payload = await response.json();
        const detail = payload?.data ?? null;
        if (!detail || typeof detail !== "object") return job;

        const detailedLocation =
          safeText(detail.location, "") ||
          (Array.isArray(detail.locations) && detail.locations.length > 0 ? safeText(detail.locations[0], "") : "") ||
          null;
        const description = safeText(detail.jobDescription, "") || job.description;

        return {
          ...job,
          title: safeText(detail.name, "") || job.title,
          location: detailedLocation || job.location,
          description,
          applyUrl:
            absoluteUrlOrFallback(safeText(detail.publicUrl, ""), "https://apply.careers.microsoft.com/") ||
            absoluteUrlOrFallback(safeText(detail.positionUrl, ""), "https://apply.careers.microsoft.com/") ||
            job.applyUrl,
          postedAt: toIsoOrNull(detail.postedTs) ?? job.postedAt,
          rawJson: {
            ...(job.rawJson ?? {}),
            detail_fetch: "microsoft-position-details",
            work_location_option: detail.workLocationOption ?? null,
            employment_type:
              Array.isArray(detail.efcustomTextEmploymentType) && detail.efcustomTextEmploymentType.length > 0
                ? safeText(detail.efcustomTextEmploymentType[0], "")
                : null,
          },
        };
      } catch {
        return job;
      }
    }),
  );

  return detailEnriched;
}

async function fetchMorganStanleyCustomJobs(company) {
  const providerConfig = getProviderConfig(company);
  const baseSearchUrl = safeText(
    providerConfig.search_url,
    "https://morganstanley.eightfold.ai/api/pcsx/search?domain=morganstanley.com&query=&location=&start=0&sort_by=timestamp&",
  );
  const parsedSearchUrl = new URL(baseSearchUrl);
  const domain = safeText(parsedSearchUrl.searchParams.get("domain"), "morganstanley.com");
  const hl = safeText(parsedSearchUrl.searchParams.get("hl"), "en");
  const businessAreaFilter =
    safeText(providerConfig.filter_businessarea, "")
    || safeText(parsedSearchUrl.searchParams.get("filter_businessarea"), "")
    || "technology";
  const pageStarts = [0, 10];
  const mergedJobs = [];

  for (const start of pageStarts) {
    const pageUrl = new URL(parsedSearchUrl.toString());
    pageUrl.searchParams.set("start", String(start));
    if (businessAreaFilter) {
      pageUrl.searchParams.set("filter_businessarea", businessAreaFilter);
    }
    const response = await fetch(pageUrl.toString(), {
      headers: {
        "user-agent": SHARED_USER_AGENT,
        accept: "application/json",
        "accept-language": "en-US,en;q=0.9",
        referer: "https://morganstanley.eightfold.ai/careers",
      },
    });
    if (!response.ok) {
      throw new Error(`MorganStanley custom request failed (${response.status})`);
    }
    const payload = await response.json();
    const positions = Array.isArray(payload?.data?.positions) ? payload.data.positions : [];
    for (const job of positions) {
      const externalJobId = toJpmcText(job?.id) || safeText(job?.displayJobId, "") || safeText(job?.atsJobId, "");
      if (!externalJobId) continue;
      const locationList = Array.isArray(job?.locations) ? job.locations : [];
      const location = locationList.length > 0 ? safeText(locationList[0], null) : null;
      mergedJobs.push({
        externalJobId,
        title: safeText(job?.name, "Untitled role"),
        location,
        description: "",
        applyUrl:
          absoluteUrlOrFallback(safeText(job?.publicUrl, ""), "https://morganstanley.eightfold.ai/") ||
          absoluteUrlOrFallback(safeText(job?.positionUrl, ""), "https://morganstanley.eightfold.ai/") ||
          "https://morganstanley.eightfold.ai/careers",
        postedAt: toIsoOrNull(job?.postedTs) ?? toIsoOrNull(job?.creationTs),
        rawJson: {
          id: job?.id ?? null,
          displayJobId: job?.displayJobId ?? null,
          atsJobId: job?.atsJobId ?? null,
          parser: "morganstanley-pcsx-search",
          start,
        },
      });
    }
  }

  const dedup = new Map();
  for (const job of mergedJobs) {
    if (!dedup.has(job.externalJobId)) dedup.set(job.externalJobId, job);
  }
  const listJobs = [...dedup.values()];

  const detailEnriched = await Promise.all(
    listJobs.map(async (job) => {
      const detailUrl = `https://morganstanley.eightfold.ai/api/pcsx/position_details?position_id=${encodeURIComponent(job.externalJobId)}&domain=${encodeURIComponent(domain)}&hl=${encodeURIComponent(hl)}`;
      try {
        const response = await fetch(detailUrl, {
          headers: {
            "user-agent": SHARED_USER_AGENT,
            accept: "application/json",
            "accept-language": "en-US,en;q=0.9",
            referer: "https://morganstanley.eightfold.ai/careers",
          },
        });
        if (!response.ok) return job;
        const payload = await response.json();
        const detail = payload?.data ?? null;
        if (!detail || typeof detail !== "object") return job;

        const detailedLocation =
          safeText(detail.location, "") ||
          (Array.isArray(detail.locations) && detail.locations.length > 0 ? safeText(detail.locations[0], "") : "") ||
          null;
        const description = safeText(detail.jobDescription, "") || job.description;

        return {
          ...job,
          title: safeText(detail.name, "") || job.title,
          location: detailedLocation || job.location,
          description,
          applyUrl:
            absoluteUrlOrFallback(safeText(detail?.positionUserActions?.applyAction?.applyUrl, ""), "https://morganstanley.eightfold.ai/") ||
            absoluteUrlOrFallback(safeText(detail.publicUrl, ""), "https://morganstanley.eightfold.ai/") ||
            absoluteUrlOrFallback(safeText(detail.positionUrl, ""), "https://morganstanley.eightfold.ai/") ||
            job.applyUrl,
          postedAt: toIsoOrNull(detail.postedTs) ?? job.postedAt,
          rawJson: {
            ...(job.rawJson ?? {}),
            detail_fetch: "morganstanley-position-details",
            work_location_option: detail.workLocationOption ?? null,
          },
        };
      } catch {
        return job;
      }
    }),
  );

  return detailEnriched;
}

async function fetchGoogleCustomJobs(company) {
  const providerConfig = getProviderConfig(company);
  const careerUrl = safeText(providerConfig.career_url, company.career_url);
  const googleCareersBase = "https://www.google.com/about/careers/applications/";
  const response = await fetch(careerUrl, {
    headers: {
      "user-agent": SHARED_USER_AGENT,
      accept: "text/html,application/xhtml+xml",
      "accept-language": "en-US,en;q=0.9",
    },
  });
  if (!response.ok) {
    throw new Error(`Google custom request failed (${response.status})`);
  }

  const html = await response.text();
  const jobs = [];
  const matches = [
    ...html.matchAll(/href="(jobs\/results\/(\d+)[^"]*)"[^>]*aria-label="Learn more about ([^"]+)"/gi),
  ];

  for (const [, href, externalId, ariaTitle] of matches) {
    const normalizedHref = safeText(href, "").replace(/^\/+/, "");
    const applyUrl = absoluteUrlOrFallback(normalizedHref, googleCareersBase);
    jobs.push({
      externalJobId: safeText(externalId, ""),
      title: safeText(ariaTitle, "Untitled role"),
      location: null,
      description: "",
      applyUrl,
      postedAt: null,
      rawJson: {
        href: applyUrl,
        parser: "google-careers-results",
      },
    });
  }

  const dedup = new Map();
  for (const job of jobs) {
    if (!job.externalJobId) continue;
    if (!dedup.has(job.externalJobId)) dedup.set(job.externalJobId, job);
  }
  const listingJobs = [...dedup.values()];

  // Enrich with detail page HTML for full job description context.
  const enrichedJobs = await Promise.all(
    listingJobs.map(async (job) => {
      const detailHtml = await fetchDetailHtml(job.applyUrl);
      if (!detailHtml.trim()) return job;

      const locationMatch = /_place_[^<]*<\/[^>]+>\s*([^<\n]+(?:;[^<\n]+)*)/i.exec(detailHtml);
      const location = safeText(locationMatch?.[1], "") || job.location;

      return {
        ...job,
        location,
        description: detailHtml,
        rawJson: {
          ...(job.rawJson ?? {}),
          detail_fetch: "success",
        },
      };
    }),
  );

  return enrichedJobs;
}

async function fetchIntuitCustomJobs(company) {
  const providerConfig = getProviderConfig(company);
  const careerUrl = safeText(providerConfig.career_url, company.career_url);
  const root = "https://jobs.intuit.com";
  const listingEndpoint = new URL(careerUrl);
  const jobsById = new Map();

  // Preferred path: parse HTML snippets from listing endpoint pages.
  for (const page of [1]) {
    const pageUrl = new URL(listingEndpoint.toString());
    pageUrl.searchParams.set("CurrentPage", String(page));
    pageUrl.searchParams.set("RecordsPerPage", "25");
    try {
      const response = await fetch(pageUrl.toString(), {
        headers: {
          "user-agent": SHARED_USER_AGENT,
          accept: "application/json, text/javascript, */*; q=0.01",
          "x-requested-with": "XMLHttpRequest",
          referer: "https://jobs.intuit.com/search-jobs",
        },
      });
      if (!response.ok) continue;
      const payload = await response.json();
      const resultHtml = safeText(payload?.results, "");
      if (!resultHtml) continue;

      const links = [...resultHtml.matchAll(/href="([^"]*\/job\/[^"]+)"/gi)];
      for (const [, href] of links) {
        const applyUrl = absoluteUrlOrFallback(href, root);
        const externalId =
          /\/job\/[^/]+\/[^/]+\/\d+\/(\d+)/i.exec(applyUrl)?.[1] ??
          /\/job\/([^/?#]+)/i.exec(applyUrl)?.[1] ??
          null;
        if (!externalId || jobsById.has(externalId)) continue;
        const title = safeText(
          /aria-label="([^"]+)"/i.exec(resultHtml)?.[1] ??
            />([^<]+)<\/a>/i.exec(resultHtml)?.[1] ??
            "",
          "Untitled role",
        );
        jobsById.set(externalId, {
          externalJobId: externalId,
          title,
          location: null,
          description: "",
          applyUrl,
          postedAt: null,
          rawJson: { parser: "intuit-results-endpoint", page },
        });
      }
    } catch {
      // Continue fallback strategy.
    }
  }

  // Fallback: scrape /search-jobs for role links when results API is empty.
  if (jobsById.size === 0) {
    const searchPageResponse = await fetch("https://jobs.intuit.com/search-jobs", {
      headers: {
        "user-agent": SHARED_USER_AGENT,
        accept: "text/html,application/xhtml+xml",
      },
    });
    if (!searchPageResponse.ok) {
      throw new Error(`Intuit custom request failed (${searchPageResponse.status})`);
    }
    const html = await searchPageResponse.text();
    for (const [, href] of html.matchAll(/href="([^"]*\/job\/[^"]+)"/gi)) {
      const applyUrl = absoluteUrlOrFallback(href, root);
      const externalId =
        /\/job\/[^/]+\/[^/]+\/\d+\/(\d+)/i.exec(applyUrl)?.[1] ??
        /\/job\/([^/?#]+)/i.exec(applyUrl)?.[1] ??
        null;
      if (!externalId || jobsById.has(externalId)) continue;
      jobsById.set(externalId, {
        externalJobId: externalId,
        title: safeText(
          /\/job\/[^/]+\/([^/]+)\//i.exec(applyUrl)?.[1]?.replace(/-/g, " "),
          "Untitled role",
        ),
        location: null,
        description: "",
        applyUrl,
        postedAt: null,
        rawJson: { parser: "intuit-search-page" },
      });
    }
  }

  const listingJobs = [...jobsById.values()];

  // Detail enrichment for full descriptions.
  const enriched = await Promise.all(
    listingJobs.map(async (job) => {
      const detailHtml = await fetchDetailHtml(job.applyUrl);
      if (!detailHtml.trim()) return job;

      const titleMatch = /<meta[^>]*property="og:title"[^>]*content="([^"]+)"/i.exec(detailHtml);
      const locationMatch = /<meta[^>]*property="og:description"[^>]*content="([^"]+)"/i.exec(detailHtml);

      return {
        ...job,
        title: safeText(titleMatch?.[1], "") || job.title,
        location: safeText(locationMatch?.[1], "") || job.location,
        description: detailHtml,
        rawJson: {
          ...(job.rawJson ?? {}),
          detail_fetch: "success",
        },
      };
    }),
  );

  return enriched;
}

function computeJazoest(lsd) {
  return `2${[...lsd].map((char) => char.charCodeAt(0)).join("")}`;
}

async function fetchMetaCustomJobs(company) {
  const providerConfig = getProviderConfig(company);
  const configuredCareerUrl = safeText(providerConfig.career_url, company.career_url);
  const defaultBootstrapUrl = "https://www.metacareers.com/jobsearch/?sort_by_new=true";
  const canonicalCandidates = [
    "https://www.metacareers.com/jobsearch/?sort_by_new=true",
    "https://www.metacareers.com/jobsearch/",
    "https://www.metacareers.com/jobs/",
  ];
  const bootstrapCandidates = dedupeNonEmpty(
    configuredCareerUrl.toLowerCase().includes("metacareers.com")
      ? [configuredCareerUrl, ...canonicalCandidates]
      : canonicalCandidates,
  );

  let bootstrapHtml = "";
  let lastBootstrapStatus = 0;
  for (const bootstrapUrl of bootstrapCandidates) {
    try {
      const bootstrapResponse = await fetch(bootstrapUrl, {
        headers: {
          "user-agent": SHARED_USER_AGENT,
          accept: "text/html,application/xhtml+xml",
          "accept-language": "en-US,en;q=0.9",
        },
      });
      lastBootstrapStatus = bootstrapResponse.status;
      if (!bootstrapResponse.ok) continue;
      bootstrapHtml = await bootstrapResponse.text();
      if (bootstrapHtml.trim()) break;
    } catch {
      // Try next bootstrap candidate.
    }
  }
  if (!bootstrapHtml.trim()) {
    // Meta bootstrap can intermittently fail with anti-bot 400 responses.
    // Return empty instead of failing whole company run.
    return [];
  }
  const lsd = /"LSD",\[\],\{"token":"([^"]+)"/.exec(bootstrapHtml)?.[1] ?? "";
  if (!lsd) {
    const domFallback = extractJobsFromCareerDom(bootstrapHtml, defaultBootstrapUrl, "meta-dom-fallback");
    if (domFallback.length > 0) return domFallback;
    return [];
  }
  const jazoest = computeJazoest(lsd);

  const variables = {
    search_input: {
      q: null,
      divisions: [],
      offices: [],
      roles: [],
      leadership_levels: [],
      saved_jobs: [],
      saved_searches: [],
      sub_teams: [],
      teams: [],
      is_leadership: false,
      is_remote_only: false,
      sort_by_new: true,
      results_per_page: null,
    },
    viewasUserID: null,
    isLoggedIn: false,
  };

  const graphBody = new URLSearchParams({
    av: "0",
    __user: "0",
    __a: "1",
    __comet_req: "31",
    lsd,
    jazoest,
    fb_api_caller_class: "RelayModern",
    fb_api_req_friendly_name: "CareersJobSearchResultsDataQuery",
    server_timestamps: "true",
    variables: JSON.stringify(variables),
    doc_id: "27506805582236862",
  });

  const graphqlResponse = await fetch("https://www.metacareers.com/graphql", {
    method: "POST",
    headers: {
      "user-agent": SHARED_USER_AGENT,
      accept: "*/*",
      "content-type": "application/x-www-form-urlencoded",
      "x-fb-friendly-name": "CareersJobSearchResultsDataQuery",
      "x-fb-lsd": lsd,
      origin: "https://www.metacareers.com",
      referer: "https://www.metacareers.com/jobsearch/?sort_by_new=true",
    },
    body: graphBody.toString(),
  });
  if (!graphqlResponse.ok) {
    const domFallback = extractJobsFromCareerDom(bootstrapHtml, defaultBootstrapUrl, "meta-dom-fallback");
    if (domFallback.length > 0) return domFallback;
    return [];
  }
  const payload = await graphqlResponse.json();
  const jobs = Array.isArray(payload?.data?.job_search_with_featured_jobs?.all_jobs)
    ? payload.data.job_search_with_featured_jobs.all_jobs
    : [];

  const listingJobs = jobs
    .map((job) => {
      const externalJobId = toJpmcText(job?.id);
      if (!externalJobId) return null;
      const applyUrl = `https://www.metacareers.com/profile/job_details/${encodeURIComponent(externalJobId)}/`;
      const locations = Array.isArray(job?.locations) ? job.locations.filter(Boolean) : [];
      return {
        externalJobId,
        title: safeText(job?.title, "Untitled role"),
        location: locations.length > 0 ? safeText(locations[0], null) : null,
        description: "",
        applyUrl,
        postedAt: null,
        rawJson: {
          parser: "meta-graphql",
          teams: Array.isArray(job?.teams) ? job.teams : [],
          sub_teams: Array.isArray(job?.sub_teams) ? job.sub_teams : [],
          locations,
        },
      };
    })
    .filter(Boolean);

  const enriched = await Promise.all(
    listingJobs.map(async (job) => {
      const detailHtml = await fetchDetailHtml(job.applyUrl);
      if (!detailHtml.trim()) return job;
      return {
        ...job,
        description: detailHtml,
        rawJson: {
          ...(job.rawJson ?? {}),
          detail_fetch: "success",
        },
      };
    }),
  );

  return enriched;
}

function inferJpmcSiteNumber(careerUrl, providerConfig) {
  const fromConfig = safeText(providerConfig.site_number, "");
  if (fromConfig) return fromConfig;
  const fromUrl = /\/sites\/(CX_\d+)/i.exec(careerUrl)?.[1];
  if (fromUrl) return fromUrl;
  return "CX_1001";
}

function toJpmcLocation(raw) {
  if (!raw || typeof raw !== "object") return null;
  const asText = (value) => safeText(value, "");
  const direct =
    asText(raw.workLocation) ||
    asText(raw.PrimaryLocation) ||
    asText(raw.primaryLocation) ||
    asText(raw.location) ||
    asText(raw.Location) ||
    asText(raw.locationName);
  if (direct) return direct;
  const fromObj =
    asText(raw.workLocation?.displayName) ||
    asText(raw.workLocation?.name) ||
    asText(raw.primaryLocation?.displayName) ||
    asText(raw.primaryLocation?.name);
  if (fromObj) return fromObj;
  const otherLocations = Array.isArray(raw.otherWorkLocations) ? raw.otherWorkLocations : [];
  for (const entry of otherLocations) {
    const candidate = asText(entry?.displayName) || asText(entry?.name) || asText(entry);
    if (candidate) return candidate;
  }
  return null;
}

function toJpmcText(value) {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" || typeof value === "bigint") return String(value);
  return "";
}

async function fetchJpmorganChaseCustomJobs(company) {
  const providerConfig = getProviderConfig(company);
  const configuredCareerUrl = safeText(providerConfig.career_url, company.career_url);
  const origin = safeText(providerConfig.origin, "") || (() => {
    try {
      const parsed = new URL(configuredCareerUrl);
      return `${parsed.protocol}//${parsed.host}`;
    } catch {
      return "https://jpmc.fa.oraclecloud.com";
    }
  })();
  const siteNumber = inferJpmcSiteNumber(configuredCareerUrl, providerConfig);
  const limit = Math.max(1, Number(providerConfig.limit ?? 25));
  const selectedCategoriesFacet =
    safeText(providerConfig.selectedCategoriesFacet, "")
    || safeText(providerConfig.selected_categories_facet, "")
    || "300000086152753;300000086251864;300000086249543;300000086249821";
  const lastSelectedFacet =
    safeText(providerConfig.lastSelectedFacet, "")
    || safeText(providerConfig.last_selected_facet, "")
    || "CATEGORIES";
  const finderParts = [
    `siteNumber=${siteNumber}`,
    "facetsList=LOCATIONS;WORK_LOCATIONS;WORKPLACE_TYPES;TITLES;CATEGORIES;ORGANIZATIONS;POSTING_DATES;FLEX_FIELDS",
    `limit=${limit}`,
    "sortBy=POSTING_DATES_DESC",
  ];
  if (lastSelectedFacet) finderParts.push(`lastSelectedFacet=${lastSelectedFacet}`);
  if (selectedCategoriesFacet) finderParts.push(`selectedCategoriesFacet=${selectedCategoriesFacet}`);
  const finder = `findReqs;${finderParts.join(",")}`;
  const listUrl = new URL("/hcmRestApi/resources/latest/recruitingCEJobRequisitions", origin);
  listUrl.searchParams.set("onlyData", "true");
  listUrl.searchParams.set(
    "expand",
    "requisitionList.workLocation,requisitionList.otherWorkLocations,requisitionList.secondaryLocations,flexFieldsFacet.values,requisitionList.requisitionFlexFields",
  );
  listUrl.searchParams.set("finder", finder);

  const response = await fetch(listUrl.toString(), {
    headers: {
      "user-agent": SHARED_USER_AGENT,
      accept: "*/*",
      "accept-language": "en",
      "content-type": "application/vnd.oracle.adf.resourceitem+json;charset=utf-8",
      "ora-irc-language": "en",
      referer: `${origin}/hcmUI/CandidateExperience/en/sites/${encodeURIComponent(siteNumber)}/jobs?sortBy=POSTING_DATES_DESC`,
    },
  });
  if (!response.ok) {
    throw new Error(`JPMorganChase custom request failed (${response.status})`);
  }

  const payload = await response.json();
  const requisitionListDirect = Array.isArray(payload?.requisitionList)
    ? payload.requisitionList
    : Array.isArray(payload?.data?.requisitionList)
      ? payload.data.requisitionList
      : [];
  const itemsList = Array.isArray(payload?.items)
    ? payload.items
    : Array.isArray(payload?.data?.items)
      ? payload.data.items
      : [];
  const requisitionListFromItems = itemsList.flatMap((entry) => {
    if (!entry || typeof entry !== "object") return [];
    if (Array.isArray(entry?.requisitionList)) return entry.requisitionList;
    if (entry?.requisitionList && typeof entry.requisitionList === "object") return [entry.requisitionList];
    return [entry];
  });
  const requisitionList = requisitionListDirect.length > 0 ? requisitionListDirect : requisitionListFromItems;

  const listing = requisitionList
    .map((item) => {
      const externalJobId =
        toJpmcText(item?.Id) ||
        toJpmcText(item?.id) ||
        toJpmcText(item?.requisitionId) ||
        toJpmcText(item?.requisitionNumber) ||
        toJpmcText(item?.RequisitionNumber) ||
        toJpmcText(item?.jobId) ||
        toJpmcText(item?.JobId);
      if (!externalJobId) return null;
      const title = toJpmcText(item?.Title) || toJpmcText(item?.title) || "Untitled role";
      const postedAt =
        toIsoOrNull(item?.PostedDate) ||
        toIsoOrNull(item?.postedDate) ||
        toIsoOrNull(item?.ExternalPostedStartDate) ||
        toIsoOrNull(item?.externalPostedStartDate);
      const applyUrl = `${origin}/hcmUI/CandidateExperience/en/sites/${encodeURIComponent(siteNumber)}/jobs/preview/${encodeURIComponent(externalJobId)}/?sortBy=POSTING_DATES_DESC`;
      return {
        externalJobId,
        title,
        location: toJpmcLocation(item),
        description: "",
        applyUrl,
        postedAt,
        rawJson: {
          parser: "jpmc-oracle-list",
          id: externalJobId,
        },
      };
    })
    .filter(Boolean);

  const detailUrl = new URL("/hcmRestApi/resources/latest/recruitingCEJobRequisitionDetails", origin);
  detailUrl.searchParams.set("expand", "all");
  detailUrl.searchParams.set("onlyData", "true");

  const enriched = await Promise.all(
    listing.map(async (job) => {
      try {
        const finderValue = `ById;Id=\"${job.externalJobId}\",siteNumber=${siteNumber}`;
        const url = new URL(detailUrl.toString());
        url.searchParams.set("finder", finderValue);
        const detailResponse = await fetch(url.toString(), {
          headers: {
            "user-agent": SHARED_USER_AGENT,
            accept: "*/*",
            "accept-language": "en",
            "content-type": "application/vnd.oracle.adf.resourceitem+json;charset=utf-8",
            "ora-irc-language": "en",
            referer: `${origin}/hcmUI/CandidateExperience/en/sites/${encodeURIComponent(siteNumber)}/jobs/preview/${encodeURIComponent(job.externalJobId)}/?sortBy=POSTING_DATES_DESC`,
          },
        });
        if (!detailResponse.ok) return job;
        const detailPayload = await detailResponse.json();
        const detail = detailPayload?.items?.[0] ?? detailPayload;
        if (!detail || typeof detail !== "object") return job;

        const description =
          safeText(detail?.Description, "") ||
          safeText(detail?.description, "") ||
          safeText(detail?.jobDescription, "") ||
          safeText(detail?.requisitionDescription, "") ||
          safeText(detail?.ExternalDescriptionStr, "");

        const detailLocation = toJpmcLocation(detail) || job.location;
        const detailPostedAt =
          toIsoOrNull(detail?.PostedDate) ||
          toIsoOrNull(detail?.postedDate) ||
          toIsoOrNull(detail?.ExternalPostedStartDate) ||
          toIsoOrNull(detail?.externalPostedStartDate) ||
          job.postedAt;

        return {
          ...job,
          title: safeText(detail?.Title, "") || safeText(detail?.title, "") || job.title,
          location: detailLocation,
          description: description || job.description,
          postedAt: detailPostedAt,
          rawJson: {
            ...(job.rawJson ?? {}),
            parser: "jpmc-oracle-detail",
          },
        };
      } catch {
        return job;
      }
    }),
  );

  return enriched;
}

function inferOracleSiteNumberFromFinder(finderValue, fallback = "CX_1001") {
  const text = safeText(finderValue, "");
  const match = /siteNumber=([^,;]+)/i.exec(text);
  return safeText(match?.[1], fallback) || fallback;
}

async function fetchOracleCustomJobs(company) {
  const providerConfig = getProviderConfig(company);
  const configuredCareerUrl = safeText(providerConfig.career_url, company.career_url);
  const parsed = new URL(configuredCareerUrl);
  const origin = `${parsed.protocol}//${parsed.host}`;
  const finder = safeText(parsed.searchParams.get("finder"), "") || safeText(providerConfig.finder, "");
  const siteNumber =
    safeText(providerConfig.site_number, "")
    || inferOracleSiteNumberFromFinder(finder, "CX_1001");

  const listUrl = new URL("/hcmRestApi/resources/latest/recruitingCEJobRequisitions", origin);
  listUrl.searchParams.set("onlyData", parsed.searchParams.get("onlyData") || "true");
  listUrl.searchParams.set(
    "expand",
    parsed.searchParams.get("expand")
      || "requisitionList.workLocation,requisitionList.otherWorkLocations,requisitionList.secondaryLocations,flexFieldsFacet.values,requisitionList.requisitionFlexFields",
  );
  if (finder) {
    listUrl.searchParams.set("finder", finder);
  } else {
    const limit = Math.max(1, Number(providerConfig.limit ?? 25));
    listUrl.searchParams.set(
      "finder",
      `findReqs;siteNumber=${siteNumber},facetsList=LOCATIONS;WORK_LOCATIONS;WORKPLACE_TYPES;TITLES;CATEGORIES;ORGANIZATIONS;POSTING_DATES;FLEX_FIELDS,limit=${limit},sortBy=POSTING_DATES_DESC`,
    );
  }

  const oraCxUserId = safeText(providerConfig.ora_irc_cx_user_id, "") || safeText(providerConfig.cx_user_id, "");
  const referer = safeText(providerConfig.referer, "") || "https://careers.oracle.com/";

  const response = await fetch(listUrl.toString(), {
    headers: {
      "user-agent": SHARED_USER_AGENT,
      accept: "*/*",
      "accept-language": "en",
      "content-type": "application/vnd.oracle.adf.resourceitem+json;charset=utf-8",
      "ora-irc-language": "en",
      ...(oraCxUserId ? { "ora-irc-cx-userid": oraCxUserId } : {}),
      origin: referer.replace(/\/+$/, ""),
      referer,
    },
  });
  if (!response.ok) {
    throw new Error(`Oracle custom request failed (${response.status})`);
  }

  const payload = await response.json();
  const requisitionListDirect = Array.isArray(payload?.requisitionList)
    ? payload.requisitionList
    : Array.isArray(payload?.data?.requisitionList)
      ? payload.data.requisitionList
      : [];
  const itemsList = Array.isArray(payload?.items)
    ? payload.items
    : Array.isArray(payload?.data?.items)
      ? payload.data.items
      : [];
  const requisitionListFromItems = itemsList.flatMap((entry) => {
    if (!entry || typeof entry !== "object") return [];
    if (Array.isArray(entry?.requisitionList)) return entry.requisitionList;
    if (entry?.requisitionList && typeof entry.requisitionList === "object") return [entry.requisitionList];
    return [entry];
  });
  const requisitionList = requisitionListDirect.length > 0 ? requisitionListDirect : requisitionListFromItems;

  const listing = requisitionList
    .map((item) => {
      const externalJobId =
        toJpmcText(item?.Id)
        || toJpmcText(item?.id)
        || toJpmcText(item?.requisitionId)
        || toJpmcText(item?.requisitionNumber)
        || toJpmcText(item?.RequisitionNumber)
        || toJpmcText(item?.jobId)
        || toJpmcText(item?.JobId);
      if (!externalJobId) return null;
      const title = toJpmcText(item?.Title) || toJpmcText(item?.title) || "Untitled role";
      const postedAt =
        toIsoOrNull(item?.PostedDate)
        || toIsoOrNull(item?.postedDate)
        || toIsoOrNull(item?.ExternalPostedStartDate)
        || toIsoOrNull(item?.externalPostedStartDate);
      const applyUrl = `${origin}/hcmUI/CandidateExperience/en/sites/${encodeURIComponent(siteNumber)}/jobs/preview/${encodeURIComponent(externalJobId)}/?sortBy=POSTING_DATES_DESC`;
      return {
        externalJobId,
        title,
        location: toJpmcLocation(item),
        description: "",
        applyUrl,
        postedAt,
        rawJson: {
          parser: "oracle-ce-list",
          id: externalJobId,
        },
      };
    })
    .filter(Boolean);

  const detailUrl = new URL("/hcmRestApi/resources/latest/recruitingCEJobRequisitionDetails", origin);
  detailUrl.searchParams.set("expand", "all");
  detailUrl.searchParams.set("onlyData", "true");

  const enriched = await Promise.all(
    listing.map(async (job) => {
      try {
        const finderValue = `ById;Id=\"${job.externalJobId}\",siteNumber=${siteNumber}`;
        const url = new URL(detailUrl.toString());
        url.searchParams.set("finder", finderValue);
        const detailResponse = await fetch(url.toString(), {
          headers: {
            "user-agent": SHARED_USER_AGENT,
            accept: "*/*",
            "accept-language": "en",
            "content-type": "application/vnd.oracle.adf.resourceitem+json;charset=utf-8",
            "ora-irc-language": "en",
            ...(oraCxUserId ? { "ora-irc-cx-userid": oraCxUserId } : {}),
            origin: referer.replace(/\/+$/, ""),
            referer,
          },
        });
        if (!detailResponse.ok) return job;
        const detailPayload = await detailResponse.json();
        const detail = detailPayload?.items?.[0] ?? detailPayload;
        if (!detail || typeof detail !== "object") return job;

        const description =
          safeText(detail?.Description, "")
          || safeText(detail?.description, "")
          || safeText(detail?.jobDescription, "")
          || safeText(detail?.requisitionDescription, "")
          || safeText(detail?.ExternalDescriptionStr, "");

        const detailLocation = toJpmcLocation(detail) || job.location;
        const detailPostedAt =
          toIsoOrNull(detail?.PostedDate)
          || toIsoOrNull(detail?.postedDate)
          || toIsoOrNull(detail?.ExternalPostedStartDate)
          || toIsoOrNull(detail?.externalPostedStartDate)
          || job.postedAt;

        return {
          ...job,
          title: safeText(detail?.Title, "") || safeText(detail?.title, "") || job.title,
          location: detailLocation,
          description: description || job.description,
          postedAt: detailPostedAt,
          rawJson: {
            ...(job.rawJson ?? {}),
            parser: "oracle-ce-detail",
          },
        };
      } catch {
        return job;
      }
    }),
  );

  return enriched;
}

function decodeHtmlEntities(input) {
  return safeText(input, "")
    .replace(/&quot;/g, "\"")
    .replace(/&#34;/g, "\"")
    .replace(/&amp;/g, "&")
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

async function fetchYCombinatorCustomJobs(company) {
  const providerConfig = getProviderConfig(company);
  const careerUrl = safeText(providerConfig.career_url, company.career_url) || "https://www.ycombinator.com/jobs";
  const limit = Math.max(1, Number(providerConfig.limit ?? 60));
  const response = await fetch(careerUrl, {
    headers: {
      "user-agent": SHARED_USER_AGENT,
      accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      "accept-language": "en-US,en;q=0.9",
      referer: "https://www.google.com/",
    },
  });
  if (!response.ok) {
    throw new Error(`YCombinator custom request failed (${response.status})`);
  }
  const html = await response.text();
  const base = "https://www.ycombinator.com";
  const listing = [];
  const seen = new Set();
  for (const match of html.matchAll(/href="(\/companies\/[^"\s]+\/jobs\/([^"\s]+))"[^>]*>([\s\S]{0,220}?)<\/a>/gi)) {
    const href = safeText(match[1], "");
    const externalJobId = safeText(match[2], "");
    if (!href || !externalJobId || seen.has(externalJobId)) continue;
    // Skip non-job utility paths like /jobs/location.
    if (!externalJobId.includes("-")) continue;
    seen.add(externalJobId);
    const title = decodeHtmlEntities(match[3]).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() || "Untitled role";
    listing.push({
      externalJobId,
      title,
      location: null,
      description: "",
      applyUrl: absoluteUrlOrFallback(href, base),
      postedAt: null,
      rawJson: {
        parser: "ycombinator-jobs-list",
        href,
      },
    });
    if (listing.length >= limit) break;
  }

  const enriched = await Promise.all(
    listing.map(async (job) => {
      try {
        const detailHtml = await fetchDetailHtml(job.applyUrl);
        if (!detailHtml.trim()) return job;
        const decoded = decodeHtmlEntities(detailHtml);
        const companyMatch =
          /"company"\s*:\s*\{[\s\S]{0,700}?"name"\s*:\s*"([^"]+)"/i.exec(decoded)
          || / at ([^|<]+?) \| Y Combinator/i.exec(decoded);
        const seasonMatch = /"batch_name"\s*:\s*"([^"]+)"/i.exec(decoded) || /\b([WS]\d{2})\b/.exec(decoded);
        const companyName = safeText(companyMatch?.[1], "");
        const season = safeText(seasonMatch?.[1], "");
        return {
          ...job,
          description: detailHtml,
          rawJson: {
            ...(job.rawJson ?? {}),
            parser: "ycombinator-jobs-detail",
            yc_company_name: companyName || null,
            yc_season: season || null,
          },
        };
      } catch {
        return job;
      }
    }),
  );
  return enriched;
}

async function fetchGenericCustomJobs(company) {
  const providerConfig = getProviderConfig(company);
  const careerUrl = safeText(providerConfig.career_url, company.career_url);
  const response = await fetch(careerUrl, {
    headers: { "user-agent": SHARED_USER_AGENT, accept: "text/html,application/json" },
  });
  if (!response.ok) {
    throw new Error(`Custom provider request failed (${response.status})`);
  }
  const html = await response.text();
  const jsonLdEntries = parseJsonLdBlocks(html);
  const jobPostings = jsonLdEntries.flatMap((entry) => flattenJsonLdJobs(entry));
  const jsonLdJobs = jobPostings.map((posting, index) =>
    normalizeJobFromJsonLd(
      posting,
      careerUrl,
      `custom-${crypto.createHash("sha1").update(`${company.id}|${index}`).digest("hex").slice(0, 16)}`,
    ),
  );
  if (jsonLdJobs.length > 0) return jsonLdJobs;
  return extractJobsFromCareerDom(html, careerUrl, "custom-dom");
}

function resolveCustomAdapter(company) {
  const adapterKey = getCustomAdapterKey(company);
  const providerConfig = getProviderConfig(company);
  const careerUrl = safeText(providerConfig.career_url, company.career_url).toLowerCase();

  if (adapterKey.includes("uber")) {
    return fetchUberCustomJobs;
  }
  if (adapterKey.includes("goldmansachs") || adapterKey.includes("goldman")) {
    return fetchGoldmanSachsCustomJobs;
  }
  if (adapterKey.includes("slice")) {
    return fetchSliceCustomJobs;
  }
  if (adapterKey.includes("swiggy")) {
    return fetchSwiggyCustomJobs;
  }
  if (adapterKey.includes("nutanix")) {
    return fetchNutanixCustomJobs;
  }
  if (adapterKey.includes("amazon")) {
    return fetchAmazonCustomJobs;
  }
  if (adapterKey.includes("ibm")) {
    return fetchIBMCustomJobs;
  }
  if (adapterKey.includes("microsoft")) {
    return fetchMicrosoftCustomJobs;
  }
  if (adapterKey.includes("morganstanley") || adapterKey.includes("morgan")) {
    return fetchMorganStanleyCustomJobs;
  }
  if (adapterKey.includes("google")) {
    return fetchGoogleCustomJobs;
  }
  if (adapterKey.includes("intuit")) {
    return fetchIntuitCustomJobs;
  }
  if (adapterKey.includes("meta")) {
    return fetchMetaCustomJobs;
  }
  if (adapterKey.includes("jpmorganchase") || adapterKey.includes("jpmc") || adapterKey.includes("chase")) {
    return fetchJpmorganChaseCustomJobs;
  }
  if (adapterKey.includes("oracle")) {
    return fetchOracleCustomJobs;
  }
  if (adapterKey.includes("ycombinator") || adapterKey === "yc") {
    return fetchYCombinatorCustomJobs;
  }
  if (careerUrl.includes("metacareers.com")) {
    return fetchMetaCustomJobs;
  }
  if (careerUrl.includes("careers.microsoft.com")) {
    return fetchMicrosoftCustomJobs;
  }
  if (careerUrl.includes("morganstanley.eightfold.ai")) {
    return fetchMorganStanleyCustomJobs;
  }
  if (careerUrl.includes("google.com/about/careers")) {
    return fetchGoogleCustomJobs;
  }
  if (careerUrl.includes("jobs.intuit.com")) {
    return fetchIntuitCustomJobs;
  }
  if (careerUrl.includes("amazon.jobs")) {
    return fetchAmazonCustomJobs;
  }
  if (careerUrl.includes("fa.oraclecloud.com") && careerUrl.includes("/CandidateExperience/")) {
    return fetchJpmorganChaseCustomJobs;
  }
  if (careerUrl.includes("fa.oraclecloud.com") && careerUrl.includes("recruitingCEJobRequisitions")) {
    return fetchOracleCustomJobs;
  }
  if (careerUrl.includes("ycombinator.com/jobs")) {
    return fetchYCombinatorCustomJobs;
  }
  if (careerUrl.includes("ibm.com") || careerUrl.includes("careers.ibm.com")) {
    return fetchIBMCustomJobs;
  }
  return fetchGenericCustomJobs;
}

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
        // Retry once as anti-bot fallback, then fail.
        await sleep(CUSTOM_PROVIDER_MIN_DELAY_MS);
        return adapter(company);
      }
    }
    default:
      return [];
  }
}

async function filterCustomJobsForIngestion(db, company, providerType, jobs, hasExistingJobs = true) {
  const enriched = jobs.map((job) => {
    const externalJobId = stableExternalId(job);
    return {
      ...job,
      externalJobId,
      postedAtIso: toIsoOrNull(job.postedAt),
    };
  });
  if (enriched.length === 0) return [];

  const allIds = enriched.map((job) => job.externalJobId);
  const { data: existingRows, error: existingError } = await db
    .from("jobs")
    .select("external_job_id")
    .eq("company_id", company.id)
    .eq("source_provider", providerType)
    .in("external_job_id", allIds);
  if (existingError) throw existingError;
  const existingSet = new Set((existingRows ?? []).map((row) => row.external_job_id).filter(Boolean));
  const cutoffMs = Date.now() - getCustomNewJobWindowMs(company);

  return enriched.filter((job) => {
    // YC listing pages evolve quickly; allow refresh for existing IDs
    // so company/season metadata can be enriched on already ingested rows.
    if (isYCombinatorCustomCompany(company)) return true;
    if (existingSet.has(job.externalJobId)) return false;
    // Initial backfill mode: if the company has no jobs yet,
    // ingest all deduped listings to avoid missing entire catalogs.
    if (!hasExistingJobs) return true;
    // Morgan Stanley's feed often exposes coarse day-level posted timestamps.
    // In that case, strict recency windows can incorrectly drop truly new postings.
    if (isMorganStanleyCustomCompany(company)) return true;
    // J.P. Morgan Oracle feed can also expose coarse posted dates for newly surfaced jobs.
    // Prefer external_job_id dedupe over strict recency to avoid false drops.
    if (isJpmorganChaseCustomCompany(company)) return true;
    // Amazon and Google feeds can include relative/low-fidelity timestamps for fresh listings.
    // Keep dedupe as source of truth and avoid recency false negatives.
    if (isAmazonCustomCompany(company) || isGoogleCustomCompany(company)) return true;
    if (!job.postedAtIso) {
      return isNutanixCustomCompany(company);
    }
    const postedMs = Date.parse(job.postedAtIso);
    if (Number.isNaN(postedMs)) return false;
    return postedMs >= cutoffMs;
  });
}

export async function runIngestionJob() {
  loadDotEnvFiles();

  const supabaseUrl = getEnv("NEXT_PUBLIC_SUPABASE_URL");
  const serviceRoleKey = getEnv("SUPABASE_SERVICE_ROLE_KEY");
  const maxCompanies = parsePositiveIntEnv("INGEST_MAX_COMPANIES", 100);
  const lookbackMinutes = parsePositiveIntEnv("INGEST_LOOKBACK_MINUTES", 60);
  const aiBatchSize = parsePositiveIntEnv("INGEST_AI_BATCH_SIZE", 10);
  const techOnlyIngestion = parseBooleanEnv(process.env.INGEST_TECH_ONLY, TECH_ONLY_DEFAULT);
  const lookbackStartMs = Date.now() - lookbackMinutes * 60 * 1000;
  const smtpHost = process.env.SMTP_HOST ?? null;
  const smtpPort = Number(process.env.SMTP_PORT ?? "587");
  const smtpUser = process.env.SMTP_USER ?? null;
  const smtpPass = process.env.SMTP_PASS ?? null;
  const smtpFrom = process.env.SMTP_FROM ?? null;

  const db = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: companies, error: companyError } = await db
    .from("companies")
    .select("id,name,career_url,ats_provider,provider_type,provider_config,sync_interval_minutes,last_sync_at,is_active")
    .limit(maxCompanies);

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
        new: 0,
      });
      return false;
    }
    const syncIntervalMinutes = Number(company.sync_interval_minutes ?? DEFAULT_SYNC_INTERVAL_MINUTES);
    const intervalMs = Math.max(syncIntervalMinutes, 1) * 60 * 1000;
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
        new: 0,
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
        new: 0,
      });
    }
  }
  let totalUpserted = 0;
  let totalNewJobs = 0;
  const notificationStats = { totalEmailsSent: 0, totalEmailFailures: 0 };
  const failures = [];
  const aiPipelineQueue = [];

  const notDueCount = runStatsByCompany.filter((stat) => stat.status === "skipped_not_due").length;
  console.log(`Found ${activeCompanies.length} active companies`);
  console.log(`Due for ingestion now: ${dueCompanies.length} (skipped_not_due=${notDueCount})`);
  console.log(`Filtering jobs posted in last ${lookbackMinutes} minutes`);
  console.log(`Tech-only ingestion mode: ${techOnlyIngestion ? "ON" : "OFF"}`);

  for (const company of dueCompanies) {
    const providerType = getProviderType(company);
    let connectorRunId = null;
    let providerSyncLogId = null;
    const startedAt = new Date().toISOString();
    const { data: runRow } = await db
      .from("connector_runs")
      .insert({
        company_id: company.id,
        provider: providerType,
        status: "running",
        started_at: startedAt,
      })
      .select("id")
      .single();
    connectorRunId = runRow?.id ?? null;
    const { data: providerSyncRow } = await db
      .from("provider_sync_logs")
      .insert({
        company_id: company.id,
        provider: providerType,
        status: "running",
        started_at: startedAt,
      })
      .select("id")
      .single();
    providerSyncLogId = providerSyncRow?.id ?? null;

    try {
      const jobs = await scrapeJobs(company, providerType);
      const { count: existingJobsCount, error: existingCountError } = await db
        .from("jobs")
        .select("*", { count: "exact", head: true })
        .eq("company_id", company.id);
      if (existingCountError) throw existingCountError;
      const hasExistingJobs = (existingJobsCount ?? 0) > 0;
      let recentJobs =
        providerType === "custom"
          ? await filterCustomJobsForIngestion(db, company, providerType, jobs, hasExistingJobs)
          : hasExistingJobs
            ? jobs.filter((job) => isWithinLookback(job.postedAt, lookbackStartMs))
            : jobs;
      if (techOnlyIngestion) {
        recentJobs = recentJobs.filter(isLikelyTechJob);
      }
      if (
        providerType === "custom" &&
        (
          isUberCustomCompany(company) ||
          isGoldmanSachsCustomCompany(company) ||
          isSliceCustomCompany(company) ||
          isNutanixCustomCompany(company)
        )
      ) {
        recentJobs = await Promise.all(
          recentJobs.map(async (job) => {
            const detailHtml = isNutanixCustomCompany(company)
              ? await fetchNutanixJobDetailHtml(job.applyUrl)
              : await fetchDetailHtml(job.applyUrl);
            if (!detailHtml.trim()) return job;
            return {
              ...job,
              description: detailHtml,
              rawJson: {
                ...(job.rawJson ?? {}),
                detail_fetch: "success",
              },
            };
          }),
        );
      }
      if (providerType === "custom" && isSwiggyCustomCompany(company)) {
        recentJobs = await Promise.all(
          recentJobs.map(async (job) => {
            const detail = await fetchSwiggyJobDetail(job.externalJobId);
            if (!detail) return job;
            const detailDescription = safeText(detail?.jdDisplay, "");
            const detailTitle = safeText(detail?.reqTitle, "");
            const detailPostedAt = toIsoOrNull(detail?.approvedOn);
            return {
              ...job,
              title: detailTitle || job.title,
              description: detailDescription || job.description,
              postedAt: detailPostedAt || job.postedAt,
              rawJson: {
                ...(job.rawJson ?? {}),
                detail_fetch: "swiggy-api",
              },
            };
          }),
        );
      }
      let companyUpserted = 0;
      let companyNewJobs = 0;

      for (const job of recentJobs) {
        const rawHtml = typeof job.description === "string" ? job.description : "";
        const aiInputHash = rawHtml
          ? crypto.createHash("sha256").update(rawHtml).digest("hex")
          : null;
        const payload = {
          company_id: company.id,
          title: safeText(job.title, "Untitled role"),
          location: job.location ?? null,
          description: rawHtml,
          raw_html: rawHtml,
          apply_url: safeText(job.applyUrl, company.career_url),
          posted_at: job.postedAt ?? new Date().toISOString(),
          raw_json: job.rawJson ?? {},
          source_provider: providerType,
          external_job_id: stableExternalId(job),
          status: "active",
          normalization_status: "pending",
          embedding_status: "pending",
          ai_input_hash: aiInputHash,
          updated_at: new Date().toISOString(),
        };

        const writeResult = await upsertJobByNaturalKey(db, payload);

        if (writeResult.shouldQueueAi) {
          aiPipelineQueue.push({
            jobId: writeResult.id,
            description: rawHtml,
            companyName: company.name,
          });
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
              payload: job.rawJson ?? {},
            });
          }
          // Strict notification mode:
          // Do not send/create subscriber notifications during ingestion.
          // Notifications must only come from match pipeline after full analysis.
        }
        if (connectorRunId) {
          await db.from("job_logs").insert({
            job_id: writeResult.id,
            company_id: company.id,
              source_provider: providerType,
            external_job_id: payload.external_job_id,
            ingestion_run_id: connectorRunId,
            event_type: "job_synced",
            payload: job.rawJson ?? {},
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
        new: companyNewJobs,
      });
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
      if (providerSyncLogId) {
        await db
          .from("provider_sync_logs")
          .update({
            status: "success",
            jobs_found: jobs.length,
            jobs_added: companyNewJobs,
            jobs_updated: Math.max(companyUpserted - companyNewJobs, 0),
            jobs_removed: 0,
            finished_at: new Date().toISOString(),
            error_message: null,
          })
          .eq("id", providerSyncLogId);
      }
      await db.from("companies").update({ last_sync_at: new Date().toISOString() }).eq("id", company.id);
      console.log(
        `[${company.name}] scanned=${jobs.length} recent=${recentJobs.length} written=${companyUpserted} new=${companyNewJobs}`,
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
        error: message,
      });
      if (connectorRunId) {
        await db.from("connector_errors").insert({
          connector_run_id: connectorRunId,
          company_id: company.id,
          provider: providerType,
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
      await db.from("custom_provider_errors").insert({
        company_id: company.id,
        provider: providerType,
        error_message: message,
      });
      if (providerSyncLogId) {
        await db
          .from("provider_sync_logs")
          .update({
            status: "failed",
            finished_at: new Date().toISOString(),
            error_message: message,
          })
          .eq("id", providerSyncLogId);
      }
      console.error(`[${company.name}] failed: ${message}`);
    }
  }

  await runJobAiPipelineInBatches(aiPipelineQueue, aiBatchSize);

  console.log(
    `Ingestion finished. Total written jobs: ${totalUpserted}. Total new jobs detected: ${totalNewJobs}. Emails sent: ${notificationStats.totalEmailsSent}. Email failures: ${notificationStats.totalEmailFailures}`,
  );
  if (runStatsByCompany.length > 0) {
    console.log("Per-company stats:");
    for (const stat of runStatsByCompany) {
      const suffix = stat.error ? ` error=${stat.error}` : "";
      console.log(
        `- ${stat.company} [${stat.provider}] status=${stat.status} scanned=${stat.scanned} recent=${stat.recent} written=${stat.written} new=${stat.new}${suffix}`,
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

const isDirectExecution =
  typeof process.argv[1] === "string" && import.meta.url === new URL(process.argv[1], "file://").href;

if (isDirectExecution) {
  runIngestionJob().catch((error) => {
    const message =
      error instanceof Error
        ? `${error.message}\n${error.stack ?? ""}`
        : typeof error === "string"
          ? error
          : JSON.stringify(error, null, 2);
    console.error(`Ingestion failed: ${message}`);
    process.exit(1);
  });
}
