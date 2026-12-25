"""Adds the counted prompts to people.json: every answer comes with the number that decides how rare it is.
Data: nflverse games.csv, players.csv and play_by_play_YEAR.csv.gz (CC BY 4.0). Run after people.py:
python3 tools/facts.py games.csv players.csv play_by_play_*.csv.gz"""
import csv, gzip, json, os, re, sys
from collections import Counter, defaultdict
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); OUT = os.path.join(root, 'people.json')
TEAMS = json.load(open(os.path.join(root, 'data.json'), encoding='utf8'))['teams']
ALL = [g for g in csv.DictReader(open(sys.argv[1], encoding='utf8')) if g['home_score'] not in ('', 'NA')]
MAN = {p['gsis_id']: p for p in csv.DictReader(open(sys.argv[2], encoding='utf8'))}; PBP = sys.argv[3:]
years = sorted(re.search(r'(\d{4})', os.path.basename(p)).group(1) for p in PBP)
MOVED = {'OAK': 'LV', 'SD': 'LAC', 'STL': 'LA', 'GNB': 'GB', 'KAN': 'KC', 'NWE': 'NE', 'NOR': 'NO', 'SFO': 'SF', 'TAM': 'TB', 'SDG': 'LAC', 'RAM': 'LA', 'LAR': 'LA', 'RAI': 'LV', 'LVR': 'LV', 'PHO': 'ARI'}
T = lambda t: MOVED.get(t, t)
for g in ALL:
    for k in ('home_qb_name', 'away_qb_name'): g[k] = {'Taysom Kyler Murray': 'Kyler Murray'}.get(g[k], g[k])
    g['h'], g['a'], g['hs'], g['as'], g['y'] = T(g['home_team']), T(g['away_team']), int(g['home_score']), int(g['away_score']), int(g['season'])
    g['prime'] = g['gametime'] >= '19:00'; g['win'] = g['h'] if g['hs'] > g['as'] else g['a'] if g['as'] > g['hs'] else None; g['lose'] = g['a'] if g['win'] == g['h'] else g['h'] if g['win'] else None
FACTS, STARTS = [], []
# rows: [name, count, other ways to say it...], most common first; u says what was counted, d is the deck
def put(d, q, u, rows, where=FACTS, **more):
    rows = [r for r in rows if r]; assert len(rows) >= 8, (q, len(rows)); where.append(dict(d=d, q=q, u=u, a=rows, **more))

POST = [g for g in ALL if g['game_type'] != 'REG']; SB = [g for g in POST if g['game_type'] == 'SB']

# ---- penalties: by how often they are called ----
PEN = {'False Start': 'False start', 'Offensive Holding': 'Holding=Offensive holding', 'Defensive Holding': 'Defensive holding', 'Defensive Pass Interference': 'Pass interference=Defensive pass interference=DPI=PI', 'Offensive Pass Interference': 'Offensive pass interference=OPI=Pass interference on the offense',
 'Unnecessary Roughness': 'Unnecessary roughness=Personal foul=Late hit=Helmet to helmet=Spearing=Targeting', 'Delay of Game': 'Delay of game', 'Defensive Delay of Game': 'Defensive delay of game', 'Defensive Offside': 'Offside=Offsides=Defensive offside', 'Offensive Offside': 'Offensive offside', 'Illegal Formation': 'Illegal formation', 'Roughing the Passer': 'Roughing the passer=Roughing the quarterback=Roughing=RTP',
 'Face Mask': 'Face mask=Facemasking', 'Neutral Zone Infraction': 'Neutral zone infraction', 'Illegal Contact': 'Illegal contact', 'Illegal Use of Hands': 'Illegal use of hands=Hands to the face', 'Ineligible Downfield Pass': 'Ineligible man downfield=Ineligible receiver downfield=Illegal man downfield', 'Intentional Grounding': 'Intentional grounding=Grounding', 'Illegal Shift': 'Illegal shift',
 'Illegal Block Above the Waist': 'Block in the back=Illegal block in the back=Illegal block above the waist=Illegal block', 'Too Many': 'Too many men on the field=Twelve men on the field=12 men on the field=Too many men=Too many players', 'Encroachment': 'Encroachment', 'Unsportsmanlike Conduct': 'Unsportsmanlike conduct=Excessive celebration=Celebration', 'Taunting': 'Taunting',
 'Kickoff Out of Bounds': 'Kickoff out of bounds=Illegal kickoff', 'Kickoff Short of Landing Zone': 'Kickoff short of the landing zone', 'Illegal Blindside Block': 'Blindside block', 'Illegal Motion': 'Illegal motion', 'Low Block': 'Low block=Cut block=Block below the waist=Illegal low block', 'Horse Collar Tackle': 'Horse-collar tackle=Horse collar', 'Player Out of Bounds on Kick': 'Player out of bounds on a kick',
 'Tripping': 'Tripping', 'Fair Catch Interference': 'Fair catch interference', 'Kick Catch Interference': 'Kick catch interference', 'Illegal Forward Pass': 'Illegal forward pass', 'Chop Block': 'Chop block', 'Roughing the Kicker': 'Roughing the kicker=Roughing the punter', 'Running Into the Kicker': 'Running into the kicker=Running into the punter', 'Ineligible Downfield Kick': 'Ineligible man downfield on a kick',
 'Illegal Touch Kick': 'Illegal touching of a kick', 'Illegal Touch Pass': 'Illegal touching=Illegal touch', 'Leverage': 'Leverage', 'Lowering the Head to Make Forcible Contact': 'Lowering the head=Lowering the helmet=Use of helmet=Leading with the helmet', 'Illegal Substitution': 'Illegal substitution', 'Illegal Bat': 'Illegal bat=Illegal batting=Batting', 'Illegal Double-Team Block': 'Illegal double-team block',
 'Illegal Crackback': 'Crackback block=Illegal crackback', 'Hip Drop Tackle': 'Hip-drop tackle=Hip drop', 'Leaping': 'Leaping', 'Illegal Kick/Kicking Loose Ball': 'Illegal kick=Kicking a loose ball', 'Clipping': 'Clipping', 'Illegal Peelback': 'Peel-back block', 'Invalid Fair Catch Signal': 'Invalid fair catch signal', 'Offside on Free Kick': 'Offside on a kickoff'}
pen = Counter()
did = defaultdict(Counter); yards = defaultdict(Counter)      # who did what, and how far
def by(what, r, *cols):
    for c in cols:
        p = MAN.get(r[c]); 
        if p: did[what][p['display_name']] += 1
for p in PBP:
    for r in csv.DictReader(gzip.open(p, 'rt', encoding='utf8')):
        n = lambda c: int(float(r[c])) if r[c] not in ('', 'NA') else None
        if r['play_type'] in ('pass', 'run') and '1' in (r['pass_touchdown'][:1], r['rush_touchdown'][:1]):
            if r['pass_touchdown'][:1] == '1': by('threw', r, 'passer_player_id'); by('caught', r, 'receiver_player_id')
            else: by('ran', r, 'rusher_player_id')
            if n('yards_gained'): yards['td'][n('yards_gained')] += 1
        if r['play_type'] != 'no_play':
            if r['interception'][:1] == '1': by('picked', r, 'interception_player_id')
            if r['sack'][:1] == '1': by('sacked', r, 'sack_player_id', 'half_sack_1_player_id', 'half_sack_2_player_id')
            if r['field_goal_result'] == 'made': by('kicked', r, 'kicker_player_id'); yards['fg'][n('kick_distance')] += 1
            if r['play_type'] == 'punt' and (n('kick_distance') or 0) > 0: yards['punt'][n('kick_distance')] += 1
        k = r['penalty_type']
        if k in ('', 'NA'): continue
        if 'Too Many Men' in k: k = 'Too Many'
        pen[k] += 1
def pens(c, least, extra=()): return [[PEN[k].split('=')[0], n, *PEN[k].split('=')[1:]] for k, n in c.most_common() if k in PEN and n >= least] + list(extra)
u = f'called # time~ since {years[0]}'
put('list', 'a penalty in the NFL', u, pens(pen, 1, [['Palpably unfair act', 0]]))

# ---- final scores: by how often they have happened ----
JAN99 = ['24-17', '20-7', '30-27', '25-10', '20-18', '41-21', '38-3', '34-24', '30-27', '23-10', '34-19']      # the playoffs of January 1999, from before games.csv starts
def score(q, games, cuts):
    c = Counter(tuple(map(int, x.split('-'))) for x in JAN99) + Counter(tuple(sorted((g['hs'], g['as']), reverse=True)) for g in games)
    put('number', q, 'happened # time~', [[f'{a}-{b}', n, f'{b}-{a}'] for (a, b), n in sorted(c.items(), key=lambda x: (-x[1], sum(x[0])))], x=1, c=cuts)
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
put('list', 'a stadium that has hosted an NFL game', '# game~ played there', rows)

# ---- one number: by how often it has happened ----
# also: ones the data is too young or too short for, which count with no number next to them
def number(q, c, u, also=(), least=1): put('number', q, u, [[str(k), n] for k, n in sorted(c.items(), key=lambda x: (-x[1], x[0])) if k >= least] + [[str(k), None] for k in also if k not in c], x=1)
number('a number of points a team has scored in an NFL game', Counter(g[k] for g in ALL for k in ('hs', 'as')), 'scored # time~ since 1999', [4, 60, 61, 64, 65, 66, 72, 73], 0)
number('a number of points an NFL team has won by', Counter(abs(g['hs'] - g['as']) for g in ALL), 'happened # time~ since 1999', [47, 51, 53, 54, 56, 60, 64, 66, 73])
number('the length in yards of a made NFL field goal', yards['fg'], f'made # time~ since {years[0]}', range(9, 69))      # under 17 is from when the posts stood on the goal line
number('the length in yards of an NFL touchdown play', yards['td'], f'happened # time~ since {years[0]}', range(1, 110))      # over 99 is a return
number('the length in yards of an NFL punt', yards['punt'], f'happened # time~ since {years[0]}', [*range(1, 92), 93, 94, 98])

# ---- who did it: by how often ----
for k, q, u in (('caught', 'caught a touchdown', '# touchdown catch*'), ('ran', 'run for a touchdown', '# rushing touchdown~'), ('threw', 'thrown a touchdown', '# touchdown pass*'), ('picked', 'intercepted a pass', '# interception~'), ('sacked', 'had a sack', 'in on # sack~'), ('kicked', 'made a field goal', '# field goal~')):
    put('did', f'an NFL player who has {q} since {years[0]}', u, [[n, c] for n, c in did[k].most_common()], w=1)

# ---- coaches and quarterbacks ----
# who took over during a season, whom games.csv leaves out, and the playoffs of January 1999, from before it starts
TOOK_OVER = {'Jeff Ulbrich': 12, 'Darren Rizzi': 8, 'Mike Kafka': 7, 'Thomas Brown': 5, 'John Fassel': 3}
def coach(q, games, u, side=('h', 'a'), also={}):
    c = Counter(); [c.update([g['home_coach'] if s == 'h' else g['away_coach']]) for g in games for s in side if side != ('w',)]
    if side == ('w',): c = Counter(g['home_coach'] if g['win'] == g['h'] else g['away_coach'] for g in games if g['win'])
    c['Jerry Rosburg'] += c.pop('Jay Rosburg', 0); c += Counter({n: k for n, k in also.items() if n not in c})
    put('men', q, u, [[n, k] for n, k in c.most_common() if n and n != 'NA'], w=1)
coach('someone who has been an NFL head coach since 2000', [g for g in ALL if g['y'] >= 2000], 'coached # game~', also=TOOK_OVER); coach('a head coach who has won a playoff game since 1999', [g for g in ALL if g['game_type'] != 'REG'], '# playoff win~', ('w',), {'Bill Parcells': 1, 'Vince Tobin': 1})
def passers(q, games, u, teams=None, where=FACTS, only=None, also={}):
    c = Counter()
    for g in games:
        for s, t in (('home_qb_name', g['h']), ('away_qb_name', g['a'])):
            if (not teams or t == teams) and (not only or g[s] in only) and g[s] not in ('', 'NA'): c[g[s]] += 1
    for n in list(c):      # one man, listed with and without his suffix
        m = re.sub(r' (Jr\.?|Sr\.?|I{2,3}|IV|V)$', '', n)
        if m != n and m in c: c[n] += c.pop(m)
    put('start' if teams else 'men', q, u, [[n, k] for n, k in (c + Counter({n: also[n] for n in also if n not in c})).most_common()], where, w=1)
passers('a quarterback who has started a Super Bowl since 1999', ALL, '# start~ since 1999', only={g[s] for g in SB for s in ('home_qb_name', 'away_qb_name')} | {'Chris Chandler'}, also={'John Elway': 3})
for t in sorted(TEAMS): passers(f"a quarterback who has started for the {TEAMS[t]['nick']} since 1999", ALL, '# start~', t, STARTS, also={'DEN': {'John Elway': 3}, 'NE': {'Scott Zolak': 1}}.get(t, {}))

J = json.load(open(OUT, encoding='utf8')); J['fact'] = FACTS; J['start'] = STARTS
json.dump(J, open(OUT, 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
for f in FACTS + (STARTS if '-v' in os.environ.get('V', '') else STARTS[:2]): print(len(f['a']), f['q'], '|', ', '.join(f'{r[0]} {r[1]}' for r in f['a'][:6]), '..', ', '.join(f'{r[0]} {r[1]}' for r in f['a'][-4:]))
