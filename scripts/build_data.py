"""Download NOAA verified hourly readings and write the frozen site dataset."""

from __future__ import annotations

import argparse
import csv
import json
import time
from collections.abc import Iterator
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, time as clock_time, timedelta, timezone
from decimal import Decimal
from io import StringIO
from pathlib import Path
from typing import Literal
from urllib.error import URLError
from urllib.parse import urlencode
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[1]
OBSERVATIONS = "https://api.tidesandcurrents.noaa.gov/api/prod/datagetter"
METADATA = "https://api.tidesandcurrents.noaa.gov/mdapi/prod/webapi/stations"
COAST = "https://cdn.jsdelivr.net/npm/us-atlas@3.0.1/states-10m.json"
STATES = {"10", "11", "24", "34", "37", "42", "51", "54"}
STATIONS = {
    "8574680": "Baltimore",
    "8575512": "Annapolis",
    "8594900": "Washington, DC",
    "8638610": "Sewells Point",
}
YEARS = range(2000, 2026)
LEVELS = ("minor", "moderate", "major")
# Equirectangular projection centered on the Bay, scaled for 38° N.
ORIGIN = (-77.55, 40.02)
SCALE = (165, 210)


def download(url: str) -> str:
    for attempt in range(3):
        try:
            with urlopen(url, timeout=50) as response:
                return response.read().decode("utf-8")
        except URLError:
            if attempt == 2:
                raise
            time.sleep(2**attempt)
    raise RuntimeError(f"Download exhausted for {url}")


def millifeet(raw: str | float) -> int:
    scaled = Decimal(str(raw)) * 1000
    if scaled != scaled.to_integral_value():
        raise ValueError(f"Expected thousandth-foot precision, got {raw}")
    return int(scaled)


def hourly_rows(
    station_id: str,
    first: date,
    last: date,
    product: Literal["hourly_height", "predictions"] = "hourly_height",
) -> Iterator[list[str]]:
    params = {
        "begin_date": first.strftime("%Y%m%d"),
        "end_date": last.strftime("%Y%m%d"),
        "station": station_id,
        "product": product,
        "datum": "MHHW",
        "time_zone": "lst",
        "units": "english",
        "format": "csv",
        "application": "cmsc471_tide_explainer",
    }
    value_header = "Water Level"
    if product == "predictions":
        params["interval"] = "h"
        value_header = "Prediction"
    reader = csv.reader(StringIO(download(f"{OBSERVATIONS}?{urlencode(params)}")))
    if [field.strip() for field in next(reader, [])][:2] != ["Date Time", value_header]:
        raise ValueError(
            f"Unexpected NOAA {product} CSV for {station_id}, {first}–{last}"
        )
    return reader


def load_year(job: tuple[str, int]) -> tuple[str, int, int, list[int | None]]:
    station_id, year = job
    first = date(year, 1, 1)
    length = (date(year + 1, 1, 1) - first).days
    days: list[dict[int, int]] = [{} for _ in range(length)]
    for timestamp, height, *_ in hourly_rows(station_id, first, date(year, 12, 31)):
        if height.strip():
            hour = datetime.fromisoformat(timestamp)
            index = (hour.date() - first).days
            if not 0 <= index < length or hour.minute or hour.hour in days[index]:
                raise ValueError(f"Unexpected timestamp {timestamp} for {job}")
            days[index][hour.hour] = millifeet(height)

    maximums = [max(day.values()) if len(day) == 24 else None for day in days]
    return station_id, year, sum(map(len, days)), maximums


def build_isabel() -> None:
    station_id = "8575512"
    first, last = date(2003, 9, 18), date(2003, 9, 20)
    midnight = datetime.combine(first, clock_time.min)
    count = 24 * ((last - first).days + 1)
    series: dict[str, list[int]] = {}
    for key, product in (("observed", "hourly_height"), ("predicted", "predictions")):
        values = []
        for index, (timestamp, height, *_) in enumerate(
            hourly_rows(station_id, first, last, product),
        ):
            if datetime.fromisoformat(timestamp) != midnight + timedelta(hours=index):
                raise ValueError(f"Unexpected Isabel {key} timestamp: {timestamp}")
            values.append(millifeet(height))
        if len(values) != count:
            raise ValueError(
                f"Expected {count} Isabel {key} readings, got {len(values)}"
            )
        series[key] = values

    data = {"stationId": station_id, "start": first.isoformat(), **series}
    path = ROOT / "data" / "isabel.json"
    path.write_text(json.dumps(data, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"Wrote {path.name} with {count} paired hourly values.")


def project(lon: float, lat: float) -> tuple[float, float]:
    return round((lon - ORIGIN[0]) * SCALE[0], 1), round(
        (ORIGIN[1] - lat) * SCALE[1], 1
    )


def station_metadata(station_id: str, label: str) -> dict:
    url = f"{METADATA}/{station_id}"
    station = json.loads(download(f"{url}.json"))["stations"][0]
    datums = json.loads(download(f"{url}/datums.json?units=english"))
    flood = json.loads(download(f"{url}/floodlevels.json?units=english"))
    mhhw = next(item["value"] for item in datums["datums"] if item["name"] == "MHHW")
    thresholds = {
        level: millifeet(flood[f"nos_{level}"]) - millifeet(mhhw) for level in LEVELS
    }
    if datums["units"] != "feet" or datums["epoch"] != "1983-2001":
        raise ValueError(f"Review changed NOAA datum metadata for {station_id}")
    return {
        "id": station_id,
        "name": label,
        "lon": station["lng"],
        "lat": station["lat"],
        "mapPoint": project(station["lng"], station["lat"]),
        "mhhwEpoch": datums["epoch"],
        "thresholds": thresholds,
        "years": {},
    }


def coastlines() -> list[str]:
    topology = json.loads(download(COAST))
    transform = topology["transform"]
    arcs = []
    for arc in topology["arcs"]:
        x = y = 0
        points = []
        for dx, dy in arc:
            x += dx
            y += dy
            points.append(
                project(
                    x * transform["scale"][0] + transform["translate"][0],
                    y * transform["scale"][1] + transform["translate"][1],
                )
            )
        arcs.append(points)

    paths = []
    for state in topology["objects"]["states"]["geometries"]:
        if state["id"] not in STATES:
            continue
        polygons = state["arcs"]
        if state["type"] == "Polygon":
            polygons = [polygons]
        rings = []
        for polygon in polygons:
            for ring in polygon:
                points = []
                for index in ring:
                    arc = arcs[index] if index >= 0 else arcs[~index][::-1]
                    points.extend(arc if not points else arc[1:])
                rings.append("M" + " ".join(f"{x:g},{y:g}" for x, y in points) + "Z")
        paths.append("".join(rings))
    return paths


def main() -> None:
    stations = {key: station_metadata(key, label) for key, label in STATIONS.items()}
    source_readings = 0
    jobs = [(key, year) for key in stations for year in YEARS]
    with ThreadPoolExecutor(max_workers=6) as pool:
        for station_id, year, hourly_count, days in pool.map(load_year, jobs):
            source_readings += hourly_count
            stations[station_id]["years"][year] = days

    data = {
        "retrieved": datetime.now(timezone.utc).date().isoformat(),
        "firstYear": YEARS.start,
        "lastYear": YEARS.stop - 1,
        "sourceReadings": source_readings,
        "stations": list(stations.values()),
        "coastlines": coastlines(),
    }
    path = ROOT / "data" / "chesapeake.json"
    path.parent.mkdir(exist_ok=True)
    path.write_text(json.dumps(data, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"Wrote {path.name} from {source_readings:,} hourly readings.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--isabel", action="store_true", help="Refresh only the Isabel data"
    )
    if parser.parse_args().isabel:
        build_isabel()
    else:
        main()
