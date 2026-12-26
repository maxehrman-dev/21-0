"""Builds people.json, the daily's questions and answers, from questions.txt and lists.json.

    python3 tools/build.py

questions.txt has every question and what its answers are worth, all placed by hand. lists.json has every right answer to the
questions that have a list on record. Stops if an answer is not on its list, is there twice, or a question does not have
exactly one answer worth 100, or has fewer than 75, or is like another the same day or the day before, so a question can never go out with a hole in it."""
import json, os, re, sys, unicodedata

HERE = os.path.dirname(os.path.abspath(__file__))
WORTH, QS, LEAST, EASY = [10, 15, 30, 60, 85, 100], 7, 75, 8
# what fans call them: added to that player's name wherever he is an answer
NICK = {l.split('=')[0]: l.split('=')[1:] for l in '''Rob Gronkowski=Gronk
Christian McCaffrey=CMC=Run CMC
Calvin Johnson=Megatron
Odell Beckham Jr.=OBJ=Odell
Chad Johnson=Ochocinco=Chad Ochocinco=Ocho Cinco
Marshawn Lynch=Beast Mode
Ben Roethlisberger=Big Ben
Tom Brady=TB12
Robert Griffin III=RG3=RGIII
Jimmy Garoppolo=Jimmy G
Daniel Jones=Danny Dimes
Ryan Fitzpatrick=Fitzmagic
LaDainian Tomlinson=LT=LDT
Lawrence Taylor=LT
Terrell Owens=TO
Adrian Peterson=AP=All Day=AD
Joe Namath=Broadway Joe
Walter Payton=Sweetness
Deion Sanders=Prime Time=Primetime=Coach Prime
Patrick Mahomes=Showtime
Johnny Manziel=Johnny Football
Tyreek Hill=Cheetah
Amon-Ra St. Brown=ARSB=Sun God
DK Metcalf=DK
JuJu Smith-Schuster=JuJu
Chris Johnson=CJ2K
O.J. Simpson=The Juice=OJ
Steve McNair=Air McNair
Reggie White=Minister of Defense
Joe Greene=Mean Joe Greene=Mean Joe
Joe Montana=Joe Cool
Ezekiel Elliott=Zeke
Serena Williams=Serena
Venus Williams=Venus
Saquon Barkley=Saquon
Lamar Jackson=Lamar
Peyton Manning=The Sheriff
Matt Ryan=Matty Ice
Nick Foles=St Nick=Saint Nick
Aaron Rodgers=A-Rod'''.split('\n')}
key = lambda s: re.sub(r'^(the|a|an) ', '', re.sub(r'[^a-z0-9$+]+', ' ', re.sub(r"[.'’!]", '', unicodedata.normalize('NFD', s).encode('ascii', 'ignore').decode().lower())).strip())


# what a list says about a name: the number, what it is worth, its other names. Only a list with a * says what each is worth
pull = lambda q, e: (e[0], e[1], e[2:]) if q['list'].endswith('*') else (e[0], 4, e[1:])


def main():
    lists = json.load(open(os.path.join(HERE, 'lists.json')))
    days, bad, q = [], [], None
    for line in open(os.path.join(HERE, 'questions.txt')):
        line = line.rstrip('\n')
        if not line.strip() or line[0] == '#': continue
        if line.startswith('== '): days.append([]); continue
        if line[0] in '?@&':
            name, text, unit, kind = [x.strip() for x in line[2:].split('|')]
            q = {'q': text, 'a': [], 'list': name, 'at': {}, 'kind': kind}
            if line[0] != '?': q['who'] = line[0]
            if unit: q['u'] = unit
            days[-1].append(q); continue
        worth, rest = line.split(': ', 1); r = WORTH.index(int(worth))
        for x in ([rest] if r == 5 else rest.split(', ')):
            x, _, fact = x.partition(': ' if r == 5 else '~')
            name, *also = [n.strip() for n in x.split('=')]
            row = [name, r, None, fact.strip(), *also, *(NICK.get(name, []) if 'who' in q else [])]
            if q['list'] != '-':
                full = lists[q['list']]
                if name not in full: bad.append((q['q'], 'not on the list: ' + name)); continue
                row[2], also = pull(q, full[name])[::2]; row += [n for n in also if n not in row[4:]]
            if key(name) in q['at']: bad.append((q['q'], 'twice: ' + name))
            q['at'][key(name)] = 1; q['a'].append(row)
    out = []
    for n, day in enumerate(days, 1):
        if len(day) != QS: bad.append((n, f'{len(day)} questions'))
        if sum(q.get('who') == '@' for q in day) > 3: bad.append((n, 'more than three about players'))
        kinds, prev = [q['kind'] for q in day], {q['kind'] for q in days[n - 2]}      # the day before the first is the last
        if len(set(kinds)) != len(kinds): bad.append((n, 'two of a kind in a day'))
        if prev & set(kinds): bad.append((n, 'like the day before: ' + ', '.join(prev & set(kinds))))
        for q in day:
            if q['list'] != '-':      # everything on the list that was not placed
                for name, e in lists[q['list']].items():
                    v, r, also = pull(q, e)
                    if key(name) not in q['at']: q['a'].append([name, r, v, '', *also, *(NICK.get(name, []) if 'who' in q else [])])
            if sum(r[1] == 5 for r in q['a']) != 1: bad.append((q['q'], 'needs exactly one 100'))
            if len(q['a']) < LEAST: bad.append((q['q'], f"only {len(q['a'])} answers"))
            if sum(r[1] < 2 for r in q['a']) < EASY: bad.append((q['q'], 'not enough easy answers'))
            taken = {k: k for k in q['at']}; rows = []
            for r in sorted(q['a'], key=lambda r: r[1]):      # another way to say it never gets in the way of an answer
                also = []
                for x in r[4:]:
                    k = key(x)
                    if k in taken:
                        if q['list'] == '-' and 'who' not in q and taken[k] != key(r[0]): bad.append((q['q'], 'two answers called ' + x))
                        continue
                    taken[k] = key(r[0]); also.append(x)
                rows.append(r[:4] + also)
            o = {'q': q['q']}
            if 'who' in q: o['who'] = 1 if q['who'] == '@' else 2      # 2: a person, but not a player
            if 'u' in q: o['u'] = q['u']
            o['a'] = [r if len(r) > 4 else r[:4] if r[3] else r[:3] if r[2] is not None else r[:2] for r in rows]; out.append(o)
    if len({o['q'] for o in out}) != len(out): bad.append(('', 'a question is there twice'))
    if bad: sys.exit('\n'.join(map(str, bad)))
    with open(os.path.join(HERE, '..', 'people.json'), 'w') as f:
        f.write('{"q":[\n' + ',\n'.join(json.dumps(o, ensure_ascii=False, separators=(',', ':')) for o in out) + '\n]}\n')
    print(f"{len(out)} questions, {len(days)} days, {sum(len(o['a']) for o in out)} answers, {sum('who' in o for o in out)} about people")


main()
