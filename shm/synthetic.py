"""Deterministic simulated sensor data and separate high-rate waveform."""
import numpy as np
import pandas as pd
from .ingest import Dataset, normalize
from .registry import units


def generate(days=14, seed=42) -> Dataset:
    if not 7 <= days <= 90:
        raise ValueError("Use 7–90 days")
    rng = np.random.default_rng(seed)
    n = days * 1440
    t = np.arange(n)
    daily = 2*np.pi*t/1440
    temp = 19 + 6*np.sin(daily-1.1) + rng.normal(0,.25,n)
    frame = pd.DataFrame({
        "timestamp": pd.date_range("2026-01-01", periods=n, freq="min", tz="UTC"),
        "tilt_mrad": .11*np.sin(daily-.5) + .004*(temp-19) + rng.normal(0,.013,n),
        "accel_rms_mm_s2": np.maximum(5+1.8*(1+np.sin(daily-1.4))+rng.normal(0,.35,n),0),
        "strain_ue": 35+2.1*(temp-19)+4*np.sin(daily-.3)+rng.normal(0,1.3,n),
        "temperature_c": temp,
    })
    # Simulated faults only in test: three sensors, two intervals each.
    for name in ("tilt_mrad","accel_rms_mm_s2","strain_ue"):
        frame[name+"_fault"] = False
    events = np.linspace(int(n*.82),int(n*.97),6,dtype=int)
    for i,p in enumerate(events):
        name, shift = [("tilt_mrad",.29),("accel_rms_mm_s2",8.),("strain_ue",36.)][i%3]
        frame.loc[p:p+11,name] += shift
        frame.loc[p:p+11,name+"_fault"] = True
    # Deliberate quality defects, documented and independent of fault labels.
    frame.loc[300:303,"tilt_mrad"] = np.nan
    frame.loc[900,"accel_rms_mm_s2"] = -2.
    frame = frame.drop(index=[600,601,602])
    frame = pd.concat([frame,frame.iloc[[100]]],ignore_index=True)
    return normalize(frame,units(),"deterministic synthetic demo")


def high_rate_waveform(seed=42, fs=100, seconds=10):
    """Standalone synthetic acceleration waveform; not derived from minute RMS."""
    rng = np.random.default_rng(seed+1)
    t = np.arange(fs*seconds)/fs
    return t, 4*np.sin(2*np.pi*3*t)+1.7*np.sin(2*np.pi*8*t)+rng.normal(0,.2,len(t)), fs
