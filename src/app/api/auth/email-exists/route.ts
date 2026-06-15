import { isRegisteredEmail } from "@/lib/auth/admin";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const email = searchParams.get("email");
  if (!email) {
    return Response.json({ success: false, error: "email is required" }, { status: 400 });
  }

  try {
    const exists = await isRegisteredEmail(email);
    return Response.json({ success: true, exists, checked: exists !== null });
  } catch (error) {
    return Response.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Unable to verify email",
      },
      { status: 500 },
    );
  }
}
