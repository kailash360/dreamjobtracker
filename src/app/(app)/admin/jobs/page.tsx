import { redirect } from "next/navigation";
import { PageHeader } from "@/components/layout/app-shell";
import { getAuthContext } from "@/lib/auth/session";
import { getDbClient } from "@/lib/db/client";

export default async function AdminJobsDebugPage() {
  const { isAdmin } = await getAuthContext();
  if (!isAdmin) {
    redirect("/login?next=/admin/jobs&error=Admin access requires email and password login.");
  }

  const db = getDbClient();
  const { data: jobs } = db
    ? await db
        .from("jobs")
        .select("id,title,raw_html,clean_text,normalized_json,embedding_text,updated_at")
        .order("updated_at", { ascending: false })
        .limit(20)
    : { data: [] };

  return (
    <>
      <PageHeader title="Jobs Debug" subtitle="Inspect raw HTML, cleaned text, normalized JSON, and embedding text." />
      <section className="grid">
        {(jobs ?? []).map((job) => (
          <article className="card" key={job.id as string}>
            <h3 style={{ marginBottom: 12 }}>{(job.title as string) || "Untitled job"}</h3>
            <p className="muted">Raw HTML</p>
            <pre className="table-wrap" style={{ whiteSpace: "pre-wrap", maxHeight: 180, overflow: "auto", padding: 8 }}>{(job.raw_html as string) || "-"}</pre>
            <p className="muted">Clean Text</p>
            <pre className="table-wrap" style={{ whiteSpace: "pre-wrap", maxHeight: 180, overflow: "auto", padding: 8 }}>{(job.clean_text as string) || "-"}</pre>
            <p className="muted">Normalized JSON</p>
            <pre className="table-wrap" style={{ whiteSpace: "pre-wrap", maxHeight: 180, overflow: "auto", padding: 8 }}>
              {job.normalized_json ? JSON.stringify(job.normalized_json, null, 2) : "-"}
            </pre>
            <p className="muted">Embedding Text</p>
            <pre className="table-wrap" style={{ whiteSpace: "pre-wrap", maxHeight: 180, overflow: "auto", padding: 8 }}>{(job.embedding_text as string) || "-"}</pre>
          </article>
        ))}
      </section>
    </>
  );
}
