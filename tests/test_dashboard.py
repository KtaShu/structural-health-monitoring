"""Regression checks for the boundary between file imports and the tower."""
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

import pandas as pd

from shm.cli import analyze
from shm.dashboard import create_dashboard, create_tower
from shm.ingest import FileAdapter
from shm.registry import units
from shm.synthetic import generate


class DashboardTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.level = analyze(generate(days=7, seed=9), synthetic=True)

    def setUp(self):
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.path = Path(folder.name) / "dashboard.html"

    def test_six_floors_without_example_bounds(self):
        create_tower([self.level] * 6, self.path)
        html = self.path.read_text(encoding="utf8")
        self.assertNotIn("/*__", html)
        data = json.loads(html.split("const data=", 1)[1].split(";\n", 1)[0])
        self.assertEqual(len(data["channels"]), 24)
        self.assertEqual(len(data["timestamps"]), 7 * 1440)
        self.assertEqual(data["report"]["example_bounds"], {})
        self.assertEqual(data["channels"]["STR-06"]["eng"], [])
        self.assertEqual(data["channels"]["TMP-02"]["ridge"], [])
        self.assertEqual(list(data["channels"])[:4], ["INC-01", "ACC-01", "STR-01", "TMP-01"])

    def test_invalid_tower_inputs(self):
        df, preds, metrics = self.level
        with self.assertRaisesRegex(ValueError, "synthetic"):
            create_tower([(df, preds, dict(metrics, synthetic=False))], self.path)
        with self.assertRaisesRegex(ValueError, "six levels"):
            create_tower([self.level], self.path)
        with self.assertRaisesRegex(ValueError, "time grid"):
            create_tower([self.level, (df.iloc[1:], preds, metrics)], self.path)

    def test_import_is_not_assigned_to_a_building(self):
        df, preds, metrics = self.level
        create_dashboard(df, preds, dict(metrics, synthetic=False, source="</script>"), self.path)
        html = self.path.read_text(encoding="utf8")
        self.assertNotIn('id="model"', html)
        self.assertIn(r'\u003c/script>', html)
        self.assertEqual(html.count("</script>"), 1)

    def test_exported_measurements_can_be_read_after_summary_sheets(self):
        file = self.path.with_suffix(".xlsx")
        df = self.level[0].iloc[:60][list(units())].copy()
        df.index = df.index.map(lambda t: t.isoformat())
        with pd.ExcelWriter(file, engine="openpyxl") as writer:
            for sheet in ("Data quality", "Forecast metrics", "Statistical flags"):
                pd.DataFrame().to_excel(writer, sheet_name=sheet)
            df.to_excel(writer, sheet_name="Measurements")
        restored = FileAdapter(file, units()).read().frame
        pd.testing.assert_frame_equal(restored, self.level[0].iloc[:60][list(units())], check_freq=False)
