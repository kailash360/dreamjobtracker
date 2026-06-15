import { createAndNormalizeJob } from "@/lib/pipeline/processing";

export async function POST(request: Request) {
  const payload = (await request.json()) as {
    companyId?: string;
    title?: string;
    description?: string;
    applyUrl?: string;
    location?: string;
    postedAt?: string;
    sourceProvider?: string;
    externalJobId?: string;
    rawJson?: Record<string, unknown>;
  };

  if (!payload.companyId || !payload.title || !payload.description || !payload.applyUrl) {
    return Response.json(
      { success: false, error: "companyId, title, description and applyUrl are required" },
      { status: 400 },
    );
  }

  try {
    const job = await createAndNormalizeJob({
      companyId: payload.companyId,
      title: payload.title,
      description: payload.description,
      applyUrl: payload.applyUrl,
      location: payload.location,
      postedAt: payload.postedAt,
      sourceProvider: payload.sourceProvider,
      externalJobId: payload.externalJobId,
      rawJson: payload.rawJson,
    });
    return Response.json({ success: true, job });
  } catch (error) {
    return Response.json(
      { success: false, error: error instanceof Error ? error.message : "Failed to ingest job" },
      { status: 500 },
    );
  }
}
