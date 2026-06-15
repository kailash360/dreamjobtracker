export interface RawJob {
  externalId: string;
  title: string;
  location: string | null;
  department?: string | null;
  description: string;
  applyUrl: string;
  postedAt?: string | null;
  rawJson?: Record<string, unknown>;
}

export interface NormalizedJob {
  externalId: string;
  title: string;
  location: string;
  department?: string;
  description: string;
  applyUrl: string;
  postedAt?: Date;
}

export interface SyncResult {
  jobs: RawJob[];
  status: "success" | "partial" | "failed";
  errors?: string[];
}

export interface JobProvider {
  syncJobs(companyId: string): Promise<SyncResult>;
}

export interface CustomCompanyAdapter {
  fetchJobs(): Promise<RawJob[]>;
}
