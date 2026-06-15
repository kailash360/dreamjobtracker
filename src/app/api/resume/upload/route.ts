import { getAuthContext } from "@/lib/auth/session";
import { ensurePublicUser } from "@/lib/db/repositories/user-repo";
import { processResumeUpload } from "@/lib/pipeline/processing";
import { createSupabaseServerClient } from "@/lib/supabase/server";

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
    await ensurePublicUser({ id: user.id, email: user.email ?? null });
    const supabase = await createSupabaseServerClient();
    let resumeUrl: string | null = null;

    const safeFileName = file.name.replace(/[^\w.-]+/g, "-");
    const filePath = `${user.id}/${Date.now()}-${safeFileName}`;
    const { error: uploadError } = await supabase.storage
      .from("resumes")
      .upload(filePath, file, { contentType: "application/pdf", upsert: true });
    if (uploadError) {
      const message = uploadError.message.toLowerCase();
      const hint =
        message.includes("bucket") || message.includes("not found")
          ? "Storage bucket `resumes` is missing. Create it in Supabase Storage first."
          : message.includes("row-level security") || message.includes("policy")
            ? "Storage RLS blocked upload for bucket `resumes`. Apply migration `0005_resume_storage_policies.sql`."
          : uploadError.message;
      return Response.json({ success: false, error: hint }, { status: 500 });
    }
    const { data: publicData } = supabase.storage.from("resumes").getPublicUrl(filePath);
    resumeUrl = publicData.publicUrl ?? null;

    try {
      const result = await processResumeUpload(user.id, file, resumeUrl ?? undefined);
      return Response.json({
        success: true,
        profileId: result.profileId,
        parsed: result.parsed,
        resumeUrl,
      });
    } catch (parseError) {
      const profilePatch: Record<string, unknown> = {
        user_id: user.id,
        resume_url: resumeUrl,
        resume_parse_status: "failed",
        updated_at: new Date().toISOString(),
      };
      await supabase.from("profiles").upsert(profilePatch, { onConflict: "user_id" });
      return Response.json(
        {
          success: true,
          parsed: false,
          resumeUrl,
          warning: parseError instanceof Error ? parseError.message : "Resume stored, parsing failed",
        },
        { status: 200 },
      );
    }
  } catch (error) {
    return Response.json(
      { success: false, error: error instanceof Error ? error.message : "Failed to process resume" },
      { status: 500 },
    );
  }
}
