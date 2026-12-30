"""Generate an offline, interactive dashboard using HTML canvas."""
import json
from pathlib import Path
import pandas as pd
from .registry import REGISTRY

def create_dashboard(frame, forecasts, report, output: Path):
    def values(series):
        return [None if pd.isna(x) else float(x) for x in series]
    payload={"timestamps":[x.isoformat() for x in frame.index],"channels":{},"report":report}
    for name, sensor in REGISTRY.items():
        pred=forecasts.get(name)
        payload["channels"][name]={"display":sensor.display,"unit":sensor.unit,
             "actual":values(frame[name]),
             "ridge":values(pred.ridge.reindex(frame.index)) if pred is not None else [],
             "persistence":values(pred.persistence.reindex(frame.index)) if pred is not None else [],
             "residual":values(frame[name+"_residual"]) if name+"_residual" in frame else [],
             "stat":values(frame[name+"_stat"]) if name+"_stat" in frame else [],
             "eng":values(frame[name+"_engineering"]) if name+"_engineering" in frame else []}
    template=Path(__file__).with_name("dashboard.html").read_text(encoding="utf-8")
    # Escape '<' to prevent JSON from terminating its script element.
    data=json.dumps(payload,ensure_ascii=True,allow_nan=False).replace("<","\\u003c")
    output.write_text(template.replace("/*__DATA__*/",data),encoding="utf-8")
