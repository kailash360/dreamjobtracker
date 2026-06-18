import type { ATSProvider } from "@/types/domain";
import type { CustomCompanyAdapter } from "./types";
import { DEShawAdapter } from "./custom/deshaw/DEShawAdapter";
import { IBMAdapter } from "./custom/ibm/IBMAdapter";
import { UberAdapter } from "./custom/uber/UberAdapter";

type CustomAdapterFactory = (careerUrl: string) => CustomCompanyAdapter;

const customAdapterRegistry: Record<string, CustomAdapterFactory> = {
  deshaw: (careerUrl) => new DEShawAdapter(careerUrl),
  ibm: (careerUrl) => new IBMAdapter(careerUrl),
  uber: (careerUrl) => new UberAdapter(careerUrl),
  google: (careerUrl) => new UberAdapter(careerUrl),
  microsoft: (careerUrl) => new UberAdapter(careerUrl),
  meta: (careerUrl) => new UberAdapter(careerUrl),
};

export const providerRegistry: Record<ATSProvider, string> = {
  greenhouse: "greenhouse",
  lever: "lever",
  ashby: "ashby",
  workday: "workday",
  custom: "custom",
};

export function getCustomAdapter(companyKey: string, careerUrl: string): CustomCompanyAdapter {
  const normalized = companyKey.trim().toLowerCase();
  const factory = customAdapterRegistry[normalized];
  if (!factory) {
    throw new Error(`No custom adapter registered for: ${companyKey}`);
  }
  return factory(careerUrl);
}
