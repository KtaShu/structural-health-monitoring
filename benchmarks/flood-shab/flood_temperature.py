"""Exploratory temperature-adjusted modal-frequency baseline on FLOOD-SHAB."""
from __future__ import annotations

import argparse
import json
import math
from pathlib import Path
from statistics import mean, median, linear_regression

from flood_shab import DOI, PERIODS, read_csv

TEMP = "temp_air_C"
FREQ = "freq_mode_01_Hz"


def complete(rows):
    return [row for row in rows if math.isfinite(row[TEMP]) and math.isfinite(row[FREQ])]


def fit(rows):
    pairs = complete(rows)
    if len(pairs) < 3 or len({r[TEMP] for r in pairs}) < 2:
        raise ValueError("Baseline needs at least three complete pairs and varying temperature")
    t = [r[TEMP] for r in pairs]
    f = [r[FREQ] for r in pairs]
    slope, intercept = linear_regression(t, f)
    return {"n": len(pairs), "slope_Hz_per_C": slope, "intercept_Hz": intercept,
            "constant_Hz": mean(f), "temperature_min_C": min(t), "temperature_max_C": max(t)}


def inside(row, model):
    return model["temperature_min_C"] <= row[TEMP] <= model["temperature_max_C"]


def predict(row, model):
    return model["intercept_Hz"] + model["slope_Hz_per_C"] * row[TEMP]


def residual(row, model):
    return row[FREQ] - predict(row, model)


def statistics_for(rows, model):
    pairs = complete(rows)
    domain = [r for r in pairs if inside(r, model)]
    values = [residual(r, model) for r in domain]
    constants = [r[FREQ] - model["constant_Hz"] for r in domain]
    rmse = lambda values: math.sqrt(mean(v*v for v in values)) if values else None
    abs_median = lambda values: median(abs(v) for v in values) if values else None
    return {
        "records": len(rows),
        "complete_pairs": len(pairs),
        "missing_pair_count": len(rows) - len(pairs),
        "out_of_temperature_range_pairs": len(pairs) - len(domain),
        "in_range_pairs": len(domain),
        "in_range_record_coverage": len(domain) / len(rows) if rows else None,
        "temperature_median_C_in_range": median(r[TEMP] for r in domain) if domain else None,
        "unadjusted_frequency_median_Hz_in_range": median(r[FREQ] for r in domain) if domain else None,
        "temperature_model_residual_median_mHz": 1000 * median(values) if values else None,
        "temperature_model_residual_median_abs_mHz": 1000 * abs_median(values) if values else None,
        "constant_model_residual_median_mHz": 1000 * median(constants) if constants else None,
        "temperature_model_rmse_mHz": 1000 * rmse(values) if values else None,
        "constant_model_rmse_mHz": 1000 * rmse(constants) if constants else None,
    }


def analyze_temperature(rows, digest):
    # Time split by raw chronological records, before applying completeness filtering.
    rows = sorted(rows, key=lambda r: r["timestamp"])
    pre = [r for r in rows if r["period"] == "pre"]
    split = int(.7 * len(pre))
    train, holdout = pre[:split], pre[split:]
    if not train or not holdout:
        raise ValueError("Insufficient pre-event records for chronological split")
    validation_model = fit(train)
    validation = statistics_for(holdout, validation_model)
    a, b = validation["temperature_model_rmse_mHz"], validation["constant_model_rmse_mHz"]
    validation["relative_rmse_reduction"] = 1-a/b if a is not None and b else None
    full_model = fit(pre)
    periods = {}
    for period in PERIODS:
        subset = [r for r in rows if r["period"] == period]
        periods[period] = statistics_for(subset, full_model)
    return {
        "source_doi": DOI, "input_md5": digest,
        "model": "OLS frequency_Hz = intercept + slope * air_temperature_C",
        "validation": {
            "split_policy": "First floor(0.7 * n) chronological pre-event records for fit; remainder for holdout. Complete pairs only, after split.",
            "training_records": len(train),
            "train_first": train[0]["timestamp"].isoformat(), "train_last": train[-1]["timestamp"].isoformat(),
            "holdout_first": holdout[0]["timestamp"].isoformat(), "holdout_last": holdout[-1]["timestamp"].isoformat(),
            "training_model": validation_model,
            "holdout": validation,
        },
        "full_pre_event_model": full_model,
        "periods": periods,
        "limitations": [
            "Pre-event fit is exploratory (not an established healthy-state reference).",
            "Post-event and event comparisons use complete pairs inside pre-event temperature bounds only; no extrapolation.",
            "Held-out pre-event rows are temporally adjacent, not independent; no inferential tests, causal or safety conclusions.",
            "Air temperature alone is a proxy; weather, lagged thermal response, traffic and other confounders are unmodelled.",
            "The upstream water gauge becomes unavailable during the event; missing readings do not establish low water.",
        ],
    }


def render_temperature(rows, result, path):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    import matplotlib.dates as mdates
    model = result["full_pre_event_model"]
    palette = {"pre": "#315d83", "event": "#c48024", "post": "#34856f"}
    fig, (ax, bx) = plt.subplots(2, 1, figsize=(10, 7), gridspec_kw={"height_ratios": [1, 1.15]})
    for period, color in palette.items():
        pairs = complete([r for r in rows if r["period"] == period])
        eligible = [r for r in pairs if inside(r, model)]
        outside = [r for r in pairs if not inside(r, model)]
        ax.scatter([r[TEMP] for r in eligible], [r[FREQ] for r in eligible],
                   s=12, alpha=.55, color=color, label=f"{period.title()} (in range)")
        if outside:
            ax.scatter([r[TEMP] for r in outside], [r[FREQ] for r in outside],
                       s=15, alpha=.55, facecolors="none", edgecolors=color,
                       label=f"{period.title()} (outside)")
        bx.scatter([r["timestamp"] for r in eligible], [1000*residual(r, model) for r in eligible],
                   s=12, alpha=.62, color=color,
                   label=f"{period.title()} ({len(eligible)}/{len([r for r in rows if r['period']==period])})")
        # A rug on top marks complete but out-of-domain observations, not residual values.
        if outside:
            bx.plot([r["timestamp"] for r in outside], [.97]*len(outside), "|", color=color,
                    transform=bx.get_xaxis_transform(), ms=7, alpha=.8)
    t = [model["temperature_min_C"], model["temperature_max_C"]]
    ax.plot(t, [model["intercept_Hz"]+model["slope_Hz_per_C"]*x for x in t],
            color="#1e293b", lw=2, label="Fit: all pre-event pairs")
    ax.set(xlabel="Air temperature (°C)", ylabel="Tracked mode 1 (Hz)")
    bx.axhline(0, color="#475569", lw=1)
    bx.set(ylabel="In-range residual (mHz)", xlabel="Monitoring timestamp")
    bx.xaxis.set_major_formatter(mdates.DateFormatter("%d %b"))
    for axis in (ax, bx):
        axis.grid(alpha=.2)
        axis.spines[["top","right"]].set_visible(False)
        axis.legend(ncol=2, fontsize=8, loc="best", frameon=False)
    fig.suptitle("FLOOD-SHAB | exploratory temperature adjustment", fontweight="bold")
    fig.text(.5, .013,
             "Open markers / top rug = outside pre-event temperature range • No damage or safety inference"
             "\nBuka-Vaivade et al. (2026), DOI: 10.5281/zenodo.20443860, CC BY 4.0",
             ha="center", fontsize=8)
    fig.tight_layout(rect=(0,.055,1,.95))
    fig.savefig(path, dpi=145, bbox_inches="tight")
    plt.close(fig)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", required=True, type=Path)
    parser.add_argument("--output", default=Path("outputs"), type=Path)
    parser.add_argument("--skip-md5", action="store_true")
    args = parser.parse_args()
    try:
        rows, _, digest = read_csv(args.input, verify_md5=not args.skip_md5)
        result = analyze_temperature(rows, digest)
        args.output.mkdir(parents=True, exist_ok=True)
        (args.output / "flood_temperature_summary.json").write_text(
            json.dumps(result, indent=2, allow_nan=False)+"\n", encoding="utf-8")
        render_temperature(rows, result, args.output / "flood_temperature_features.png")
        print(f"Temperature baseline analyzed {len(rows)} records")
    except (OSError, ValueError) as exc:
        parser.exit(1, f"Error: {exc}\n")


if __name__ == "__main__":
    main()
