# Assignment 3 plan

Build a static explorable titled *When the Bay crosses the line*. Help Chesapeake residents distinguish a year with many threshold crossings from a year with a single exceptionally high day.

1. Download verified hourly NOAA CO-OPS observations and official NOS flood thresholds for four Chesapeake-region gauges. Convert threshold datums to feet above MHHW, reduce each complete local-standard-time day to its highest hourly reading, and retain gaps. Project Census coastlines and NOAA station coordinates for a compact locator map.
2. Link the station locator, flood thresholds, annual count chart, and selected-year calendar. Show the selected date's water level and its distance from the threshold. Keep the controls usable on touchscreens and from the keyboard.
3. Verify the data and browser interactions on desktop and mobile. Publish the static repository on GitHub Pages and verify the public page. Produce one Canvas PDF with the problem, dataset, sample records, confirmed team information, and both URLs.

## Design

The taupe shoreline (#e4e1d4) traces the Bay against pale tidal blue (#d6e8ec). Deep navy (#112d3a) anchors the typography, teal (#146174) marks measured water, and brick red (#a53725) identifies threshold crossings. Use a heavy, narrow heading and a readable sans serif for the chart and body.

```
Title and local question       Chesapeake locator
Gauge choices                  Linked station labels
Flood level controls           Annual count bars
Daily calendar                 Selected day and threshold
Sources and methods
```

Keep the coastline, bars, and calendar as the three visual anchors. Pull exact values into the selected-year and selected-day labels so the calendar can stay sparse.
