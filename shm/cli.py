"""CLI assembly of ingestion, analytics, report and offline dashboard."""
import argparse
import json
from pathlib import Path
import pandas as pd
from . import __version__
from .registry import REGISTRY, units
from .ingest import FileAdapter
from .synthetic import generate,high_rate_waveform
from .analysis import SENSORS,HORIZON,forecast,statistical_flags,engineering_flags,spectrum
from .dashboard import create_dashboard, create_tower

def analyze(dataset,bounds=None,synthetic=False):
    df=dataset.frame.copy()
    if len(df)<1440:
        raise ValueError("Provide at least 24 hours of minute-grid data")
    split=int(len(df)*.8)
    report={"version":__version__,"source":dataset.source,"synthetic":synthetic,
            "rows":len(df),"test_start":df.index[split].isoformat(),"horizon_minutes":HORIZON,
            "quality":dataset.quality,"forecast":{},"statistical":{},"example_bounds":{}}
    forecasts={}
    bounds=bounds or {}
    if set(bounds)-set(SENSORS):
        raise ValueError("Example bounds must reference monitored measurement channels")
    for name in SENSORS:
        pred,metrics=forecast(df,name,split)
        forecasts[name]=pred
        report["forecast"][name]=metrics
        residual,flag,quality=statistical_flags(df,name,split)
        df[name+"_residual"]=residual;df[name+"_stat"]=flag
        report["statistical"][name]=quality
        if name in bounds and bounds[name].get("unit")!=REGISTRY[name].unit:
            raise ValueError(f"{name}: example bound unit mismatch")
        eng=engineering_flags(df[name],bounds.get(name))
        df[name+"_engineering"]=eng
        if name in bounds:
            report["example_bounds"][name]={"configured":bounds[name],
               "flags":int(eng.fillna(False).sum()),"evaluated_rows":int(eng.notna().sum())}
    return df,forecasts,report

def run(dataset,out:Path,bounds=None,synthetic=False,*,tower_seed=None):

    out.mkdir(parents=True,exist_ok=True)
    df,forecasts,report=analyze(dataset,bounds,synthetic)
    for name,pred in forecasts.items():
        pred.to_csv(out/f"{name}_forecast.csv")
    df.to_csv(out/"monitoring.csv")
    if synthetic:
        t,y,fs=high_rate_waveform()
        sp=spectrum(t,y,fs)
        sp.to_csv(out/"waveform_spectrum.csv",index=False)
        pd.DataFrame({"seconds":t,"acceleration_mm_s2":y}).to_csv(out/"raw_waveform.csv",index=False)
        top=sp.nlargest(1,"amplitude_mm_s2")
        report["waveform_spectrum"]={"sample_rate_hz":fs,"dominant_hz":float(top.frequency_hz.iloc[0]),
                 "note":"Independent synthetic raw waveform, not minute RMS."}
    (out/"metrics.json").write_text(json.dumps(report,indent=2,ensure_ascii=False)+"\n",encoding="utf-8")
    # Excel cannot encode tz-aware timestamps: use explicit ISO UTC strings.
    export=df.copy(); export.index=export.index.map(lambda x:x.isoformat())
    with pd.ExcelWriter(out/"monitoring_report.xlsx",engine="openpyxl") as writer:
        pd.DataFrame.from_dict(report["quality"]["sensor_quality"],orient="index").to_excel(writer,sheet_name="Data quality")
        pd.json_normalize([{"channel":n,**m} for n,m in report["forecast"].items()]).to_excel(writer,sheet_name="Forecast metrics",index=False)
        pd.json_normalize([{"channel":n,**m} for n,m in report["statistical"].items()]).to_excel(writer,sheet_name="Statistical flags",index=False)
        pd.json_normalize([{"channel":n,**m} for n,m in report["example_bounds"].items()]).to_excel(writer,sheet_name="Example bounds",index=False)
        export.to_excel(writer,sheet_name="Measurements")
    tower = synthetic and tower_seed is not None
    create_dashboard(df, forecasts, report, out / ("signals.html" if tower else "dashboard.html"))
    if tower:
        def levels():
            yield df, forecasts, report
            for level in range(1, 6):
                yield analyze(generate(len(df) // 1440, tower_seed + level), bounds, True)
        create_tower(levels(), out / "dashboard.html")
    return report

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--input",type=Path,help="canonical CSV or XLSX (first sheet)")
    p.add_argument("--units",type=Path,help="required unit declaration JSON for imported files")
    p.add_argument("--bounds",type=Path,help="optional explicit illustrative bounds JSON")
    p.add_argument("--output",type=Path,default=Path("outputs"))
    p.add_argument("--days",type=int,default=14);p.add_argument("--seed",type=int,default=42)
    a=p.parse_args()
    if a.input and not a.units: p.error("--input requires --units")
    try:
        ds=FileAdapter(a.input,json.loads(a.units.read_text(encoding="utf-8"))).read() if a.input else generate(a.days,a.seed)
        report=run(ds,a.output,json.loads(a.bounds.read_text(encoding="utf-8")) if a.bounds else None,not bool(a.input), tower_seed=a.seed if not a.input else None)
    except ValueError as e:
        p.error(str(e))
    print(json.dumps(report,indent=2,ensure_ascii=False))

if __name__=="__main__":
    main()
