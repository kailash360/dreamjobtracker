type FormatDateTimeOptions = Intl.DateTimeFormatOptions & {
  locale?: string | string[];
};

/**
 * Format date/time in 12-hour style and enforce uppercase AM/PM.
 */
export function formatDateTime12Hour(
  value: string | number | Date,
  options: FormatDateTimeOptions = {},
) {
  const { locale, ...intlOptions } = options;
  const formatted = new Intl.DateTimeFormat(locale, {
    hour12: true,
    ...intlOptions,
  }).format(new Date(value));
  return formatted.replace(/\bam\b/g, "AM").replace(/\bpm\b/g, "PM");
}
