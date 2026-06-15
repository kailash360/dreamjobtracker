export type UUID = string;

export type PlanName = "free" | "pro" | "premium" | "enterprise";

export interface User {
  id: UUID;
  email: string;
  createdAt: string;
}

export interface Profile {
  id: UUID;
  userId: UUID;
  fullName: string | null;
  currentRole: string | null;
  yearsOfExperience: number | null;
  preferredRoles: string[];
  preferredLocations: string[];
  resumeUrl: string | null;
  resumeJson: Record<string, unknown> | null;
  createdAt: string;
}

export interface Plan {
  id: UUID;
  name: PlanName;
  monthlyPrice: number;
  yearlyPrice: number;
  maxCompanies: number;
  maxNotifications: number;
  aiMatchingEnabled: boolean;
  isActive: boolean;
}

export interface Company {
  id: UUID;
  name: string;
  atsProvider: ATSProvider;
  providerType?: ATSProvider;
  providerConfig?: Record<string, unknown>;
  syncIntervalMinutes?: number;
  lastSyncAt?: string | null;
  careerUrl: string;
  isActive: boolean;
}

export interface Job {
  id: UUID;
  companyId: UUID;
  title: string;
  location: string;
  description: string;
  applyUrl: string;
  postedAt: string;
  rawJson: Record<string, unknown>;
  normalizedJson: Record<string, unknown> | null;
}

export interface Notification {
  id: UUID;
  userId: UUID;
  jobId: UUID;
  status: "pending" | "sent" | "failed";
  sentAt: string | null;
}

export type ATSProvider = "greenhouse" | "lever" | "ashby" | "workday" | "custom";
