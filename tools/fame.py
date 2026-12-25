"""Builds fame.json: how many times each player's Wikipedia page is read in a normal month (the middle day of the last 60, times 30). It decides what a player is
worth in the daily: the fewer people look him up, the more points. Usage: python3 tools/fame.py names.json players.csv fame.json (can be stopped and run again)"""
import csv, json, os, re, statistics, sys, time, urllib.error, urllib.parse, urllib.request
from collections import defaultdict
NAMES, OUT = json.load(open(sys.argv[1], encoding='utf8')), sys.argv[3]
WORK = OUT + '.part'; PAGE = json.load(open(WORK, encoding='utf8')) if os.path.exists(WORK) else {}      # title asked for: [reads, is this a football player]
bare = lambda n: re.sub(r'[^a-z]', '', re.sub(r',? (Jr\.?|Sr\.?|I{2,3}|IV|V)$', '', n).lower())
# a normal day times 30, so that one big day in the news does not make anybody famous
month = lambda days: round(statistics.median(v or 0 for v in days.values()) * 30) if days else 0
def get(**k):
    k.update(format='json', formatversion=2)
    for i in range(30):
        try: return json.load(urllib.request.urlopen(urllib.request.Request('https://en.wikipedia.org/w/api.php?' + urllib.parse.urlencode(k), headers={'User-Agent': 'page-views-script/1.0 (python; small one-off batch)'}), timeout=40))
        except urllib.error.HTTPError as e: w = int(e.headers.get('retry-after') or 10) + 1; print('wait', w, flush=True); time.sleep(w)
        except OSError: time.sleep(5)
def ask(T):
    T = list(dict.fromkeys(t for t in T if t not in PAGE and '|' not in t)); tries = defaultdict(int)
    while T:
        now, T = T[:50], T[50:]; q = get(action='query', prop='pageviews|description', titles='|'.join(now), redirects=1, pvipdays=60)['query']
        to = {r['from']: r['to'] for r in q.get('normalized', []) + q.get('redirects', [])}; P = {p['title']: p for p in q['pages']}
        for t in now:
            e = t
            while e in to: e = to[e]
            p = P.get(e); tries[t] += 1
            if p and not p.get('missing') and 'pageviews' not in p and tries[t] < 5: T.insert(0, t); continue      # not counted yet: ask again
            PAGE[t] = [month(p['pageviews']), bool(re.search(r'football|quarterback|linebacker|running back|wide receiver|NFL', p.get('description', '')))] if p and 'pageviews' in p else [0, False]
        json.dump(PAGE, open(WORK, 'w', encoding='utf8')); print(len(PAGE), 'done', len(T), 'to go', flush=True); time.sleep(4)
ask(NAMES)
# more than one person by that name: the page says which one it is
SAY = {'QB': 'quarterback', 'RB': 'running back', 'HB': 'running back', 'FB': 'fullback', 'WR': 'wide receiver', 'TE': 'tight end', 'K': 'placekicker', 'P': 'punter', 'LS': 'long snapper', 'CB': 'cornerback', 'S': 'safety', 'SS': 'safety', 'FS': 'safety', 'SAF': 'safety', 'DB': 'defensive back',
       'DE': 'defensive end', 'DT': 'defensive tackle', 'NT': 'defensive tackle', 'LB': 'linebacker', 'OLB': 'linebacker', 'ILB': 'linebacker', 'MLB': 'linebacker', 'T': 'offensive tackle', 'OT': 'offensive tackle', 'G': 'guard', 'OG': 'guard', 'C': 'center', 'OL': 'offensive lineman', 'DL': 'defensive lineman'}
JOB = defaultdict(set)
for p in csv.DictReader(open(sys.argv[2], encoding='utf8')): JOB[bare(p['display_name'])].add((SAY.get(p['position'], ''), p['birth_date'][:4]))
def more(n):
    yield f'{n} (American football)'; yield f'{n} (gridiron football)'
    for w, y in JOB[bare(n)]:
        if w: yield f'{n} ({w})'; yield f'{n} ({w}, born {y})'
        if y: yield f'{n} (American football, born {y})'
lost = [n for n in NAMES if not PAGE[n][1]]; print('not found at first:', len(lost))
# most of those pages do not exist: look which ones do first, because counting is what Wikipedia is slow with
T = list(dict.fromkeys(t for n in lost for t in more(n) if t not in PAGE))
for i in range(0, len(T), 50):
    q = get(action='query', titles='|'.join(T[i:i + 50]))['query']; gone = {p['title'] for p in q['pages'] if p.get('missing')}
    for t in T[i:i + 50]:
        if t in gone: PAGE[t] = [0, False]
    json.dump(PAGE, open(WORK, 'w', encoding='utf8')); print('looked at', i + 50, 'of', len(T), flush=True); time.sleep(1)
ask(t for n in lost for t in more(n))
V = {}
for n in NAMES:
    v = max([PAGE[t][0] for t in [n, *more(n)] if t in PAGE and PAGE[t][1]], default=0)
    if v: V[bare(n)] = max(v, V.get(bare(n), 0))
json.dump({'views': dict(sorted(V.items()))}, open(OUT, 'w', encoding='utf8'), separators=(',', ':')); print('DONE', len(V), 'of', len(NAMES), flush=True)
