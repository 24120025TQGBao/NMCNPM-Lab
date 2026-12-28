"""Build self-contained HTML from report Markdown and cached schema SVGs."""
from hashlib import sha256
from pathlib import Path
import re
import subprocess
import zipfile

ROOT = Path(__file__).resolve().parent
MAIN = ROOT / 'Thiet-ke-du-lieu-4.1-4.2.md'
APPENDIX = ROOT / 'so-do-chi-tiet.md'
DIAGRAM = re.compile(r'```mermaid\n(.*?)\n```', re.S)


def combined_source():
    main = MAIN.read_text().replace('(so-do-chi-tiet.md)', '(#phu-luc-so-do-chi-tiet)')
    appendix = APPENDIX.read_text().replace(
        '# Phụ lục — Sơ đồ dữ liệu theo phân hệ',
        '# Phụ lục — Sơ đồ dữ liệu theo phân hệ {#phu-luc-so-do-chi-tiet}', 1)
    appendix = appendix.replace('(Thiet-ke-du-lieu-4.1-4.2.md)', '(#hôm-nay-ăn-gì)')
    return main + '\n\n' + appendix


def embed_diagrams(source):
    def replace(match):
        digest = sha256(match[1].encode()).hexdigest()
        path = ROOT / 'embedded-diagrams' / f'{digest}.svg'
        if not path.exists():
            raise SystemExit(f'Missing rendered Mermaid SVG: {path.name}. '
                             'Render the changed diagram before rebuilding offline HTML.')
        svg = path.read_text()
        if '<svg' not in svg or '<script' in svg.lower():
            raise SystemExit(f'Invalid diagram asset: {path.name}')
        return ('<div class="mermaid-frame" tabindex="0" role="region" '
                'aria-label="Sơ đồ dữ liệu">\n' + svg + '\n</div>')
    return DIAGRAM.sub(replace, source)


def build(source, output, title):
    subprocess.run([
        'pandoc', '--from=markdown-smart', '--to=html5', '--standalone',
        '--metadata', 'lang=vi', '--metadata', f'pagetitle={title}',
        f'--include-in-header={ROOT / "report-style.html"}',
        f'--output={ROOT / output}',
    ], input=embed_diagrams(source), text=True, check=True)


if __name__ == '__main__':
    build(combined_source(), 'report.html', 'Thiết kế dữ liệu — Hôm nay ăn gì?')
    files = [MAIN, APPENDIX, ROOT / 'report.html', ROOT / 'README.md', ROOT / '.gitignore',
             ROOT / 'build-html.sh', ROOT / 'build_report_html.py', ROOT / 'report-style.html',
             ROOT / 'Thiet-ke-du-lieu.drawio', ROOT / 'generate_design_artifacts.py',
             ROOT / 'schema-design-2026-12-03.json']
    diagram_hashes = {sha256(match[1].encode()).hexdigest()
                      for match in DIAGRAM.finditer(combined_source())}
    files += [ROOT / 'embedded-diagrams' / f'{digest}.svg'
              for digest in sorted(diagram_hashes)]
    with zipfile.ZipFile(ROOT / 'Thiet-ke-du-lieu-report.zip', 'w', zipfile.ZIP_DEFLATED) as archive:
        for path in files:
            archive.write(path, arcname=str(path.relative_to(ROOT)))
    print('Built self-contained report.html and the local source ZIP.')
