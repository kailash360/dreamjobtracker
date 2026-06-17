import type { CustomCompanyAdapter, RawJob } from "@/lib/providers/types";

const IBM_SEARCH_ENDPOINT = "https://www-api.ibm.com/search/api/v2";
const IBM_CAREERS_HOST = "https://careers.ibm.com";
const SHARED_USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36";

type IBMSearchResult = {
  _id?: string | number;
  title?: string;
  url?: string;
  description?: string;
  field_keyword_17?: string;
  field_keyword_08?: string;
  field_keyword_18?: string;
  field_keyword_19?: string;
};

type IBMSearchResponse = {
  results?: IBMSearchResult[];
};

const SEARCH_PAYLOAD = {
  appId: "careers",
  scopes: ["careers2"],
  query: { bool: { must: [] } },
  size: 30,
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
} as const;

function toAbsoluteUrl(value: string | undefined, fallback: string) {
  if (!value || !value.trim()) return fallback;
  const trimmed = value.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `${IBM_CAREERS_HOST}${trimmed.startsWith("/") ? "" : "/"}${trimmed}`;
}

function extractJobId(record: IBMSearchResult) {
  const source = record.url ?? "";
  const match = source.match(/[?&]jobId=([^&]+)/i);
  if (match?.[1]) return match[1];
  if (record._id !== undefined && record._id !== null) return String(record._id);
  return source;
}

export class IBMAdapter implements CustomCompanyAdapter {
  constructor(private readonly careerUrl: string) {}

  async fetchJobs(): Promise<RawJob[]> {
    const response = await fetch(IBM_SEARCH_ENDPOINT, {
      method: "POST",
      headers: {
        accept: "application/json, text/plain, */*",
        "content-type": "application/json",
        origin: "https://www.ibm.com",
        referer: "https://www.ibm.com/",
        "user-agent": SHARED_USER_AGENT,
      },
      body: JSON.stringify(SEARCH_PAYLOAD),
      cache: "no-store",
    });

    if (!response.ok) {
      throw new Error(`IBMAdapter search request failed with status ${response.status}`);
    }

    const payload = (await response.json()) as IBMSearchResponse;
    const records = payload.results ?? [];

    return records
      .map((record) => {
        const externalId = extractJobId(record);
        const applyUrl = toAbsoluteUrl(record.url, this.careerUrl);
        return {
          externalId,
          title: record.title?.trim() || "Untitled role",
          location: record.field_keyword_19 ?? null,
          department: record.field_keyword_08 ?? record.field_keyword_18 ?? null,
          description: record.description?.trim() || "",
          applyUrl,
          rawJson: record as Record<string, unknown>,
        } satisfies RawJob;
      })
      .filter((job) => Boolean(job.externalId && job.applyUrl));
  }
}
