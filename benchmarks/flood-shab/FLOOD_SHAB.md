# FLOOD-SHAB: public bridge-monitoring benchmark

This reproducible example processes published **real monitoring features** of a 188.6 m steel–concrete cable-stayed bridge crossing the Saline River. The event windows are defined by the dataset authors. The case shows feature-level coverage checks and contextual analysis, not an operational structural-safety evaluation.

![Time series across the hydrometric event](outputs/flood_shab_features.png)

## Reproduce the analysis

1. Download the original [CSV file (2.64 MB)](https://zenodo.org/records/20443860/files/CableStayedBridge_SHM_features_2026-03-27_2026-04-10.csv?download=1) manually from Zenodo. Keep the raw file outside the repository. Expected MD5: `34ff627723494abe2b224db433d6fa76`.
2. Install Python 3.10+ and matplotlib 3.8+ (only plotting needs matplotlib).
3. From the directory containing this example:

```sh
python -m pip install "matplotlib>=3.8"
python flood_shab.py --input /path/to/CableStayedBridge_SHM_features_2026-03-27_2026-04-10.csv --output outputs
python -m unittest discover -s tests -p "test_flood_shab.py" -v
```

The CLI verifies the original MD5 by default, detects schema errors and duplicate timestamps, rejects inconsistent event window flags, checks half-hour spacing, and preserves unavailable data. `--skip-md5` is available for explicitly using a variant; its output should not be represented as the original benchmark. Output JSON uses the standard JSON missing value `null`; graphs retain missing intervals. No source data is bundled.

## Verified results

Actual original CSV: **718 rows × 329 columns**, 27 March–10 April 2026. Two missing nominal half-hour observations: March 27 at 11:29:40 and April 3 at 07:29:40 (dataset timestamps, timezone not specified in the documentation). 660 finite tracked first-mode frequencies, 658 finite air-temperature readings, and 271 valid upstream water-level readings.

| Source window | Rows | Mode 1 median, Hz (valid n) | Air temperature median, °C (valid n) | Upstream gauge median, m (valid n) |
|---|---:|---:|---:|---:|
| Pre | 239 | 0.85745 (217) | 8.51 (217) | 0.740 (217) |
| Event | 143 | 0.85689 (133) | 10.46 (131) | 3.535 (54) |
| Post | 336 | 0.85595 (310) | 14.18 (310) | unavailable (0) |

Results demonstrate that an environmental series can lose coverage exactly when its context matters most. The source reports the upstream hydrometric station became unavailable after a reading above 5 m. Its gauge is approximately 3 km upstream, not a measurement at the bridge. There are no valid water-level readings in the post-event window; the event median represents observed samples only and may be biased by missingness. Modal-frequency medians vary alongside temperature. Without an independently validated reference model, more representative observations, and confounder assessment, this comparison does not identify damage, demonstrate causality, or quantify structural safety.

**Features, not waveforms:** source processing uses nominal 180,000 samples at 100 Hz per record; each released row is approximately 30 minutes of processed features, and raw acceleration histories are not released. Do not treat the published CSV as a 100 Hz signal. The repository does not set real structural alarm thresholds.

## Source and license

Buka-Vaivade, K., Nicoletti, V., Quarchioni, S., & Gara, F. (2026). *FLOOD-SHAB: Cable-stayed bridge case-study SHM monitoring features dataset during the April 2026 hydrometric event* (Version 1) [Data set]. Zenodo. [DOI: 10.5281/zenodo.20443860](https://doi.org/10.5281/zenodo.20443860).

Dataset: [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Our analysis and graphic are derived from the dataset rather than original author graphics. See [release record and documentation](https://zenodo.org/records/20443860), [source data dictionary](https://zenodo.org/records/20443860/files/CableStayedBridge_SHM_features_data_dictionary.csv?download=1) and [source channel mapping](https://zenodo.org/records/20443860/files/CableStayedBridge_sensor_channel_mapping.csv?download=1).

## Exploratory extension: temperature-adjusted baseline

![Temperature-adjusted frequency baseline and residuals](outputs/flood_temperature_features.png)

```sh
python flood_temperature.py --input /path/to/CableStayedBridge_SHM_features_2026-03-27_2026-04-10.csv --output outputs
python -m unittest discover -s tests -p "test_flood*.py" -v
```

The first 70% of chronological pre-event records are used to fit both a simple least-squares frequency/air-temperature relationship and a constant-mean reference. The remaining 30% is a temporal holdout; complete pairs are selected *after* splitting, and errors compare the same in-range observations. Only afterward is the exploratory relationship refitted on all pre-event pairs for event-window comparisons. No event/post observations are used for fitting. The feature is not a proven healthy-state baseline, and air temperature is an incomplete environmental proxy.

**Measured holdout:** 149 fitting pairs / 68 holdout pairs (167/72 source records). Holdout RMSE with temperature = **3.652 mHz**, constant-mean RMSE = **4.003 mHz** (8.8% lower for this split). All-pre-event OLS slope = −0.7566 mHz/°C, calibrated at 3.23–13.55 °C from 217 pairs.

| Source window | Complete pairs | Outside calibration range | In-range coverage (of all records) | Median adjusted residual, mHz | RMSE adjusted / constant, mHz |
|---|---:|---:|---:|---:|---:|
| Pre | 217 | 0 | 90.8% | +0.489 | 3.132 / 3.721 |
| Event | 131 | 2 | 90.2% | +0.529 | 2.987 / 3.075 |
| Post | 310 | 161 | 44.3% | +4.073 | 4.575 / 4.024 |

No residual is computed for missing pairs or outside the observed calibration-temperature bounds. Post-event RMSE is actually **worse** than the constant reference, and only 149 of 336 records are in range. The apparent median residual shift on this restricted subset is an exploratory model diagnostic: the fitted relationship need not transfer across different weather, temperatures or operating conditions. Range overlap alone does not establish comparability; the temporal holdout is short and autocorrelated. These results do not support a damage claim, causal flood attribution, engineering alarm threshold, or conclusion about safety. Full aggregate results are written to [flood_temperature_summary.json](outputs/flood_temperature_summary.json).
