import { getDbClientOrThrow } from "@/lib/db/client";

export interface CandidateRetriever {
  getCandidates(companyId: string): Promise<string[]>;
}

export class CompanySubscribersRetriever implements CandidateRetriever {
  async getCandidates(companyId: string): Promise<string[]> {
    const db = getDbClientOrThrow();
    const { data, error } = await db.from("user_companies").select("user_id").eq("company_id", companyId);
    if (error) throw error;
    return [...new Set((data ?? []).map((row) => row.user_id).filter(Boolean))];
  }
}
