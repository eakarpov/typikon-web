"""Run from typikon-su with the two source DOCX files."""
import hashlib, json, re, zipfile
from pathlib import Path
from xml.etree import ElementTree as ET

W = '{http://schemas.openxmlformats.org/wordprocessingml/2006/main}'
RID = '{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id'
def plain(p):
    return ''.join(x.text or '' if x.tag==W+'t' else '\n' if x.tag==W+'br' else ' ' if x.tag==W+'tab' else '' for x in p.iter()).strip()

def extract(pattern, alias, name, author, description, category, kind):
    f = next(Path('.').glob(pattern))
    k = category=='patristic'
    z = zipfile.ZipFile(f)
    body = ET.fromstring(z.read('word/document.xml')).find(W+'body')
    urls = {x.get('Id'):x.get('Target') for x in ET.fromstring(z.read('word/_rels/document.xml.rels')) if x.get('TargetMode')=='External'}
    notes = {} if k else {x.get(W+'id'): '\n'.join(plain(p) for p in x.iter(W+'p')) for x in ET.fromstring(z.read('word/footnotes.xml')) if not x.get(W+'type')}
    ps = [p for p in body.iter(W+'p') if plain(p)]
    assert len(ps)==(676 if k else 17492)
    def style(p):
        s=p.find(W+'pPr/'+W+'pStyle')
        return s.get(W+'val') if s is not None else ''
    if k:
        starts={0:'Предисловие к читателю',16:'Молитва и благодарение',22:'Оглавление',33:'Часть I. О терпении и страдании Христовом',114:'Часть II. Из житий святых отцов, Пролога и Печерского патерика',585:plain(ps[585])}
        chapters=[i for i,p in enumerate(ps) if i>=250 and style(p)=='Рубрика' and plain(p).startswith('Глава')]
        assert len(chapters)==44
        for n,i in enumerate(chapters,1):
            starts[248 if n==1 else i]=f'Часть III. Глава {n}. '+plain(ps[i]).split('.',1)[1].strip()
        for i,p in enumerate(ps):
            if style(p)=='Насловпоговора': starts[i]='Поговор. '+plain(p)
    else:
        starts={3:'Предисловие',34:'Начало летописи',112:plain(ps[112]),116:'Хронология. От Адама',17132:'Синопсис. О начале древнего славенского народа'}
        for i,p in enumerate(ps):
            if style(p) not in ('Heading1','Heading2'): continue
            t=plain(p)
            if 292<=i<948: starts[i]='Хронология. '+t
            if 948<=i<17132 and 'ТЫ́СѦЩИ' in t:
                starts[i]=t.split('\n')[0]
            if i>17143 and i!=17150: starts[i]='Синопсис. '+t
    sections=[]
    seen=[]
    def render(p):
        i=indices[p]
        if i in starts:
            sections.append(dict(name=' '.join(starts[i].split()),lines=[],footnotes=[]))
        sec=sections[-1]
        heading=not k and style(p).startswith('Heading')
        parts=[]
        for child in p:
            for r in child.iter(W+'r'):
                color=r.find(W+'rPr/'+W+'color')
                red=color is not None and color.get(W+'val')=='932719'
                for x in r:
                    if x.tag==W+'t':
                        t=x.text or ''
                        parts.append('{k|'+t+'}' if red and t.strip() else t)
                    if x.tag in (W+'br',W+'tab'): parts.append('\n' if x.tag==W+'br' else ' ')
                    if x.tag==W+'footnoteReference':
                        ref=x.get(W+'id')
                        seen.append(ref)
                        sec['footnotes'].append(notes[ref])
                        parts.append('{%d}'%len(sec['footnotes']))
            if child.tag==W+'hyperlink' and child.get(RID):
                url=urls[child.get(RID)]
                assert url.startswith('https://')
                if url!=plain(child): parts.append(' ('+url+')')
        line=''.join(parts).strip()
        assert re.sub(r'\s+','',plain(p)) in re.sub(r'\s+','',re.sub(r'\{\d+\}|\{k\||\}', '',line)) or 'https://' in line
        return '\n'.join('{k|'+l+'}' if heading and l else l for l in line.split('\n'))
    indices={p:i for i,p in enumerate(ps)}
    for b in body:
        if b in indices and style(b)!='CopyMark':
            line=render(b)
            sections[-1]['lines'].append(line)
        if b.tag==W+'tbl':
            rows=[]
            for row in b.findall(W+'tr'):
                cells=[' '.join(render(p).replace('\n',' ') for p in c.iter(W+'p') if p in indices) for c in row.findall(W+'tc')]
                if any(cells):
                    if len(cells)==11 and not cells[5]:
                        rows.append(' │ '.join(x or '—' for x in cells[:5])+'  ║  '+' │ '.join(x or '—' for x in cells[6:]))
                    else: rows.append(' │ '.join(x or '—' for x in cells) if sum(map(bool,cells))>1 else ''.join(cells))
            sections[-1]['lines'].append('\n'.join(rows))
    assert len(seen)==len(set(seen)) and set(seen)==set(notes) and all(notes.values())
    assert len(starts)==len(sections)
    for s in sections:
        s['content']='\n\n'.join(s.pop('lines'))
        assert s['content'].count('{')==s['content'].count('}')
    print(alias,len(sections),len(seen),max(len(s['content']) for s in sections))
    return dict(alias=alias,name=name,author=author,description=description,category=category,kind=kind,source=f.name,sourceSha256=hashlib.sha256(f.read_bytes()).hexdigest(),sections=sections)

books=[
    extract('Крины*docx','kriny-selnyya','Крины сельныя, или Цветы прекрасныя','','Три части сборника по рукописи РГБ, ф. 178.1, № 1385. Церковнославянский текст с ударениями и киноварью. В конце книги помещены примечания редакции на сербском языке.','patristic','Teaching'),
    extract('Dimitrije_Rostovski_Tom_4.docx','keleynyy-letopisets-tom-4','Келейный летописец. Сочинения святителя Димитрия Ростовского. Том 4','Святитель Димитрий Ростовский','Москва, Синодальная типография, 1817. Летопись с хронологией и пасхальными таблицами. Третье отделение тома содержит «Синопсис».','historical','Historic')]
Path('library-2026-12-24.json').write_text(json.dumps(books,ensure_ascii=False,indent=2)+'\n')
