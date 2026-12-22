"""Keep the report, Mermaid, SVG previews and editable draw.io model aligned."""
from pathlib import Path
import hashlib
import html
import json
import re
import shlex
import subprocess
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parent
MODEL = json.loads((ROOT / 'schema-design-2026-12-03.json').read_text())
TABLES = {t['name']: t for t in MODEL['tables']}
MAIN = ROOT / 'Thiet-ke-du-lieu-4.1-4.2.md'
GROUPS = [
    ('account', 'Tài khoản và cá nhân hóa', '#DBEAFE', '#2563EB',
     ['nguoi_dung', 'so_thich_nguoi_dung', 'mon_yeu_thich', 'han_che_an_uong']),
    ('catalog', 'Món ăn, công thức và danh mục', '#DCFCE7', '#16A34A',
     ['mon_an', 'cong_thuc', 'ct_nguyen_lieu', 'buoc_cong_thuc', 'nguyen_lieu',
      'nguyen_lieu_dong_nghia', 'thuoc_tinh_mon', 'mon_an_thuoc_tinh', 'tag',
      'mon_an_tag', 'nhom_di_ung', 'nguyen_lieu_nhom_di_ung']),
    ('restaurant', 'Quán ăn và thực đơn', '#FFEDD5', '#EA580C', ['quan_an', 'thuc_don']),
    ('community', 'Cộng đồng và tệp đính kèm', '#F3E8FF', '#9333EA',
     ['bai_dang', 'binh_luan', 'cam_xuc', 'luot_chia_se', 'tep_dinh_kem', 'ban_nhap_cong_thuc']),
    ('moderation', 'Báo cáo và kiểm duyệt', '#FEE2E2', '#DC2626', ['bao_cao', 'nhat_ky_kiem_duyet']),
]
MEMBERS = {n: g for g in GROUPS for n in g[4]}
ORDER = [n for g in GROUPS for n in g[4]]
IDENTITY = {'nguoi_dung': 'ten_hien_thi',
    'mon_an': 'ten_mon', 'cong_thuc': 'ten_ct', 'quan_an': 'ten_quan',
    'bai_dang': 'tieu_de', 'binh_luan': 'noi_dung', 'nguyen_lieu': 'ten_nl',
    'nhom_di_ung': 'ten_nhom', 'thuoc_tinh_mon': 'gia_tri', 'tag': 'ten_tag'}


def pk(n):
    return next(c['columns'] for c in TABLES[n]['constraints'] if c['kind'] == 'p')


def fks(n):
    return [c for c in TABLES[n]['constraints'] if c['kind'] == 'f' and c['target'].split('.')[-1] in TABLES]


def target(fk):
    return fk['target'].split('.')[-1]


def short_type(c):
    return c['type'].replace('timestamp with time zone', 'timestamptz')


def selected(n, context=False, full=False):
    keys = set(pk(n))
    if not context:
        keys |= {c for fk in fks(n) for c in fk['columns']}
    extra = IDENTITY.get(n)
    if not extra:
        extra = next((c['name'] for c in TABLES[n]['columns'] if c['name'] not in keys), None)
    return [c for c in TABLES[n]['columns'] if (full and not context) or c['name'] in keys or c['name'] == extra]


def relations(primary):
    return [(n, fk) for n in primary for fk in fks(n)]


def context_for(primary):
    return sorted({target(fk) for n, fk in relations(primary)} - set(primary))


def mermaid(primary, context):
    lines = ['erDiagram', '    direction TB', '']
    for n in primary + context:
        lines.append(f'    {n} {{')
        fkcols = {c for fk in fks(n) for c in fk['columns']} if n not in context else set()
        for c in selected(n, n in context):
            badges = (['PK'] if c['name'] in pk(n) else []) + (['FK'] if c['name'] in fkcols else [])
            lines.append('        ' + short_type(c) + ' ' + c['name'] + (' ' + ', '.join(badges) if badges else ''))
        lines.append('    }')
    lines.append('')
    for child, fk in relations(primary):
        c = fk['columns'][0]
        col = next(x for x in TABLES[child]['columns'] if x['name'] == c)
        left = '|o' if col['nullable'] else '||'
        right = 'o|' if pk(child) == [c] else 'o{'
        line = '--' if c in pk(child) else '..'
        lines.append(f'    {target(fk)} {left}{line}{right} {child} : {c}')
    for cls, title, fill, stroke, names in GROUPS:
        used = [n for n in names if n in primary]
        if used:
            lines += [f'    classDef {cls} fill:{fill},stroke:{stroke},color:#111827,stroke-width:2px',
                      '    class ' + ','.join(used) + ' ' + cls]
    if context:
        lines += ['    classDef context fill:#F1F5F9,stroke:#64748B,color:#334155,stroke-dasharray:4 3',
                  '    class ' + ','.join(context) + ' context']
    return '\n'.join(lines)


def dot_source(primary, context, full=False):
    lines = ['digraph G {',
        'graph [rankdir=LR,bgcolor="white",nodesep=0.45,ranksep=1.0,splines=ortho,pad=0.25];',
        'node [shape=plain,fontname="DejaVu Sans",fontsize=11];',
        'edge [fontname="DejaVu Sans",fontsize=9,color="#475569",arrowsize=0.9,penwidth=1.3,dir=both];']
    for n in primary + context:
        fill, stroke = ('#F1F5F9', '#64748B') if n in context else MEMBERS[n][2:4]
        label = f'<TABLE BORDER="0" CELLBORDER="1" CELLSPACING="0" CELLPADDING="6" COLOR="{stroke}"><TR><TD COLSPAN="2" BGCOLOR="{fill}"><B>{n}</B></TD></TR>'
        fkcols = {c for fk in fks(n) for c in fk['columns']} if n not in context else set()
        for c in selected(n, n in context, full):
            badges = (['PK'] if c['name'] in pk(n) else []) + (['FK'] if c['name'] in fkcols else [])
            label += '<TR><TD ALIGN="LEFT">' + html.escape(','.join(badges) + ' ' + c['name']) + '</TD><TD ALIGN="LEFT">' + short_type(c) + '</TD></TR>'
        label += '</TABLE>'
        lines.append(n + ' [label=<' + label + '>];')
    for child, fk in relations(primary):
        col = next(c for c in TABLES[child]['columns'] if c['name'] == fk['columns'][0])
        parent_marker = 'teeodot' if col['nullable'] else 'teetee'
        child_marker = 'teeodot' if pk(child) == fk['columns'] else 'crowodot'
        style = 'solid' if fk['columns'][0] in pk(child) else 'dashed'
        lines.append(f'{child} -> {target(fk)} [xlabel="{fk["columns"][0]}",arrowhead="{parent_marker}",arrowtail="{child_marker}",style="{style}"];')
    return '\n'.join(lines + ['}'])


def svg_preview(code, primary, context):
    digest = hashlib.sha256(code.encode()).hexdigest()
    output = ROOT / 'embedded-diagrams' / (digest + '.svg')
    output.parent.mkdir(exist_ok=True)
    result = subprocess.run(['dot', '-Tsvg'], input=dot_source(primary, context), text=True, capture_output=True, check=True)
    svg = result.stdout[result.stdout.index('<svg'):]
    # Prefix IDs so all six inline diagrams have independent SVG reference IDs.
    prefix = 'd' + digest[:12] + '-'
    svg = re.sub(r'\bid="([^"]+)"', lambda m: 'id="' + prefix + m[1] + '"', svg)
    svg = svg.replace('xlink:href="#', 'xlink:href="#' + prefix)
    output.write_text(svg)


def domain(n, col):
    for constraint in TABLES[n]['constraints']:
        if constraint['kind'] == 'c' and constraint['columns'] == [col['name']] and 'ANY' in constraint['definition']:
            values = re.findall(r"'([^']*)'", constraint['definition'])
            if len(values) == 1 and values[0].startswith('{'):
                values = values[0].strip('{}').split(',')
            return ', '.join('`' + v + '`' for v in values)
    if col['type'] == 'boolean': return '`true`, `false`'
    if col['name'] == 'slug': return '`^[a-z0-9]+(-[a-z0-9]+)*$`'
    if n == 'quan_an' and col['name'] == 'vi_do': return '[-90, 90]'
    if n == 'quan_an' and col['name'] == 'kinh_do': return '[-180, 180]'
    if col['name'] in ('thoi_gian_phut', 'servings', 'stt'): return 'Số nguyên > 0'
    if col['name'] == 'so_luong': return 'Số dương, hữu hạn'
    if col['name'] in ('gia_ban', 'gia_da_tra'): return 'Số không âm, hữu hạn'
    if col['name'] == 'thu_tu': return 'Số nguyên ≥ 0'
    if col['type'] == 'jsonb': return 'JSON object'
    return '—'


def revise_report(overview):
    text = MAIN.read_text()
    notation = "Sơ đồ sử dụng ký pháp Crow’s Foot (chân quạ): vòng tròn biểu thị tùy chọn, vạch biểu thị một và đầu ba nhánh biểu thị nhiều.\n\n"
    if 'Sơ đồ sử dụng ký pháp Crow’s Foot' not in text:
        text = text.replace('### 4.1.1. Tổ chức và quy ước\n\n', '### 4.1.1. Tổ chức và quy ước\n\n' + notation)
    text = re.sub(r'```mermaid\n.*?\n```', lambda _: '```mermaid\n' + overview + '\n```', text, count=1, flags=re.S)
    a = text.index('| Màu | Phân hệ | Các bảng |')
    b = text.index('\n### 4.1.2.', a)
    legend = '| Màu | Phân hệ | Các bảng |\n|---|---|---|\n'
    colors = ['Xanh dương', 'Xanh lá', 'Cam', 'Tím', 'Đỏ']
    for color, group in zip(colors, GROUPS):
        legend += f'| {color} (`{group[2]}`) | {group[1]} | ' + ', '.join(group[4]) + ' |\n'
    text = text[:a] + legend + '\n' + text[b:]
    text = re.sub(r'\b\d+ bảng public và \d+ quan hệ khóa ngoại',
                  f'{len(TABLES)} bảng public và {len(relations(ORDER))} quan hệ khóa ngoại', text)
    old = {m[1]: m[2] for m in re.finditer(r'^### 4\.2\.\d+\. Bảng ([a-z_]+)\n(.*?)(?=^### |\Z)', text, re.M | re.S)}
    start = text.index('### 4.2.2.')
    end = re.search(r'^### 4\.2\.\d+\. View ', text, re.M).start()
    chunks = []
    for i, n in enumerate(ORDER, 2):
        body = old.get(n, '')
        rows = {}
        for line in body.splitlines():
            if line.startswith('|') and not line.startswith(('|---', '|Thuộc tính')):
                cells = line.strip('|').split('|')
                if len(cells) == 7: rows[cells[0]] = cells
        purpose = re.search(r'\*\*Chức năng:\*\* ([^\n]+)', body)
        purpose = purpose[1] if purpose else 'Lưu khai báo dị ứng hoặc cần tránh, theo một nguyên liệu hoặc một nhóm dị ứng của người dùng.'
        if n == 'cam_xuc': purpose = 'Lưu lượt thích của người dùng đối với bài đăng.'
        chunks.append(f'### 4.2.{i}. Bảng {n}\n\n**Chức năng:** {purpose}\n\n')
        chunks.append('|Thuộc tính|Kiểu|NULL|Mặc định|Khóa|Miền giá trị|Diễn giải|\n|---|---|---|---|---|---|---|\n')
        for col in TABLES[n]['columns']:
            c = col['name']; key = ['PK'] if c in pk(n) else []
            for fk in fks(n):
                if c in fk['columns']: key.append('FK → ' + target(fk) + '.' + fk['target_columns'][0])
            if col['identity']:
                default = 'Tự sinh'
            elif col['generated']:
                default = 'Cột sinh: `' + col['default_expr'] + '`'
            elif col['type'] == 'text' and col['default_expr']:
                default = re.sub(r"^'(.*)'::text$", r'\1', col['default_expr'])
            elif col['default_expr']:
                default = '`' + col['default_expr'] + '`'
            else:
                default = '—'
            desc = rows[c][-1] if c in rows else {'ma_han_che': 'Định danh khai báo hạn chế.',
                'loai_han_che': 'Dị ứng hoặc cần tránh.', 'ma_nd': 'Tài khoản khai báo.',
                'ma_nl': 'Nguyên liệu đích; NULL khi chọn nhóm.', 'ma_nhom': 'Nhóm đích; NULL khi chọn nguyên liệu.'}.get(c, c)
            values = [c, short_type(col), 'Có' if col['nullable'] else 'Không', default,
                      '; '.join(key) or '—', domain(n, col), desc]
            chunks.append('|' + '|'.join(str(v).replace('|', '\\|') for v in values) + '|\n')
        rules = re.search(r'\*\*Quy tắc:\*\* (.*?)(?=\n\n|\Z)', body, re.S)
        rules = rules[1] if rules else ''
        if n == 'han_che_an_uong': rules = 'Mỗi hàng có đúng một trong ma_nl, ma_nhom. UNIQUE (ma_nd, ma_nl) và UNIQUE (ma_nd, ma_nhom) ngăn trùng đích; cả ALLERGY và AVOID đều loại công thức xung đột. Chỉ tài khoản ACTIVE đọc/ghi khai báo của mình.'
        if n == 'cam_xuc': rules = 'PK (ma_nd, ma_bai) ngăn thích trùng. INSERT để thích, DELETE để bỏ thích; chỉ tương tác trên bài PUBLIC bằng tài khoản ACTIVE.'
        chunks.append('\n**Quy tắc:** ' + rules + '\n\n')
        if n == 'nguyen_lieu_nhom_di_ung':
            m = re.search(r'(\| ma_nhom \| chua_ro \|.*?)(?=\*\*ON DELETE:)', body, re.S)
            if m: chunks.append(m[1])
        actions = []
        for fk in fks(n):
            m = re.search(r'ON DELETE (CASCADE|SET NULL|RESTRICT|NO ACTION|SET DEFAULT)', fk['definition'])
            actions.append(fk['columns'][0] + ': ' + (m[1] if m else 'NO ACTION'))
        if actions: chunks.append('**ON DELETE:** ' + '; '.join(actions) + '.\n\n')
    text = text[:start] + ''.join(chunks) + text[end:]
    # The view inherits finite domains from recipe columns; describe those too.
    view_match = re.search(r'(### 4\.2\.\d+\. View thong_tin_cong_thuc\n)(.*?)(?=^### |\Z)', text, re.M | re.S)
    if view_match:
        view_body = view_match[2]
        for col in TABLES['cong_thuc']['columns'] + [{'name': 'du_thong_tin_huong_dan', 'type': 'boolean'}]:
            pattern = r'^\|' + col['name'] + r'\|([^|]+)\|([^|]+)\|([^|\n]+)\|$'
            view_body = re.sub(pattern, lambda m: '|' + col['name'] + '|' + m[1] + '|' + domain('cong_thuc', col) + '|' + m[3] + '|', view_body, flags=re.M)
        text = text[:view_match.start()] + view_match[1] + view_body + text[view_match.end():]
    # Keep subsection numbering aligned with the current table list.
    counter = iter(range(1, 100))
    text = re.sub(r'^### 4\.2\.\d+\.', lambda _: '### 4.2.' + str(next(counter)) + '.', text, flags=re.M)
    if 'Cột “Miền giá trị” liệt kê' not in text:
        text = text.replace('“—” ở cột mặc định biểu thị không đặc tả giá trị mặc định;', 'Cột “Miền giá trị” liệt kê tập giá trị hữu hạn và các giới hạn đã quy định; “—” nghĩa không có ràng buộc miền bổ sung ngoài kiểu dữ liệu, khóa và khả năng NULL. “—” ở cột mặc định biểu thị không đặc tả giá trị mặc định;')
    MAIN.write_text(text)


def drawio(pages):
    mxfile = ET.Element('mxfile', host='app.diagrams.net', version='26.0.0', type='device')
    for page_no, (title, primary, context) in enumerate(pages):
        page = ET.SubElement(mxfile, 'diagram', id='page-' + str(page_no), name=title)
        graph = ET.SubElement(page, 'mxGraphModel', dx='1500', dy='1000', grid='1', gridSize='10',
            guides='1', tooltips='1', connect='1', arrows='1', fold='1', page='0', pageScale='1',
            pageWidth='1654', pageHeight='1169', math='0', shadow='0')
        root = ET.SubElement(graph, 'root'); ET.SubElement(root, 'mxCell', id='0'); ET.SubElement(root, 'mxCell', id='1', parent='0')
        nodes = primary + context
        dims = {}
        layout = ['digraph L { graph [rankdir=LR,nodesep=0.7,ranksep=1.6];node [shape=box,fixedsize=true,label=""];']
        for n in nodes:
            cols = selected(n, n in context, full=True)
            width = max(340, min(620, max(len(c['name']) + len(short_type(c)) + 10 for c in cols) * 7 + 25))
            height = 36 + 25 * len(cols); dims[n] = (width, height, cols)
            layout.append(f'{n} [width={width/72},height={height/72}];')
        for n, fk in relations(primary):
            if target(fk) != n: layout.append(n + ' -> ' + target(fk) + ';')
        layout.append('}')
        plain = subprocess.run(['dot', '-Tplain'], input='\n'.join(layout), text=True, capture_output=True, check=True).stdout
        height = float(plain.splitlines()[0].split()[3]) * 72
        pos = {}
        for line in plain.splitlines():
            parts = shlex.split(line)
            if parts[0] == 'node':
                n = parts[1]; w, h, _ = dims[n]
                pos[n] = (float(parts[2])*72 - w/2 + 60, height-float(parts[3])*72-h/2 + 140)
        title_cell = ET.SubElement(root, 'mxCell', id='title', value=title + ' — Hôm nay ăn gì?',
            style='text;html=1;align=left;fontSize=24;fontStyle=1;', vertex='1', parent='1')
        ET.SubElement(title_cell, 'mxGeometry', x='50', y='20', width='1100', height='40', **{'as': 'geometry'})
        legend = ET.SubElement(root, 'mxCell', id='legend', value='Crow’s Foot (chân quạ): vòng tròn = tùy chọn; vạch = một; đầu ba nhánh = nhiều. PK/FK: khóa chính/ngoại. Màu theo phân hệ; xám: bảng tham chiếu. Các bảng và đường nối đều chỉnh sửa được.',
            style='text;html=1;align=left;fontSize=13;whiteSpace=wrap;', vertex='1', parent='1')
        ET.SubElement(legend, 'mxGeometry', x='50', y='65', width='1200', height='60', **{'as': 'geometry'})
        for n in nodes:
            w, h, cols = dims[n]; x, y = pos[n]
            fill, stroke = ('#F1F5F9', '#64748B') if n in context else MEMBERS[n][2:4]
            node = ET.SubElement(root, 'mxCell', id=n, value=n,
                style=f'swimlane;html=1;startSize=36;horizontal=1;rounded=0;collapsible=0;container=1;fillColor={fill};swimlaneFillColor=#ffffff;strokeColor={stroke};fontStyle=1;fontSize=15;whiteSpace=wrap;', vertex='1', parent='1')
            ET.SubElement(node, 'mxGeometry', x=str(round(x)), y=str(round(y)), width=str(w), height=str(h), **{'as': 'geometry'})
            fkcols = {c for fk in fks(n) for c in fk['columns']} if n not in context else set()
            for i, c in enumerate(cols):
                badges = (['PK'] if c['name'] in pk(n) else []) + (['FK'] if c['name'] in fkcols else [])
                label = (','.join(badges) + '  ' if badges else '') + c['name'] + ' : ' + short_type(c)
                row = ET.SubElement(root, 'mxCell', id=n + '.' + c['name'], value=label,
                    style='text;html=1;align=left;verticalAlign=middle;spacingLeft=8;fontSize=12;whiteSpace=wrap;strokeColor=#d7dce2;fillColor=none;', vertex='1', parent=n)
                ET.SubElement(row, 'mxGeometry', x='0', y=str(36+i*25), width=str(w), height='25', **{'as': 'geometry'})
        for i, (n, fk) in enumerate(relations(primary)):
            c = fk['columns'][0]; parent = target(fk)
            col = next(x for x in TABLES[n]['columns'] if x['name'] == c)
            start = 'ERzeroToOne' if pk(n) == [c] else 'ERzeroToMany'
            end = 'ERzeroToOne' if col['nullable'] else 'ERmandOne'
            dashed = '0' if c in pk(n) else '1'
            exit_x, entry_x = (1, 0) if pos[n][0] < pos[parent][0] else (0, 1)
            if n == parent:
                exit_x = entry_x = 1
            edge = ET.SubElement(root, 'mxCell', id='fk-' + str(i), value=c,
                style=f'edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;startArrow={start};endArrow={end};startFill=0;endFill=0;startSize=14;endSize=14;strokeWidth=1.5;dashed={dashed};strokeColor=#475569;fontSize=11;labelBackgroundColor=#ffffff;exitX={exit_x};exitY=0.5;exitPerimeter=0;entryX={entry_x};entryY=0.5;entryPerimeter=0;',
                edge='1', parent='1', source=n+'.'+c, target=parent+'.'+fk['target_columns'][0])
            ET.SubElement(edge, 'mxGeometry', relative='1', **{'as': 'geometry'})
    ET.indent(mxfile)
    ET.ElementTree(mxfile).write(ROOT / 'Thiet-ke-du-lieu.drawio', encoding='utf-8', xml_declaration=True)


if __name__ == '__main__':
    assert len(ORDER) == len(set(ORDER)) == len(TABLES) == 26
    assert len(relations(ORDER)) == 41
    overview = mermaid(ORDER, [])
    revise_report(overview)
    svg_preview(overview, ORDER, [])
    appendix = ['# Phụ lục — Sơ đồ dữ liệu theo phân hệ\n\n[Sơ đồ tổng thể và đặc tả dữ liệu](Thiet-ke-du-lieu-4.1-4.2.md).\n\nBảng màu xám chỉ hiển thị PK và một thuộc tính nhận diện. Chỉ các FK của phân hệ đang xét được nối; sơ đồ tổng thể thể hiện toàn bộ 41 quan hệ.\n\n']
    pages = [('Tổng thể', ORDER, [])]
    for cls, title, fill, stroke, primary in GROUPS:
        context = context_for(primary); code = mermaid(primary, context)
        appendix.append('## ' + title + '\n\n```mermaid\n' + code + '\n```\n\n')
        svg_preview(code, primary, context)
        pages.append((title, primary, context))
    (ROOT / 'so-do-chi-tiet.md').write_text(''.join(appendix))
    drawio(pages)
    print('Generated 26-table / 41-FK report, explicit domains, six SVG previews and six editable draw.io pages.')
