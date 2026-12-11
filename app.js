import { axisStep, category, dateIndex, dateLabel, dayAt, dayMs, feet, levels, summarize } from "./tides.js";
import { initIsabel } from "./isabel.js";

/** @param {string} id */
function element(id) {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Missing element: ${id}`);
  return node;
}

/** @param {string} text */
function titleCase(text) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** @param {number} value */
function dayCount(value) {
  return `${value} ${value === 1 ? "day" : "days"}`;
}

/** @param {number} reading @param {number} threshold */
function thresholdDistance(reading, threshold) {
  const difference = reading - threshold;
  if (difference === 0) return "exactly at the threshold";
  return `${feet(Math.abs(difference))} ft ${difference > 0 ? "above" : "below"} the threshold`;
}

/** @param {number | null} reading @param {number} threshold */
function dayDetail(reading, threshold) {
  if (reading === null) return "Incomplete hourly record";
  return `${feet(reading)} ft relative to MHHW, ${thresholdDistance(reading, threshold)}`;
}

/** @param {import("./tides.js").Dataset} data */
function init(data) {
  const years = Array.from(
    { length: data.lastYear - data.firstYear + 1 },
    (_, index) => data.firstYear + index,
  );
  const annual = data.stations.map((station) => levels.map((level) =>
    years.map((year) => summarize(station.years[year], station.thresholds[level])),
  ));
  const steps = levels.map((_, index) =>
    axisStep(Math.max(...annual.flatMap((station) =>
      station[index].map((year) => year.count),
    ))),
  );
  const stationControls = element("stations");
  const thresholdControls = element("thresholds");
  const yearControls = element("years");
  const yearLabels = element("year-labels");
  element("annual-chart").style.setProperty("--year-count", String(years.length));
  const calendar = element("calendar");
  const map = element("map");
  const dateNode = element("date");
  const previousNode = element("previous");
  const nextNode = element("next");
  if (!(dateNode instanceof HTMLInputElement)
    || !(previousNode instanceof HTMLButtonElement)
    || !(nextNode instanceof HTMLButtonElement)) throw new Error("Missing date controls");
  const dateInput = dateNode;
  const previous = previousNode;
  const next = nextNode;

  const start = dayAt(data.firstYear, 0);
  const end = dayAt(data.lastYear + 1, -1);
  const state = { stationIndex: 1, levelIndex: 0, year: 2024, day: 9 };

  const monthFormat = new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" });
  const labelPositions = [[226, 145], [258, 221], [25, 286], [255, 644]];
  const mapMarkup = data.stations.map((station, index) => {
    const [x, y] = station.mapPoint;
    const [labelX, labelY] = labelPositions[index];
    const lineEnd = labelX < x ? labelX + 35 : labelX - 8;
    return `<g class="map-station" data-station="${index}">
      <path d="M${x} ${y} L${lineEnd} ${labelY - 5}"/>
      <circle class="map-hit" cx="${x}" cy="${y}" r="22"/>
      <circle class="map-dot" cx="${x}" cy="${y}" r="8"/>
      <text x="${labelX}" y="${labelY}">${station.name}</text>
    </g>`;
  }).join("");
  map.innerHTML = `<svg viewBox="-65 91 720 600" role="img" aria-label="Map of tide gauges in Baltimore, Annapolis, Washington DC, and Sewells Point, Virginia.">
    <rect x="-65" y="91" width="720" height="600" class="map-water"/>
    <g class="map-land">${data.coastlines.map((path) => `<path d="${path}"/>`).join("")}</g>
    <text class="map-label" x="8" y="365">Virginia</text>
    <text class="map-label" x="344" y="134">Maryland</text>
    <text class="map-label" x="465" y="538">Atlantic Ocean</text>
    <text class="map-label" x="221" y="405" transform="rotate(77 221 405)">Chesapeake Bay</text>
    ${mapMarkup}
  </svg>`;
  stationControls.innerHTML = data.stations.map((station, index) =>
    `<button type="button" data-station="${index}" aria-pressed="false">${station.name}</button>`,
  ).join("");

  function renderOverview() {
    const { stationIndex, levelIndex, year } = state;
    const station = data.stations[stationIndex];
    const level = levels[levelIndex];
    const threshold = station.thresholds[level];
    const values = annual[stationIndex][levelIndex];
    const summary = values[year - data.firstYear];
    const step = steps[levelIndex];
    const top = step * 4;
    const description = summary.gaps
      ? `${dayCount(summary.gaps)} incomplete`
      : "Complete daily coverage";
    const stationLink = element("station-context");
    stationLink.textContent = `${station.name} / NOAA ${station.id}`;
    stationLink.setAttribute("href", `https://tidesandcurrents.noaa.gov/stationhome.html?id=${station.id}`);
    element("annual-caption").textContent = `Days per year at or above the ${level} flood threshold (${feet(threshold)} ft), ${station.name}, ${data.firstYear}–${data.lastYear}`;
    element("year-summary").innerHTML = `<strong>${dayCount(summary.count)}</strong>
      at or above ${level} flood level in ${year}. ${description}.`;

    for (const button of stationControls.querySelectorAll("button")) {
      button.setAttribute("aria-pressed", String(Number(button.dataset.station) === stationIndex));
    }
    for (const point of map.querySelectorAll("[data-station]")) {
      point.classList.toggle("active", Number(point.getAttribute("data-station")) === stationIndex);
    }
    for (const [index, button] of [...thresholdControls.querySelectorAll("button")].entries()) {
      button.setAttribute("aria-pressed", String(index === levelIndex));
      const amount = button.querySelector("span");
      if (amount) amount.textContent = `${feet(station.thresholds[levels[index]])} ft`;
    }
    element("y-axis").innerHTML = [4, 3, 2, 1, 0].map((tick) =>
      `<span style="--from-top:${(4 - tick) * 25}%">${tick * step}</span>`,
    ).join("");
    yearControls.innerHTML = years.map((value, index) => {
      const { count, gaps } = values[index];
      const selected = value === year;
      const label = `${value}: ${dayCount(count)} at or above ${level} flood level${gaps ? `, ${dayCount(gaps)} incomplete` : ""}`;
      return `<button type="button" data-year="${value}" tabindex="${selected ? 0 : -1}"
          aria-pressed="${selected}" aria-label="${label}" title="${label}" class="${gaps ? "partial" : ""}">
        <span class="bar" style="--bar-height:${count * 100 / top}%"></span>
      </button>`;
    }).join("");
    const ticks = new Set([2000, 2005, 2010, 2015, 2020, 2025]);
    yearLabels.innerHTML = years.map((value, index) =>
      ticks.has(value) ? `<span style="grid-column:${index + 1}">${value}</span>` : "",
    ).join("");
  }

  function renderCalendar() {
    const { stationIndex, levelIndex, year } = state;
    const station = data.stations[stationIndex];
    const level = levels[levelIndex];
    const threshold = station.thresholds[level];
    const days = station.years[year];
    const { peak, peakIndex } = annual[stationIndex][levelIndex][year - data.firstYear];
    element("daily-title").textContent = `Highest water level each day, ${station.name}, ${year}`;
    element("daily-context").textContent = `Colors compare each day’s highest reading with the ${level} flood threshold (${feet(threshold)} ft relative to MHHW).`;
    element("legend-threshold").textContent = `${level} threshold`;
    element("daily-lead").textContent = peak === null
      ? "There are no complete days in the selected year."
      : `The highest measured day reached ${feet(peak)} ft relative to local MHHW on ${dateLabel(dayAt(year, peakIndex))}. Select a day to look closer.`;

    calendar.innerHTML = Array.from({ length: 12 }, (_, month) => {
      const first = new Date(Date.UTC(year, month, 1));
      const begin = dateIndex(first);
      const finish = dateIndex(new Date(Date.UTC(year, month + 1, 0)));
      const dots = days.slice(begin, finish + 1).map((reading, offset) => {
        const index = begin + offset;
        const date = dayAt(year, index);
        const label = `${dateLabel(date)}: ${dayDetail(reading, threshold)}`;
        const gridStart = offset === 0 ? `style="grid-column:${first.getUTCDay() + 1}"` : "";
        return `<button type="button" data-day="${index}" ${gridStart}
          class="${category(reading, threshold)}" tabindex="-1" aria-pressed="false"
          aria-label="${label}" title="${label}"></button>`;
      }).join("");
      return `<div class="month"><h3>${monthFormat.format(first)}</h3><div class="dates">${dots}</div></div>`;
    }).join("");
  }

  /** @param {Date} selected @param {number} threshold */
  function renderWeek(selected, threshold) {
    const station = data.stations[state.stationIndex];
    const values = Array.from({ length: 7 }, (_, offset) => {
      const date = new Date(selected.getTime() + (offset - 3) * dayMs);
      const height = station.years[date.getUTCFullYear()]?.[dateIndex(date)] ?? null;
      return { date, height, x: 17 + offset * 36, selected: offset === 3 };
    });
    const measured = values.flatMap(({ height }) => height === null ? [] : [height]);
    const bottom = Math.min(threshold - 400, ...measured) - 200;
    const top = Math.max(threshold + 400, ...measured) + 200;
    /** @param {number} height */
    const y = (height) => 12 + 60 * (top - height) / (top - bottom);
    const segments = values.map((value, index) => {
      const last = values[index - 1];
      if (!last || value.height === null || last.height === null) return "";
      return `<path class="week-trace" d="M${last.x} ${y(last.height)} L${value.x} ${y(value.height)}"/>`;
    }).join("");
    const points = values.map(({ date, height, x, selected: current }) => {
      const point = height === null ? "" : `<circle class="${category(height, threshold)}" cx="${x}" cy="${y(height)}" r="${current ? 5 : 3}"/>`;
      return `${current ? `<line class="week-focus" x1="${x}" x2="${x}" y1="6" y2="77"/>` : ""}${point}
        <text x="${x}" y="95" text-anchor="middle">${date.getUTCDate()}</text>`;
    }).join("");
    element("week").innerHTML = `<p>Daily peaks around the selected date. The dashed line marks the ${feet(threshold)} ft ${levels[state.levelIndex]} flood threshold.</p>
      <svg viewBox="0 0 250 102" role="img" aria-label="Seven-day context. The center is the selected date. The dashed line marks the ${feet(threshold)}-foot threshold.">
        <line class="week-threshold" x1="5" x2="245" y1="${y(threshold)}" y2="${y(threshold)}"/>
        ${segments}${points}
      </svg>`;
  }

  function renderDay() {
    const { stationIndex, levelIndex, year, day } = state;
    const station = data.stations[stationIndex];
    const threshold = station.thresholds[levels[levelIndex]];
    const date = dayAt(year, day);
    const reading = station.years[year][day];
    const previousDay = calendar.querySelector('button[aria-pressed="true"]');
    if (previousDay instanceof HTMLButtonElement) {
      previousDay.setAttribute("aria-pressed", "false");
      previousDay.tabIndex = -1;
    }
    const selectedDay = calendar.querySelector(`[data-day="${day}"]`);
    if (selectedDay instanceof HTMLButtonElement) {
      selectedDay.setAttribute("aria-pressed", "true");
      selectedDay.tabIndex = 0;
    }
    dateInput.value = date.toISOString().slice(0, 10);
    previous.disabled = date.getTime() <= start.getTime();
    next.disabled = date.getTime() >= end.getTime();
    element("day-summary").innerHTML = `<strong>${dateLabel(date)}</strong> · ${dayDetail(reading, threshold)}`;
    renderWeek(date, threshold);
  }

  function renderAll() {
    renderOverview();
    renderCalendar();
    renderDay();
  }

  /** @param {number} year @param {boolean} [focus] */
  function selectYear(year, focus = false) {
    if (year < data.firstYear || year > data.lastYear) return;
    state.year = year;
    const summary = annual[state.stationIndex][state.levelIndex][year - data.firstYear];
    state.day = Math.max(0, summary.peakIndex);
    renderAll();
    if (focus) {
      const target = yearControls.querySelector(`[data-year="${year}"]`);
      if (target instanceof HTMLButtonElement) target.focus({ preventScroll: true });
    }
  }

  /** @param {Date} date @param {boolean} [focus] */
  function selectDate(date, focus = false) {
    if (!Number.isFinite(date.getTime()) || date < start || date > end) return;
    const movedYear = date.getUTCFullYear() !== state.year;
    state.year = date.getUTCFullYear();
    state.day = dateIndex(date);
    if (movedYear) {
      renderOverview();
      renderCalendar();
    }
    renderDay();
    if (focus) {
      const target = calendar.querySelector(`[data-day="${state.day}"]`);
      if (target instanceof HTMLButtonElement) target.focus();
    }
  }

  /** @param {MouseEvent} event */
  function chooseStation(event) {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const button = target.closest("[data-station]");
    if (!button) return;
    state.stationIndex = Number(button.getAttribute("data-station"));
    renderAll();
  }

  /** @param {string} stationId @param {Date} date */
  function jump(stationId, date) {
    const index = data.stations.findIndex(({ id }) => id === stationId);
    if (index < 0) return;
    state.stationIndex = index;
    state.levelIndex = 0;
    state.year = date.getUTCFullYear();
    state.day = Math.floor(dateIndex(date));
    renderAll();
  }

  thresholdControls.innerHTML = levels.map((level, index) =>
    `<button type="button" data-level="${index}" aria-pressed="false">${titleCase(level)} <span></span></button>`,
  ).join("");
  stationControls.addEventListener("click", chooseStation);
  map.addEventListener("click", chooseStation);
  thresholdControls.addEventListener("click", (event) => {
    if (!(event.target instanceof Element)) return;
    const button = event.target.closest("button");
    if (!button) return;
    state.levelIndex = Number(button.dataset.level);
    renderAll();
  });
  yearControls.addEventListener("click", (event) => {
    if (!(event.target instanceof Element)) return;
    const button = event.target.closest("button");
    if (button) selectYear(Number(button.dataset.year), true);
  });
  yearControls.addEventListener("keydown", (event) => {
    const yearByKey = {
      ArrowLeft: state.year - 1, ArrowRight: state.year + 1,
      Home: data.firstYear, End: data.lastYear,
    };
    if (!Object.hasOwn(yearByKey, event.key)) return;
    event.preventDefault();
    selectYear(yearByKey[/** @type {keyof typeof yearByKey} */ (event.key)], true);
  });
  calendar.addEventListener("click", (event) => {
    if (!(event.target instanceof HTMLButtonElement)) return;
    selectDate(dayAt(state.year, Number(event.target.dataset.day)), true);
  });
  calendar.addEventListener("keydown", (event) => {
    const offsetByKey = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    if (!Object.hasOwn(offsetByKey, event.key)) return;
    event.preventDefault();
    const offset = offsetByKey[/** @type {keyof typeof offsetByKey} */ (event.key)];
    selectDate(dayAt(state.year, state.day + offset), true);
  });
  previous.addEventListener("click", () => selectDate(dayAt(state.year, state.day - 1)));
  next.addEventListener("click", () => selectDate(dayAt(state.year, state.day + 1)));
  dateInput.addEventListener("change", () => selectDate(new Date(`${dateInput.value}T00:00:00Z`)));
  element("story-isabel").addEventListener("click", () => jump("8575512", new Date(Date.UTC(2003, 8, 19))));
  element("story-january").addEventListener("click", () => jump("8575512", new Date(Date.UTC(2024, 0, 10))));

  const incomplete = annual.flatMap((station) => station[0])
    .reduce((sum, year) => sum + year.gaps, 0);
  element("coverage").textContent = `The snapshot contains ${data.sourceReadings.toLocaleString("en-US")} verified hourly readings. ${incomplete.toLocaleString("en-US")} station-days have incomplete coverage.`;
  renderAll();
  element("loading").hidden = true;
  element("charts").hidden = false;
  void initIsabel(data.stations, jump);
}

try {
  const response = await fetch("./data/chesapeake.json");
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  /** @type {import("./tides.js").Dataset} */
  const dataset = await response.json();
  init(dataset);
} catch (error) {
  console.error(error);
  element("loading").textContent = "The NOAA data could not load. Reload the page or run the local HTTP server described in the repository.";
}
