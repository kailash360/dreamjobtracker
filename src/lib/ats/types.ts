import type { ATSProvider } from "@/types/domain";

export interface ATSConnectorContext {
  companyId: string;
  careerUrl: string;
  companyName?: string;
  adapterKey?: string;
}

export interface ATSJobRecord {
  externalJobId: string;
  title: string;
  location: string | null;
  description: string;
  applyUrl: string;
  postedAt: string | null;
  rawJson: Record<string, unknown>;
}

export interface ConnectorSyncResult {
  jobs: ATSJobRecord[];
  status: "success" | "fallback";
}

export interface ATSConnector {
  provider: ATSProvider;
  syncJobs(context: ATSConnectorContext): Promise<ConnectorSyncResult>;
}
