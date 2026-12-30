"""Reproduce a descriptive, non-diagnostic analysis of the public FLOOD-SHAB dataset."""
from __future__ import annotations

import argparse
import csv
from datetime import datetime, timedelta
import hashlib
import json
import math
from pathlib import Path
from statistics import median

DOI = "10.5281/zenodo.20443860"
EXPECTED_MD5 = "34ff627723494abe2b224db433d6fa76"
PERIODS = {
    "pre": "pre_event_window",
    "event": "april_2026_hydrometric_event_window",
    "post": "post_event_window",
}
METRICS = {
    "freq_mode_01_Hz": "Tracked mode 1 (Hz)",
    "temp_air_C": "Air temperature (°C)",
    "water_level_proxy_m": "Upstream water-level proxy (m)",
}
REQUIRED = {"timestamp", "water_level_valid_flag", *PERIODS.values(), *METRICS}
CADENCE = timedelta(minutes=30)
MONTHS = {m: i for i, m in enumerate(
    "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(), 1
)}


def parse_timestamp(value: str) -> datetime:
    # Dataset uses English month abbreviations; avoid machine locale dependency.
    date, time = value.split()
    day, month, year = date.split("-")
    return datetime.fromisoformat(f"{year}-{MONTHS[month]:02d}-{int(day):02d}T{time}")


def number(value: str) -> float:
    if value.strip().lower() in {"", "nan", "na"}:
        return math.nan
    result = float(value)
    return result if math.isfinite(result) else math.nan


def parse_rows(source):
    reader = csv.DictReader(source)
    absent = REQUIRED - set(reader.fieldnames or [])
    if absent:
        raise ValueError("Missing required columns: " + ", ".join(sorted(absent)))
    rows = []
    for line, raw in enumerate(reader, 2):
        try:
            flags = [number(raw[c]) for c in PERIODS.values()]
            if any(flag not in (0, 1) for flag in flags) or sum(flags) != 1:
                raise ValueError("expected one active binary event-window flag")
            valid = number(raw["water_level_valid_flag"])
            if valid not in (0, 1):
                raise ValueError("water_level_valid_flag must be binary")
            row = {"timestamp": parse_timestamp(raw["timestamp"]),
                   "period": list(PERIODS)[flags.index(1)],
                   **{c: number(raw[c]) for c in METRICS}}
            if not valid:
                row["water_level_proxy_m"] = math.nan
            rows.append(row)
        except (ValueError, KeyError, TypeError) as exc:
            raise ValueError(f"CSV line {line}: {exc}") from exc
    rows.sort(key=lambda row: row["timestamp"])
    if not rows:
        raise ValueError("CSV contains no observations")
    if len({r["timestamp"] for r in rows}) != len(rows):
        raise ValueError("Duplicate timestamps")
    return rows, len(reader.fieldnames)


def read_csv(path, *, verify_md5=True):
    digest = hashlib.md5(Path(path).read_bytes()).hexdigest()
    if verify_md5 and digest != EXPECTED_MD5:
        raise ValueError(f"MD5 mismatch: expected {EXPECTED_MD5}, got {digest}")
    with open(path, encoding="utf-8-sig", newline="") as source:
        rows, cols = parse_rows(source)
    return rows, cols, digest


def describe(rows, column):
    finite = [r[column] for r in rows if math.isfinite(r[column])]
    return {
        "count": len(finite),
        "missing": len(rows) - len(finite),
        "coverage": len(finite) / len(rows) if rows else None,
        "median": median(finite) if finite else None,
        "min": min(finite) if finite else None,
        "max": max(finite) if finite else None,
    }


def summarize(rows, columns, digest):
    missing = []
    non_nominal = []
    for left, right in zip(rows, rows[1:]):
        start, end = left["timestamp"], right["timestamp"]
        delta = end - start
        if delta != CADENCE:
            non_nominal.append({"left": start.isoformat(), "right": end.isoformat(),
                                "interval_min": delta.total_seconds() / 60})
        if delta % CADENCE == timedelta(0):
            next_time = start + CADENCE
            while next_time < end:
                missing.append(next_time.isoformat())
                next_time += CADENCE
    period_results = {}
    for period in PERIODS:
        observations = [r for r in rows if r["period"] == period]
        period_results[period] = {
            "records": len(observations),
            **{column: describe(observations, column) for column in METRICS},
        }
    return {
        "source_doi": DOI,
        "input_md5": digest,
        "record_count": len(rows),
        "column_count": columns,
        "start": rows[0]["timestamp"].isoformat(),
        "end": rows[-1]["timestamp"].isoformat(),
        "nominal_interval_minutes": 30,
        "internal_missing_records_on_nominal_grid": missing,
        "non_nominal_intervals": non_nominal,
        "overall": {column: describe(rows, column) for column in METRICS},
        "periods": period_results,
        "interpretation": (
            "Descriptive record-level feature comparison only. Missing water-level "
            "observations are not low-water conditions; the gauge is upstream. "
            "No raw acceleration time histories or verified damage labels are provided. "
            "Temperature and other environmental confounders preclude causal conclusions."
        ),
    }


def render(rows, path):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    import matplotlib.dates as mdates
    colors = {"pre": "#e3ebf0", "event": "#f7d99c", "post": "#d9e8de"}
    fig, axes = plt.subplots(3, 1, figsize=(11, 7), sharex=True)
    fig.patch.set_facecolor("#ffffff")
    times = [r["timestamp"] for r in rows]
    series_colors = ["#254b77", "#bb5738", "#167988"]
    for ax, (metric, label), color in zip(axes, METRICS.items(), series_colors):
        for period in PERIODS:
            points = [r["timestamp"] for r in rows if r["period"] == period]
            if points:
                ax.axvspan(min(points) - CADENCE / 2, max(points) + CADENCE / 2,
                           color=colors[period], alpha=.55, ec="none", zorder=0)
        # Insert explicit NaN at each absent half-hour so no line bridges a gap.
        ts, series = [], []
        for i, row in enumerate(rows):
            if i and times[i] - times[i-1] > CADENCE:
                ts.append(times[i-1] + CADENCE)
                series.append(math.nan)
            ts.append(times[i])
            series.append(row[metric])
        ax.plot(ts, series, color=color, linewidth=.9)
        ax.set_ylabel(label, fontsize=9)
        ax.grid(axis="y", alpha=.2)
        ax.spines[["top", "right"]].set_visible(False)
        count = sum(math.isfinite(r[metric]) for r in rows)
        ax.text(.995, .92, f"{count}/{len(rows)} valid", ha="right",
                va="top", transform=ax.transAxes, fontsize=8)
    axes[-1].xaxis.set_major_formatter(mdates.DateFormatter("%d %b"))
    from matplotlib.patches import Patch
    fig.legend(handles=[Patch(facecolor=colors[k], label=k.title()) for k in PERIODS],
               loc="upper center", bbox_to_anchor=(.5, .935), ncol=3, frameon=False)
    fig.suptitle("FLOOD-SHAB | monitored bridge features across event windows",
                 y=.98, fontweight="bold")
    fig.text(.5, .015, "30-minute summaries • Blank intervals = unavailable, not zero"
             " • Buka-Vaivade et al., 2026 • DOI: 10.5281/zenodo.20443860 (CC BY 4.0)",
             ha="center", fontsize=8, color="#475569")
    fig.tight_layout(rect=(0, .045, 1, .895))
    fig.savefig(path, dpi=145, bbox_inches="tight")
    plt.close(fig)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", required=True, type=Path, help="Manually downloaded original CSV")
    parser.add_argument("--output", type=Path, default=Path("outputs"), help="Output folder")
    parser.add_argument("--skip-md5", action="store_true", help="Explicitly allow a CSV variant")
    args = parser.parse_args()
    try:
        rows, columns, digest = read_csv(args.input, verify_md5=not args.skip_md5)
        result = summarize(rows, columns, digest)
        args.output.mkdir(parents=True, exist_ok=True)
        (args.output / "flood_shab_summary.json").write_text(
            json.dumps(result, indent=2, allow_nan=False) + "\n", encoding="utf-8"
        )
        render(rows, args.output / "flood_shab_features.png")
        print(f"Analyzed {len(rows)} records; wrote {args.output}")
    except (ValueError, OSError) as exc:
        parser.exit(1, f"Error: {exc}\n")


if __name__ == "__main__":
    main()
