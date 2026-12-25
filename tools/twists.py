"""Adds the player prompts with a twist to people.json, and how often each player is looked up, which is what decides the points.
Data: nflverse stats_player_reg_YEAR.csv, roster_YEAR.csv, roster_weekly_YEAR.csv, players.csv (CC BY 4.0), tools/fame.json (tools/fame.py) and tools/clubs.json (tools/clubs.py). Run after
facts.py: python3 tools/twists.py folder_of_stats folder_of_weekly_rosters players.csv"""
import csv, glob, json, os, re, sys
from collections import Counter, defaultdict
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); OUT = os.path.join(root, 'people.json')
DIR, J = sys.argv[1], json.load(open(OUT, encoding='utf8')); TEAMS = json.load(open(os.path.join(root, 'data.json'), encoding='utf8'))['teams']
F = json.load(open(os.path.join(root, 'tools', 'fame.json'), encoding='utf8')); VIEWS = F['views']
bare = lambda n: re.sub(r'[^a-z]', '', re.sub(r',? (Jr\.?|Sr\.?|I{2,3}|IV|V)$', '', n).lower()); fame = lambda n: VIEWS.get(bare(n), 0)
PLACE = {}
for i, n in enumerate(J.pop('order')): PLACE.setdefault(bare(n), i)
rank = lambda n: (-fame(n), PLACE.get(bare(n), 1e6), n)      # most looked up first. Those too little known to have been counted come last, best careers first
num = lambda v: float(v) if v not in ('', None, 'NA') else 0
read = lambda f: list(csv.DictReader(open(f, encoding='utf8')))
MAN = {p['gsis_id']: p for p in read(sys.argv[3]) if p['gsis_id']}; 
# two men with one name: the one who did more has it to himself, and the other goes by his position too
JOB = {'QB': 'quarterback', 'RB': 'running back', 'FB': 'fullback', 'WR': 'receiver', 'TE': 'tight end', 'K': 'kicker', 'P': 'punter', 'LS': 'long snapper', 'CB': 'cornerback', 'S': 'safety', 'SS': 'safety', 'FS': 'safety', 'SAF': 'safety', 'DB': 'defensive back', 'LB': 'linebacker', 'OLB': 'linebacker', 'ILB': 'linebacker', 'MLB': 'linebacker', 'EDGE': 'edge rusher', 'DE': 'defensive end', 'DT': 'defensive tackle', 'NT': 'defensive tackle', 'DL': 'defensive lineman'}
Y = [r for f in sorted(glob.glob(DIR + '/stats_player_reg_*.csv')) for r in read(f) if r['season_type'] == 'REG']
DONE = defaultdict(float)      # how much each man did, roughly: a yard is 1, a tackle 25, a sack 100
for r in Y: DONE[r['player_id']] += num(r['passing_yards']) / 3 + num(r['rushing_yards']) + num(r['receiving_yards']) + 25 * num(r['def_tackles_solo']) + 100 * num(r['def_sacks']) + 100 * num(r['def_interceptions']) + 10 * num(r['games'])
TOP = {}
for i, p in MAN.items():
    k = p['display_name']
    if k not in TOP or DONE[i] > DONE[TOP[k]]: TOP[k] = i
def name(i):
    if i not in MAN: return None
    n = MAN[i]['display_name']; return n if TOP[n] == i else f"{n} ({JOB.get(MAN[i]['position'], 'lineman')})"
for r in Y: r['n'] = name(r['player_id']) or r['player_display_name']; r['p'] = (MAN.get(r['player_id']) or r)['position']
ROS = {(r['season'], r['team'], r['gsis_id'], r['jersey_number'].replace('.0', '')) for f in sorted(glob.glob(DIR + '/roster_2*.csv') + glob.glob(sys.argv[2] + '/roster_weekly_*.csv')) for r in read(f) if r['gsis_id']}
LINE, PASSER = {'T', 'G', 'C', 'OT', 'OG', 'OL'}, 'QB'; DEF = {'DE', 'DT', 'NT', 'DL', 'LB', 'OLB', 'ILB', 'MLB', 'CB', 'S', 'SS', 'FS', 'SAF', 'DB', 'EDGE'}
TWIST, BOTH = [], []
# the one worth 100 in each: somebody real who makes you say "no way", and why
GEM = {
    'thrown a touchdown': ('Spencer Lanning', 'The Browns punter threw one in 2013'), 'quarterback who has caught': ('David Blough', 'The Lions backup caught one from receiver Danny Amendola in 2019'), 'lineman who has caught': ('Tom Ashworth', 'The Patriots tackle caught one from Tom Brady in 2005'),
    'defensive player': ('Spencer Havner', 'A Packers linebacker who moved to tight end and caught four in 2009'), '35 touchdowns': ('Steve Beuerlein', 'Threw 36 for the Panthers in 1999'), 'run for 500': ('Rich Gannon', 'Ran for 529 with the Raiders in 2000, when he was 34'),
    'run for 1,000': ('Olandis Gary', 'Ran for 1,159 as a rookie in 1999, after Terrell Davis got hurt'), '1,000 receiving': ('Mike Furrey', 'Caught 98 passes for the Lions in 2006. The year before he played safety'), 'tight end with 800': ('Brandon Myers', 'Had 806 for the Raiders in 2012'),
    '100 catches': ('Hunter Renfrow', 'Caught 103 in 2021, after starting out as a college walk-on'), '10 touchdown catches': ('Derrick Mayes', 'Caught 10 for the Seahawks in 1999'), '10 sacks': ('Charlie Clemons', 'Had 13.5 for the Saints in 2001'), '7 interceptions': ('Anthony Henry', 'Had 10 as a rookie for the Browns in 2001'),
    '60-yard field goal': ('Rob Bironas', 'Beat the Colts with a 60-yarder in 2006'), 'punt return': ('Eddie Drummond', 'Took back four in one season for the Lions in 2004'), 'NFL punter': ('Zoltan Mesko', 'Born in Romania, drafted by the Patriots'), 'undrafted': ('Dominic Rhodes', 'Ran for 1,104 as a rookie for the Colts in 2001'),
    'Tom Brady': ('Steve Martin', 'Yes, really. A defensive tackle for the Patriots in 2002'), 'Patrick Mahomes': ('Darrelle Revis', 'Finished his career with the Chiefs in 2017, when Mahomes was a rookie'), 'Aaron Rodgers': ('Jeff Saturday', "Peyton Manning's center played his last season in Green Bay"),
    'or shorter': ('Trindon Holliday', "He was 5'5\" and still ran back kicks for touchdowns"), 'or taller': ('King Dunlap', "A 6'9\" tackle, and King was his real name"), '350 pounds': ('Aaron Gibson', 'One of the heaviest men ever to play, at more than 400 pounds'),
    'a color': ('Quinton Teal', 'A Panthers safety, and the only Teal since 1999'), 'an animal': ('Renell Wren', 'A wren is a tiny bird. He weighed 315 pounds'), 'president': ('Courtney Van Buren', 'A Chargers tackle with the name of president number eight'), 'same letter': ("Uani' Unga", 'A Giants linebacker, and the only double U since 1999'),
    'Hall of Fame': ('Ed Sabol', 'He never played. He started NFL Films'),
}
YEARS = defaultdict(int)
for p in MAN.values(): YEARS[bare(p['display_name'])] = max(YEARS[bare(p['display_name'])], int(num(p['years_of_experience'])))
# where nobody was picked: of those who played ten seasons or more, the one looked up the least
def gem(q, L):
    for k, (n, why) in GEM.items():
        if k in q: assert n in L, (q, n); return n, why
    old = [n for n in L if YEARS[bare(n)] >= 10 and ' (' not in n]; ASK.update(sorted(old, key=lambda n: -PLACE.get(bare(n), 1e6))[:12])
    n = min([n for n in old if fame(n)] or L[-1:], key=fame); return n, f'Played {YEARS[bare(n)]} NFL seasons, but gets looked up only {fame(n):,} times a month'
ASK = set()      # who has to be in fame.json for that
def put(q, names, to=TWIST):
    seen, L = set(), []
    for n in sorted({n for n in names if n}, key=rank):
        if bare(n) not in seen: seen.add(bare(n)); L.append(n)
    L = [n for n in L if ' ' in n]; print(len(L), q, '|', ', '.join(f'{n} {fame(n)}' for n in L[:5]), '..', ', '.join(f'{n} {fame(n)}' for n in L[-4:])); assert len(L) >= 15, q; g, why = gem(q, L); L.remove(g); to.append([q, L + [g], why])
has = lambda k, n, ok=lambda r: True: [r['n'] for r in Y if num(r[k]) >= n and ok(r)]
S = 'since 1999'
put(f'a player who is not a quarterback and has thrown a touchdown {S}', has('passing_tds', 1, lambda r: r['p'] != PASSER and r['position'] != PASSER))
put(f'a quarterback who has caught a touchdown {S}', has('receiving_tds', 1, lambda r: r['p'] == PASSER and r['position'] == PASSER))
put(f'an offensive lineman who has caught a touchdown {S}', has('receiving_tds', 1, lambda r: r['p'] in LINE and r['position'] in LINE | {'', 'NA'}))
put(f'a defensive player who has caught or run for a touchdown {S}', [r['n'] for r in Y if r['p'] in DEF and r['position'] in DEF and num(r['receiving_tds']) + num(r['rushing_tds']) > 0])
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
# teammates: on the roster of the same team in the same season
def mates(who, i):
    T = {(y, t) for y, t, j, _ in ROS if j == i}
    put(f'someone who has been a teammate of {who} in the NFL', [name(j) for y, t, j, _ in ROS if (y, t) in T and j != i], BOTH)
ID = lambda n: next(i for i, p in MAN.items() if p['display_name'] == n and p['position'] == 'QB')
for n in ('Tom Brady', 'Drew Brees', 'Patrick Mahomes', 'Aaron Rodgers'): mates(n, ID(n))
# the body
played = {r['player_id'] for r in Y}; big = lambda ok: [name(i) for i, p in MAN.items() if i in played and num(p['height']) and ok(num(p['height']), num(p['weight']))]
put(f"an NFL player who is 5'7\" or shorter ({S})", big(lambda h, w: h <= 67)); put(f"an NFL player who is 6'8\" or taller ({S})", big(lambda h, w: h >= 80)); put(f'an NFL player who weighs 350 pounds or more ({S})', big(lambda h, w: w >= 350))
# the name
word = lambda W: [r['n'] for r in Y if re.sub(r'.* ', '', re.sub(r',? (Jr\.?|Sr\.?|I{2,3}|IV|V)$', '', re.sub(r' \(.*', '', r['n']))).lower() in W]
put(f'an NFL player whose last name is a color ({S})', word(set('brown green greene white black gray grey blue redd gold golden silver rose scarlett scarlet teal ivory olive amber violet blu whyte browne'.split())))
put(f'an NFL player whose last name sounds like an animal ({S})', word(set('fox foxx wolf wolfe bass hawk hawke hawks lamb lambs bird byrd buck colt crane drake duck finch hare heron lyon lyons lion swann swan sparrow robin crabbe crab bear bull bulls crow crowe partridge peacock pike perch quail raven rook seal seals starling steed trout wren hogg hogge salmon marlin herring beaver beavers badger moose elk bison dove pigeon pidgeon parrot leach mink otter shark tiger panther hart roe camel sturgeon'.split())))
put(f'an NFL player who shares a last name with a US president ({S})', word(set('washington adams jefferson madison monroe jackson harrison tyler polk taylor buren fillmore pierce buchanan lincoln johnson grant hayes garfield arthur cleveland mckinley taft wilson harding coolidge hoover roosevelt truman eisenhower kennedy nixon ford carter reagan bush clinton obama trump biden'.split())))
put(f'an NFL player whose first and last names start with the same letter ({S})', [r['n'] for r in Y if ' ' in r['n'] and r['n'][0] == r['n'].split()[1][0]])
# the jersey
for k in ('12', '21', '88'): put(f'an NFL player who has worn No. {k} since 2000', [name(i) for y, t, i, no in ROS if no == k and i in played], BOTH)
# both teams: on both rosters since 2000, or in Wikipedia's lists of both teams' players, back to 1920
ON = defaultdict(set); NOW = {'STL': 'LA', 'SD': 'LAC', 'OAK': 'LV', 'LAR': 'LA', 'ARZ': 'ARI', 'BLT': 'BAL', 'CLV': 'CLE', 'HST': 'HOU', 'SL': 'LA'}
for y, t, i, _ in ROS: ON[NOW.get(t, t)].add(i)
for k, L in json.load(open(os.path.join(root, 'tools', 'clubs.json'), encoding='utf8')).items():
    a, b = k.split(); us = {}; [us.setdefault(bare(MAN[i]['display_name']), i) for i in sorted(ON[a] & ON[b], key=lambda i: -DONE[i]) if i in MAN]
    L = [name(us[bare(n)]) if bare(n) in us else n for n in L]; have = {bare(n.split(' (')[0]) for n in L}      # the man who was on both, not a better known one with his name
    put(f"a player who has been on both the {TEAMS[a]['nick']} and the {TEAMS[b]['nick']}", L + [name(i) for i in ON[a] & ON[b] if i in played and bare(MAN[i]['display_name'] if i in MAN else '') not in have], BOTH)
put('a member of the Pro Football Hall of Fame', json.load(open(os.path.join(root, 'tools', 'alumni.json'), encoding='utf8'))['hof'])
J['twist'], J['both'] = TWIST, BOTH
# every list of players goes from the most looked up to the least, and the numbers go along
for f in J['fact'] + J['start']:
    if f.get('w'): f['a'] = [[r[0]] for r in sorted(f['a'], key=lambda r: rank(r[0]))]; f['u'] = ''
for c in J['college']: c[1].sort(key=rank); g, why = gem(c[0], c[1]); c[1].remove(g); c[1].append(g); c.append(why)
every = {n for q, L, _ in TWIST + BOTH + J['college'] for n in L} | {r[0] for f in J['fact'] + J['start'] if f.get('w') for r in f['a']}
J['views'] = {k: VIEWS[k] for k in sorted({bare(n) for n in every}) if VIEWS.get(k)}
print('without a number:', sum(not fame(n) for n in every), 'of', len(every)); json.dump(J, open(OUT, 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
if len(sys.argv) > 4: json.dump(sorted(ASK), open(sys.argv[4], 'w', encoding='utf8'))
