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

function decodeHtmlEntities(input: string) {
  return input
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#39;/g, "'")
    .replace(/&quot;/gi, '"');
}

function stripHtmlTags(input: string) {
  let output = input;
  for (const tag of STRIP_TAGS) {
    const pairRegex = new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?<\\/${tag}>`, "gi");
    const singleRegex = new RegExp(`<${tag}\\b[^>]*\\/?>`, "gi");
    output = output.replace(pairRegex, " ").replace(singleRegex, " ");
  }

  return output
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>|<\/li>|<\/h[1-6]>/gi, "\n")
    .replace(/<li[^>]*>/gi, "- ")
    .replace(/<[^>]+>/g, " ");
}

export function cleanJobContent(rawHtml: string) {
  if (!rawHtml || !rawHtml.trim()) {
    return "";
  }

  // Some sources send escaped HTML (&lt;div&gt;...), others send raw tags.
  // Decode first, strip tags, decode again, then strip again to catch mixed payloads.
  let output = decodeHtmlEntities(rawHtml);
  output = stripHtmlTags(output);
  output = decodeHtmlEntities(output);
  output = stripHtmlTags(output);
  output = output.replace(/\r/g, "\n");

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
