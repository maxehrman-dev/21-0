"""Adds the counted prompts to people.json: every answer comes with the number that decides how rare it is.
Data: nflverse games.csv, draft_picks.csv and play_by_play_YEAR.csv.gz (CC BY 4.0). Run after people.py:
python3 tools/facts.py games.csv draft_picks.csv play_by_play_*.csv.gz"""
import csv, gzip, json, os, re, sys
from collections import Counter, defaultdict
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); OUT = os.path.join(root, 'people.json')
TEAMS = json.load(open(os.path.join(root, 'data.json'), encoding='utf8'))['teams']
ALL = [g for g in csv.DictReader(open(sys.argv[1], encoding='utf8')) if g['home_score'] not in ('', 'NA')]
D = list(csv.DictReader(open(sys.argv[2], encoding='utf8'))); PBP = sys.argv[3:]
years = sorted(re.search(r'(\d{4})', os.path.basename(p)).group(1) for p in PBP)
MOVED = {'OAK': 'LV', 'SD': 'LAC', 'STL': 'LA', 'GNB': 'GB', 'KAN': 'KC', 'NWE': 'NE', 'NOR': 'NO', 'SFO': 'SF', 'TAM': 'TB', 'SDG': 'LAC', 'RAM': 'LA', 'LAR': 'LA', 'RAI': 'LV', 'LVR': 'LV', 'PHO': 'ARI'}
T = lambda t: MOVED.get(t, t)
for g in ALL:
    for k in ('home_qb_name', 'away_qb_name'): g[k] = {'Taysom Kyler Murray': 'Kyler Murray'}.get(g[k], g[k])
    g['h'], g['a'], g['hs'], g['as'], g['y'] = T(g['home_team']), T(g['away_team']), int(g['home_score']), int(g['away_score']), int(g['season'])
    g['prime'] = g['gametime'] >= '19:00'; g['win'] = g['h'] if g['hs'] > g['as'] else g['a'] if g['as'] > g['hs'] else None; g['lose'] = g['a'] if g['win'] == g['h'] else g['h'] if g['win'] else None
FACTS, STARTS = [], []
# rows: [name, count, other ways to say it...], most common first; u says what was counted
def put(q, u, rows, where=FACTS, **more):
    rows = [r for r in rows if r]; assert len(rows) >= 8, (q, len(rows)); where.append(dict(q=q, u=u, a=rows, **more))

# ---- teams: by how often the whole country sees them ----
prime = Counter(); [prime.update([g['h'], g['a']]) for g in ALL if g['y'] >= 2015 and g['prime'] and g['game_type'] == 'REG']
POST = [g for g in ALL if g['game_type'] != 'REG']; SB = [g for g in POST if g['game_type'] == 'SB']
wins = Counter(g['win'] for g in ALL if g['win']); won = lambda c: {t: wins[t] for t in c}; WU = '# win~ since 1999'
# teams go by how often the whole country sees them, or by how much they win: few teams tie on either
def team(q, c, u='# prime-time game~ since 2015'):
    c = c if isinstance(c, dict) else {t: prime[t] for t in c}; put('an NFL team ' + q, u, [[TEAMS[t]['nick'], c[t]] for t in sorted(c, key=lambda t: (-c[t], -prime[t]))])
TITLES = dict(PIT=6, NE=6, SF=5, DAL=5, GB=4, NYG=4, KC=4, LV=3, WAS=3, DEN=3, BAL=2, TB=2, MIA=2, IND=2, LA=2, PHI=2, SEA=2, CHI=1, NO=1, NYJ=1)
assert sum(TITLES.values()) == SB[-1]['y'] - 1965, 'a new champion: add it to TITLES'
team('named after an animal', 'PHI CHI DET MIA BAL ATL CAR DEN CIN IND SEA ARI JAX LA'.split())
team('named after a kind of person', 'DAL NE MIN LV KC NO NYG TB GB PIT SF HOU WAS TEN BUF'.split())
team('that plays home games under a roof', 'DAL NO DET MIN ATL LV IND HOU LA LAC ARI'.split())
team('that used to play in another city', 'LV LA LAC IND TEN ARI WAS KC BAL CHI DET'.split())
team('that has won a Super Bowl', won(TITLES), WU); team('that has never won a Super Bowl', won(t for t in TEAMS if t not in TITLES), WU)
team('in the AFC', {t: wins[t] for t in TEAMS if TEAMS[t]['conf'] == 'AFC'}, '# win~ since 1999'); team('in the NFC', [t for t in TEAMS if TEAMS[t]['conf'] == 'NFC'])
team('that has played in a Super Bowl since 2000', Counter(t for g in SB if g['y'] >= 2000 for t in (g['h'], g['a'])).keys())
team('that has lost a Super Bowl since 2000', won({g['lose'] for g in SB if g['y'] >= 2000}), WU)
team('that has had the first pick in the draft since 2000', Counter(T(d['team']) for d in D if d['pick'] == '1' and int(d['season']) >= 2000).keys())
P25 = {t for g in POST if g['y'] == 2025 for t in (g['h'], g['a'])}
team('that made the playoffs in the 2025 season', P25)
qb = lambda g, n: g['h'] if g['home_qb_name'] == n else g['a'] if g['away_qb_name'] == n else None
team('Tom Brady has beaten in the playoffs', Counter(g['lose'] for g in POST if qb(g, 'Tom Brady') and g['win'] == qb(g, 'Tom Brady')).keys())
team('that has beaten Patrick Mahomes', won({g['win'] for g in ALL if qb(g, 'Patrick Mahomes') and g['lose'] == qb(g, 'Patrick Mahomes')}), WU)
rec = defaultdict(Counter); [rec[(t, g['y'])].update(['W' if g['win'] == t else 'L' if g['win'] else 'T']) for g in ALL if g['game_type'] == 'REG' for t in (g['h'], g['a'])]
team('that has won 14 or more games in a regular season since 1999', {t for (t, y), c in rec.items() if c['W'] >= 14})
team('that has lost 14 or more games in a season since 1999', won({t for (t, y), c in rec.items() if c['L'] >= 14}), WU)

# ---- penalties: by how often they are called ----
PEN = {'False Start': 'False start', 'Offensive Holding': 'Holding=Offensive holding', 'Defensive Holding': 'Defensive holding', 'Defensive Pass Interference': 'Pass interference=Defensive pass interference=DPI=PI', 'Offensive Pass Interference': 'Offensive pass interference=OPI=Pass interference on the offense',
 'Unnecessary Roughness': 'Unnecessary roughness=Personal foul=Late hit=Helmet to helmet=Spearing=Targeting', 'Delay of Game': 'Delay of game', 'Defensive Delay of Game': 'Defensive delay of game', 'Defensive Offside': 'Offside=Offsides=Defensive offside', 'Offensive Offside': 'Offensive offside', 'Illegal Formation': 'Illegal formation', 'Roughing the Passer': 'Roughing the passer=Roughing the quarterback=Roughing=RTP',
 'Face Mask': 'Face mask=Facemasking', 'Neutral Zone Infraction': 'Neutral zone infraction', 'Illegal Contact': 'Illegal contact', 'Illegal Use of Hands': 'Illegal use of hands=Hands to the face', 'Ineligible Downfield Pass': 'Ineligible man downfield=Ineligible receiver downfield=Illegal man downfield', 'Intentional Grounding': 'Intentional grounding=Grounding', 'Illegal Shift': 'Illegal shift',
 'Illegal Block Above the Waist': 'Block in the back=Illegal block in the back=Illegal block above the waist=Illegal block', 'Too Many': 'Too many men on the field=Twelve men on the field=12 men on the field=Too many men=Too many players', 'Encroachment': 'Encroachment', 'Unsportsmanlike Conduct': 'Unsportsmanlike conduct=Excessive celebration=Celebration', 'Taunting': 'Taunting',
 'Kickoff Out of Bounds': 'Kickoff out of bounds=Illegal kickoff', 'Kickoff Short of Landing Zone': 'Kickoff short of the landing zone', 'Illegal Blindside Block': 'Blindside block', 'Illegal Motion': 'Illegal motion', 'Low Block': 'Low block=Cut block=Block below the waist=Illegal low block', 'Horse Collar Tackle': 'Horse-collar tackle=Horse collar', 'Player Out of Bounds on Kick': 'Player out of bounds on a kick',
 'Tripping': 'Tripping', 'Fair Catch Interference': 'Fair catch interference', 'Kick Catch Interference': 'Kick catch interference', 'Illegal Forward Pass': 'Illegal forward pass', 'Chop Block': 'Chop block', 'Roughing the Kicker': 'Roughing the kicker=Roughing the punter', 'Running Into the Kicker': 'Running into the kicker=Running into the punter', 'Ineligible Downfield Kick': 'Ineligible man downfield on a kick',
 'Illegal Touch Kick': 'Illegal touching of a kick', 'Illegal Touch Pass': 'Illegal touching=Illegal touch', 'Leverage': 'Leverage', 'Lowering the Head to Make Forcible Contact': 'Lowering the head=Lowering the helmet=Use of helmet=Leading with the helmet', 'Illegal Substitution': 'Illegal substitution', 'Illegal Bat': 'Illegal bat=Illegal batting=Batting', 'Illegal Double-Team Block': 'Illegal double-team block',
 'Illegal Crackback': 'Crackback block=Illegal crackback', 'Hip Drop Tackle': 'Hip-drop tackle=Hip drop', 'Leaping': 'Leaping', 'Illegal Kick/Kicking Loose Ball': 'Illegal kick=Kicking a loose ball', 'Clipping': 'Clipping', 'Illegal Peelback': 'Peel-back block', 'Invalid Fair Catch Signal': 'Invalid fair catch signal', 'Offside on Free Kick': 'Offside on a kickoff'}
pen = {'': Counter(), 'off': Counter(), 'def': Counter()}
for p in PBP:
    for r in csv.DictReader(gzip.open(p, 'rt', encoding='utf8')):
        k = r['penalty_type']
        if k in ('', 'NA'): continue
        if 'Too Many Men' in k: k = 'Too Many'
        pen[''][k] += 1
        if r['play_type'] not in ('kickoff', 'punt', 'extra_point', 'field_goal'): pen['off' if r['penalty_team'] == r['posteam'] else 'def'][k] += 1
def pens(c, least, extra=()): return [[PEN[k].split('=')[0], n, *PEN[k].split('=')[1:]] for k, n in c.most_common() if k in PEN and n >= least] + list(extra)
u = f'called # time~ since {years[0]}'
put('a penalty in the NFL', u, pens(pen[''], 1, [['Palpably unfair act', 0]])); put('a penalty on the offense', u, pens(pen['off'], 2)); put('a penalty on the defense', u, pens(pen['def'], 2))

# ---- final scores: by how often they have happened ----
def score(q, games, cuts):
    c = Counter(tuple(sorted((g['hs'], g['as']), reverse=True)) for g in games)
    put(q, 'happened # time~', [[f'{a}-{b}', n, f'{b}-{a}'] for (a, b), n in sorted(c.items(), key=lambda x: (-x[1], sum(x[0])))], x=1, c=cuts)
score('a final score of an NFL game since 1999, like 21-0', ALL, [60, 25, 10, 3]); score('a final score of an NFL playoff game since 1999, like 21-0', [g for g in ALL if g['game_type'] != 'REG'], [5, 4, 3, 2])

# ---- stadiums: every place a game has been played ----
NAMED = {'NAS00': 'Nissan Stadium', 'JAX00': 'EverBank Stadium', 'OAK00': 'Oakland Coliseum', 'MIN00': 'Metrodome', 'SFO00': 'Candlestick Park', 'STL00': 'Edward Jones Dome', 'BUF00': 'Highmark Stadium', 'NOR00': 'Superdome', 'KAN00': 'Arrowhead Stadium', 'DEN00': 'Empower Field at Mile High', 'WAS00': 'FedExField', 'HOU00': 'NRG Stadium', 'PIT00': 'Acrisure Stadium', 'PHO00': 'State Farm Stadium', 'SEA00': 'Lumen Field', 'CIN00': 'Paycor Stadium', 'DEN99': 'Old Mile High Stadium', 'CHI99': 'Memorial Stadium in Champaign', 'SAN00': 'Alamodome', 'RIO00': 'Maracanã', 'MAD01': 'Santiago Bernabéu', 'MEX00': 'Estadio Azteca', 'SEA98': 'Kingdome', 'CIN99': 'Riverfront Stadium', 'LON02': 'Tottenham Hotspur Stadium', 'BRG00': 'Tiger Stadium', 'DET99': 'Pontiac Silverdome', 'SAO00': 'Corinthians Arena', 'CLE00': 'Huntington Bank Field', 'LAX99': 'LA Coliseum'}
ALSO = {'DAL00': 'Jerry World|ATT Stadium|AT and T Stadium|Cowboys', 'PHI00': 'The Linc|Lincoln Financial', 'KAN00': 'Arrowhead', 'DEN00': 'Mile High|New Mile High', 'LAX97': 'StubHub|Stub Hub|Dignity Health Sports Park|Home Depot Center|Dignity Health', 'LAX99': 'Los Angeles Coliseum|Memorial Coliseum|The Coliseum', 'NOR00': 'Caesars|Mercedes-Benz Superdome', 'MIA00': 'Joe Robbie Stadium|Land Shark Stadium|LandShark', 'SEA00': 'The Clink', 'PIT00': 'Heinz', 'CLE00': 'Browns Stadium', 'WAS00': 'FedEx Field|FedEx|Commanders Field', 'CIN99': 'Cinergy Field|Riverfront', 'MIN98': 'Huntington Bank Stadium|TCF Bank', 'MAD01': 'Bernabeu', 'RIO00': 'Maracana', 'MEX00': 'Azteca', 'LON02': 'Tottenham|Spurs Stadium', 'MUN01': 'Bayern', 'SAO00': 'Arena Corinthians|Neo Quimica Arena|Corinthians', 'MEL00': 'MCG|Melbourne', 'BRG00': 'LSU|Death Valley', 'BUF01': 'SkyDome|Rogers', 'OAK00': 'The Black Hole|Oakland Alameda Coliseum', 'BUF00': 'Rich Stadium|Bills Stadium', 'NYC00': 'The Meadowlands|Meadowlands', 'DET99': 'Silverdome', 'GER00': 'Allianz', 'FRA00': 'Waldstadion|Frankfurt', 'SEA98': 'Seattle Kingdome', 'IND99': 'Hoosier Dome', 'CHI98': 'Soldier', 'NAS00': 'Titans Stadium', 'ATL97': 'Mercedes-Benz', 'SFO01': 'Levis', 'DEN99': 'Mile High Stadium'}
# games through 2018 come from stadiums.txt, back to 1920, and later ones from games.csv
SAME = {'Soldier Field': 'CHI98', 'Mile High Stadium': 'DEN99', 'Candlestick Park': 'SFO00', 'Oakland Coliseum': 'OAK00', 'Qualcomm Stadium': 'SDG00', 'Cinergy Field': 'CIN99', 'Three Rivers Stadium': 'PIT99', 'Foxboro Stadium': 'BOS99', 'Veterans Stadium': 'PHI99', 'Texas Stadium': 'DAL99', 'Arrowhead Stadium': 'KAN00', 'New Era Field': 'BUF00', 'Pontiac Silverdome': 'DET99', 'Mercedes-Benz Superdome': 'NOR00', 'Seattle Kingdome': 'SEA98', 'Giants Stadium': 'NYC00', 'Mall of America Field': 'MIN00', 'RCA Dome': 'IND99', 'Hard Rock Stadium': 'MIA00', 'Sun Devil Stadium': 'PHO99', 'Georgia Dome': 'ATL00', 'Husky Stadium': 'SEA99', 'TIAA Bank Field': 'JAX00', 'Edward Jones Dome': 'STL00', 'Bank of America Stadium': 'CAR00', 'FedExField': 'WAS00', 'Raymond James Stadium': 'TAM00', 'M&T Bank Stadium': 'BAL00', 'Nissan Stadium': 'NAS00', 'FirstEnergy Stadium': 'CLE00', 'Paul Brown Stadium': 'CIN00', 'Broncos Stadium at Mile High': 'DEN00', 'Heinz Field': 'PIT00', 'NRG Stadium': 'HOU00', 'Gillette Stadium': 'BOS00', 'Ford Field': 'DET00', 'CenturyLink Field': 'SEA00', 'Lincoln Financial Field': 'PHI00', 'Alamodome': 'SAN00', 'Azteca Stadium': 'MEX00', 'State Farm Stadium': 'PHO00', 'Wembley Stadium': 'LON00', 'Rogers Centre': 'BUF01', 'Lucas Oil Stadium': 'IND00', 'AT&T Stadium': 'DAL00', 'TCF Bank Stadium': 'MIN98', 'MetLife Stadium': 'NYC01', "Levi's Stadium": 'SFO01', 'U.S. Bank Stadium': 'MIN01', 'Twickenham Stadium': 'LON01', 'StubHub Center': 'LAX97', 'Mercedes-Benz Stadium': 'ATL97', 'Lambeau Field': 'GNB00', 'Los Angeles Memorial Coliseum': 'LAX99', 'Memorial Stadium/Champaign': 'CHI99', 'Tiger Stadium/Baton Rouge': 'BRG00'}
# two places of one name, and other names for the old ones
LONG = {'League Park/Akron': 'League Park in Akron', 'League Park/Cleveland': 'League Park', 'Memorial Stadium/Baltimore': 'Memorial Stadium', 'Memorial Stadium/Minneapolis': 'Memorial Stadium in Minneapolis', 'Memorial Stadium/Clemson': 'Memorial Stadium in Clemson', 'RFK Memorial Stadium/Washington': 'RFK Stadium', "Houlihan's Stadium/Tampa": 'Tampa Stadium', 'Houston Astrodome/Houston': 'Astrodome', 'Cleveland Municipal Stadium/Cleveland': 'Cleveland Municipal Stadium', 'Turner Field/Hammond': 'Turner Field in Hammond', 'Muehlebach Field/Kansas City': 'Muehlebach Field'}
MORE = {'RFK Stadium': 'RFK|RFK Memorial Stadium|DC Stadium|Robert F Kennedy Memorial Stadium', 'Tampa Stadium': "Houlihan's Stadium|The Big Sombrero", 'Astrodome': 'Houston Astrodome|Reliant Astrodome', 'Cleveland Municipal Stadium': 'Cleveland Stadium|Municipal Stadium|Mistake by the Lake', 'Memorial Stadium': 'Baltimore Memorial Stadium', 'Memorial Stadium in Clemson': 'Clemson Memorial Stadium|Clemson|Clemson Stadium|Frank Howard Field', 'Memorial Stadium in Minneapolis': 'Minnesota Memorial Stadium', 'Shibe Park': 'Connie Mack Stadium', 'Wrigley Field': 'Cubs Park|Wrigley', 'Comiskey Park': 'White Sox Park|Comiskey', "Sportsman's Park": 'Busch Stadium I|Sportsmans Park', 'Busch Memorial Stadium': 'Busch Stadium|Busch|Busch Stadium II', 'Milwaukee County Stadium': 'County Stadium', 'Metropolitan Stadium': 'The Met|Met Stadium|Bloomington Stadium', 'Atlanta-Fulton County Stadium': 'Fulton County Stadium|Atlanta Stadium|Atlanta Fulton County', 'Yankee Stadium': 'Old Yankee Stadium', 'Tiger Stadium': 'Briggs Stadium|Navin Field', 'War Memorial Stadium': 'The Rockpile|Rockpile|Civic Stadium', 'Kansas City Municipal Stadium': 'Municipal Stadium in Kansas City|Kansas City Municipal', 'Philadelphia Municipal Stadium': 'JFK Stadium|John F Kennedy Stadium', 'Rose Bowl': 'The Rose Bowl', 'Anaheim Stadium': 'Angel Stadium|The Big A|Edison Field', 'Liberty Bowl Memorial Stadium': 'Liberty Bowl|Simmons Bank Liberty Stadium|Memphis Memorial Stadium', 'Vanderbilt Stadium': 'Dudley Field|Vanderbilt|FirstBank Stadium', 'Fenway Park': 'Fenway', 'Franklin Field': 'Penn', 'Dyche Stadium': 'Ryan Field|Northwestern', 'Grant Field': 'Bobby Dodd Stadium|Georgia Tech', 'California Memorial Stadium': 'Cal Memorial Stadium|Berkeley', 'Jeppesen Stadium': 'Robertson Stadium', 'Alumni Stadium': 'Boston College|BC', 'Harvard Stadium': 'Harvard', 'Yale Bowl': 'Yale', 'Stanford Stadium': 'Stanford', 'Rice Stadium': 'Rice', 'Braves Field': 'Nickerson Field', 'Tulane Stadium': 'Sugar Bowl|Tulane', 'Orange Bowl': 'Miami Orange Bowl|Burdine Stadium', 'Cotton Bowl': 'Cotton Bowl Stadium', 'City Stadium': 'Old City Stadium|Green Bay East', 'Forbes Field': 'Forbes', 'Shea Stadium': 'Shea', 'Kezar Stadium': 'Kezar', 'Marquette Stadium': 'Marquette', 'Chicago Stadium': 'Madhouse on Madison', 'Wisconsin State Fair Park': 'State Fair Park|Milwaukee Mile', 'Pitt Stadium': 'Pitt', 'Archbold Stadium': 'Syracuse', 'Universal Stadium': 'Spartan Municipal Stadium|Portsmouth', 'Buffalo Baseball Park': 'Offermann Stadium|Offerman Stadium', 'Velodrome': 'Newark Velodrome', 'Frankford Stadium': 'Yellow Jacket Field', 'Crosley Field': 'Redland Field|Crosley', 'Rubber Bowl': 'Akron Rubber Bowl', 'Polo Grounds': 'The Polo Grounds'}
ALSO['MIN00'] = 'Hubert H Humphrey Metrodome|HHH Metrodome|The Metrodome|Minnesota Metrodome'; ALSO['SDG00'] = 'Jack Murphy Stadium|San Diego Stadium|SDCCU Stadium|Jack Murphy|The Murph|San Diego Jack Murphy Stadium'; ALSO['PHI99'] = 'The Vet|Vet Stadium'; ALSO['BOS99'] = 'Schaefer Stadium|Sullivan Stadium'; ALSO['MIN98'] = 'TCF Bank|Minnesota Gophers Stadium|Huntington Bank Stadium'; ALSO['JAX00'] = 'Gator Bowl|TIAA Bank Field'; ALSO['STL00'] = 'Trans World Dome'; ALSO['CIN99'] += '|Riverfront Stadium'
names, sg = defaultdict(Counter), Counter()
FIX = {('JAX00', 'Tottenham Hotspur Stadium'): 'LON02', ('MUN01', 'FC Bayern Munich Stadium'): 'GER00'}
# games.csv puts these 2025 games at the home team's own stadium: they were played abroad
ABROAD = {('2025-09-05', 'LAC'): 'SAO00', ('2025-09-28', 'PIT'): 'DUB00', ('2025-10-05', 'CLE'): 'LON02', ('2025-10-12', 'NYJ'): 'LON02', ('2025-10-19', 'JAX'): 'LON00', ('2025-11-09', 'IND'): 'BER00', ('2025-11-16', 'MIA'): 'MAD01'}
NAMED.update({'DUB00': 'Croke Park', 'BER00': 'Olympic Stadium in Berlin', 'BRG00': 'Tiger Stadium in Baton Rouge'}); ALSO['BER00'] = 'Olympiastadion|Olympic Stadium|Berlin Olympic Stadium|Berlin'; ALSO['DUB00'] = 'Dublin'; ALSO['BRG00'] = 'LSU|LSU Tiger Stadium|LSU Stadium|Death Valley'
for g in ALL:
    away = ABROAD.get((g['gameday'], g['home_team'])); i = away or FIX.get((g['stadium_id'], g['stadium']), g['stadium_id'])
    if not away: names[i][g['stadium']] += 1
    elif away in NAMED: names[i][NAMED[away]] += 1
    if g['y'] >= 2019: sg[i] += 1
for l in open(os.path.join(root, 'tools', 'stadiums.txt'), encoding='utf8'):
    if l[0] == '#': continue
    n, _, games, city = l.strip().split('|'); k = f"{n}/{city.split(',')[0]}"; i = SAME.get(k) or (SAME.get(n) if k not in ('Tiger Stadium/Detroit',) else None)
    if not i: i = k; NAMED[i] = LONG.get(k, n); ALSO[i] = MORE.get(NAMED[i], '')
    names[i][n] += 0; sg[i] += int(games or 0)
missing = set(SAME.values()) - set(sg) | {i for i in names if not sg[i] and '/' not in i}; assert not missing, missing
def short(n): s = re.sub(r' (Stadium|Field|Park|Dome|Center|Bowl)$', '', n); return [n] + ([s] if s != n and len(s) > 3 and s not in ('Memorial', 'Municipal') else [])
rows = []
for i in sorted(names, key=lambda i: (-sg[i], i)):
    n = NAMED.get(i) or names[i].most_common(1)[0][0]; plain = i in ('Memorial Stadium/Baltimore',) or not n.startswith(('Memorial Stadium in', 'League Park in', 'Turner Field in', 'Tiger Stadium in'))
    L = [y for x in [n, *(x for x in names[i] if x != 'The Coliseum' and plain), *ALSO.get(i, '').split('|')] if x for y in short(x)]; rows.append([n, sg[i] or None, *[x for x in dict.fromkeys(L) if x != n]])
put('a stadium that has hosted an NFL game', '# game~ played there', rows)

# ---- colleges: by how many players they send to the NFL ----
COL = {'Miami (FL)': 'Miami=The U=Miami Florida', 'Mississippi': 'Ole Miss=Mississippi', 'Pittsburgh': 'Pitt=Pittsburgh', 'Boston Col.': 'Boston College=BC', 'Central Florida': 'UCF=Central Florida', 'Connecticut': 'UConn=Connecticut', 'California': 'Cal=California=Berkeley', 'Ala-Birmingham': 'UAB=Alabama Birmingham', 'Texas-San Antonio': 'UTSA', 'S.F. Austin': 'Stephen F. Austin=SFA', 'North Carolina': 'North Carolina=UNC=Tar Heels', 'South Florida': 'USF=South Florida', 'Middle Tenn. St.': 'Middle Tennessee State=Middle Tennessee=MTSU', 'USC': 'USC=Southern California=Southern Cal', 'LSU': 'LSU=Louisiana State', 'TCU': 'TCU=Texas Christian', 'SMU': 'SMU=Southern Methodist', 'BYU': 'BYU=Brigham Young', 'Louisiana': 'Louisiana=Louisiana Lafayette', 'Virginia Tech': 'Virginia Tech=VT', 'Ohio St.': 'Ohio State=OSU', 'North Carolina St.': 'NC State=North Carolina State', 'North Dakota St.': 'North Dakota State=NDSU', 'Notre Dame': 'Notre Dame=ND', 'Texas A&M': 'Texas A&M=TAMU=A&M', 'Michigan': 'Michigan=UMich', 'Alabama': 'Alabama=Bama', 'Georgia': 'Georgia=UGA', 'Tennessee': 'Tennessee=Vols', 'Oklahoma': 'Oklahoma=OU', 'Texas': 'Texas=UT', 'Florida': 'Florida=UF=Gators', 'Florida St.': 'Florida State=FSU', 'Penn St.': 'Penn State=PSU', 'Clemson': 'Clemson=Clemson Tigers', 'Michigan St.': 'Michigan State=MSU', 'Wisconsin': 'Wisconsin=Badgers', 'Virginia': 'Virginia=UVA', 'South Carolina': 'South Carolina=Gamecocks', 'Miami (OH)': 'Miami of Ohio=Miami Ohio'}
SENT = Counter(d['college'] for d in D if int(d['season']) >= 2000)
def college(q, picks):
    L = []; u = '# player~ drafted since 2000'
    for k in sorted({d['college'] for d in picks if d['college']}, key=lambda k: (-SENT[k], k)): n = SENT[k]; m = COL.get(k, k.replace(' St.', ' State')).split('='); L.append([m[0], n, *m[1:], *([f'{m[0][:-6]} St'] if m[0].endswith(' State') else [])])
    put('a college that has had ' + q, u, L)
one = [d for d in D if d['round'] == '1' and int(d['season']) >= 2000]; last = max(int(d['season']) for d in D)
college('a first-round pick since 2000', one)
for pos, w in (('QB', 'quarterback'), ('RB', 'running back'), ('WR', 'wide receiver'), ('TE', 'tight end')): college(f'a {w} drafted in the first round since 2000', [d for d in one if d['position'] == pos])
college(f'a player picked in the {last} draft', [d for d in D if int(d['season']) == last])
college('the first pick in the draft since 1980', [d for d in D if d['pick'] == '1'])

# ---- cities and coaches ----
HOST = 'Miami=Miami Gardens 11|New Orleans 11|Los Angeles=LA=Pasadena=Inglewood 8|Tampa=Tampa Bay 5|Phoenix=Glendale=Arizona=Tempe 4|Atlanta 3|Houston 3|San Diego 3|San Francisco=Santa Clara=Bay Area=Palo Alto=Stanford 3|Detroit=Pontiac 2|Minneapolis=Minnesota=Minneapolis Saint Paul 2|Las Vegas=Vegas 1|New York=New Jersey=East Rutherford 1|Dallas=Arlington 1|Indianapolis=Indy 1|Jacksonville 1'
put('a city or area that has hosted a Super Bowl', 'hosted # Super Bowl~', [[*(lambda k, n: [k.split('=')[0], int(n), *k.split('=')[1:]])(*x.rsplit(' ', 1))] for x in HOST.split('|')])
def coach(q, games, u, side=('h', 'a')):
    c = Counter(); [c.update([g['home_coach'] if s == 'h' else g['away_coach']]) for g in games for s in side if side != ('w',)]
    if side == ('w',): c = Counter(g['home_coach'] if g['win'] == g['h'] else g['away_coach'] for g in games if g['win'])
    put(q, u, [[n, k] for n, k in c.most_common() if n and n != 'NA'], w=1)
coach('someone who has been an NFL head coach since 2000', [g for g in ALL if g['y'] >= 2000], 'coached # game~'); coach('a head coach who has won a playoff game since 1999', [g for g in ALL if g['game_type'] != 'REG'], '# playoff win~', ('w',))
def passers(q, games, u, teams=None, where=FACTS, only=None):
    c = Counter()
    for g in games:
        for s, t in (('home_qb_name', g['h']), ('away_qb_name', g['a'])):
            if (not teams or t == teams) and (not only or g[s] in only) and g[s] not in ('', 'NA'): c[g[s]] += 1
    for n in list(c):      # one man, listed with and without his suffix
        m = re.sub(r' (Jr\.?|Sr\.?|I{2,3}|IV|V)$', '', n)
        if m != n and m in c: c[n] += c.pop(m)
    put(q, u, [[n, k] for n, k in c.most_common()], where, w=1)
passers('a quarterback who has started a Super Bowl since 1999', ALL, '# start~ since 1999', only={g[s] for g in SB for s in ('home_qb_name', 'away_qb_name')})
for t in sorted(TEAMS): passers(f"a quarterback who has started for the {TEAMS[t]['nick']} since 1999", ALL, '# start~', t, STARTS)

J = json.load(open(OUT, encoding='utf8')); J['fact'] = FACTS; J['start'] = STARTS
json.dump(J, open(OUT, 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
for f in FACTS + (STARTS if '-v' in os.environ.get('V', '') else STARTS[:2]): print(len(f['a']), f['q'], '|', ', '.join(f'{r[0]} {r[1]}' for r in f['a'][:6]), '..', ', '.join(f'{r[0]} {r[1]}' for r in f['a'][-4:]))
