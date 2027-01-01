"""Adapters and explicit data quality audit for UTC minute-grid data."""
from dataclasses import dataclass
from pathlib import Path
from typing import Protocol, Mapping
import numpy as np
import pandas as pd
from .registry import REGISTRY, units


@dataclass
class Dataset:
    frame: pd.DataFrame
    quality: dict
    source: str


class BenchmarkAdapter(Protocol):
    """Offline adapter contract: external benchmarks can map to canonical schema."""
    def read(self) -> Dataset: ...


def normalize(raw: pd.DataFrame, declared_units: Mapping[str, str], source: str) -> Dataset:
    for key, expected in units().items():
        if declared_units.get(key) != expected:
            raise ValueError(f"{key}: expected {expected}; declare units explicitly")
    missing = {"timestamp", *REGISTRY} - set(raw)
    if missing:
        raise ValueError(f"Missing columns: {sorted(missing)}")
    data = raw.copy()
    timestamps = pd.to_datetime(data.pop("timestamp"), errors="coerce", utc=True, format="mixed")
    invalid_stamp = int(timestamps.isna().sum())
    off_grid = timestamps.notna() & (timestamps != timestamps.dt.floor("min"))
    data = data.loc[timestamps.notna() & ~off_grid].copy()
    data.index = pd.DatetimeIndex(timestamps.loc[data.index], name="timestamp")
    duplicates = int(data.index.duplicated().sum())
    data = data[~data.index.duplicated(keep="first")].sort_index()
    if data.empty:
        raise ValueError("No valid minute-aligned timestamps")
    if data.index[-1] - data.index[0] > pd.Timedelta(days=366):
        raise ValueError("Demo limit: a single import cannot exceed 366 days")
    q = {"source_rows": len(raw), "invalid_timestamps": invalid_stamp,
         "off_grid_rows": int(off_grid.sum()), "duplicate_rows_dropped": duplicates,
         "sensor_quality": {}}
    grid = pd.date_range(data.index.min(), data.index.max(), freq="min", name="timestamp")
    q["missing_minutes"] = len(grid) - len(data)
    for name, spec in REGISTRY.items():
        original = data[name]
        numeric = pd.to_numeric(original, errors="coerce").replace([np.inf, -np.inf], np.nan)
        physical_invalid = (numeric < 0) if name == "accel_rms_mm_s2" else pd.Series(False, index=data.index)
        q["sensor_quality"][name] = {"unit": spec.unit,
           "invalid_values": int((original.notna() & numeric.isna()).sum()),
           "negative_rms": int(physical_invalid.sum()),
           "missing_values_in_source": int(original.isna().sum())}
        data[name] = numeric.mask(physical_invalid)
    data = data.reindex(grid)
    for name in REGISTRY:
        v = data[name]
        q["sensor_quality"][name]["missing_on_grid"] = int(v.isna().sum())
        # Exploratory gross-outlier count, never an engineering limit.
        center = v.median()
        mad = (v - center).abs().median()
        q["sensor_quality"][name]["gross_outliers"] = int(((v-center).abs() > 8 * 1.4826 * mad).sum()) if mad > 0 else 0
    labels = [n for n in data.columns if n.endswith("_fault")]
    for label in labels:
        data[label] = data[label].map({True: True, False: False, "True": True, "False": False,
                                      "true": True, "false": False, 1: True, 0: False}).astype("boolean")
    return Dataset(data, q, source)


@dataclass
class FileAdapter:
    path: Path
    declared_units: Mapping[str, str]
    def read(self) -> Dataset:
        if self.path.suffix.lower() == ".csv":
            raw = pd.read_csv(self.path)
        elif self.path.suffix.lower() == ".xlsx":
            # Reports exported by the CLI put summary tables before the time series.
            with pd.ExcelFile(self.path) as book:
                own_report = {"Data quality", "Forecast metrics", "Statistical flags", "Measurements"}
                sheet = "Measurements" if own_report.issubset(book.sheet_names) else 0
                raw = book.parse(sheet)
        else:
            raise ValueError("Expected CSV or XLSX")
        # Only canonical measurement fields cross the adapter boundary.
        allowed = ["timestamp", *REGISTRY]
        return normalize(raw[[c for c in allowed if c in raw]], self.declared_units, self.path.name)
