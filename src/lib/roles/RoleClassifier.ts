import { ENGINEERING_NEGATIVE_KEYWORDS } from "./RoleNegativeKeywords";

export const ROLE_FAMILIES = [
  "software_engineering",
  "frontend_engineering",
  "backend_engineering",
  "fullstack_engineering",
  "mobile_engineering",
  "data_engineering",
  "machine_learning",
  "devops",
  "sre",
  "security",
  "qa",
  "product_management",
  "design",
  "sales",
  "marketing",
  "customer_support",
  "operations",
  "finance",
  "human_resources",
  "legal",
] as const;

export type RoleFamily = (typeof ROLE_FAMILIES)[number];

export type RoleClassification = {
  roleFamily: RoleFamily;
  roleSubfamily?: string;
  confidence: number;
};

type Rule = {
  family: RoleFamily;
  subfamily?: string;
  keywords: string[];
  confidence: number;
};

const ROLE_RULES: Rule[] = [
  { family: "backend_engineering", subfamily: "java_backend", keywords: ["backend", "spring", "java", "api", "server"], confidence: 0.94 },
  { family: "frontend_engineering", subfamily: "web_frontend", keywords: ["frontend", "react", "angular", "vue", "ui"], confidence: 0.94 },
  { family: "fullstack_engineering", subfamily: "fullstack", keywords: ["full stack", "fullstack", "mern", "mean"], confidence: 0.92 },
  { family: "mobile_engineering", subfamily: "mobile", keywords: ["android", "ios", "react native", "flutter", "mobile"], confidence: 0.94 },
  { family: "data_engineering", subfamily: "data_platform", keywords: ["data engineer", "etl", "spark", "airflow", "warehouse"], confidence: 0.93 },
  { family: "machine_learning", subfamily: "ml_ai", keywords: ["machine learning", "ml engineer", "ai engineer", "nlp", "llm"], confidence: 0.94 },
  { family: "devops", subfamily: "platform_devops", keywords: ["devops", "ci/cd", "kubernetes", "terraform", "infrastructure"], confidence: 0.93 },
  { family: "sre", subfamily: "site_reliability", keywords: ["sre", "site reliability", "reliability engineer"], confidence: 0.95 },
  { family: "security", subfamily: "security_engineering", keywords: ["security engineer", "application security", "infosec", "cybersecurity"], confidence: 0.94 },
  { family: "qa", subfamily: "quality_assurance", keywords: ["qa", "quality assurance", "sdet", "test automation"], confidence: 0.93 },
  { family: "product_management", subfamily: "product", keywords: ["product manager", "product management", "pm"], confidence: 0.93 },
  { family: "design", subfamily: "ux_ui", keywords: ["designer", "ux", "ui", "product design"], confidence: 0.92 },
  { family: "sales", subfamily: "sales", keywords: ["sales", "account executive", "business development", "sdr", "bdr"], confidence: 0.95 },
  { family: "marketing", subfamily: "marketing", keywords: ["marketing", "growth", "seo", "performance marketing"], confidence: 0.93 },
  { family: "customer_support", subfamily: "support", keywords: ["customer support", "customer success", "service agent", "call center"], confidence: 0.95 },
  { family: "operations", subfamily: "operations", keywords: ["operations", "program operations", "business operations"], confidence: 0.9 },
  { family: "finance", subfamily: "finance", keywords: ["finance", "accounting", "fp&a", "treasury", "audit"], confidence: 0.93 },
  { family: "human_resources", subfamily: "hr", keywords: ["human resources", "hr", "recruiter", "talent acquisition"], confidence: 0.94 },
  { family: "legal", subfamily: "legal", keywords: ["legal", "counsel", "attorney", "compliance lawyer"], confidence: 0.93 },
];

function normalize(input: string) {
  return input.toLowerCase().replace(/[^a-z0-9\s/+.-]/g, " ").replace(/\s+/g, " ").trim();
}

export function classifyRoleTitle(title: string): RoleClassification {
  const text = normalize(title);
  if (!text) {
    return { roleFamily: "software_engineering", confidence: 0.2 };
  }

  let best: RoleClassification | null = null;
  for (const rule of ROLE_RULES) {
    const matches = rule.keywords.filter((keyword) => text.includes(keyword)).length;
    if (matches === 0) continue;
    const score = Math.min(1, rule.confidence + matches * 0.01);
    if (!best || score > best.confidence) {
      best = {
        roleFamily: rule.family,
        roleSubfamily: rule.subfamily,
        confidence: Number(score.toFixed(2)),
      };
    }
  }

  if (best) return best;

  if (/\b(engineer|developer|software|platform)\b/.test(text)) {
    return { roleFamily: "software_engineering", roleSubfamily: "general_software", confidence: 0.75 };
  }
  if (/\b(support|success|service)\b/.test(text)) {
    return { roleFamily: "customer_support", roleSubfamily: "support", confidence: 0.74 };
  }
  if (/\b(sales|account executive|business development)\b/.test(text)) {
    return { roleFamily: "sales", roleSubfamily: "sales", confidence: 0.76 };
  }

  return { roleFamily: "software_engineering", roleSubfamily: "general_software", confidence: 0.35 };
}

export function hasEngineeringNegativeKeyword(title: string) {
  const text = normalize(title);
  return ENGINEERING_NEGATIVE_KEYWORDS.some((keyword) => text.includes(keyword));
}

export function toRoleFamilyLabel(family: string) {
  return family
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

