import { Resend } from "resend";
import { getRuntimeConfig } from "@/lib/runtime/config";

export interface JobNotificationPayload {
  to: string;
  company: string;
  role: string;
  matchScore: number;
  explanation: string;
  applyLink: string;
}

export async function sendJobNotification(payload: JobNotificationPayload) {
  const runtime = getRuntimeConfig();
  if (!runtime.integrations.resend) {
    return { id: `mock-${Date.now()}`, status: "mocked" as const };
  }

  const resend = new Resend(process.env.RESEND_API_KEY);
  const result = await resend.emails.send({
    from: "DreamJobTracker <noreply@dreamjobtracker.app>",
    to: [payload.to],
    subject: `New Match: ${payload.company} - ${payload.role}`,
    text: `Company: ${payload.company}
Role: ${payload.role}
Match Score: ${payload.matchScore}
Explanation: ${payload.explanation}
Apply: ${payload.applyLink}`,
  });

  return { id: result.data?.id ?? null, status: result.error ? "failed" : "sent" };
}
