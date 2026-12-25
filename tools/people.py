"""Builds people.json: the daily's player prompts, each with every player who counts, most famous first.
Data: nflverse players.csv and draft_picks.csv (CC BY 4.0). Older players: tools/alumni.json. Usage: python3 tools/people.py players.csv draft_picks.csv"""
import csv, json, re, sys, os
from collections import defaultdict
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
P = list(csv.DictReader(open(sys.argv[1], encoding='utf8'))); D = list(csv.DictReader(open(sys.argv[2], encoding='utf8')))
G = json.load(open(os.path.join(root, 'data.json'), encoding='utf8')); TEAMS = G['teams']
NOW = {'GNB':'GB','KAN':'KC','NWE':'NE','NOR':'NO','SFO':'SF','TAM':'TB','SDG':'LAC','STL':'LA','RAM':'LA','LAR':'LA','OAK':'LV','RAI':'LV','LVR':'LV','PHO':'ARI'}
num = lambda v: int(float(v)) if v not in ('', None, 'NA') else 0
cur = {a[0]: a for a in G['players']}; draft = {d['gsis_id']: d for d in D if d['gsis_id']}
norm = lambda s: re.sub(r'[^a-z]', '', s.lower())
LOUD = {'QB': 34, 'WR': 16, 'RB': 16, 'TE': 12, 'EDGE': 8, 'DE': 5, 'LB': 4, 'OLB': 4, 'ILB': 2, 'MLB': 4, 'CB': 4, 'S': 3, 'SS': 3, 'FS': 3, 'SAF': 3, 'DB': 2, 'FB': 0, 'DT': -8, 'NT': -10, 'K': 0, 'P': -12, 'T': -26, 'OT': -26, 'G': -36, 'OG': -36, 'C': -34, 'OL': -34, 'IOL': -36, 'LS': -40}
# undrafted greats, whose careers the draft file does not cover
KNOWN = {'Kurt Warner': 150, 'Tony Romo': 135, 'Antonio Gates': 120, 'Warren Moon': 130, 'James Harrison': 95, 'Wes Welker': 95, 'Arian Foster': 85, 'Adam Vinatieri': 110, 'Justin Tucker': 90, 'Jeff Saturday': 70, 'Priest Holmes': 85, 'Rod Smith': 75, 'John Randle': 85, 'Jason Peters': 65, 'Victor Cruz': 85, 'Chris Harris': 55, 'Cameron Wake': 65, 'Doug Baldwin': 65, 'Adam Thielen': 75, 'Malcolm Butler': 80, 'Jake Delhomme': 60, 'Jeff Garcia': 65, 'Brian Waters': 45, 'London Fletcher': 60, 'Bart Scott': 45, 'Phillip Lindsay': 45, 'LeGarrette Blount': 60, 'Danny Amendola': 60, 'Michael Bennett': 55, 'Vontaze Burfict': 55, 'Case Keenum': 60, 'Taysom Hill': 65, 'Joe Jacoby': 45, 'Drew Pearson': 60}
# stars from before the draft file starts, by how likely people are to say them
KNOWN |= {'Joe Montana': 175, 'Walter Payton': 160, 'Joe Namath': 150, 'Terry Bradshaw': 140, 'O.J. Simpson': 150, 'Earl Campbell': 125, 'Tony Dorsett': 125, 'Joe Theismann': 105, 'Joe Greene': 115, 'Ken Stabler': 100, 'Ozzie Newsome': 95, 'Lynn Swann': 100, 'Franco Harris': 105, 'John Riggins': 85, 'Fran Tarkenton': 95, 'Steve Largent': 95, 'Archie Manning': 90, 'Phil Simms': 85, 'Dan Fouts': 85, 'Lee Roy Selmon': 70, 'Jack Lambert': 85, 'Mike Webster': 65, 'Larry Csonka': 75, 'Ted Hendricks': 65, 'Jack Youngblood': 60, 'Cris Collinsworth': 60, 'Alan Page': 65, 'Dave Casper': 50, 'James Lofton': 70, 'Kellen Winslow': 65, 'Art Monk': 60, 'John Stallworth': 55, 'Tony Hill': 40, 'Drew Pearson': 60, 'Mike Haynes': 45, 'John Hannah': 55, 'Joe Klecko': 45, 'Billy Sims': 60}
# and from before the player file does
OLD = [('Jim Brown', 'Syracuse', 'RB', 150), ('Johnny Unitas', 'Louisville', 'QB', 125), ('Bart Starr', 'Alabama', 'QB', 100), ('Dick Butkus', 'Illinois', 'LB', 110), ('Mike Ditka', 'Pittsburgh', 'TE', 105), ('Gale Sayers', 'Kansas', 'RB', 100), ('Paul Hornung', 'Notre Dame', 'RB', 70), ('Don Hutson', 'Alabama', 'WR', 60), ('Frank Gifford', 'USC', 'RB', 70), ('Jim Taylor', 'LSU', 'RB', 55), ('Y.A. Tittle', 'LSU', 'QB', 60), ('Joe Schmidt', 'Pittsburgh', 'LB', 40), ('Joe Perry', 'Compton', 'RB', 45), ('Sam Huff', 'West Virginia', 'LB', 60), ('Mike McCormack', 'Kansas', 'T', 25), ('Lenny Moore', 'Penn State', 'RB', 45), ('Bobby Layne', 'Texas', 'QB', 60), ('Tom Landry', 'Texas', 'DB', 50), ('Dave Robinson', 'Penn State', 'LB', 35), ('Marion Motley', 'Nevada', 'RB', 45), ('Pat Summerall', 'Arkansas', 'K', 45), ('Lance Alworth', 'Arkansas', 'WR', 55), ('Leon Hart', 'Notre Dame', 'TE', 30), ('Joe Guyon', 'Georgia Tech', 'RB', 15), ('Hugh McElhenny', 'Washington', 'RB', 40), ('Jim Parker', 'Ohio State', 'T', 35), ('Bill Willis', 'Ohio State', 'DT', 30), ('Lou Groza', 'Ohio State', 'K', 55), ('Ernie Stautner', 'Boston College', 'DT', 30), ('Red Grange', 'Illinois', 'RB', 60)]
# far better known than their careers were good
KNOWN |= {'Johnny Manziel': 170, 'JaMarcus Russell': 135, 'Tim Tebow': 170, 'Ryan Leaf': 110, 'Reggie Bush': 125, 'Robert Griffin': 145, 'Robert Griffin III': 145, 'Trent Richardson': 75, 'Zach Wilson': 90, 'Josh Rosen': 80, 'Trey Lance': 85, 'Brian Bosworth': 85, 'Bo Jackson': 145, 'Vince Young': 100, 'Matt Leinart': 90, 'Brady Quinn': 85, 'Colin Kaepernick': 130, 'Sean Taylor': 115, 'Pat Tillman': 100, 'Aaron Hernandez': 115, 'Travis Hunter': 125, 'Shedeur Sanders': 125, 'Brock Purdy': 130, 'Mark Sanchez': 100, 'Justin Fields': 105, 'Johnny Unitas': 125, 'Arch Manning': 100, 'Peyton Hillis': 65, 'Vernon Gholston': 45, 'Charles Rogers': 50, 'Paxton Lynch': 55, 'Blake Bortles': 85, 'Christian Ponder': 60, 'Jake Locker': 60, 'EJ Manuel': 55, 'Dwayne Haskins': 75, 'Kenny Pickett': 80, 'Mac Jones': 90}
rows = []
for p in P:
    n, pos = p['display_name'], p['position']; d = draft.get(p['gsis_id']); last = num(p['last_season']); yrs = num(p['years_of_experience'])
    if not n or not p['gsis_id']: continue
    on = p['gsis_id'] in cur
    # anyone who made it on to an NFL roster counts. The ones nobody remembers just come last
    fringe = not on and not (d and num(d['games']) > 0) and yrs < 2 and n not in KNOWN
    f = LOUD.get(pos, 0) + min(yrs, 12)
    if d: f += num(d['w_av']) * .75 + num(d['probowls']) * 6 + num(d['allpro']) * 7 + (35 if d['hof'] == 'TRUE' else 0) + (8 if d['round'] == '1' else 0)
    if on: a = cur[p['gsis_id']]; f = max(f, (a[5] - 60) * 2.6 + LOUD.get(a[2], 0) * 1.5) + 28
    elif last >= 2018: f += 20
    elif last >= 2008: f += 10
    elif last < 1998: f -= 12
    if n in KNOWN: f = max(f, KNOWN[n])
    if fringe: f -= 200
    cols = [c.strip() for c in (p['college_name'] or '').split(';') if c.strip()]
    rows.append({'n': n, 'f': f, 'pos': pos, 'cols': cols, 'd': d, 'first': p['common_first_name'] or p['first_name'], 'sur': p['last_name']})
for n, c, pos, f in OLD: rows.append({'n': n, 'f': f, 'pos': pos, 'cols': [c], 'd': None, 'first': n.split()[0], 'sur': n.split(' ', 1)[1]})
# first-round picks who never made the player file
have = {id(x['d']) for x in rows if x['d']}
for d in D:
    if num(d['round']) == 1 and num(d['season']) >= 2000 and id(d) not in have: n = d['pfr_player_name']; rows.append({'n': n, 'f': LOUD.get(d['position'], 0) + num(d['w_av']) * .75, 'pos': d['position'], 'cols': [], 'd': d, 'first': n.split()[0], 'sur': n.split(' ', 1)[1]}); print('ADDED', n, d['season'], d['team'])
# everyone else who played for a college and an NFL team, back to 1920 (tools/alumni.json)
ALUM = json.load(open(os.path.join(root, 'tools', 'alumni.json'), encoding='utf8')); HOF = {norm(n) for n in ALUM['hof']}
bare = lambda n: norm(re.sub(r',? (Jr\.?|Sr\.?|I{2,3}|IV|V)$', '', n))
byname = defaultdict(list)
for x in rows: byname[bare(x['n'])].append(x)
SAID = {'Ole Miss': 'Mississippi'}
for c, L in ALUM['college'].items():
    c = next(k for k in (c, SAID.get(c), c + ' (FL)', 'Southern California' if c == 'USC' else None) if k and sum(k in x['cols'] for x in rows) >= 60)
    mine = [x for x in rows if c in x['cols']]; here = {bare(x['n']) for x in mine}; theirs = {bare(n) for n in L}
    # known by another first name in the player file: as famous there as here
    odd = {(x['n'][0], norm(re.sub(r'.* ', '', re.sub(r',? (Jr\.?|Sr\.?|I{2,3}|IV|V)$', '', x['n'])))): x['f'] for x in mine if bare(x['n']) not in theirs}
    for n in L:
        k = bare(n)
        if k in here or ' ' not in n: continue
        old = [x['f'] for x in byname[k] if not x['cols']]; same = odd.get((n[0], norm(re.sub(r'.* ', '', re.sub(r',? (Jr\.?|Sr\.?|I{2,3}|IV|V)$', '', n)))))
        f = max(old) if old else same if same is not None else KNOWN.get(n, 45 if norm(n) in HOF else -100)
        rows.append({'n': n, 'f': f, 'pos': '', 'cols': [c], 'd': None, 'first': n.split()[0], 'sur': n.split(' ', 1)[-1]}); here.add(k)
def out(L):
    seen, r = set(), []
    for x in sorted(L, key=lambda x: (-x['f'], x['n'])):
        k = norm(x['n'])
        if k not in seen: seen.add(k); r.append(x['n'])
    return r
Q = {'college': [], 'draft': []}
by = defaultdict(list)
for x in rows:
    for c in set(x['cols']): by[c].append(x)
if '-v' in sys.argv: print(sorted(((len(v), k) for k, v in by.items()), reverse=True)[:75])
SAY = {'Miami': 'Miami (Florida)', 'Miami (FL)': 'Miami (Florida)', 'Southern California': 'USC', 'Mississippi': 'Ole Miss', 'Pittsburgh': 'Pitt'}
for c in ['Alabama','Ohio State','Georgia','LSU','Michigan','Notre Dame','USC','Southern California','Florida','Florida State','Miami','Miami (FL)','Oklahoma','Texas','Penn State','Clemson','Oregon','Tennessee','Auburn','Texas A&M','Wisconsin','Iowa','Washington','UCLA','Nebraska','Stanford','Mississippi','North Carolina','Michigan State','Arkansas','South Carolina','Virginia Tech','California','Pittsburgh','Utah','Boise State','Louisville','Colorado','Arizona State','Missouri']:
    if len(by[c]) >= 60: Q['college'].append([f'an NFL player who went to {SAY.get(c, c)}', out(by[c])])
    elif '-v' in sys.argv: print('few', c, len(by[c]))
T = defaultdict(list); PB = defaultdict(list); TOP = defaultdict(list); names = {'QB': 'quarterback', 'RB': 'running back', 'WR': 'wide receiver', 'TE': 'tight end'}
for x in rows:
    d = x['d']
    if not d or num(d['season']) < 2000: continue
    t = NOW.get(d['team'], d['team'])
    if num(d['round']) == 1 and t in TEAMS:
        # swapped on draft day: people name them with the team they played for
        for u in {'Eli Manning': ['NYG', 'LAC'], 'Philip Rivers': ['LAC', 'NYG']}.get(x['n'], [t]): T[u].append(x)
    if num(d['round']) == 1 and d['position'] in names: TOP[d['position']].append(x)
    if num(d['probowls']) > 0 and d['position'] in names: PB[d['position']].append(x)
for t in sorted(T): Q['draft'].append([f"a first-round pick by the {TEAMS[t]['nick']} since 2000", out(T[t])])
for k, w in names.items():
    Q['draft'].append([f'a {w} drafted in the first round since 2000', out(TOP[k])]); Q['draft'].append([f'a {w} drafted since 2000 who has made a Pro Bowl', out(PB[k])])
for k in Q:
    for q, a in Q[k]:
        if len(a) < 12: print('SHORT', q, len(a))
        if '-v' in sys.argv: print(len(a), q, a[:5], '..', a[len(a)//2:len(a)//2+2], '..', a[-2:])
json.dump(Q, open(os.path.join(root, 'people.json'), 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
