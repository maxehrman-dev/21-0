"""Writes tools/alumni.json: everyone Wikipedia lists both as a player for a college and as a player for an NFL or AFL team, back
to 1920, for tools/people.py. One slow request a college, waiting whenever it is told to. Keeps what it has in the folder given.
Usage: python3 tools/alumni.py some_empty_folder"""
import json, os, re, sys, time, urllib.error, urllib.parse, urllib.request
DIR = sys.argv[1]; API = 'https://en.wikipedia.org/w/api.php?'
COLLEGES = """Alabama Crimson Tide|Ohio State Buckeyes|Georgia Bulldogs|LSU Tigers|Michigan Wolverines|Notre Dame Fighting Irish|USC Trojans|Florida Gators|Florida State Seminoles|Miami Hurricanes|Oklahoma Sooners|Texas Longhorns|Penn State Nittany Lions|Clemson Tigers|Oregon Ducks|Tennessee Volunteers|Auburn Tigers|Texas A&M Aggies|Wisconsin Badgers|Iowa Hawkeyes|Washington Huskies|UCLA Bruins|Nebraska Cornhuskers|Stanford Cardinal|Ole Miss Rebels|North Carolina Tar Heels|Michigan State Spartans|Arkansas Razorbacks|South Carolina Gamecocks|Virginia Tech Hokies|California Golden Bears|Pittsburgh Panthers|Utah Utes|Boise State Broncos|Louisville Cardinals|Colorado Buffaloes|Arizona State Sun Devils|Missouri Tigers""".split('|')
TEAMS = """Arizona Cardinals|Phoenix Cardinals|St. Louis Cardinals (football)|Chicago Cardinals|Atlanta Falcons|Baltimore Ravens|Buffalo Bills|Carolina Panthers|Chicago Bears|Cincinnati Bengals|Cleveland Browns|Dallas Cowboys|Denver Broncos|Detroit Lions|Portsmouth Spartans|Green Bay Packers|Houston Texans|Indianapolis Colts|Baltimore Colts|Jacksonville Jaguars|Kansas City Chiefs|Los Angeles Rams|St. Louis Rams|Cleveland Rams|Los Angeles Chargers|San Diego Chargers|Las Vegas Raiders|Oakland Raiders|Los Angeles Raiders|Miami Dolphins|Minnesota Vikings|New England Patriots|Boston Patriots|New Orleans Saints|New York Giants|New York Jets|New York Titans (AFL)|Philadelphia Eagles|Pittsburgh Steelers|Pittsburgh Pirates (football)|San Francisco 49ers|Seattle Seahawks|Tampa Bay Buccaneers|Tennessee Titans|Tennessee Oilers|Houston Oilers|Washington Commanders|Washington Football Team|Washington Redskins|Boston Redskins|Brooklyn Dodgers (NFL)|Dallas Texans (AFL)|Dallas Texans (NFL)|Boston Yanks|New York Yanks|New York Bulldogs|Canton Bulldogs|Akron Pros|Racine Legion|Rock Island Independents|Milwaukee Badgers|Providence Steam Roller|Frankford Yellow Jackets|Staten Island Stapletons|Dayton Triangles|Columbus Panhandles|Hammond Pros|Buffalo All-Americans|Duluth Eskimos|Minneapolis Marines|Pottsville Maroons|Kansas City Cowboys (NFL)|New York Yankees (NFL)|Cincinnati Reds (NFL)|Card-Pitt|Orange Tornadoes|Toledo Maroons|Rochester Jeffersons|Louisville Colonels (NFL)|Oorang Indians""".split('|')
SAY = {'Southern California': 'USC'}
def get(**k):
    k.update(format='json', formatversion=2, maxlag=5)
    for _ in range(12):
        try:
            r = urllib.request.Request(API + urllib.parse.urlencode(k), headers={'User-Agent': 'category-list-script/1.0 (python; small one-off batch)'})
            j = json.load(urllib.request.urlopen(r, timeout=40)); time.sleep(6)
            if 'error' not in j: return j
        except urllib.error.HTTPError as e: time.sleep(int(e.headers.get('retry-after') or 20) + 2)
    raise SystemExit('gave up')
def search(name, q):
    f = os.path.join(DIR, name + '.both.json')
    if not os.path.exists(f):
        out, at = [], 0
        while True:
            j = get(action='query', list='search', srsearch=q, srlimit=500, sroffset=at, srnamespace=0, srprop='', srinfo='totalhits'); out += [x['title'] for x in j['query']['search']]
            if 'continue' not in j: break
            at = j['continue']['sroffset']
        json.dump(out, open(f, 'w'))
    return sorted({re.sub(r' \(.*\)$', '', n) for n in json.load(open(f)) if not n.startswith('List of')})
NICK = re.compile(r' (Crimson Tide|Buckeyes|Bulldogs|Tigers|Wolverines|Fighting Irish|Trojans|Gators|Seminoles|Hurricanes|Sooners|Longhorns|Nittany Lions|Ducks|Volunteers|Aggies|Badgers|Hawkeyes|Huskies|Bruins|Cornhuskers|Cardinal|Rebels|Tar Heels|Spartans|Razorbacks|Gamecocks|Hokies|Golden Bears|Panthers|Utes|Broncos|Cardinals|Buffaloes|Sun Devils)$')
teams = '|'.join(t.strip() + ' players' for t in TEAMS)
out = {NICK.sub('', c): search(c, f'incategory:"{c} football players" incategory:"{teams}"') for c in COLLEGES}
json.dump({'college': out, 'hof': search('HOF', 'incategory:"Pro Football Hall of Fame inductees"')}, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'alumni.json'), 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
