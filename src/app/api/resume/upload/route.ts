import { getAuthContext } from "@/lib/auth/session";
import { processResumeUpload } from "@/lib/pipeline/processing";

export async function POST(request: Request) {
  const { user } = await getAuthContext();
  if (!user) {
    return Response.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  const formData = await request.formData();
  const file = formData.get("file");

  if (!(file instanceof File)) {
    return Response.json({ success: false, error: "File is required" }, { status: 400 });
  }

  try {
    const result = await processResumeUpload(user.id, file);
    return Response.json({
      success: true,
      profileId: result.profileId,
      parsed: result.parsed,
    });
  } catch (error) {
    return Response.json(
      { success: false, error: error instanceof Error ? error.message : "Failed to process resume" },
      { status: 500 },
    );
  }
}
