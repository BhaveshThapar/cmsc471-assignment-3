/** @typedef {"minor" | "moderate" | "major"} Level */

/**
 * @typedef {{
 *   id: string,
 *   name: string,
 *   lon: number,
 *   lat: number,
 *   mapPoint: number[],
 *   mhhwEpoch: string,
 *   thresholds: Record<Level, number>,
 *   years: Record<string, (number | null)[]>
 * }} Station
 */

/**
 * @typedef {{
 *   retrieved: string,
 *   firstYear: number,
 *   lastYear: number,
 *   sourceReadings: number,
 *   stations: Station[],
 *   coastlines: string[]
 * }} Dataset
 */

/** @type {Level[]} */
export const levels = ["minor", "moderate", "major"];
export const dayMs = 86_400_000;
const dateFormat = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

/** @param {number} year @param {number} index */
export function dayAt(year, index) {
  return new Date(Date.UTC(year, 0, index + 1));
}

/** @param {Date} date */
export function dateIndex(date) {
  return (date.getTime() - Date.UTC(date.getUTCFullYear(), 0, 1)) / dayMs;
}

/** @param {Date} date */
export function dateLabel(date) {
  return dateFormat.format(date);
}

/** @param {number} value */
export function feet(value) {
  return (value / 1_000).toFixed(value % 10 === 0 ? 2 : 3).replace("-", "−");
}

/** @param {(number | null)[]} days @param {number} threshold */
export function summarize(days, threshold) {
  let count = 0;
  let gaps = 0;
  let peakIndex = -1;
  let peak = -Infinity;
  days.forEach((reading, index) => {
    if (reading === null) {
      gaps += 1;
      return;
    }
    if (reading >= threshold) count += 1;
    if (reading > peak) {
      peak = reading;
      peakIndex = index;
    }
  });
  return { count, gaps, peakIndex, peak: peakIndex === -1 ? null : peak };
}

/** @param {number | null} reading @param {number} threshold */
export function category(reading, threshold) {
  if (reading === null) return "missing";
  if (reading >= threshold) return "reached";
  return reading >= threshold - 500 ? "near" : "below";
}

/** @param {number} maximum */
export function axisStep(maximum) {
  if (maximum <= 4) return 1;
  const target = maximum / 4;
  return [2, 5, 10, 15, 20, 25, 50, 100].find((step) => step >= target)
    ?? Math.ceil(target);
}
