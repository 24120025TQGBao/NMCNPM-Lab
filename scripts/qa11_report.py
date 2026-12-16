"""Generate and validate the manual QA11 execution sheet. No external dependencies."""
import argparse
import csv
import hashlib
import re
from collections import Counter
from pathlib import Path

DEVICES = ("Chromium", "Firefox", "Phone")
FIELDS = ("plan", "build", "id", "us", "priority", "device", "environment",
          "result", "actual", "evidence", "bug", "owner", "bug_priority",
          "bug_status", "po_decision")
STATES = ("PASS", "FAIL", "BLOCKED", "NOT_RUN", "CUT")


def cases(path):
    content = path.read_text(encoding="utf-8-sig")
    fingerprint = hashlib.sha256(content.encode()).hexdigest()[:12]
    seen = set()
    for line in content.splitlines():
        if not re.match(r"^\|\s*[SR]\d+\s*\|", line):
            continue
        cells = [c.strip() for c in line.strip().strip("|").split("|")]
        if len(cells) != 6 or not all(cells):
            raise ValueError(f"Dòng QA10 không hợp lệ: {line}")
        cid, us, priority = cells[:3]
        if (not re.fullmatch(r"[SR]\d{2,}", cid) or cid in seen
                or not re.fullmatch(r"US[1-9]\d*", us) or priority not in ("P0", "P1")):
            raise ValueError(f"Kiểm tra lại ID, US và mức của {cid}")
        seen.add(cid)
        for device in DEVICES:
            yield (fingerprint, cid, us, priority, device)
    if not seen:
        raise ValueError("Không tìm thấy ca QA10")


def init(plan, output, build):
    matrix = list(cases(plan))
    if not re.fullmatch(r"[a-f0-9]{7,40}|PENDING", build):
        raise ValueError("Cần SHA tích hợp hoặc PENDING")
    with output.open("x", encoding="utf-8-sig", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=FIELDS)
        writer.writeheader()
        for fingerprint, cid, us, priority, device in matrix:
            writer.writerow(dict(plan=fingerprint, build=build, id=cid, us=us,
                                 priority=priority, device=device, result="NOT_RUN"))


def read(plan, source):
    remaining = set(cases(plan))
    rows, builds, cuts, issues = [], set(), Counter(), {}
    with source.open(encoding="utf-8-sig", newline="") as handle:
        reader = csv.DictReader(handle)
        if tuple(reader.fieldnames or ()) != FIELDS:
            raise ValueError("Sai tiêu đề CSV")
        for line, raw in enumerate(reader, 2):
            if None in raw or None in raw.values():
                raise ValueError(f"Sai số cột dòng {line}")
            r = {k: v.strip() for k, v in raw.items()}
            key = tuple(r[k] for k in ("plan", "id", "us", "priority", "device"))
            if key not in remaining or r["result"] not in STATES:
                raise ValueError(f"Sai kế hoạch, trùng ca hoặc sai trạng thái dòng {line}")
            remaining.remove(key)
            builds.add(r["build"])
            state = r["result"]
            if state == "CUT":
                if r["priority"] != "P1" or not r["po_decision"]:
                    raise ValueError(f"Thiếu quyết định cắt P1 dòng {line}")
                cuts[r["id"]] += 1
            if state in ("PASS", "FAIL"):
                if not all(r[k] for k in ("environment", "actual", "evidence")):
                    raise ValueError(f"Thiếu môi trường, kết quả hoặc bằng chứng dòng {line}")
                if not re.fullmatch(r"[a-f0-9]{7,40}", r["build"]):
                    raise ValueError(f"Chưa chốt SHA dòng {line}")
            if state == "BLOCKED" and not r["actual"]:
                raise ValueError(f"Thiếu lý do chặn dòng {line}")
            if state == "FAIL" or r["bug"]:
                if (not re.fullmatch(r"KAN-\d+", r["bug"]) or not r["owner"]
                        or r["bug_priority"] not in ("P0", "P1", "P2", "P3")
                        or r["bug_status"] not in ("OPEN", "CLOSED")):
                    raise ValueError(f"Thiếu thông tin Bug dòng {line}")
                info = tuple(r[k] for k in ("owner", "bug_priority", "bug_status", "po_decision"))
                if issues.setdefault(r["bug"], info) != info:
                    raise ValueError(f"Thông tin Bug không nhất quán dòng {line}")
            rows.append(r)
    if remaining or len(builds) != 1 or any(n != len(DEVICES) for n in cuts.values()):
        raise ValueError("Thiếu lượt, khác bản chạy hoặc cắt P1 không đồng nhất")
    return rows, issues


def clean(value):
    return " ".join(value.split()).replace("|", r"\|").replace("<", "&lt;")


def report(plan, source):
    rows, issues = read(plan, source)
    us = sorted({r["us"] for r in rows}, key=lambda s: int(s[2:]))
    by_case = {}
    for row in rows:
        if row["result"] != "CUT":
            by_case.setdefault(row["id"], set()).add(row["result"])
    passed = sum(states == {"PASS"} for states in by_case.values())
    waiting = sorted(bug for bug, (_, level, state, decision) in issues.items()
                     if level == "P0" and state == "OPEN" and not decision)
    lines = ["# QA11 · Kết quả theo lượt kiểm thử", "",
             f"Bản chạy {clean(rows[0]['build'])} · QA10 {rows[0]['plan']} · "
             f"{len(rows) // len(DEVICES)} ca × {len(DEVICES)} môi trường.",
             "", f"**{passed}/{len(by_case)} ca đạt trên cả ba môi trường.**",
             "", ("**P0 còn chờ quyết định PO** · " + ", ".join(waiting)
                  if waiting else "Cần đối chiếu danh sách P0 với Jira trước khi bàn giao."),
             "", "Mẫu số gồm các lượt chưa chạy và bị chặn. Chỉ trừ P1 được PO cắt.",
             "", "| Nhóm | Đạt/tổng | Lỗi | Chặn | Chưa chạy | Cắt | Kết luận |",
             "|---|---|---|---|---|---|---|"]
    for label in ["Tất cả", *DEVICES, "P0", "P1", *us]:
        counts = Counter(r["result"] for r in rows
                         if label in ("Tất cả", r["device"], r["priority"], r["us"]))
        total = sum(counts.values()) - counts["CUT"]
        verdict = ("Ngoài phạm vi" if not total else "Chưa đạt" if counts["FAIL"]
                   else "Đạt" if counts["PASS"] == total else "Chưa đủ kết quả")
        lines.append(f"| {label} | {counts['PASS']}/{total} | {counts['FAIL']} | "
                     f"{counts['BLOCKED']} | {counts['NOT_RUN']} | {counts['CUT']} | {verdict} |")
    lines.extend(["", "## Ca chưa hoàn tất trên từng môi trường", ""])
    for device in DEVICES:
        pending = [r["id"] for r in rows if r["device"] == device
                   and r["result"] in ("BLOCKED", "NOT_RUN")]
        lines.append(f"- {device} · " + (", ".join(pending) or "Đã có kết quả"))
    lines.extend(["", "## Bug còn mở đã ghi nhận", ""])
    opened = 0
    for bug, (owner, priority, status, decision) in sorted(issues.items()):
        if status == "OPEN":
            opened += 1
            note = decision or ("Cần quyết định PO" if priority == "P0" else "Chờ xử lý")
            lines.append(f"- [{bug}](https://nmcnpm1661.atlassian.net/browse/{bug})"
                         f" · {priority} · {clean(owner)} · {clean(note)}")
    if not opened:
        lines.append("Chưa ghi nhận Bug mở trong CSV. Cần đối chiếu Jira trước Review.")
    lines.extend(["", "## Kết quả chi tiết", "",
                  "| Ca | Thiết bị | Trạng thái | Thực tế | Bằng chứng | Bug | PO |",
                  "|---|---|---|---|---|---|---|"])
    for r in rows:
        if r["result"] != "NOT_RUN":
            values = [r["id"], r["device"] + " " + r["environment"], r["result"],
                      r["actual"], r["evidence"], r["bug"], r["po_decision"]]
            lines.append("| " + " | ".join(map(clean, values)) + " |")
    return "\n".join(lines) + "\n"


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("action", choices=["init", "report"])
    cli.add_argument("csv", type=Path)
    cli.add_argument("--plan", type=Path, default=Path("docs/sprint4-qa10-plan.md"))
    cli.add_argument("--build", default="PENDING")
    cli.add_argument("--out", type=Path)
    args = cli.parse_args()
    try:
        if args.action == "init":
            init(args.plan, args.csv, args.build)
        elif args.out:
            text = report(args.plan, args.csv)
            with args.out.open("x", encoding="utf-8") as file:
                file.write(text)
        else:
            print(report(args.plan, args.csv))
    except (OSError, ValueError, csv.Error) as error:
        cli.error(str(error))
