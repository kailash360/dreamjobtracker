type Option = {
  key: string;
  label: string;
};

const NON_TECH_ROLE_FAMILIES = new Set([
  "sales",
  "marketing",
  "customer_support",
  "operations",
  "finance",
  "human_resources",
  "legal",
]);

export function withDomainSupportHint(options: Option[]) {
  return options.map((option) => ({
    ...option,
    label: NON_TECH_ROLE_FAMILIES.has(option.key)
      ? `${option.label} (Support planned later)`
      : option.label,
  }));
}

