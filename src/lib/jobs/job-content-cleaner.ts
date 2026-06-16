const STRIP_TAGS = ["img", "svg", "script", "style", "iframe"];

const NOISE_PATTERNS = [
  /about\s+us[\s\S]{0,800}/gi,
  /benefits[\s\S]{0,1200}/gi,
  /hiring\s+process[\s\S]{0,1000}/gi,
  /equal\s+opportunity[\s\S]{0,1200}/gi,
  /diversity[\s\S]{0,1200}/gi,
  /company\s+overview[\s\S]{0,1000}/gi,
  /application\s+instructions[\s\S]{0,1000}/gi,
];

export function cleanJobContent(rawHtml: string) {
  if (!rawHtml || !rawHtml.trim()) {
    return "";
  }

  let output = rawHtml;
  for (const tag of STRIP_TAGS) {
    const pairRegex = new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?<\\/${tag}>`, "gi");
    const singleRegex = new RegExp(`<${tag}\\b[^>]*\\/?>`, "gi");
    output = output.replace(pairRegex, " ").replace(singleRegex, " ");
  }

  output = output
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>|<\/li>|<\/h[1-6]>/gi, "\n")
    .replace(/<li[^>]*>/gi, "- ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/\r/g, "\n");

  for (const pattern of NOISE_PATTERNS) {
    output = output.replace(pattern, " ");
  }

  return output
    .split("\n")
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join("\n")
    .trim();
}
