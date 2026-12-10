import { feet } from "./tides.js";

/** @typedef {{ stationId: string, start: string, observed: number[], predicted: number[] }} IsabelData */

const hourMs = 3_600_000;
const dates = new Intl.DateTimeFormat("en-US", {
  month: "short", day: "numeric", timeZone: "UTC",
});
const hours = new Intl.DateTimeFormat("en-US", {
  hour: "numeric", minute: "2-digit", timeZone: "UTC",
});

/** @param {IsabelData} event @param {number} threshold @param {(date: Date) => void} openPeakDay */
function renderIsabel(event, threshold, openPeakDay) {
  const { observed, predicted, start } = event;
  // NOAA's timestamps are wall-clock EST. Keep that clock time for labels and calendar dates.
  const midnight = Date.parse(`${start}T00:00:00Z`);
  /** @param {number} index */
  const timeAt = (index) => new Date(midnight + index * hourMs);
  const crossing = observed.findIndex((level) => level >= threshold);
  const peak = observed.indexOf(Math.max(...observed));
  if (crossing < 1 || peak < 0 || observed.length !== predicted.length
    || !Number.isFinite(midnight)) throw new Error("Incomplete Isabel chart data");

  const plot = document.querySelector("#isabel-plot");
  const slider = document.querySelector("#isabel-hour");
  const reading = document.querySelector("#isabel-reading");
  if (!plot || !(slider instanceof HTMLInputElement) || !reading) {
    throw new Error("Missing Isabel chart controls");
  }

  const left = 36, right = 456, top = 17, bottom = 185;
  const tick = 2_000;
  const ceiling = Math.ceil(Math.max(threshold, ...observed, ...predicted) / tick) * tick;
  const floor = Math.floor(Math.min(threshold, ...observed, ...predicted) / tick) * tick;
  const last = observed.length - 1;
  /** @param {number} index */
  const x = (index) => left + index * (right - left) / last;
  /** @param {number} level */
  const y = (level) => top + (ceiling - level) * (bottom - top) / (ceiling - floor);
  /** @param {number[]} values */
  const points = (values) => values.map((level, index) => `${x(index)},${y(level)}`).join(" ");

  const grid = Array.from({ length: 1 + (ceiling - floor) / tick }, (_, index) => {
    const level = floor + index * tick;
    return `<line class="isabel-grid" x1="${left}" x2="${right}" y1="${y(level)}" y2="${y(level)}"/>
      <text x="${left - 8}" y="${y(level)}" text-anchor="end" dominant-baseline="middle">${level / 1_000}</text>`;
  }).join("");
  const days = Array.from({ length: observed.length / 24 }, (_, index) => index * 24);
  const ticks = days.map((index) => `<text x="${x(index)}" y="209" text-anchor="${index === 0 ? "start" : "middle"}">${dates.format(timeAt(index))}</text>`).join("");
  const thresholdY = y(threshold);
  const observedPoints = points(observed);
  plot.innerHTML = `<svg viewBox="0 0 476 220" role="img" aria-label="Hourly observed and predicted water levels. Shading marks where observations reached flood level. Use the hour slider for values.">
    <defs><clipPath id="isabel-flood-area"><rect x="${left}" y="${top}" width="${right - left}" height="${thresholdY - top}"/></clipPath></defs>
    ${grid}${ticks}
    <polygon class="isabel-flood-area" clip-path="url(#isabel-flood-area)" points="${left},${bottom} ${observedPoints} ${right},${bottom}"/>
    <line class="isabel-line isabel-threshold" x1="${left}" x2="${right}" y1="${thresholdY}" y2="${thresholdY}"/>
    <polyline class="isabel-line isabel-predicted" points="${points(predicted)}"/>
    <polyline class="isabel-line isabel-observed" points="${observedPoints}"/>
    <g id="isabel-cursor">
      <line class="isabel-focus" y1="${top}" y2="${bottom}"/>
      <circle class="isabel-observed" id="isabel-dot-observed" r="4"/>
      <circle class="isabel-predicted" id="isabel-dot-predicted" r="4"/>
    </g>
  </svg>`;
  const cursor = plot.querySelector("#isabel-cursor");
  const observedDot = plot.querySelector("#isabel-dot-observed");
  const predictedDot = plot.querySelector("#isabel-dot-predicted");
  const thresholdLabel = document.querySelector("#isabel-threshold");
  if (thresholdLabel) thresholdLabel.textContent = `Minor flood threshold (${feet(threshold)} ft)`;
  slider.max = String(last);

  const stops = [
    { button: document.querySelector("#isabel-before"), index: crossing - 1 },
    { button: document.querySelector("#isabel-crossing"), index: crossing },
    { button: document.querySelector("#isabel-peak"), index: peak },
  ];

  /** @param {number} index */
  const selectHour = (index) => {
    const observedLevel = observed[index];
    const predictedLevel = predicted[index];
    const gap = observedLevel - predictedLevel;
    const time = timeAt(index);
    const label = `${dates.format(time)}, ${hours.format(time)} EST`;
    const floodStatus = observedLevel >= threshold ? "Reached flood level" : "Below flood level";
    const comparison = gap === 0 ? "matches the prediction"
      : `${feet(Math.abs(gap))} ft ${gap > 0 ? "above" : "below"} the prediction`;
    cursor?.setAttribute("transform", `translate(${x(index)} 0)`);
    observedDot?.setAttribute("cy", String(y(observedLevel)));
    predictedDot?.setAttribute("cy", String(y(predictedLevel)));
    slider.value = String(index);
    slider.setAttribute("aria-valuetext", label);
    reading.textContent = `${label} · Observed ${feet(observedLevel)} ft, predicted ${feet(predictedLevel)} ft. ${floodStatus}. Observed water ${comparison}.`;
    for (const stop of stops) {
      stop.button?.setAttribute("aria-pressed", String(stop.index === index));
    }
  };

  for (const stop of stops) {
    stop.button?.addEventListener("click", () => selectHour(stop.index));
  }
  slider.addEventListener("input", () => selectHour(slider.valueAsNumber));
  document.querySelector("#isabel-calendar")?.addEventListener("click", () => openPeakDay(timeAt(peak)));
  selectHour(crossing - 1);
}

/** @param {import("./tides.js").Station[]} stations @param {(stationId: string, date: Date) => void} openPeakDay */
export async function initIsabel(stations, openPeakDay) {
  const status = document.querySelector("#isabel-loading");
  const story = document.querySelector("#isabel-story");
  if (!status || !story) return;
  try {
    const response = await fetch("./data/isabel.json");
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    /** @type {IsabelData} */
    const event = await response.json();
    const station = stations.find(({ id }) => id === event.stationId);
    if (!station) throw new Error("Missing Isabel gauge");
    renderIsabel(event, station.thresholds.minor, (date) => openPeakDay(station.id, date));
    story.removeAttribute("hidden");
    status.setAttribute("hidden", "");
  } catch (error) {
    console.error(error);
    status.textContent = "The hourly Isabel chart could not load. The historical flood explorer is available below.";
  }
}
