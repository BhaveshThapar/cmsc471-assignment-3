import { describe, expect, test } from "bun:test";
import { axisStep, category, dateIndex, dayAt, summarize } from "./tides.js";
import raw from "./data/chesapeake.json" with { type: "json" };
import isabel from "./data/isabel.json" with { type: "json" };

/** @type {import("./tides.js").Dataset} */
const data = /** @type {import("./tides.js").Dataset} */ (raw);

describe("daily aggregation", () => {
  test("counts equality, ignores missing days, and keeps peak dates", () => {
    expect(summarize([null, 1699, 1700, 1750, 1700], 1700)).toEqual({
      count: 3, gaps: 1, peakIndex: 3, peak: 1750,
    });
    expect(summarize([null, null], 1700)).toEqual({
      count: 0, gaps: 2, peakIndex: -1, peak: null,
    });
    expect(category(1700, 1700)).toBe("reached");
    expect(category(1200, 1700)).toBe("near");
    expect(category(1199, 1700)).toBe("below");
    expect(category(null, 1700)).toBe("missing");
  });

  test("keeps date indexes aligned across leap days and year boundaries", () => {
    expect(dayAt(2024, 59).toISOString().slice(0, 10)).toBe("2024-02-29");
    expect(dateIndex(dayAt(2004, 365))).toBe(365);
    expect(dayAt(2024, 366).getUTCFullYear()).toBe(2025);
  });

  test("rounds the chart scale up to include its tallest bar", () => {
    for (const maximum of [0, 1, 5, 8, 18, 24, 66, 101, 366]) {
      expect(axisStep(maximum) * 4).toBeGreaterThanOrEqual(maximum);
    }
  });
});

describe("published dataset", () => {
  test("aligns Isabel's hourly series with the flood threshold and historical calendar", () => {
    const station = data.stations.find(({ id }) => id === isabel.stationId);
    if (!station) throw new Error("Missing Isabel gauge");
    const { minor } = station.thresholds;
    expect(isabel.start).toBe("2003-09-18");
    expect(isabel.observed).toHaveLength(72);
    expect(isabel.predicted).toHaveLength(72);
    expect([...isabel.observed, ...isabel.predicted].every(Number.isInteger)).toBe(true);
    expect(Math.max(...isabel.predicted)).toBeLessThan(minor);
    expect(isabel.observed.findIndex((level) => level >= minor)).toBe(21);
    expect(isabel.observed[21]).toBe(2060);
    expect(isabel.predicted[21]).toBe(10);
    expect(isabel.observed[31]).toBe(Math.max(...isabel.observed));
    expect(isabel.observed[31] - isabel.predicted[31]).toBe(6155);
    const firstDay = dateIndex(new Date(`${isabel.start}T00:00:00Z`));
    for (let day = 0; day < 3; day++) {
      const hours = isabel.observed.slice(day * 24, (day + 1) * 24);
      expect(station.years[2003][firstDay + day]).toBe(Math.max(...hours));
    }
  });

  test("covers four stations and 26 correctly sized calendar years", () => {
    let dailySlots = 0;
    let incomplete = 0;
    expect(data.stations.length).toBe(4);
    expect(data.sourceReadings).toBe(898947);
    for (const station of data.stations) {
      expect(Object.keys(station.years).length).toBe(26);
      const { minor, moderate, major } = station.thresholds;
      expect(minor).toBeLessThan(moderate);
      expect(moderate).toBeLessThan(major);
      for (let year = data.firstYear; year <= data.lastYear; year++) {
        const days = station.years[year];
        expect(days.length).toBe(dateIndex(dayAt(year + 1, -1)) + 1);
        expect(days.every((day) => day === null || Number.isInteger(day))).toBe(true);
        dailySlots += days.length;
        incomplete += days.filter((day) => day === null).length;
      }
    }
    expect(dailySlots).toBe(37988);
    expect(incomplete).toBe(541);
  });

  test("preserves the Annapolis comparison and treats DC gaps as missing", () => {
    const annapolis = data.stations.find(({ id }) => id === "8575512");
    const washington = data.stations.find(({ id }) => id === "8594900");
    if (!annapolis || !washington) throw new Error("Missing gauge data");
    expect(summarize(annapolis.years[2003], annapolis.thresholds.minor)).toMatchObject({
      count: 2, peak: 5758,
    });
    expect(summarize(annapolis.years[2024], annapolis.thresholds.minor)).toMatchObject({
      count: 24, peak: 3652,
    });
    expect(summarize(washington.years[2004], washington.thresholds.minor).gaps).toBe(305);
  });
});
