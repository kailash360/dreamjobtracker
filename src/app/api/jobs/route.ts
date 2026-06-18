import { listJobsPage } from "@/lib/db/repositories/job-repo";
import { listCompanies, searchCompanies } from "@/lib/db/repositories/company-repo";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q");
  const company = searchParams.get("company");
  const companyIdsParam = searchParams.get("companyIds");
  const companyQuery = searchParams.get("companyQuery");
  const location = searchParams.get("location");
  const experience = searchParams.get("experience");
  const score = Number(searchParams.get("score") ?? "");
  const minScore = Number.isFinite(score) ? score : null;
  const rawOffset = Number(searchParams.get("offset") ?? 0);
  const offset = Number.isFinite(rawOffset) && rawOffset > 0 ? rawOffset : 0;
  const rawLimit = Number(searchParams.get("limit") ?? 0);
  const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 24) : 6;

  const textFilter = q && q.trim().length > 0 ? q.trim().toLowerCase() : null;
  const companyQueryFilter = companyQuery && companyQuery.trim().length >= 2 ? companyQuery.trim() : null;
  const companyIds = companyIdsParam
    ? companyIdsParam
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean)
    : company && company.trim().length > 0
      ? [company.trim()]
      : [];
  const locationFilter = location && location.trim().length > 0 ? location.trim().toLowerCase() : null;
  const experienceFilter = experience && experience.trim().length > 0 ? experience.trim() : null;

  if (companyQueryFilter) {
    const companies = await searchCompanies(companyQueryFilter);
    return Response.json({
      success: true,
      filters: { companyQuery: companyQueryFilter },
      companyOptions: companies.slice(0, 6).map((item) => ({ id: item.id, name: item.name })),
      jobs: [],
      totalCount: 0,
    });
  }

  const allCompanies = await listCompanies(500);
  const dbMatchedCompanyIds =
    textFilter && textFilter.length >= 2 ? (await searchCompanies(textFilter)).map((company) => company.id) : [];
  const mergedCompanyIds = [...new Set([...companyIds, ...dbMatchedCompanyIds])];

  const { jobs, totalCount, hasMore } = await listJobsPage({
    search: textFilter,
    companyIds: mergedCompanyIds,
    location: location && location.trim().length > 0 ? location.trim() : null,
    experience: experienceFilter,
    score: minScore,
    offset,
    limit,
  });

  return Response.json({
    success: true,
    filters: {
      q: textFilter,
      companyIds: mergedCompanyIds,
      location: locationFilter,
      experience: experienceFilter,
      score: minScore,
    },
    jobs,
    totalCount,
    hasMore,
    offset,
    limit,
    companyOptions: allCompanies.slice(0, 6).map((item) => ({ id: item.id, name: item.name })),
  });
}
