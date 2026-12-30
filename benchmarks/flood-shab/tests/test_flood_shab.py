import io
import math
import unittest

from flood_shab import parse_rows, summarize


HEADER = (
    "timestamp,pre_event_window,april_2026_hydrometric_event_window,"
    "post_event_window,water_level_valid_flag,freq_mode_01_Hz,temp_air_C,"
    "water_level_proxy_m\n"
)


class FloodShabTests(unittest.TestCase):
    def test_gap_and_missing_water_preserved(self):
        rows, cols = parse_rows(io.StringIO(HEADER +
            "27-Mar-2026 00:29:40,1,0,0,1,0.8,9,0.7\n"
            "27-Mar-2026 01:29:40,0,1,0,0,0.9,10,99\n"
            "27-Mar-2026 01:59:40,0,0,1,0,NaN,12,NaN\n"))
        summary = summarize(rows, cols, "test")
        self.assertEqual(summary["internal_missing_records_on_nominal_grid"],
                         ["2026-03-27T00:59:40"])
        self.assertTrue(math.isnan(rows[1]["water_level_proxy_m"]))
        self.assertIsNone(summary["periods"]["event"]["water_level_proxy_m"]["median"])
        self.assertEqual(summary["periods"]["post"]["freq_mode_01_Hz"]["missing"], 1)
        self.assertAlmostEqual(summary["overall"]["freq_mode_01_Hz"]["median"], .85)

    def test_duplicate_timestamp_is_rejected(self):
        row = "27-Mar-2026 00:29:40,1,0,0,1,0.8,9,0.7\n"
        with self.assertRaisesRegex(ValueError, "Duplicate timestamps"):
            parse_rows(io.StringIO(HEADER + row + row))

    def test_overlapping_periods_are_rejected(self):
        with self.assertRaisesRegex(ValueError, "one active"):
            parse_rows(io.StringIO(HEADER +
                "27-Mar-2026 00:29:40,1,1,0,1,0.8,9,0.7\n"))
