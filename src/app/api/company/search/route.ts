import { searchCompanies } from "@/lib/db/repositories/company-repo";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const query = searchParams.get("q") ?? "";
  const companies = await searchCompanies(query);
  return Response.json({ success: true, companies });
}
