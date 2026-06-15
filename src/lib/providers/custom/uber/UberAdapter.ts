import type { CustomCompanyAdapter, RawJob } from "@/lib/providers/types";
import { UberParser } from "./UberParser";

const SHARED_USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36";

export class UberAdapter implements CustomCompanyAdapter {
  constructor(private readonly careerUrl: string) {}

  async fetchJobs(): Promise<RawJob[]> {
    const response = await fetch(this.careerUrl, {
      headers: {
        "user-agent": SHARED_USER_AGENT,
        accept: "text/html,application/json",
      },
      // Scrape-friendly cache setting for server-side jobs
      cache: "no-store",
    });

    if (!response.ok) {
      throw new Error(`UberAdapter request failed with status ${response.status}`);
    }

    const html = await response.text();
    const parser = new UberParser();
    return parser.parseFromHtml(html, this.careerUrl);
  }
}
