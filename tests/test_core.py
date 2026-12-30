import unittest
import tempfile
from pathlib import Path
import numpy as np
import pandas as pd
from shm.registry import units
from shm.ingest import normalize, FileAdapter
from shm.synthetic import generate, high_rate_waveform
from shm.analysis import features, forecast, compensated_residual, statistical_flags, engineering_flags, spectrum

class TestCore(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.ds=generate()
        cls.df=cls.ds.frame
        cls.split=int(len(cls.df)*.8)

    def test_reproducible_and_quality(self):
        pd.testing.assert_frame_equal(self.df,generate().frame)
        self.assertEqual(len(self.df),20160)
        self.assertEqual(self.ds.quality["missing_minutes"],3)
        self.assertEqual(self.ds.quality["duplicate_rows_dropped"],1)
        self.assertEqual(self.ds.quality["sensor_quality"]["accel_rms_mm_s2"]["negative_rms"],1)
        self.assertTrue((self.df.index.to_series().diff().dropna()==pd.Timedelta(minutes=1)).all())

    def test_units_rejected(self):
        data=self.df.head(10).reset_index()
        bad=units();bad["strain_ue"]="mrad"
        with self.assertRaisesRegex(ValueError,"strain_ue"):
            normalize(data,bad,"test")

    def test_invalid_and_offgrid(self):
        raw=self.df.iloc[:10].reset_index()
        raw["timestamp"]=raw.timestamp.astype(str)
        raw.loc[0,"timestamp"]="invalid"
        raw.loc[1,"timestamp"]="2026-01-01T00:01:01Z"
        raw["strain_ue"]=raw.strain_ue.astype(object)
        raw.loc[2,"strain_ue"]="not numeric"
        ds=normalize(raw,units(),"test")
        self.assertEqual(ds.quality["invalid_timestamps"],1)
        self.assertEqual(ds.quality["off_grid_rows"],1)
        self.assertEqual(ds.quality["sensor_quality"]["strain_ue"]["invalid_values"],1)

    def test_csv_excel_adapters(self):
        raw=self.df.iloc[:100].reset_index()
        raw["timestamp"]=raw.timestamp.map(lambda x:x.isoformat())
        with tempfile.TemporaryDirectory() as tmp:
            for ext in ("csv","xlsx"):
                p=Path(tmp)/f"data.{ext}"
                (raw.to_csv if ext=="csv" else raw.to_excel)(p,index=False)
                ds=FileAdapter(p,units()).read()
                self.assertEqual(len(ds.frame),100)
                self.assertFalse(any(n.endswith("_fault") for n in ds.frame))
                np.testing.assert_allclose(ds.frame.tilt_mrad,raw.tilt_mrad,equal_nan=True)

    def test_features_causal(self):
        changed=self.df.copy();changed.loc[changed.index[self.split:],"tilt_mrad"]+=10
        pd.testing.assert_frame_equal(features(self.df,"tilt_mrad").iloc[:self.split],
                                      features(changed,"tilt_mrad").iloc[:self.split])

    def test_forecast_split(self):
        r,m=forecast(self.df,"strain_ue",self.split)
        self.assertEqual(r.index[0],self.df.index[self.split]+pd.Timedelta(minutes=15))
        self.assertEqual(m["test_rows"],4017)
        self.assertLessEqual(m["train_rows"],self.split-60-15)
        self.assertTrue(np.isfinite(r).all().all())

    def test_compensation_threshold_train_only(self):
        changed=self.df.copy();changed.loc[changed.index[self.split:],"temperature_c"]+=100
        a=compensated_residual(self.df,"strain_ue",self.split)
        b=compensated_residual(changed,"strain_ue",self.split)
        pd.testing.assert_series_equal(a.iloc[:self.split],b.iloc[:self.split])
        _,_,ma=statistical_flags(self.df,"strain_ue",self.split)
        _,_,mb=statistical_flags(changed,"strain_ue",self.split)
        self.assertEqual(ma["statistical_score_limit"],mb["statistical_score_limit"])

    def test_engineering_flags_separate(self):
        s=pd.Series([0,1,2,np.nan])
        self.assertTrue(engineering_flags(s).isna().all())
        out=engineering_flags(s,{"upper":1.5})
        self.assertEqual(out.fillna(False).sum(),1)
        self.assertTrue(pd.isna(out.iloc[-1]))
        with self.assertRaises(ValueError): engineering_flags(s,{"lower":2,"upper":1})

    def test_spectrum_only_raw(self):
        t,y,fs=high_rate_waveform()
        sp=spectrum(t,y,fs)
        self.assertAlmostEqual(sp.loc[sp.amplitude_mm_s2.idxmax(),"frequency_hz"],3.)
        with self.assertRaises(ValueError): spectrum(t,y,1/60)

if __name__=="__main__": unittest.main()
