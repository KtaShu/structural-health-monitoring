"""Bundle the offline signal report and the synthetic six-storey explorer."""
import json
from pathlib import Path

import pandas as pd

from .registry import REGISTRY

WEB = Path(__file__).with_name("web")
# Classic scripts share one scope. Keep initialization order explicit.
SCRIPTS = ("overview", "sensors", "displacement", "scene", "comparison",
           "events", "selection", "playback", "chart")
CODES = {"tilt_mrad": "INC", "accel_rms_mm_s2": "ACC",
         "strain_ue": "STR", "temperature_c": "TMP"}


def _values(series, compact):
    def number(x):
        if pd.isna(x):
            return None
        return round(float(x), 7) if compact else float(x)
    return [number(x) for x in series]


def _channel(frame, forecasts, name, prefix=""):
    pred = forecasts.get(name)
    sensor = REGISTRY[name]

    def values(series):
        return _values(series, bool(prefix))

    def field(suffix):
        key = name + suffix
        return values(frame[key]) if key in frame else []

    return {
        "display": prefix + sensor.display, "unit": sensor.unit,
        "actual": field(""),
        "ridge": values(pred.ridge.reindex(frame.index)) if pred is not None else [],
        "persistence": values(pred.persistence.reindex(frame.index)) if pred is not None else [],
        "residual": field("_residual"), "stat": field("_stat"),
        "eng": field("_engineering") if not prefix or name in forecasts else [],
    }


def _write(template, index, channels, report, output):
    payload = {"timestamps": [x.isoformat() for x in index], "channels": channels, "report": report}
    data = json.dumps(payload, ensure_ascii=True, allow_nan=False, separators=(",", ":"))
    output.write_text(template.replace("/*__DATA__*/", data.replace("<", "\\u003c")), encoding="utf-8")


def create_dashboard(frame, forecasts, report, output: Path):
    channels = {n: _channel(frame, forecasts, n) for n in REGISTRY}
    template = Path(__file__).with_name("dashboard.html").read_text(encoding="utf-8")
    _write(template, frame.index, channels, report, output)


def create_tower(levels, output: Path):
    """Use only generated series. The six levels share one minute grid."""
    channels = {}
    report = {"synthetic": True, "forecast": {}, "statistical": {}, "example_bounds": {}}
    index = None
    for level, (frame, forecasts, metrics) in enumerate(levels, 1):
        if not metrics["synthetic"]:
            raise ValueError("Tower requires synthetic data")
        if index is None:
            index = frame.index
            report["quality"] = dict(metrics["quality"], sensor_quality={})
            report["horizon_minutes"] = metrics["horizon_minutes"]
        elif not index.equals(frame.index):
            raise ValueError("Tower levels need the same time grid")
        for name, tag in CODES.items():
            code = f"{tag}-{level:02}"
            channel = _channel(frame, forecasts, name, code + " · ")
            if name not in metrics["example_bounds"]:
                channel["eng"] = []
            channels[code] = channel
            report["quality"]["sensor_quality"][code] = metrics["quality"]["sensor_quality"][name]
            for section in ("forecast", "statistical", "example_bounds"):
                if name in metrics[section]:
                    report[section][code] = metrics[section][name]
    if len(channels) != 6 * len(CODES):
        raise ValueError("Tower requires six levels")
    html = (WEB / "tower.html").read_text(encoding="utf-8")
    css = (WEB / "tower.css").read_text(encoding="utf-8")
    js = "\n".join((WEB / f"{name}.js").read_text(encoding="utf-8") for name in SCRIPTS)
    _write(html.replace("/*__CSS__*/", css).replace("/*__JS__*/", js),
           index, channels, report, output)
