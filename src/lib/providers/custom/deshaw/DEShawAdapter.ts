import type { CustomCompanyAdapter, RawJob } from "@/lib/providers/types";

const DESHAW_BASE_URL = "https://www.deshawindia.com";
const DESHAW_LISTING_URL = `${DESHAW_BASE_URL}/careers/work-with-us`;
const SHARED_USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36";
const CONCURRENCY = 8;

type JobDetailResponse = {
  pageProps?: {
    jobData?: {
      id?: string | number;
      displayName?: string;
      datePosted?: string;
      department?: { name?: string };
      jobMetadata?: {
        jobLocations?: Array<{ name?: string }>;
      };
      jobDescription?: {
        websiteDescription?: string;
        responsibilities?: string;
        peopleWeAreLookingForStr?: string;
        peopleWeAreLookingForHtml?: string;
      };
    };
  };
};

function extractBuildId(html: string) {
  const match = html.match(/\/_next\/static\/([^/]+)\/_buildManifest\.js/i);
  return match?.[1] ?? null;
}

function extractSlugs(html: string) {
  const matches = [...html.matchAll(/\/careers\/([a-z0-9-]+-\d{3,})/gi)];
  return [...new Set(matches.map(([, slug]) => slug.toLowerCase()))];
}

function normalizeDescription(detail: NonNullable<JobDetailResponse["pageProps"]>["jobData"]) {
  const descriptionParts = [
    detail?.jobDescription?.websiteDescription,
    detail?.jobDescription?.responsibilities,
    detail?.jobDescription?.peopleWeAreLookingForStr,
    detail?.jobDescription?.peopleWeAreLookingForHtml,
  ]
    .map((part) => (part ?? "").trim())
    .filter(Boolean);
  return descriptionParts.join("\n\n");
}

function parsePostedAt(value: string | undefined) {
  if (!value) return undefined;
  const asDate = new Date(value);
  if (Number.isNaN(asDate.getTime())) return undefined;
  return asDate.toISOString();
}

async function mapWithConcurrency<T, U>(items: T[], worker: (item: T) => Promise<U>): Promise<U[]> {
  const output: U[] = [];
  for (let i = 0; i < items.length; i += CONCURRENCY) {
    const chunk = items.slice(i, i + CONCURRENCY);
    const mapped = await Promise.all(chunk.map(worker));
    output.push(...mapped);
  }
  return output;
}

export class DEShawAdapter implements CustomCompanyAdapter {
  constructor(private readonly careerUrl: string) {}

  private async fetchListingHtml() {
    const response = await fetch(this.careerUrl || DESHAW_LISTING_URL, {
      headers: {
        accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "user-agent": SHARED_USER_AGENT,
      },
      cache: "no-store",
    });

    if (!response.ok) {
      throw new Error(`DEShawAdapter listing request failed with status ${response.status}`);
    }

    return response.text();
  }

  private async fetchJobBySlug(buildId: string, slug: string): Promise<RawJob | null> {
    const detailUrl = `${DESHAW_BASE_URL}/_next/data/${buildId}/en/careers/${slug}.json?slug=${encodeURIComponent(slug)}`;
    const response = await fetch(detailUrl, {
      headers: {
        accept: "*/*",
        referer: `${DESHAW_BASE_URL}/careers/work-with-us`,
        "user-agent": SHARED_USER_AGENT,
      },
      cache: "no-store",
    });
    if (!response.ok) return null;

    const payload = (await response.json()) as JobDetailResponse;
    const detail = payload.pageProps?.jobData;
    if (!detail?.id) return null;

    const locationNames = (detail.jobMetadata?.jobLocations ?? [])
      .map((item) => item.name?.trim())
      .filter((value): value is string => Boolean(value));
    const location = locationNames.length > 0 ? [...new Set(locationNames)].join(", ") : null;

    const description = normalizeDescription(detail);

    return {
      externalId: String(detail.id),
      title: detail.displayName?.trim() || "Untitled role",
      location,
      department: detail.department?.name?.trim() || null,
      description,
      applyUrl: `${DESHAW_BASE_URL}/careers/${slug}`,
      postedAt: parsePostedAt(detail.datePosted),
      rawJson: detail as Record<string, unknown>,
    };
  }

  async fetchJobs(): Promise<RawJob[]> {
    const listingHtml = await this.fetchListingHtml();
    const buildId = extractBuildId(listingHtml);
    if (!buildId) {
      throw new Error("DEShawAdapter could not detect Next.js buildId from listing page");
    }
    const slugs = extractSlugs(listingHtml);
    if (slugs.length === 0) return [];

    const jobs = await mapWithConcurrency(slugs, async (slug) => this.fetchJobBySlug(buildId, slug));
    return jobs.filter((job): job is RawJob => Boolean(job));
  }
}
