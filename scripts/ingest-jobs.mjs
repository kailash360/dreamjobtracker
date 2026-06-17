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

function safeText(value, fallback = "") {
  return typeof value === "string" ? value.trim() : fallback;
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
  if (!value) return null;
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
            filters: [],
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
        postedAt: toIsoOrNull(job?.posted_date) ?? toIsoOrNull(job?.updated_time),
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
      const externalJobId = safeText(job?.id, "") || safeText(job?.displayJobId, "") || safeText(job?.atsJobId, "");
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

async function fetchGoogleCustomJobs(company) {
  const providerConfig = getProviderConfig(company);
  const careerUrl = safeText(providerConfig.career_url, company.career_url);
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
    const applyUrl = absoluteUrlOrFallback(href, careerUrl);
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
  const bootstrapCandidates = dedupeNonEmpty([configuredCareerUrl, defaultBootstrapUrl]);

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
    throw new Error(`Meta custom bootstrap request failed (${lastBootstrapStatus || 0})`);
  }
  const lsd = /"LSD",\[\],\{"token":"([^"]+)"/.exec(bootstrapHtml)?.[1] ?? "";
  if (!lsd) {
    throw new Error("Meta custom bootstrap missing lsd token");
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
    throw new Error(`Meta custom request failed (${graphqlResponse.status})`);
  }
  const payload = await graphqlResponse.json();
  const jobs = Array.isArray(payload?.data?.job_search_with_featured_jobs?.all_jobs)
    ? payload.data.job_search_with_featured_jobs.all_jobs
    : [];

  const listingJobs = jobs
    .map((job) => {
      const externalJobId = safeText(job?.id, "");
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
  if (adapterKey.includes("microsoft")) {
    return fetchMicrosoftCustomJobs;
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
  if (careerUrl.includes("metacareers.com")) {
    return fetchMetaCustomJobs;
  }
  if (careerUrl.includes("careers.microsoft.com")) {
    return fetchMicrosoftCustomJobs;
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

async function filterCustomJobsForIngestion(db, company, providerType, jobs) {
  const enriched = jobs.map((job) => {
    const externalJobId = stableExternalId(job);
    return {
      ...job,
      externalJobId,
      postedAtIso: toIsoOrNull(job.postedAt),
    };
  });
  if (enriched.length === 0) return [];

  const topFiveIds = enriched.slice(0, 5).map((job) => job.externalJobId);
  if (topFiveIds.length >= 5) {
    const { data: topExisting, error: topError } = await db
      .from("jobs")
      .select("external_job_id")
      .eq("company_id", company.id)
      .eq("source_provider", providerType)
      .in("external_job_id", topFiveIds);
    if (topError) throw topError;
    const topExistingSet = new Set((topExisting ?? []).map((row) => row.external_job_id).filter(Boolean));
    if (topFiveIds.every((id) => topExistingSet.has(id))) {
      return [];
    }
  }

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
    if (existingSet.has(job.externalJobId)) return false;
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
      let recentJobs =
        providerType === "custom"
          ? await filterCustomJobsForIngestion(db, company, providerType, jobs)
          : jobs.filter((job) => isWithinLookback(job.postedAt, lookbackStartMs));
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
