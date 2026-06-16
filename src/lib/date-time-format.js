/**
 * Format date/time in 12-hour style and enforce uppercase AM/PM.
 *
 * @param {string | number | Date} value
 * @param {Intl.DateTimeFormatOptions & { locale?: string | string[] }} [options]
 */
export function formatDateTime12Hour(value, options = {}) {
  const { locale, ...intlOptions } = options;
  const formatted = new Intl.DateTimeFormat(locale, {
    hour12: true,
    ...intlOptions,
  }).format(new Date(value));
  return formatted.replace(/\bam\b/g, "AM").replace(/\bpm\b/g, "PM");
}
