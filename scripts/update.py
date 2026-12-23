#!/usr/bin/env python3
"""自動整理全台電影場次，寫成網頁要用的 site/data.json。

1. 讀開眼電影網各戲院公開的時刻表。一次最多開兩頁，每頁之間會停一下。
2. 整理片名、版本、地點和時間。
3. 某一頁讀不到，就沿用上次的資料；整體突然少太多，就不更新，網站留在上一版。
4. 對方拒絕讀取（403、429）就馬上停下來，不重試也不繞過。

python scripts/update.py          只補明天和還沒有的日期（晚上用）
python scripts/update.py --full   全部日期重讀一次（清晨用）
"""
import concurrent.futures as cf
import datetime as dt
import html
import json
import os
import pathlib
import re
import sys
import time
import urllib.error
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT, FILMS = ROOT / 'site/data.json', ROOT / 'scripts/films.json'
KNOWN = json.loads((ROOT / 'scripts/known.json').read_text('utf-8'))
MAP = json.loads((ROOT / 'site/map.json').read_text('utf-8'))
SOURCE = os.environ.get('SOURCE', 'https://www.atmovies.com.tw').rstrip('/')
AGENT = f"next-show/1.0 (student project; +https://github.com/{os.environ.get('GITHUB_REPOSITORY', 'next-show-tw/next-show')})"
PAUSE = float(os.environ.get('PAUSE', '0.3'))
NOW = dt.datetime.fromisoformat(os.environ['NOW']) if os.environ.get('NOW') else dt.datetime.now(dt.timezone(dt.timedelta(hours=8))).replace(tzinfo=None)


class Refused(Exception):
    """對方不讓程式讀"""


def get(path):
    """讀一頁。讀不到回傳 None，被拒絕就整個停下來。"""
    for wait in (4, 12, 0):
        try:
            req = urllib.request.Request(SOURCE + path, headers={'User-Agent': AGENT, 'Accept-Language': 'zh-TW,zh;q=0.9'})
            with urllib.request.urlopen(req, timeout=45) as r:
                body = r.read().decode('utf-8', 'replace')
            time.sleep(PAUSE)
            return body
        except urllib.error.HTTPError as e:
            if e.code in (401, 403, 429):
                raise Refused(f'開眼拒絕讀取（{e.code}）：{path}') from None
            if e.code == 404:
                return None
        except (urllib.error.URLError, TimeoutError, ConnectionError, OSError):
            pass
        time.sleep(wait)
    return None


def many(paths):
    with cf.ThreadPoolExecutor(2) as pool:
        out = list(pool.map(get, paths))
    again = [i for i, b in enumerate(out) if b is None]
    if again and len(again) <= max(5, len(paths) * .2):          # 少數幾頁沒讀到，休息一下再試一次
        time.sleep(20 if PAUSE else 0)
        for i in again:
            out[i] = get(paths[i])
    return out


# ---------- 讀網頁 ----------
def text(s):
    return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]*>', ' ', s)).replace('\xa0', ' ')).strip()


def read_area(body, area):
    """縣市頁：這裡有哪些戲院"""
    parts, out = re.split(r'<a href="/showtime/(t\w+)/a\d\d/"', body), {}
    for tid, chunk in zip(parts[1::2], parts[2::2]):
        name, box = re.search(r'>(.*?)</a>', chunk, re.S), re.search(r'<ul>(.*?)</ul>', chunk, re.S)
        if not name or not box or tid in out:
            continue
        items = re.split(r'<li>', box[1], flags=re.I)[1:]
        web = re.search(r'<a href="([^"]*)"[^>]*>\s*網站', box[1])
        out[tid] = dict(area=area, name=text(name[1]), addr=text(items[0]) if items else '', phone=text(items[1]) if len(items) > 1 else '', web=html.unescape(web[1]).strip() if web else '')
    return out


def read_schedule(body, tid):
    """戲院頁：哪一天、還有哪幾天可以看、每部片的版本和時間"""
    head = re.search(r'<h3>\s*(\d{4})/(\d{1,2})/(\d{1,2})', body)
    if not head:
        return None
    day = dt.date(*map(int, head.groups())).isoformat()
    more = {f'{d[:4]}-{d[4:6]}-{d[6:]}' for d in re.findall(rf'/showtime/{tid}/a\d\d/(\d{{8}})/', body)}
    geo = re.search(r'"latitude":\s*"([\d.]+)",\s*"longitude":\s*"([\d.]+)"', body)
    rows = []
    for part in re.split(r'<ul id="theaterShowtimeTable">', body)[1:]:
        film = re.search(r'class="filmTitle">.*?<a href="/movie/(\w+)/">(.*?)</(?:a|li)>', part, re.S)
        if not film:
            continue
        mins = re.search(r'片長：\s*(\d+)', part)
        for box in re.findall(r'<ul>(.*?)</ul>', part, re.S):
            ver, times = [], []
            for cls, item in re.findall(r'<li([^>]*)>(.*?)</li>', box, re.S):
                t = text(item)
                m = re.match(r'(\d{1,2})[：:](\d{2})', t)
                if 'filmVersion' in cls:
                    if times:
                        rows.append([film[1], text(film[2]), int(mins[1]) if mins else 0, ' '.join(ver), times])
                        ver, times = [], []
                    ver.append(t)
                elif m:
                    times.append(f'{int(m[1]) % 24:02d}{m[2]}')
            if times:
                rows.append([film[1], text(film[2]), int(mins[1]) if mins else 0, ' '.join(ver), times])
    return dict(day=day, more=more, geo=(float(geo[1]), float(geo[2])) if geo else None, rows=rows)


def split_title(s):
    """「沙丘：第三部 Dune: Part Three」拆成中文片名和英文片名"""
    s = re.sub(r'\s*@movies.*$', '', s).strip()
    han = r'\u3040-\u30ff\u3400-\u9fff'
    m = re.match(rf'(.*?[{han}].*?)\s+((?=[^{han}]*[A-Za-z]{{2}})[A-Za-z0-9"\'“‘(\[#¡¿][^{han}]*)$', s)
    return (m[1].strip(), m[2].strip()) if m else (s, '')


# ---------- 整理 ----------
HALLS = '佳佳廳 地球廳 水影威尼斯 水晶廳 皇家廳 紅寶廳 紅廳 綠寶廳 翡翠廳 藍寶廳 藍廳 黃寶廳 丹普廳'.split()
VERSIONS = [(re.compile(p, re.I), n) for p, n in [
    (r'ULTRA 4DX版?', 'ULTRA 4DX'), (r'4DX版?', '4DX'), (r'MX4D版?', 'MX4D'), (r'SCREENX版?', 'ScreenX'), (r'Dolby Cinema( INFINIT\w*)?版?', 'Dolby Cinema'), (r'IMAX版?', 'IMAX'),
    (r'杜比ATMOS廳|ATMOS版?', 'Atmos'), (r'DVA版?', 'Dolby Vision'), (r'DTS版?', 'DTS:X'), (r'(LG )?LED版?', 'LED'), (r'TITAN廳?', 'TITAN'), (r'MUCROWN廳?', 'MUCROWN'), (r'Gold Class', 'Gold Class'),
    (r'LUXE', 'LUXE'), (r'REMMI', 'REMMI'), (r'寬巨幕版?', '寬巨幕'), (r'3D數位版|3D版?', '3D'), (r'INFINITY( VISION)?版?|\bIV版?', 'Infinity Vision'), (r'國語版|中文版?', '國語'), (r'台語版', '台語'),
    (r'日[文語]版?', '日語'), (r'英[文語]版?', '英語'), (r'韓[文語]版?', '韓語'), (r'粵語版?', '粵語'), (r'4?K(數位修復|全新修復|修復)版?', '4K 修復'), (r'沙發版?', '沙發廳'), (r'QA場?', 'QA 場'), (r'彩蛋版?', '彩蛋版')]]


def version(raw):
    """各家寫法不同的版本名稱，整理成同一種。回傳「版本,版本@影廳」"""
    s, out, hall = raw.replace('-', ' '), [], ''
    for h in HALLS:
        if h in s:
            hall, s = h, s.replace(h + '版', '').replace(h, '')
    for p, n in VERSIONS:
        if p.search(s):
            out.append(n)
            s = p.sub(' ', s)
    for rest in s.split():                       # 沒看過的版本就照原文留著
        if rest not in ('數位', '數位版', '版', '2D', '2D版', '廳') and len(rest) <= 8 and '|' not in rest and ',' not in rest and '@' not in rest:
            out.append(rest)
    return ','.join(dict.fromkeys(out)) + ('@' + hall if hall else '')


def tai(s):
    return s.replace('臺', '台')


def towns():
    """地圖檔還原成每個鄉鎮市區的邊界，用來查座標在哪一區"""
    (sx, sy), (tx, ty), arcs = MAP['k']['scale'], MAP['k']['translate'], []
    for a in MAP['a']:
        x = y = 0
        pts = []
        for dx, dy in a:
            x, y = x + dx, y + dy
            pts.append((x * sx + tx, y * sy + ty))
        arcs.append(pts)
    ring = lambda r: [p for k, i in enumerate(r) for p in (arcs[i] if i >= 0 else arcs[~i][::-1])[1 if k else 0:]]
    return [(tai(MAP['c'][t[0]]), tai(t[1]), [ring(r) for r in t[4]]) for t in MAP['t']]


def locate(all_towns, addr, lat, lng):
    for c, n, _ in all_towns:
        if addr.startswith(c + n):
            return c, n
    for c, n, rings in all_towns:
        for r in rings:
            inside, j = False, len(r) - 1
            for i in range(len(r)):
                if (r[i][1] > lat) != (r[j][1] > lat) and lng < (r[j][0] - r[i][0]) * (lat - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]:
                    inside = not inside
                j = i
            if inside:
                return c, n
    return None


def website(tid, t):
    w = t['web']
    if '秀泰' in t['name']:
        return 'https://www.showtimes.com.tw/ticketing'
    if not w.startswith('http') or 'reurl.cc' in w:          # 沒寫官網，或只給短網址，就連到開眼那一頁
        return f"https://www.atmovies.com.tw/showtime/{tid}/{t['area']}/"
    return re.match(r'https?://[^/]+/', w + '/')[0] if '%26' in w or 'eslite' in w else w


def load_old():
    try:
        d = json.loads(OUT.read_text('utf-8'))
    except (OSError, ValueError):
        return {}, {}, {}
    if 'days' not in d:
        return {}, {}, {}
    shows = {}
    for line in d['shows']:
        day, c, f, ver, times = line.split('|')
        shows.setdefault((d['days'][int(day)], d['cinemas'][int(c)][0]), []).append([d['films'][int(f)][0], ver, times.split()])
    return shows, {c[0]: c for c in d['cinemas']}, {f[0]: f for f in d['films']}


def main(full):
    first = (NOW - dt.timedelta(hours=4)).date().isoformat()                    # 凌晨四點前，還算前一天晚上
    tomorrow = (NOW.date() + dt.timedelta(days=1)).isoformat()
    old, old_c, old_f = load_old()

    # 1. 各縣市有哪些戲院
    start = get('/showtime/a02/')
    if not start or 'showtime' not in start:
        sys.exit('開眼的戲院列表讀不到，這次不更新。')
    areas = sorted(set(re.findall(r'href="/showtime/(a\d\d)/"', start)) | {'a02'})
    th = {}
    for a, body in zip(areas, many([f'/showtime/{a}/' for a in areas])):
        if body:
            th.update({k: v for k, v in read_area(body, a).items() if k not in th})
    if len(th) < 40:
        sys.exit(f'只找到 {len(th)} 家戲院，網頁可能改版了，這次不更新。')

    # 2. 每家戲院今天的頁面，順便知道它排到哪一天
    pages, new, jobs, lost, blank = 0, {}, [], [], []
    def take(tid, body, want=None):
        s = read_schedule(body, tid) if body else None
        if body and not s and not want:
            blank.append(th[tid]['name'])
            return dict(day='9999', more=[], geo=None)
        if not s or (want and s['day'] != want):
            lost.append(f"{th[tid]['name']}{' ' + want[5:] if want else ''}")
            if want and (want, tid) in old:
                new[want, tid] = old[want, tid]
            return None
        new[s['day'], tid] = [[r[0], version(r[3]), r[4]] for r in s['rows']]
        for r in s['rows']:
            f = names.setdefault(r[0], [[], 0])
            if r[1] not in f[0]:
                f[0].append(r[1])
            f[1] = f[1] or r[2]
        return s
    names, geo = {}, {}
    ids = list(th)
    for tid, body in zip(ids, many([f"/showtime/{t}/{th[t]['area']}/" for t in ids])):
        s = take(tid, body)
        if s is None:
            new.update({k: v for k, v in old.items() if k[1] == tid})
            continue
        geo[tid] = s['geo']
        for d in sorted(s['more']):
            if d <= s['day']:
                continue
            if full or d <= tomorrow or (d, tid) not in old:
                jobs.append((tid, d))
            else:
                new[d, tid] = old[d, tid]
    pages += len(areas) + len(ids)
    if len(lost) + len(blank) > len(ids) * .3:
        sys.exit(f'{len(ids)} 家戲院有 {len(lost) + len(blank)} 家讀不到，網頁可能改版了，這次不更新。')

    # 3. 其他日期
    for (tid, d), body in zip(jobs, many([f"/showtime/{t}/{th[t]['area']}/{d.replace('-', '')}/" for t, d in jobs])):
        take(tid, body, d)
    pages += len(jobs)
    if first < NOW.date().isoformat():
        new.update({k: v for k, v in old.items() if k[0] == first and k not in new})
    new = {k: v for k, v in new.items() if k[0] >= first and v}

    # 4. 突然少太多就不更新
    total = lambda s, d: sum(len(r[2]) for k, v in s.items() if k[0] == d for r in v)
    for d in {k[0] for k in old} & {k[0] for k in new}:
        a, b = total(old, d), total(new, d)
        if a > 300 and b < a * .6:
            sys.exit(f'{d} 從 {a} 場變成 {b} 場，少太多，先不更新。')
    if sum(len(v) for v in new.values()) < 200:
        sys.exit('場次太少，網頁可能改版了，這次不更新。')

    # 5. 沒看過的片，去它的介紹頁拿正式片名和英文片名
    cache = json.loads(FILMS.read_text('utf-8')) if FILMS.exists() else {}
    used = {r[0] for v in new.values() for r in v}
    todo = sorted(used - set(cache))
    for fid, body in zip(todo, many([f'/movie/{f}/' for f in todo])):
        t = re.search(r'<title>([^<]*)</title>', body or '')
        t = re.sub(r'\s*@movies.*$', '', text(t[1])) if t else ''
        if t:
            cache[fid] = t
    pages += len(todo)
    FILMS.write_text(json.dumps({k: cache[k] for k in sorted(cache)}, ensure_ascii=False, indent=0) + '\n', 'utf-8')

    # 6. 寫檔
    days = sorted({k[0] for k in new})
    count = {}
    for (d, t), v in new.items():
        for r in v:
            count.setdefault(r[0], set()).add(t)
    rating = {t: k for k, v in KNOWN['rating'].items() for t in v}
    films = []
    for fid in sorted(used, key=lambda f: (-len(count[f]), f)):
        seen, mins = names.get(fid, [[], 0])
        main_, en = split_title(cache.get(fid) or (seen or [''])[0])
        before = old_f.get(fid, [fid, '', [], '', 0, ''])
        title = main_ or before[1]
        nick = [x for x in dict.fromkeys([*seen, *before[2], *KNOWN['alias'].get(title, []), KNOWN['english'].get(title, '')]) if x and x not in (title, en)]
        films.append([fid, title, nick, en or KNOWN['english'].get(title, '') or before[3], KNOWN['minutes'].get(title) or mins or before[4], rating.get(title, '')])
    all_towns, cinemas = towns(), []
    for tid in [*ids, *(t for t in old_c if t not in th)]:
        if not any(k[1] == tid for k in new):
            continue
        t, at = th.get(tid), KNOWN['coords'].get(tid) or geo.get(tid) or (old_c[tid][7:9] if tid in old_c else None)
        if not t or not at:
            if tid in old_c:
                cinemas.append(old_c[tid])
            continue
        addr = tai(KNOWN['address'].get(tid, t['addr'])).replace('(', '（').replace(')', '）').replace(' ', '')
        where = locate(all_towns, addr, *at)
        if not where:
            continue
        c, n = where
        cinemas.append([tid, re.sub(r'(?<=CINEMAS)(?=\S)', ' ', t['name']), c, n, addr[len(c + n):] if addr.startswith(c + n) else addr[len(c):] if addr.startswith(c) else addr, t['phone'].replace('(語音)', '').strip(), website(tid, t), round(at[0], 5), round(at[1], 5)])
    fi, ci, di = {f[0]: i for i, f in enumerate(films)}, {c[0]: i for i, c in enumerate(cinemas)}, {d: i for i, d in enumerate(days)}
    lines = []
    for (d, tid), rows in sorted(new.items(), key=lambda kv: (kv[0][0], ci.get(kv[0][1], 999))):
        if tid not in ci:
            continue
        same = {}
        for fid, ver, times in rows:
            same.setdefault((fid, ver), set()).update(times)
        for (fid, ver), times in same.items():
            lines.append(f"{di[d]}|{ci[tid]}|{fi[fid]}|{ver}|{' '.join(sorted(times, key=lambda t: (t < '0600', t)))}")
    dump = lambda rows: ',\n'.join(json.dumps(r, ensure_ascii=False, separators=(',', ':')) for r in rows)
    OUT.write_text(f'{{"updated":"{NOW:%Y-%m-%dT%H:%M}","days":{json.dumps(days)},"films":[\n{dump(films)}\n],"cinemas":[\n{dump(cinemas)}\n],"shows":[\n{dump(lines)}\n]}}\n', 'utf-8')

    # 7. 這次的結果
    report = [f'## 場次更新 {NOW:%m/%d %H:%M}', '', f'讀了 {pages} 頁，{len(cinemas)} 家戲院、{len(films)} 部片。', '', *([f"沒讀到、沿用上次資料的：{'、'.join(lost[:20])}", ''] if lost else []), *([f"這幾天沒有場次的：{'、'.join(blank)}", ''] if blank else []), '| 日期 | 戲院 | 場次 |', '|---|---|---|']
    report += [f"| {d} | {len({k[1] for k in new if k[0] == d})} | {total(new, d):,} |" for d in days]
    print('\n'.join(report))
    if os.environ.get('GITHUB_STEP_SUMMARY'):
        with open(os.environ['GITHUB_STEP_SUMMARY'], 'a', encoding='utf-8') as f:
            f.write('\n'.join(report) + '\n')


if __name__ == '__main__':
    try:
        main('--full' in sys.argv)
    except Refused as e:
        sys.exit(f'{e}。程式已停止，網站留在上一版。')
