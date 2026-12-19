import csv
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from qa11_report import init, report, FIELDS


class ReportTests(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.plan = Path(temp.name) / "plan.md"
        self.plan.write_text("| S01–S02 | Reference | Notes |\n"
                             "| S01 | US2 | P0 | A | B | C |\n| S02 | US5 | P1 | A | B | C |\n",
                             encoding="utf-8")
        self.sheet = Path(temp.name) / "run.csv"
        init(self.plan, self.sheet, "abc0123")
        with self.sheet.open(encoding="utf-8-sig", newline="") as f:
            self.rows = list(csv.DictReader(f))

    def render(self):
        with self.sheet.open("w", encoding="utf-8-sig", newline="") as f:
            writer = csv.DictWriter(f, fieldnames=FIELDS)
            writer.writeheader()
            writer.writerows(self.rows)
        return report(self.plan, self.sheet)

    def test_pending_and_exclusive_create(self):
        self.assertIn("| Tất cả | 0/6 | 0 | 0 | 6 |", report(self.plan, self.sheet))
        with self.assertRaises(FileExistsError):
            init(self.plan, self.sheet, "abcdef1")

    def test_partial_and_failure(self):
        for r in self.rows[:2]:
            r.update(result="PASS", actual="OK", evidence="file", environment="Test")
        self.rows[1].update(result="FAIL", bug="KAN-123", owner="A",
                            bug_priority="P0", bug_status="OPEN")
        self.rows[2].update(result="BLOCKED", actual="No phone")
        text = self.render()
        self.assertIn("| US2 | 1/3 | 1 | 1 | 0 | 0 | Chưa đạt |", text)
        self.assertIn("Cần quyết định PO", text)
        self.assertIn("**P0 còn chờ quyết định PO** · KAN-123", text)
        self.rows[1]["po_decision"] = "PO đã ghi nhận"
        self.assertNotIn("**P0 còn chờ quyết định PO**", self.render())

    def test_case_count_requires_all_three_devices(self):
        for r in self.rows[:2]:
            r.update(result="PASS", actual="OK", evidence="file", environment="Test")
        self.assertIn("0/2 ca đạt", self.render())
        self.assertIn("Phone · S01, S02", self.render())
        self.rows[2].update(result="PASS", actual="OK", evidence="file", environment="Phone")
        self.assertIn("1/2 ca đạt", self.render())
        for r in self.rows[3:]:
            r.update(result="CUT", po_decision="PO review")
        self.assertIn("1/1 ca đạt", self.render())

    def test_never_mix_builds(self):
        self.rows[-1]["build"] = "abc9999"
        with self.assertRaises(ValueError):
            self.render()

    def test_exclude_only_approved_p1_across_all_environments(self):
        for r in self.rows[3:]:
            r.update(result="CUT", po_decision="PO review")
        self.assertIn("| Tất cả | 0/3 |", self.render())
        self.rows[0].update(result="CUT", po_decision="PO review")
        with self.assertRaises(ValueError):
            self.render()

    def test_incomplete_results(self):
        for result in ("PASS", "FAIL", "BLOCKED", "CUT", "INVALID"):
            self.rows[0].update(result=result)
            with self.assertRaises(ValueError):
                self.render()

    def test_missing_and_duplicate(self):
        self.rows.pop()
        with self.assertRaises(ValueError):
            self.render()
        self.rows.append(self.rows[0])
        with self.assertRaises(ValueError):
            self.render()

    def test_changed_plan(self):
        self.plan.write_text("| S01 | US2 | P0 | A | B | D |\n", encoding="utf-8")
        with self.assertRaises(ValueError):
            self.render()
