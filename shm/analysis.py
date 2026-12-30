"""Leakage-aware forecasting, temperature compensation and distinct flag types."""
import numpy as np
import pandas as pd
from sklearn.linear_model import Ridge
from sklearn.metrics import mean_absolute_error, root_mean_squared_error
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from .registry import REGISTRY

HORIZON = 15
SENSORS = tuple(n for n,s in REGISTRY.items() if s.forecast)

def calendar(df):
    minute = df.index.hour*60+df.index.minute
    return pd.DataFrame({"temperature_c":df.temperature_c,
                         "daily_sin":np.sin(2*np.pi*minute/1440),
                         "daily_cos":np.cos(2*np.pi*minute/1440)},index=df.index)

def features(df,name):
    x = calendar(df)
    x[name] = df[name]
    for lag in (1,5,15,60):
        x[f"lag_{lag}"] = df[name].shift(lag)
    x["mean60"] = df[name].rolling(60).mean()
    x["std60"] = df[name].rolling(60).std()
    return x

def _model():
    return make_pipeline(StandardScaler(),Ridge(alpha=10.))

def forecast(df,name,split,horizon=HORIZON):
    x = features(df,name)
    y = df[name].shift(-horizon)
    pos = np.arange(len(df))
    valid = x.notna().all(axis=1) & y.notna()
    train = valid & (pos+horizon < split)
    test = valid & (pos >= split)
    if train.sum()<100 or test.sum()<30:
        raise ValueError(f"{name}: insufficient complete forecast windows")
    model = _model().fit(x.loc[train],y.loc[train])
    result = pd.DataFrame({"actual":y.loc[test],"persistence":df.loc[test,name],
                           "ridge":model.predict(x.loc[test])})
    result.index += pd.Timedelta(minutes=horizon)
    result.index.name = "target_timestamp"
    metrics = {"train_rows":int(train.sum()),"test_rows":int(test.sum())}
    for m in ("persistence","ridge"):
        metrics[m]={"MAE":float(mean_absolute_error(result.actual,result[m])),
                    "RMSE":float(root_mean_squared_error(result.actual,result[m]))}
    return result,metrics

def compensated_residual(df,name,split):
    """Temperature and daily harmonic regression fitted strictly on train."""
    x=calendar(df)
    valid=x.notna().all(axis=1) & df[name].notna()
    train=valid & (np.arange(len(df))<split)
    if train.sum()<100:
        raise ValueError(f"{name}: insufficient calibration rows")
    model=_model().fit(x.loc[train],df.loc[train,name])
    residual=pd.Series(np.nan,index=df.index,name="compensated_residual")
    residual.loc[valid]=df.loc[valid,name]-model.predict(x.loc[valid])
    return residual

def statistical_flags(df,name,split):
    residual=compensated_residual(df,name,split)
    score=(residual-residual.shift(1).rolling(60,min_periods=60).median()).abs()
    limit=float(score.iloc[:split].quantile(.995))
    flag=(score>limit).astype("boolean").where(score.notna())
    test=flag.iloc[split:]
    metrics={"calibration_quantile":.995,"statistical_score_limit":limit,
             "evaluated_rows":int(test.notna().sum()),"flags":int(test.fillna(False).sum())}
    label=name+"_fault"
    if label in df:
        actual=df[label].iloc[split:]
        mask=actual.notna() & test.notna()
        a=actual[mask].astype(bool); p=test[mask].astype(bool)
        tp=int((a&p).sum()); fp=int((~a&p).sum()); fn=int((a&~p).sum())
        metrics.update(true_positives=tp,false_positives=fp,false_negatives=fn,
                       precision=tp/(tp+fp) if tp+fp else 0,recall=tp/(tp+fn) if tp+fn else 0)
    return residual,flag,metrics

def engineering_flags(values,limits=None):
    """Only user-supplied example bounds; no derived or default safety limits."""
    if limits is None:
        return pd.Series(pd.NA,index=values.index,dtype="boolean")
    lower,upper=limits.get("lower"),limits.get("upper")
    if lower is None and upper is None:
        raise ValueError("Specify lower or upper bound")
    if any(v is not None and (not isinstance(v,(int,float)) or not np.isfinite(v)) for v in (lower,upper)):
        raise ValueError("Bounds must be finite numbers")
    if lower is not None and upper is not None and lower>=upper:
        raise ValueError("lower must be below upper")
    flag=pd.Series(False,index=values.index)
    if lower is not None: flag |= values<lower
    if upper is not None: flag |= values>upper
    return flag.astype("boolean").where(values.notna())

def spectrum(t,signal,fs):
    """Windowed amplitude spectrum for uniformly sampled high-rate waveform."""
    t=np.asarray(t); y=np.asarray(signal)
    if len(y)<100 or len(y)!=len(t) or fs<20 or not np.allclose(np.diff(t),1/fs,rtol=1e-5,atol=1e-7):
        raise ValueError("Expected uniform raw waveform at >=20 Hz; minute RMS cannot be used")
    window=np.hanning(len(y))
    a=2*np.abs(np.fft.rfft((y-y.mean())*window))/window.sum()
    f=np.fft.rfftfreq(len(y),1/fs)
    return pd.DataFrame({"frequency_hz":f,"amplitude_mm_s2":a})
