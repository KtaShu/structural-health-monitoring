import math
import unittest
from datetime import datetime, timedelta
from flood_temperature import analyze_temperature, fit, statistics_for


def row(i, period, temp, freq):
    return {"timestamp": datetime(2026,3,27)+i*timedelta(minutes=30),
            "period": period, "temp_air_C": temp, "freq_mode_01_Hz": freq}


class TemperatureTests(unittest.TestCase):
    def setUp(self):
        self.pre = [row(i, "pre", 10+i, 1+.01*i) for i in range(10)]
        self.event = [row(10, "event", 14, 1.04), row(11, "event", 40, 2),
                      row(12, "event", 12, math.nan)]
        self.post = [row(13, "post", 14, 9)]

    def test_models_use_pre_event_only(self):
        first = analyze_temperature(self.pre + self.event + self.post, "test")
        changed = analyze_temperature(self.pre + [row(10, "event", 14, 99)] + self.post, "test")
        self.assertEqual(first["full_pre_event_model"], changed["full_pre_event_model"])
        self.assertEqual(first["validation"], changed["validation"])
        self.assertEqual(first["validation"]["training_records"], 7)
        self.assertAlmostEqual(first["full_pre_event_model"]["slope_Hz_per_C"], .01)

    def test_out_of_domain_is_not_predicted(self):
        model = fit(self.pre)
        stats = statistics_for(self.event, model)
        self.assertEqual(stats["complete_pairs"], 2)
        self.assertEqual(stats["out_of_temperature_range_pairs"], 1)
        self.assertEqual(stats["missing_pair_count"], 1)
        self.assertEqual(stats["in_range_pairs"], 1)
        self.assertAlmostEqual(stats["temperature_model_rmse_mHz"], 0)

    def test_no_in_range_pairs_results_are_null(self):
        stats = statistics_for([row(0,"event",50,9)], fit(self.pre))
        self.assertEqual(stats["in_range_pairs"], 0)
        self.assertIsNone(stats["temperature_model_rmse_mHz"])

    def test_zero_temperature_variance_rejected(self):
        with self.assertRaisesRegex(ValueError,"varying temperature"):
            fit([row(i,"pre",1,i) for i in range(4)])
