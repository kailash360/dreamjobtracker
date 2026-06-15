import { getAuthContext } from "@/lib/auth/session";
import { listSavedJobs, saveJob } from "@/lib/db/repositories/job-repo";

export async function GET() {
  const { user } = await getAuthContext();
  if (!user) {
    return Response.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }
  const savedJobs = await listSavedJobs(user.id);
  return Response.json({ success: true, savedJobs });
}

export async function POST(request: Request) {
  const { user } = await getAuthContext();
  if (!user) {
    return Response.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }
  const payload = (await request.json()) as { jobId?: string; status?: "saved" | "applied" | "interviewing" | "offer" | "rejected" };
  if (!payload.jobId) {
    return Response.json({ success: false, error: "jobId is required" }, { status: 400 });
  }
  const saved = await saveJob(user.id, payload.jobId, payload.status ?? "saved");
  return Response.json({ success: true, saved });
}
