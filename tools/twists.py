"""Adds every question about people to people.json, and how often each man is looked up, which is what decides the points.
Only things that are on record for every player are asked, so that no right answer is ever missing. Data: nflverse stats_player_reg_YEAR.csv, stats_player_post_YEAR.csv,
stats_player_week_YEAR.csv, roster_YEAR.csv (1920 on), roster_weekly_YEAR.csv, players.csv, draft_picks.csv and games.csv (CC BY 4.0), tools/fame.json (tools/fame.py) and tools/clubs.json (tools/clubs.py).
Run after facts.py: python3 tools/twists.py stats rosters_weekly players.csv stats_post stats_week rosters_to_1999 draft_picks.csv games.csv ask.json"""
import csv, glob, json, os, re, sys
from collections import Counter, defaultdict
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); OUT = os.path.join(root, 'people.json')
DIR, ROSW, MEN, POSTS, WEEKS, OLDER, DRAFT, GAMES, ASKED = sys.argv[1:10]; J = json.load(open(OUT, encoding='utf8')); TEAMS = json.load(open(os.path.join(root, 'data.json'), encoding='utf8'))['teams']
F = json.load(open(os.path.join(root, 'tools', 'fame.json'), encoding='utf8')); VIEWS = F['views']
bare = lambda n: re.sub(r'[^a-z]', '', re.sub(r',? (Jr\.?|Sr\.?|I{2,3}|IV|V)$', '', n).lower()); fame = lambda n: VIEWS.get(bare(n), 0)
PLACE = {}
for i, n in enumerate(J.pop('order')): PLACE.setdefault(bare(n), i)
rank = lambda n: (-fame(n), PLACE.get(bare(n), 1e6), n)      # most looked up first. Those too little known to have been counted come last, best careers first
num = lambda v: float(v) if v not in ('', None, 'NA') else 0
read = lambda f: list(csv.DictReader(open(f, encoding='utf8')))
MAN = {p['gsis_id']: p for p in read(MEN) if p['gsis_id']}; 
# two men with one name: the one who did more has it to himself, and the other goes by his position too
JOB = {'QB': 'quarterback', 'RB': 'running back', 'FB': 'fullback', 'WR': 'receiver', 'TE': 'tight end', 'K': 'kicker', 'P': 'punter', 'LS': 'long snapper', 'CB': 'cornerback', 'S': 'safety', 'SS': 'safety', 'FS': 'safety', 'SAF': 'safety', 'DB': 'defensive back', 'LB': 'linebacker', 'OLB': 'linebacker', 'ILB': 'linebacker', 'MLB': 'linebacker', 'EDGE': 'edge rusher', 'DE': 'defensive end', 'DT': 'defensive tackle', 'NT': 'defensive tackle', 'DL': 'defensive lineman'}
Y = [r for f in sorted(glob.glob(DIR + '/stats_player_reg_*.csv')) for r in read(f) if r['season_type'] == 'REG']
DONE = defaultdict(float)      # how much each man did, roughly: a yard is 1, a tackle 25, a sack 100
for r in Y: DONE[r['player_id']] += num(r['passing_yards']) / 3 + num(r['rushing_yards']) + num(r['receiving_yards']) + 25 * num(r['def_tackles_solo']) + 100 * num(r['def_sacks']) + 100 * num(r['def_interceptions']) + 10 * num(r['games'])
for d in read(DRAFT):      # and how good a career it was, which is all that shows for a lineman
    if d['gsis_id'] in MAN: DONE[d['gsis_id']] += 120 * num(d['w_av']) + (8000 if d['hof'] == 'TRUE' else 0)
TOP = {}
for i, p in MAN.items():
    k = p['display_name']
    if k not in TOP or DONE[i] > DONE[TOP[k]]: TOP[k] = i
def name(i):
    if i not in MAN: return None
    n = MAN[i]['display_name']; return n if TOP[n] == i else f"{n} ({JOB.get(MAN[i]['position'], 'lineman')})"
for r in Y: r['n'] = name(r['player_id']) or r['player_display_name']; r['p'] = (MAN.get(r['player_id']) or r)['position']
ROS = {(r['season'], r['team'], r['gsis_id'], r['jersey_number'].replace('.0', '')) for f in sorted(glob.glob(DIR + '/roster_2*.csv') + glob.glob(ROSW + '/roster_weekly_*.csv')) for r in read(f) if r['gsis_id']}
LINE, PASSER = {'T', 'G', 'C', 'OT', 'OG', 'OL'}, 'QB'; DEF = {'DE', 'DT', 'NT', 'DL', 'LB', 'OLB', 'ILB', 'MLB', 'CB', 'S', 'SS', 'FS', 'SAF', 'DB', 'EDGE'}
ALLQ = []
# the playoffs too, for whatever counts whenever it happened
E = [r for f in sorted(glob.glob(POSTS + '/stats_player_post_*.csv')) for r in read(f) if r['season_type'] == 'POST']
for r in E: r['n'] = name(r['player_id']) or r['player_display_name']; r['p'] = (MAN.get(r['player_id']) or r)['position']
E = Y + E
W = [r for f in sorted(glob.glob(WEEKS + '/*.csv')) for r in read(f)]
for r in W: r['n'] = name(r['player_id']) or r['player_display_name']
# the one worth 100 in each: somebody real who makes you say "no way", and why
GEM = {
    'thrown a touchdown': ('Spencer Lanning', 'The Browns punter threw one in 2013'), 'quarterback who has caught': ('David Blough', 'The Lions backup caught one from receiver Danny Amendola in 2019'), 'lineman who has caught': ('Tom Ashworth', 'The Patriots tackle caught one from Tom Brady in 2005'),
    'defensive player': ('Spencer Havner', 'A Packers linebacker who moved to tight end and caught four in 2009'), '35 touchdowns': ('Steve Beuerlein', 'Threw 36 for the Panthers in 1999'), 'run for 500': ('Rich Gannon', 'Ran for 529 with the Raiders in 2000, when he was 34'),
    'run for 1,000': ('Olandis Gary', 'Ran for 1,159 as a rookie in 1999, after Terrell Davis got hurt'), '1,000 receiving': ('Mike Furrey', 'Caught 98 passes for the Lions in 2006. The year before he played safety'), 'tight end with 800': ('Brandon Myers', 'Had 806 for the Raiders in 2012'),
    '100 catches': ('Hunter Renfrow', 'Caught 103 in 2021, after starting out as a college walk-on'), '10 touchdown catches': ('Derrick Mayes', 'Caught 10 for the Seahawks in 1999'), '10 sacks': ('Charlie Clemons', 'Had 13.5 for the Saints in 2001'), '7 interceptions': ('Anthony Henry', 'Had 10 as a rookie for the Browns in 2001'),
    '60-yard field goal': ('Rob Bironas', 'Beat the Colts with a 60-yarder in 2006'), 'punt return': ('Eddie Drummond', 'Took back four in one season for the Lions in 2004'), 'NFL punter': ('Zoltan Mesko', 'Born in Romania, drafted by the Patriots'), 'undrafted': ('Dominic Rhodes', 'Ran for 1,104 as a rookie for the Colts in 2001'),
    'teammate of Tom Brady': ('Steve Martin', 'Yes, really. A defensive tackle for the Patriots in 2002'), 'teammate of Patrick Mahomes': ('Darrelle Revis', 'Finished his career with the Chiefs in 2017, when Mahomes was a rookie'), 'teammate of Aaron Rodgers': ('Jeff Saturday', "Peyton Manning's center played his last season in Green Bay"),
    'or shorter': ('Trindon Holliday', "He was 5'5\" and still ran back kicks for touchdowns"), 'or taller': ('King Dunlap', "A 6'9\" tackle, and King was his real name"), '350 pounds': ('Aaron Gibson', 'One of the heaviest men ever to play, at more than 400 pounds'),
    'president': ('Courtney Van Buren', 'A Chargers tackle with the name of president number eight'), 'same letter': ("Uani' Unga", 'A Giants linebacker, and the only double U since 1999'),
    'Hall of Fame': ('Ed Sabol', 'He never played. He started NFL Films'),
}
YEARS = defaultdict(int)
for p in MAN.values(): YEARS[bare(p['display_name'])] = max(YEARS[bare(p['display_name'])], int(num(p['years_of_experience'])))
# where nobody was picked: of those who played ten seasons or more, the one looked up the least
def gem(q, L):
    for k, (n, why) in GEM.items():
        if k in q and n in L: return n, why
    old = [n for n in L if YEARS[bare(n)] >= 10 and ' (' not in n]; ASK.update(sorted(old, key=lambda n: -PLACE.get(bare(n), 1e6))[:12])
    n = min([n for n in old if fame(n)] or L[-1:], key=fame); return n, f'Played {YEARS[bare(n)]} NFL seasons, but gets looked up only {fame(n):,} times a month'
ASK = set()      # who has to be in fame.json for that
def put(q, names, fam='record', least=12):
    seen, L = set(), []
    for n in sorted({n for n in names if n and ' ' in n}, key=rank):
        if n not in seen: seen.add(n); L.append(n)
    if len(L) < least: print("TOO FEW", len(L), q); return
    print(len(L), fam, q, '|', ', '.join(f'{n} {fame(n)}' for n in L[:4]), '..', ', '.join(f'{n} {fame(n)}' for n in L[-3:])); assert len(L) >= least, q; g, why = gem(q, L); L.remove(g); ALLQ.append([fam, q, L + [g], why])
has = lambda k, n, ok=lambda r: True: [r['n'] for r in (E if n == 1 or k == 'fg_long' else Y) if num(r[k]) >= n and ok(r)]
S = 'since 1999'
put(f'a player who is not a quarterback and has thrown a touchdown {S}', has('passing_tds', 1, lambda r: r['p'] != PASSER and r['position'] != PASSER))
put(f'a quarterback who has caught a touchdown {S}', has('receiving_tds', 1, lambda r: r['p'] == PASSER and r['position'] == PASSER))
put(f'an offensive lineman who has caught a touchdown {S}', has('receiving_tds', 1, lambda r: r['p'] in LINE and r['position'] in LINE | {'', 'NA'}))
put(f'a defensive player who has caught or run for a touchdown {S}', [r['n'] for r in E if r['p'] in DEF and r['position'] in DEF and num(r['receiving_tds']) + num(r['rushing_tds']) > 0])
put(f'a quarterback who has thrown 35 touchdowns in a season {S}', has('passing_tds', 35))
put(f'a quarterback who has run for 500 yards in a season {S}', has('rushing_yards', 500, lambda r: r['p'] == PASSER))
put(f'a player who has run for 1,000 yards in a season {S}', has('rushing_yards', 1000))
put(f'a player with 1,000 receiving yards in a season {S}', has('receiving_yards', 1000))
put(f'a tight end with 800 receiving yards in a season {S}', has('receiving_yards', 800, lambda r: r['p'] == 'TE'))
put(f'a player with 100 catches in a season {S}', has('receptions', 100))
put(f'a player with 10 touchdown catches in a season {S}', has('receiving_tds', 10))
put(f'a player with 10 sacks in a season {S}', has('def_sacks', 10))
put(f'a player with 7 interceptions in a season {S}', has('def_interceptions', 7))
put(f'a kicker who has made a 60-yard field goal {S}', has('fg_long', 60))
put(f'a player who has scored on a kick or punt return {S}', has('special_teams_tds', 1, lambda r: num(r['kickoff_return_yards']) + num(r['punt_return_yards']) > 0 and r['p'] not in LINE))
put('an NFL punter since 2010', [r['n'] for r in Y if int(r['season']) >= 2010 and r['p'] == 'P' and num(r['pt_att']) > 0])
runs = {r['n'] for r in Y if num(r['rushing_yards']) >= 1000}; und = {i for i, p in MAN.items() if not num(p['draft_year']) or p['draft_round'] in ('', 'NA')}
put(f'an undrafted player with 1,000 yards rushing or receiving in a season {S}', [r['n'] for r in Y if r['player_id'] in und and r['p'] in ('RB', 'WR', 'TE', 'FB') and max(num(r['rushing_yards']), num(r['receiving_yards'])) >= 1000])
put(f'a quarterback who has thrown for 4,000 yards in a season {S}', has('passing_yards', 4000)); put(f'a running back who has caught 60 passes in a season {S}', has('receptions', 60, lambda r: r['p'] in ('RB', 'FB', 'HB'))); put(f'a player with 5 forced fumbles in a season {S}', has('def_fumbles_forced', 5)) if 'def_fumbles_forced' in Y[0] else None
# teammates: on the roster of the same team in the same season
def mates(who, i):
    T = {(y, t) for y, t, j, _ in ROS if j == i}
    put(f'someone who has been a teammate of {who} in the NFL', [name(j) for y, t, j, _ in ROS if (y, t) in T and j != i], 'mate')
ID = lambda n: max((i for i, p in MAN.items() if p['display_name'] == n and p['position'] == 'QB'), key=lambda i: DONE[i])
for n in ('Tom Brady', 'Drew Brees', 'Patrick Mahomes', 'Aaron Rodgers', 'Josh Allen', 'Lamar Jackson', 'Joe Burrow', 'Jalen Hurts', 'Ben Roethlisberger', 'Eli Manning', 'Philip Rivers', 'Russell Wilson', 'Tony Romo', 'Cam Newton', 'Matthew Stafford', 'Matt Ryan', 'Baker Mayfield', 'Kirk Cousins', 'Dak Prescott', 'Justin Herbert', 'Mike Vick', 'Joe Flacco', 'Andrew Luck', 'Ryan Fitzpatrick'): mates(n, ID(n))
for n, pos in (('Rob Gronkowski', 'TE'), ('Travis Kelce', 'TE'), ('Larry Fitzgerald', 'WR'), ('Calvin Johnson', 'WR'), ('Antonio Brown', 'WR'), ('Adrian Peterson', 'RB'), ('Marshawn Lynch', 'RB'), ('Derrick Henry', 'RB'), ('J.J. Watt', 'DE'), ('Aaron Donald', 'DT')): mates(n, next(i for i, p in MAN.items() if p['display_name'] == n and DONE[i] > 3000 or p['display_name'] == n and TOP[n] == i))
# the body
played = {r['player_id'] for r in E} | {i for y, _, i, _ in ROS}; big = lambda ok: [name(i) for i, p in MAN.items() if i in played and num(p['height']) and ok(num(p['height']), num(p['weight']))]
put(f"an NFL player who is 5'7\" or shorter ({S})", big(lambda h, w: h <= 67)); put(f"an NFL player who is 6'8\" or taller ({S})", big(lambda h, w: h >= 80)); put(f'an NFL player who weighs 350 pounds or more ({S})', big(lambda h, w: w >= 350))
# the name
THEM = [dict(n=name(i)) for i in played if name(i)]
word = lambda W: [r['n'] for r in THEM if re.sub(r'.* ', '', re.sub(r',? (Jr\.?|Sr\.?|I{2,3}|IV|V)$', '', re.sub(r' \(.*', '', r['n']))).lower() in W]
put(f'an NFL player who shares a last name with a US president ({S})', word(set('washington adams jefferson madison monroe jackson harrison tyler polk taylor buren fillmore pierce buchanan lincoln johnson grant hayes garfield arthur cleveland mckinley taft wilson harding coolidge hoover roosevelt truman eisenhower kennedy nixon ford carter reagan bush clinton obama trump biden'.split())))
put(f'an NFL player whose first and last names start with the same letter ({S})', [r['n'] for r in THEM if ' ' in r['n'] and r['n'][0] == r['n'].split()[1][0]])
# the jersey
for k in ('12', '21', '88'): put(f'an NFL player who has worn No. {k} since 2000', [name(i) for y, t, i, no in ROS if no == k], 'jersey')
# both teams: on both rosters since 2000, or in Wikipedia's lists of both teams' players, back to 1920
ON = defaultdict(set); NOW = {'STL': 'LA', 'SD': 'LAC', 'OAK': 'LV', 'LAR': 'LA', 'ARZ': 'ARI', 'BLT': 'BAL', 'CLV': 'CLE', 'HST': 'HOU', 'SL': 'LA'}
for y, t, i, _ in ROS: ON[NOW.get(t, t)].add(i)
for r in W: ON[NOW.get(r['team'], r['team'])].add(r['player_id'])
# before 2000 the same letters can mean another team
def then(t, y):
    if t == 'BAL': return 'IND' if y < 1984 else 'BAL'
    if t == 'HOU': return 'TEN'
    if t in ('RAI', 'OAK'): return 'LV'
    if t in ('LA', 'RAM'): return 'LA' if y >= 1946 else None
    if t == 'STL': return 'ARI' if 1960 <= y < 1988 else 'LA' if y >= 1995 else None
    if t in ('PHO', 'CHC'): return 'ARI'
    if t == 'CHI': return 'CHI' if y >= 1960 else None
    if t in ('CHB', 'CHS', 'DEC'): return 'CHI'
    if t == 'BOS': return 'NE' if y >= 1960 else 'WAS' if 1932 <= y <= 1936 else None
    if t == 'NY': return 'NYG'
    if t == 'NYT': return 'NYJ'
    if t == 'NYG': return 'NYG'
    if t == 'TEX': return 'KC'
    if t == 'DAL': return 'DAL' if y >= 1960 else None
    if t == 'SD': return 'LAC'
    if t == 'CLE': return 'CLE' if y >= 1946 else None
    if t == 'BUF': return 'BUF' if y >= 1960 else None
    if t == 'CIN': return 'CIN' if y >= 1968 else None
    if t == 'MIA': return 'MIA' if y >= 1966 else None
    if t == 'DET': return 'DET' if y >= 1934 else None
    if t == 'MIN': return 'MIN' if y >= 1961 else None
    if t == 'KC': return 'KC' if y >= 1963 else None
    if t == 'WAS': return 'WAS' if y >= 1937 else None
    return t
WHO, BYN, BORN = defaultdict(set), defaultdict(dict), {(bare(p['display_name']), p['birth_date']): i for i, p in MAN.items() if p['birth_date']}
for f in sorted(glob.glob(OLDER + '/roster_*.csv')):
    y = int(f[-8:-4])
    for r in read(f):
        t = then(r['team'], y); n = r['full_name']
        if not t or not n: continue
        i = r['gsis_id'] if r['gsis_id'] in MAN else BORN.get((bare(n), r['birth_date']))
        if i: ON[t].add(i)
        else: WHO[t].add((n, r['birth_date']))
for k, L in json.load(open(os.path.join(root, 'tools', 'clubs.json'), encoding='utf8')).items():
    a, b = k.split(); us = {}; [us.setdefault(bare(MAN[i]['display_name']), i) for i in sorted(ON[a] & ON[b], key=lambda i: -DONE[i]) if i in MAN]
    L = [name(us[bare(n)]) if bare(n) in us else n for n in L]; have = {bare(n.split(' (')[0]) for n in L}      # the man who was on both, not a better known one with his name
    more = [name(i) for i in ON[a] & ON[b] if i in MAN and bare(MAN[i]['display_name']) not in have] + [n for n, d in WHO[a] & WHO[b] if bare(n) not in have]
    put(f"a player who has been on both the {TEAMS[a]['nick']} and the {TEAMS[b]['nick']}", L + more, 'both'); print('   added', len(more), more[:8])
put('a member of the Pro Football Hall of Fame', json.load(open(os.path.join(root, 'tools', 'alumni.json'), encoding='utf8'))['hof'])
# ---- the draft
PFR = {'GNB': 'GB', 'KAN': 'KC', 'NWE': 'NE', 'NOR': 'NO', 'SFO': 'SF', 'TAM': 'TB', 'SDG': 'LAC', 'RAM': 'LA', 'LAR': 'LA', 'RAI': 'LV', 'LVR': 'LV', 'OAK': 'LV', 'PHO': 'ARI'}
def club(t, y): return 'TEN' if t == 'HOU' and y < 2000 else 'ARI' if t == 'STL' and y < 1995 else 'LA' if t == 'STL' else PFR.get(t, t)
D = [dict(r, y=int(r['season']), n=name(r['gsis_id']) or r['pfr_player_name'], t=club(r['team'], int(r['season']))) for r in read(DRAFT)]
# the supplemental drafts, which that file leaves out
D += [dict(y=y, n=n, t=t, round='1', pick='0', position=p) for y, n, t, p in ((1985, 'Bernie Kosar', 'CLE', 'QB'), (1987, 'Brian Bosworth', 'SEA', 'LB'), (1989, 'Timm Rosenbach', 'ARI', 'QB'), (1989, 'Steve Walsh', 'DAL', 'QB'), (1989, 'Bobby Humphrey', 'DEN', 'RB'), (1990, 'Rob Moore', 'NYJ', 'WR'), (1992, 'Dave Brown', 'NYG', 'QB'))]
R1 = [d for d in D if d['round'] == '1' and d['y'] >= 1985]
for t in sorted(TEAMS): put(f"a player the {TEAMS[t]['nick']} drafted in the first round since 1985", [d['n'] for d in R1 if d['t'] == t], 'pick')
for y in range(2003, 2027): put(f'a player taken in the first round of the {y} draft', [d['n'] for d in R1 if d['y'] == y], 'year')
for p, w in (('QB', 'a quarterback'), ('RB', 'a running back'), ('WR', 'a receiver'), ('TE', 'a tight end')): put(f'{w} drafted in the first round since 1985', [d['n'] for d in R1 if d['position'] == p])
put('a No. 1 overall draft pick since 1980', [d['n'] for d in D if d['pick'] == '1']); put('a kicker or punter drafted since 2000', [d['n'] for d in D if d['y'] >= 2000 and d['position'] in ('K', 'P')])
put('a quarterback drafted in the sixth or seventh round since 1995', [d['n'] for d in D if d['y'] >= 1995 and d['position'] == 'QB' and d['round'] in ('6', '7')])
# ---- quarterbacks: who has started, and who has won
G = [g for g in read(GAMES) if g['home_score'] not in ('', 'NA')]; WON, ST, BEAT, SBQ = defaultdict(set), defaultdict(set), defaultdict(set), set()
for g in G:
    h, a, m = NOW.get(g['home_team'], g['home_team']), NOW.get(g['away_team'], g['away_team']), int(g['home_score']) - int(g['away_score']); hq, aq = [name(g[k + '_qb_id']) or g[k + '_qb_name'] for k in ('home', 'away')]
    ST[h].add(hq); ST[a].add(aq)
    if g['game_type'] == 'SB': SBQ |= {hq, aq}
    if m > 0: WON[a].add(hq); BEAT[aq].add(hq)
    if m < 0: WON[h].add(aq); BEAT[hq].add(aq)
ST['DEN'].add('John Elway')
for t in sorted(TEAMS): put(f"a quarterback who has started for the {TEAMS[t]['nick']} since 1999", ST[t], 'start', 10); put(f"a quarterback who has started and won against the {TEAMS[t]['nick']} since 1999", WON[t], 'beat')
for n in ('Tom Brady', 'Peyton Manning', 'Aaron Rodgers', 'Patrick Mahomes', 'Drew Brees', 'Ben Roethlisberger', 'Eli Manning', 'Josh Allen', 'Lamar Jackson', 'Joe Burrow', 'Russell Wilson', 'Philip Rivers', 'Matthew Stafford', 'Dak Prescott'): put(f'a quarterback who has started against {n} and won' + (' since 1999' if n == 'Peyton Manning' else ''), BEAT[n], 'beatqb')
put('a quarterback who has started a Super Bowl since 1999', SBQ | {'Chris Chandler', 'John Elway'})
# ---- touchdowns, by team, and in the biggest games
did = lambda k, ok: [r['n'] for r in W if num(r[k]) > 0 and ok(r)]
for t in sorted(TEAMS): put(f"a player who has caught a touchdown for the {TEAMS[t]['nick']} since 1999", did('receiving_tds', lambda r: NOW.get(r['team'], r['team']) == t), 'caught'); put(f"a player who has run for a touchdown for the {TEAMS[t]['nick']} since 1999", did('rushing_tds', lambda r: NOW.get(r['team'], r['team']) == t), 'ran')
LAST = {y: max(int(r['week']) for r in W if r['season'] == y and r['season_type'] == 'POST') for y in {r['season'] for r in W if r['season_type'] == 'POST'}}; print('Super Bowl weeks', sorted(LAST.items())[-4:])
SBW = lambda r: r['season_type'] == 'POST' and int(r['week']) == LAST[r['season']]
for k, w in (('receiving_tds', 'caught a touchdown'), ('receptions', 'caught a pass'), ('def_sacks', 'had a sack'), ('def_interceptions', 'had an interception')): put(f'a player who has {w} in a Super Bowl since 2000', did(k, SBW), 'big')
for k, w in (('passing_tds', 'thrown a touchdown'), ('receiving_tds', 'caught a touchdown'), ('rushing_tds', 'run for a touchdown'), ('def_interceptions', 'had an interception'), ('fg_made', 'made a field goal')): put(f'a player who has {w} in the playoffs since 2000', did(k, lambda r: r['season_type'] == 'POST'), 'big')
new = lambda r: int(r['season']) >= 2023
for k, w in (('passing_tds', 'thrown a touchdown'), ('def_interceptions', 'intercepted a pass'), ('def_sacks', 'had a sack'), ('fg_made', 'made a field goal')): put(f'an NFL player who has {w} since 2023', did(k, new), 'big')
for f in J['fact']:
    if f.get('w'): put(f['q'], [r[0] for r in f['a']], 'big')
J['fact'] = [f for f in J['fact'] if not f.get('w')]
for q, L in J.pop('college'): put(q, L, 'college')
NAMES = sorted({n for _, _, L, _ in ALLQ for n in L}, key=rank); AT = {n: i for i, n in enumerate(NAMES)}
# every name once, most looked up first, and each list as places in it: the file is half the size
J['names'], J['views'], J['ask'] = NAMES, [fame(n) for n in NAMES if fame(n)], [[f, q, sorted(AT[n] for n in L[:-1]) + [AT[L[-1]]], why] for f, q, L, why in ALLQ]
json.dump({k: J[k] for k in ('fact', 'names', 'views', 'ask')}, open(OUT, 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
FEW = sorted({n for n in NAMES if bare(n) not in VIEWS}); print('without a number:', len(FEW), 'of', len(NAMES)); json.dump(FEW, open(ASKED, 'w', encoding='utf8')); print(len(ALLQ), Counter(f for f, *_ in ALLQ))
