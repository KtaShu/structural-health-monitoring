# Structural Health Monitoring · Analytics Lab

[![SHM validation](https://github.com/KtaShu/structural-health-monitoring/actions/workflows/ci.yml/badge.svg)](https://github.com/KtaShu/structural-health-monitoring/actions/workflows/ci.yml)

**[Open the interactive demo](https://ktashu.github.io/structural-health-monitoring/)** · [Release v0.3.0](https://github.com/KtaShu/structural-health-monitoring/releases/tag/v0.3.0) · [Run locally](#quick-start) · [Bridge benchmark](benchmarks/flood-shab/FLOOD_SHAB.md)

Explore 14 days of minute readings from 24 simulated sensors in a six-storey building. Select a sensor to compare its readings with a 15-minute forecast, then replay a flagged interval to see how a sensor fault can distort the apparent shape of the building.

![Tower 06 with displacement contours, sensor markers and synchronized charts](docs/screenshots/tower.png)

### Try it in the browser

1. Choose **Tilt replay** to jump to a simulated inclinometer fault. The dashed outline shows the reference geometry.
2. Switch between **Ux**, **Uy** and **|Uxy|**. Change magnification to inspect the shape while the displacement scale stays in millimetres.
3. Select a level and press **Isolate**. Use **Events**, **Forecast** and **Quality** below the charts to compare that level with the whole building.

![Forecast errors for a selected storey](docs/screenshots/forecast.png)

[Replay screenshot](docs/screenshots/replay.png) · [Mobile layout](docs/screenshots/mobile.png)

**Data provenance.** Tower 06 uses synthetic measurements and illustrative bounds. The separate FLOOD-SHAB tab summarizes 718 published half-hour bridge observations. Neither view establishes structural safety.

## Quick start

Python 3.12, dependencies pinned to the tested versions. Create a virtual environment, install dependencies and run:

```bash
python -m venv .venv
# Linux/macOS: source .venv/bin/activate
# Windows PowerShell: .venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python -m shm.cli --bounds examples/illustrative_bounds.json --output outputs
python -m unittest discover -s tests -v
```

Open **outputs/dashboard.html** locally. The synthetic build shows the six-storey Tower 06 explorer. Use **Tilt replay** with the example bounds to inspect an injected fault, **Isolate** to inspect a single level, and **Glass · no map** to view the facade. The file works offline. The FLOOD-SHAB tab is a separate published snapshot with external links.

### Data and architecture

- The CLI generates six synthetic levels with consecutive seeds starting at `--seed`. Each uses the same duration, sampling grid, fault schedule and analysis functions. Noise differs between levels. The 24 channels are illustrative. Displacement uses accumulated synthetic X tilts and an additional simulated Y component. Neither the drawing nor the flags establish structural safety.
- **outputs/signals.html**, CSV, Excel and JSON describe the original four channels (level 01), not an aggregate of the tower. With `--input`, **dashboard.html** is the four-channel report and no model is generated. Use separate output directories for different datasets. Reimporting the exported workbook reads the Measurements sheet. Ordinary XLSX files use their first sheet.
- Without configured bounds, bound-based replay controls are disabled. Statistical flags remain separate. Quality totals above the model describe the shared time grid. Each channel has its own row below.
- `shm/dashboard.py` embeds the template, CSS, ordered JavaScript files from `shm/web/` and generated data into a single file. The four-channel report uses `shm/dashboard.html`. There is no frontend build tool or network dependency at runtime.
- Optional browser regression test with Playwright and Chromium installed: `node tests/browser.cjs outputs/dashboard.html outputs/signals.html` after the default 14-day example with bounds. Set `BROWSER_CHANNEL=msedge` to use Edge. Additional imported dashboard paths may follow. Set `SHM_SCREENSHOTS=1` to save screenshots in outputs/.

### Reading the explorer

The bottom panel switches between **Events**, **Forecast** and **Quality**. It follows the selected level unless you choose **All floors**. Click an event to inspect its channel and timestamp. Forecast metrics cover the chronological test set. Missing readings, invalid samples and flagged values can overlap.

The map shows horizontal displacement in mm. Each 3.4 m storey contributes 3.4 times the tilt in mrad along each axis. The fixed-base view adds the contributions. Isolate uses only one storey relative to its base. The synthetic Y signal is periodic and follows the missing-data mask of X. Tilt predictions and flags use X only. The magnification slider affects the drawing, not the values. Missing tilt hides deformation. A simulated sensor fault can produce apparent movement.

Sensor markers show the selected minute. An example-bound violation takes priority over a statistical flag. Reading only means a statistical score is unavailable. Playback slows at example bounds and gaps. Short statistical flags can pass between frames at high speed and remain marked on the timeline.

Offline Node smoke tests:

```bash
node tests/dashboard_test.cjs outputs/signals.html
node tests/dashboard_test.cjs outputs/dashboard.html
```

## Import own compatible data

Use a CSV or the first sheet of an XLSX file with these fields:

| Column | Unit | Role |
|---|---|---|
| timestamp | minute-aligned UTC | ISO 8601 preferred; naive timestamps treated as UTC |
| tilt_mrad | mrad | Inclinometer |
| accel_rms_mm_s2 | mm/s² | Accelerometer RMS aggregate per minute |
| strain_ue | µε | Strain gauge |
| temperature_c | °C | Temperature reference |

```bash
python -m shm.cli --input data.csv --units examples/units.json --output outputs/imported
# XLSX uses the same command with data.xlsx
```

Input units must be explicitly declared and match the schema; automatic unit conversion is intentionally not implemented. Invalid/off-grid times are excluded, duplicate timestamps deterministically retain the first reading, missing minutes are represented as NaN, and invalid values (including negative RMS) are flagged and replaced with missing values. No interpolation is performed. Gross outlier counts are exploratory full-series MAD-based summaries, not model inputs or thresholds. Complete coverage is required for each forecast window. Single imports are limited to one year. A minimum of one day plus sufficient valid calibration/test windows is required. Input columns outside the schema are ignored; no label-based evaluation is computed for imports.

## Analysis workflow

- **Sensor registry**: typed, centralized units and sensor types in `shm/registry.py`.
- **Quality audit / adapters**: `shm/ingest.py` defines a file adapter and a `BenchmarkAdapter` protocol returning a canonical Dataset. Other datasets require an explicit mapping and appropriate sample rate; do not silently relabel or upsample sparse data.
- **Synthetic data**: 14 days of one-minute readings (20,160 expected). Environmental cyclic patterns, noise, temperature response, six injected fault intervals in the held-out period, plus deliberate missing minutes, duplicate, invalid acceleration, and missing values.
- **Compensation**: standardized ridge regression on observed temperature and daily harmonic features, calibrated on training only. Statistical flags use the deviation from the preceding 60-minute median of compensated residuals; the train-only 99.5th percentile is the illustrative cutoff.
- **Forecast**: 15-minute-ahead predictions, compared with a naive persistence baseline. Independent models per measurement channel use current measured temperature and time, current and lagged readings and trailing rolling features. First 80% training; exclude targets crossing the split; rolling-origin tests on the final 20% and no refitting. No future readings enter features, thresholds or coefficients.
- **Example bounds**: absent by default. Optionally load user-defined lower/upper bounds with explicit units using `--bounds`. Bounds are independent of statistical scores; the bundled JSON contains artificial limits for the demo, **not engineering setpoints**.
- **Spectrum**: separate 100 Hz simulated raw waveform with a Hann-window FFT, only for synthetic mode. The dominant example peak is 3 Hz. Never interpret minute-level RMS readings as high-rate vibration data.

## Example results · synthetic only

Level 01, seed 42, 14 days, 3 missing minutes, 1 duplicate dropped, 1 negative RMS invalidated. 4,017 held-out forecasts per channel.

| Channel | Unit | Persistence MAE | Ridge MAE | Persistence RMSE | Ridge RMSE |
|---|---|---:|---:|---:|---:|
| Inclination | mrad | 0.01890 | 0.01266 | 0.03679 | 0.02610 |
| Acceleration RMS | mm/s² | 0.49794 | 0.33112 | 1.00755 | 0.71610 |
| Strain | µε | 2.11454 | 1.41695 | 4.53599 | 3.19133 |

| Statistical flags (held-out) | Precision | Recall | False positives |
|---|---:|---:|---:|
| Tilt | 60.0% | 100% | 16 |
| Acceleration RMS | 52.2% | 100% | 22 |
| Strain | 52.2% | 100% | 22 |

See [example metrics JSON](examples/metrics.json). These outcomes illustrate the generator and fixed split; synthetic performance is not evidence of field accuracy or damage detection. False positives are substantial.

## Outputs

- `dashboard.html` — standalone interactive dashboard (complete data embedded, no network calls).
- `signals.html` — four-channel report for level 01 in synthetic mode.
- `monitoring.csv` — minute grid, readings, residuals, statistical and example-bound flags.
- `*_forecast.csv` — actual, persistence and Ridge by target timestamp.
- `monitoring_report.xlsx` — quality, forecast metrics, flag summaries, example bounds and measurements.
- `metrics.json` — settings and numeric results.
- `raw_waveform.csv`, `waveform_spectrum.csv` — independent high-rate synthetic example only.

## Real-data benchmark · FLOOD-SHAB

[Explore the benchmark and its reproduction instructions](benchmarks/flood-shab/FLOOD_SHAB.md): quality checks and contextual feature analysis on 718 real half-hour observations of an instrumented cable-stayed bridge during the April 2026 hydrometric event. This separate adapter uses the published feature-level dataset (not raw vibration waveforms); original data is fetched manually from Zenodo under CC BY 4.0 and is not bundled.

![Real bridge benchmark: modal frequency, temperature and upstream water-level coverage](benchmarks/flood-shab/outputs/flood_shab_features.png)

The benchmark documents two missing half-hour records and substantial gaps in upstream water-level measurements. An exploratory pre-event temperature adjustment reduced holdout RMSE from 4.003 to 3.652 mHz (8.8%), but performed worse than a constant baseline after the event, with only 44.3% of post-event records inside the calibration range. These are model diagnostics, not a damage or safety assessment.

## Validation and limitations

Core Python unit tests cover deterministic generation, quality checks, explicit units, CSV/XLSX adapters, time-causal features, split boundaries, training-only compensation, independent bounds and spectral safeguards. CLI was run in synthetic and both imported formats; Node checks both dashboard modes with a DOM/canvas mock. The optional Playwright suite checks the rendered interface at four viewport widths. The separate FLOOD-SHAB benchmark includes seven additional unit tests and an original-file MD5 check. GitHub Actions runs both Python suites, regenerates the synthetic dashboard and exercises its controls in the Node smoke test.

This is an educational prototype, **not a safety-critical monitoring system, a structural assessment or an automated engineering decision system**. Real deployment requires calibrated instrumentation, approved thresholds and procedures, time synchronization, robust missing-data policies, site-specific model and independent field validation, alert governance, and engineering review. No private client data, credentials or production claims are included; the separately attributed published bridge benchmark is observational research data.
