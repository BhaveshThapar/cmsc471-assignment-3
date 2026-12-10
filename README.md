# When the Bay crosses the line

An interactive explanation of coastal flooding in the Chesapeake Bay watershed for CMSC 471 Assignment 3. Compare predicted and observed hourly water levels during Hurricane Isabel to see how storm surge pushed Annapolis past flood level. Then explore 2000–2025 at four NOAA gauges, compare annual counts at three flood thresholds, and inspect individual dates in a linked calendar.

Leia Spagnola, Matthew Wlazlo, and Bhavesh Thapar

[Live visualization](https://bhaveshthapar.github.io/cmsc471-assignment-3/)

## Run locally

The static site runs in a modern browser. Serve the project root over HTTP so the page can fetch the committed data file.

```sh
python3 -m http.server 8000
```

Open [localhost:8000](http://localhost:8000/). GitHub Pages serves the same HTML, CSS, JavaScript, and JSON directly.

## Data and verification

```sh
bun install
bun run test
bun run typecheck
bun run lint
```

Use Python 3.9+ and `python3 scripts/build_data.py` to rebuild `data/chesapeake.json` from NOAA and the pinned US Atlas release. The observation query requests verified hourly heights in feet above local mean higher high water (MHHW) using local standard time. The build requires 24 hourly values to compute a day's maximum and subtracts the station's MHHW datum from the National Ocean Service flood levels supplied relative to station datum. The explorable counts peaks at or above the selected threshold.

The snapshot covers **898,947 hourly readings** and **37,988 station-days** across four gauges and 26 calendar years. **37,447 station-days** have a peak. **541** carry a missing value. A calendar year with gaps shows its observed count and flags the missing days.

The top-level JSON fields are the retrieval date (UTC), inclusive year bounds, source reading count, stations, and projected map paths. Each station has a NOAA ID, name, longitude and latitude, projected point, datum epoch, and three thresholds. The `years` object maps each year to an array indexed by day of year starting at zero. Each array value is an integer in thousandths of a foot above MHHW or `null` for an incomplete day. Threshold values use the same units so comparisons are exact.

Run `python3 scripts/build_data.py --isabel` to refresh `data/isabel.json` from NOAA. It contains a station ID, a start date, and two arrays of 72 paired hourly values in thousandths of a foot above MHHW. The series begin at midnight Eastern Standard Time (UTC−5) on September 18, 2003. The first observed hour to reach the 1.700 ft minor threshold was 9:00 p.m. on September 18, at 2.060 ft observed and 0.010 ft predicted. The gap between the two series includes the storm's effects and any other departure from the predicted astronomical tide.

| Gauge | Date | Hourly peak above MHHW | NOS minor threshold above MHHW |
| --- | --- | ---: | ---: |
| Annapolis (8575512) | 2003-09-19 | 5.758 ft | 1.700 ft |
| Annapolis (8575512) | 2024-01-10 | 3.652 ft | 1.700 ft |
| Baltimore (8574680) | 2024-01-10 | 3.697 ft | 1.710 ft |
| Washington, DC (8594900) | 2004-07-01 | Incomplete | 1.770 ft |

An hourly sample can miss shorter peaks. Gauge thresholds describe water levels at a station. Flooding on any particular street depends on local conditions. The visualization uses the same count scale across stations for each selected threshold, and shades incomplete years to make limited coverage visible.

## Sources

- Verified hourly water levels and astronomical tide predictions from NOAA CO-OPS. [Data API](https://api.tidesandcurrents.noaa.gov/api/prod/)
- Station coordinates, datum values and flood thresholds from NOAA CO-OPS. [Metadata API](https://api.tidesandcurrents.noaa.gov/mdapi/prod/) · [Flood threshold definitions](https://tidesandcurrents.noaa.gov/inundationdb_info.html)
- Locator map from U.S. Census Bureau cartographic state boundaries distributed by US Atlas. [US Atlas 1:10m state boundaries](https://github.com/topojson/us-atlas#states-10mjson)
- Overview-and-detail interaction inspired by Ben Shneiderman’s 1996 paper *The Eyes Have It*. [Paper](https://doi.org/10.1109/VL.1996.545307)
- Hurricane Isabel context from the NOAA National Hurricane Center. [Tropical cyclone report](https://www.nhc.noaa.gov/data/tcr/AL132003_Isabel.pdf)
