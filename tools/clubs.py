"""Builds clubs.json: who has been on both of two teams, back to 1920, from Wikipedia's lists of each team's players.
Usage: python3 tools/clubs.py folder_to_keep_downloads_in clubs.json (can be stopped and run again)"""
import json, os, re, sys, time, urllib.error, urllib.parse, urllib.request
DIR, OUT = sys.argv[1], sys.argv[2]
PAIRS = [('GB', 'MIN'), ('DAL', 'PHI'), ('NE', 'NYJ'), ('DAL', 'WAS'), ('SF', 'SEA'), ('KC', 'LV'), ('BAL', 'PIT'), ('NYG', 'NYJ'), ('CHI', 'GB'), ('DEN', 'KC'), ('LA', 'SF'), ('CIN', 'CLE'), ('BUF', 'NE'), ('MIA', 'NE'), ('ATL', 'NO')]
CALLED = {'GB': 'Green Bay Packers', 'MIN': 'Minnesota Vikings', 'DAL': 'Dallas Cowboys', 'PHI': 'Philadelphia Eagles', 'NE': 'New England Patriots|Boston Patriots', 'NYJ': 'New York Jets|New York Titans (AFL)', 'WAS': 'Washington Commanders|Washington Redskins|Washington Football Team|Boston Redskins', 'SF': 'San Francisco 49ers', 'SEA': 'Seattle Seahawks',
          'KC': 'Kansas City Chiefs|Dallas Texans (AFL)', 'LV': 'Las Vegas Raiders|Oakland Raiders|Los Angeles Raiders', 'BAL': 'Baltimore Ravens', 'PIT': 'Pittsburgh Steelers', 'NYG': 'New York Giants', 'CHI': 'Chicago Bears', 'DEN': 'Denver Broncos', 'LA': 'Los Angeles Rams|St. Louis Rams|Cleveland Rams', 'CIN': 'Cincinnati Bengals', 'CLE': 'Cleveland Browns', 'BUF': 'Buffalo Bills', 'MIA': 'Miami Dolphins', 'ATL': 'Atlanta Falcons', 'NO': 'New Orleans Saints'}
def get(**k):
    k.update(format='json', formatversion=2)
    for i in range(40):
        try: return json.load(urllib.request.urlopen(urllib.request.Request('https://en.wikipedia.org/w/api.php?' + urllib.parse.urlencode(k), headers={'User-Agent': 'category-list-script/1.0 (python; small one-off batch)'}), timeout=40))
        except urllib.error.HTTPError as e: time.sleep(int(e.headers.get('retry-after') or 10) + 1)
        except OSError: time.sleep(5)
def names(c):
    f = os.path.join(DIR, 'cat_' + c + ' players.json')
    if not os.path.exists(f):
        L, more = [], {}
        while True:
            j = get(action='query', list='categorymembers', cmtitle=f'Category:{c} players', cmlimit=500, cmnamespace='0', **more); L += [x['title'] for x in j['query']['categorymembers']]; more = j.get('continue')
            if not more: break
            time.sleep(2)
        json.dump(L, open(f, 'w', encoding='utf8')); print(c, len(L), flush=True)
    return json.load(open(f, encoding='utf8'))
ON = {t: {n for c in s.split('|') for n in names(c) if not n.startswith('List')} for t, s in CALLED.items()}
json.dump({f'{a} {b}': sorted({re.sub(r' \(.*', '', n) for n in ON[a] & ON[b]}) for a, b in PAIRS}, open(OUT, 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':')); print('DONE', flush=True)
