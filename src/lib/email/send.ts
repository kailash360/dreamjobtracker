import nodemailer from "nodemailer";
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
  if (!runtime.integrations.smtp) {
    return { id: `mock-${Date.now()}`, status: "mocked" as const };
  }

  const port = Number(process.env.SMTP_PORT ?? "587");
  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });

  const result = await transporter.sendMail({
    from: process.env.SMTP_FROM,
    to: payload.to,
    subject: `New Match: ${payload.company} - ${payload.role}`,
    text: `Company: ${payload.company}
Role: ${payload.role}
Match Score: ${payload.matchScore}
Explanation: ${payload.explanation}
Apply: ${payload.applyLink}`,
  });

  return { id: result.messageId ?? null, status: "sent" as const };
}
