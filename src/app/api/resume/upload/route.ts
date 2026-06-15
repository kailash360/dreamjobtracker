import { getAuthContext } from "@/lib/auth/session";
import { processResumeUpload } from "@/lib/pipeline/processing";
import { getDbClient } from "@/lib/db/client";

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
  const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
  if (!isPdf) {
    return Response.json({ success: false, error: "Only PDF files are supported." }, { status: 400 });
  }

  try {
    const db = getDbClient();
    let resumeUrl: string | null = null;

    if (db) {
      await db.storage.createBucket("resumes", {
        public: true,
        fileSizeLimit: 10 * 1024 * 1024,
      }).catch(() => null);

      const filePath = `${user.id}/${Date.now()}-${file.name.replace(/\s+/g, "-")}`;
      const arrayBuffer = await file.arrayBuffer();
      const { error: uploadError } = await db.storage
        .from("resumes")
        .upload(filePath, arrayBuffer, { contentType: "application/pdf", upsert: true });
      if (uploadError) {
        throw uploadError;
      }
      const { data: publicData } = db.storage.from("resumes").getPublicUrl(filePath);
      resumeUrl = publicData.publicUrl;
    }

    const result = await processResumeUpload(user.id, file, resumeUrl ?? undefined);
    return Response.json({
      success: true,
      profileId: result.profileId,
      parsed: result.parsed,
      resumeUrl,
    });
  } catch (error) {
    return Response.json(
      { success: false, error: error instanceof Error ? error.message : "Failed to process resume" },
      { status: 500 },
    );
  }
}
