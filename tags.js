// Player style tags: what kind of player he is, worked out from his own numbers.
// Reads his real stats, his strongest and weakest measures and his skill profile (draft traits for rookies).
// Display only: nothing here changes a rating, a price or a game.
(function (root) {
  const SCH = {QB: 'QB', RB: 'RB'};
  function parse(str, pos) {
    const o = {};
    for (const part of String(str || '').split(', ')) {
      const m = part.match(/^([\d,.]+)(?:\/([\d.]+))?\s+(.+)$/); if (!m) continue;
      const v = parseFloat(m[1].replace(/,/g, '')), l = m[3].trim();
      if (l === 'FG') { o.fg = v; o.fga = +m[2] || 0; continue; }
      const k = {G: 'g', 'pass yds': 'py', 'rush yds': 'ry', 'rec yds': 'recy', yds: 'recy', rec: 'rec', tkl: 'tkl', sk: 'sk', PD: 'pd', TD: SCH[pos] === 'QB' ? 'ptd' : SCH[pos] === 'RB' ? 'rtd' : 'rectd', INT: pos === 'QB' ? 'int' : 'dint'}[l];
      if (k) o[k] = v;
    }
    return o.g ? o : null;
  }
  // his last two seasons with real playing time, added up; sims: finished seasons in this save, newest first
  function recent(p, sims) {
    const L = [...(sims || []).filter(Boolean).map(s => Object.assign({}, s, {g: s.gp || s.g})), parse(p.st26, p.pos), p.draft ? null : parse(p.st25, p.pos)].filter(s => s && s.g >= 3).slice(0, 2);
    const t = {g: 0, n: L.length};
    for (const s of L) for (const k in s) if (typeof s[k] === 'number') t[k] = (t[k] || 0) + s[k];
    return t;
  }
  const f1 = v => (Math.round(v * 10) / 10).toFixed(1), f0 = v => String(Math.round(v));
  // [tag, how strongly it fits, the proof]. The best fit wins.
  const RULES = {
    QB: c => [
      ['Dual threat', c.pg('ry') >= 18 && c.t('Mobility') * .8 + c.pg('ry') / 5 + c.s('Running', 3), `A threat to run: ${f0(c.pg('ry'))} rushing yards a game`],
      ['Gunslinger', c.pg('py') >= 200 && c.pg('int') >= .75 && c.t('Arm') + 4 + c.pg('int') * 4 + c.w('Avoiding interceptions', 3), `Lets it fly: ${f0(c.pg('py'))} yards and ${f1(c.pg('int'))} interceptions a game`],
      ['Big arm', c.t('Arm') * 1.3 + c.s('Big plays', 5) + c.s('Adjusted yards per attempt', 2), 'Hunts big plays down the field'],
      ['Pinpoint passer', c.t('Accuracy') * 1.3 + c.s('Accuracy (on target)', 4) + c.s('Completion % over expected', 4), 'Puts the ball on target more than most'],
      ['Ice in his veins', c.t('Poise') + c.s('Under pressure', 5) + c.s('Avoiding sacks', 2), 'At his best when the rush gets home'],
      [c.o >= 84 ? 'Field general' : 'Game manager', c.t('Decisions') * 1.6 + c.s('Avoiding interceptions', 5) + c.s('EPA per play', 3) + 1, c.g && c.x.int != null ? `Takes care of the ball: ${f1(c.pg('int'))} interceptions a game` : 'Makes the right read and protects the ball'],
      ['Quick release', c.s('Avoiding sacks', 6) + c.t('Poise') * .5, 'Gets it out before the sack comes'],
    ],
    RB: c => [
      ['Workhorse', c.pg('ry') >= 65 && (c.pg('ry') - 45) / 4.5 + c.s('Scrimmage yards', 1), `Carries the load: ${f0(c.pg('ry'))} rushing yards a game`],
      [c.pg('ry') >= 45 ? 'Three-down back' : 'Receiving back', c.pg('rec') >= 2 && c.pg('rec') * 1.7 + c.t('Receiving') * .6 + c.s('Receiving', 2), `${f1(c.pg('rec'))} catches and ${f0(c.pg('recy'))} receiving yards a game`],
      ['Goal-line hammer', c.pg('rtd') >= .5 && c.pg('rtd') * 10 + c.t('Power') * .6, `${f0(c.x.rtd)} rushing touchdowns in ${f0(c.g)} games`],
      ['Bruiser', c.t('Power') * 1.2 + c.s('Yards after contact', 4) + c.s('Breaking tackles', 3), 'Gains the tough yards after contact'],
      ['Home-run hitter', c.s('Explosive runs', 8) + c.s('EPA per touch', 2) + c.t('Vision') * .5, 'A threat to go the distance on any run'],
      ['Patient runner', c.t('Vision') * 1.2 + c.s('Rush yards over expected', 5), 'Finds more yards than the blocking gives him'],
      ['Safe hands', c.t('Ball security') * .9 + c.s('Ball security', 4), 'Rarely puts the ball on the ground'],
    ],
    REC: c => { const te = c.pos === 'TE', ypc = c.x.rec ? (c.x.recy || 0) / c.x.rec : 0, en = c.x.rec >= 12; return [
      [te ? 'Seam stretcher' : 'Deep threat', en && ypc >= (te ? 12 : 14) && (ypc - (te ? 10 : 11.5)) * 2 + c.t('Deep threat') * .6 + c.s('Air yards share', 1.5), `${f1(ypc)} yards a catch`],
      ['YAC monster', c.t('After the catch') * .9 + c.s('After the catch', 5), 'Does his damage after the catch'],
      ['Route artist', !te && c.t('Route running') + c.s('Getting open', 4), 'Wins with his routes and gets open'],
      ['Mismatch', te && c.t('Route running') + c.s('Getting open', 5), 'Too quick for linebackers, gets open'],
      ['Sure hands', c.t('Hands') * .9 + c.s('Hands', 4), en ? `Catches what he should: ${f0(c.x.rec)} grabs in ${f0(c.g)} games` : 'Catches what comes his way'],
      [te ? 'Security blanket' : 'Chain mover', c.t('Chains') * 1.1 + c.s('Moving the chains', 4) + (ypc && ypc < 12 ? 1 : 0), en ? `The first-down target: ${f1(c.pg('rec'))} catches a game` : 'Turns catches into first downs'],
      ['Target hog', c.pg('rec') >= 5 && (c.pg('rec') - 3.6) * 3 + c.s('Target share', 2) + c.s('Yards per game', 1), `The offense runs through him: ${f1(c.pg('rec'))} catches for ${f0(c.pg('recy'))} yards a game`],
      ['Red-zone threat', c.x.rectd >= 5 && c.pg('rectd') >= .42 && c.pg('rectd') * 11 + c.s('Scoring', 3), `${f0(c.x.rectd)} touchdowns in ${f0(c.g)} games`],
      ['Blocking tight end', te && c.g >= 6 && c.pg('rec') < 1.5 && 7 - c.pg('rec') * 2, `On the field to block: ${f1(c.pg('rec'))} catches a game`],
      ['Field stretcher', !te && (!en || ypc >= 12.5) && c.t('Deep threat') * .9 + c.s('Air yards share', 2.5), 'Pulls the coverage deep'],
    ]; },
    OL: c => { const a = c.t('Pass blocking'), b = c.t('Run blocking'), gap = Math.abs(a - b), big = c.o >= 86; return [
      [big ? 'Brick wall' : 'Pass protector', c.at && a > b && 2 + (a - b) * .7 + Math.max(0, a), `Better in pass protection (${f0(c.o + a)}) than the run game (${f0(c.o + b)})`],
      [big ? 'People mover' : 'Road grader', c.at && b > a && 2 + (b - a) * .7 + Math.max(0, b), `Better in the run game (${f0(c.o + b)}) than pass protection (${f0(c.o + a)})`],
      ['Technician', c.t('Discipline') * .75 + c.s('Clean play (penalties)', 3), 'Clean play: hardly ever flagged'],
      ['Penalty-prone', c.w('Clean play (penalties)', 5) - c.t('Discipline') * .5, 'Penalties are the weak part of his game', 1],
      ['Complete blocker', c.at && gap <= 1 && c.o >= 74 && 4.5, 'As good in the run game as in pass protection'],
    ]; },
    EDGE: c => [
      ['Sack artist', c.pg('sk') >= .45 && c.pg('sk') * 11 + c.s('Sacks', 2), `${f1(c.x.sk)} sacks in ${f0(c.g)} games`],
      ['Pocket wrecker', c.t('Pass rush') + c.s('Pressure', 3) + c.s('QB knockdowns', 3), 'Lives in the backfield, even when he misses the sack'],
      ['Edge setter', c.t('Run defense') + c.s('Run stops (TFL)', 3.5), 'Shuts down the run on his side'],
      ['Strip-sack threat', c.s('Forced fumbles', 6) + c.t('Playmaking') * .6, 'Goes for the ball, and gets it'],
      ['Long arms', c.s('Batted passes', 8), 'Knocks passes down at the line'],
      ['Sure tackler', c.t('Tackling') + c.s('Tackling', 5), 'Finishes the play when he gets there'],
    ],
    DT: c => [
      ['Interior rusher', c.pg('sk') >= .25 && c.pg('sk') * 15 + c.s('Sacks', 2.5), `From the inside, ${f1(c.x.sk)} sacks in ${f0(c.g)} games`],
      ['Pocket pusher', c.t('Pass rush') + c.s('Pressure', 4) + c.s('QB knockdowns', 3), 'Collapses the pocket up the middle'],
      ['Run stuffer', c.t('Run defense') + c.s('Run stops (TFL)', 4) + (c.pg('tkl') >= 3 ? 2 : 0), c.pg('tkl') >= 2 ? `Clogs the middle: ${f1(c.pg('tkl'))} tackles a game` : 'Clogs the middle against the run'],
      ['Ball popper', c.s('Forced fumbles', 6) + c.t('Playmaking') * .6, 'Knocks the ball loose'],
      ['Long arms', c.s('Batted passes', 8), 'Knocks passes down at the line'],
      ['Sure tackler', c.t('Tackling') + c.s('Tackling', 5), 'Finishes the play when he gets there'],
    ],
    LB: c => [
      ['Tackling machine', c.pg('tkl') >= 6.5 && (c.pg('tkl') - 5) * 2.2 + c.s('Tackles', 1.5), `${f1(c.pg('tkl'))} tackles a game`],
      ['Coverage backer', c.t('Coverage') * 1.1 + c.s('Coverage (rating allowed)', 4) + c.s('Coverage (yards per target)', 4) + (c.pg('pd') >= .4 ? 1.5 : 0), c.pg('pd') >= .3 ? `Holds up in coverage: ${f0(c.x.pd)} passes defended` : 'Holds up in coverage'],
      ['Blitzer', c.t('Pass rush') + c.s('Pass rush', 4) + c.pg('sk') * 5, c.x.sk >= 2 ? `A linebacker with ${f1(c.x.sk)} sacks in ${f0(c.g)} games` : 'Dangerous when he is sent after the quarterback'],
      ['Downhill thumper', c.t('Run defense') + c.s('Run stops (TFL)', 4), 'Meets runners in the backfield'],
      ['Ball hawk', c.x.dint >= 2 && c.x.dint * 1.5 + c.s('Ball skills', 3), `${f0(c.x.dint)} interceptions in ${f0(c.g)} games`],
      ['Pass disruptor', c.s('Ball skills', 4.5) + (c.pg('pd') >= .4 ? 2 : 0), c.x.pd ? `${f0(c.x.pd)} passes broken up in ${f0(c.g)} games` : 'Gets his hands on passes'],
      ['Sure tackler', c.t('Tackling') + c.s('Tackling', 5), 'Rarely misses'],
    ],
    CB: c => { const cov = c.s('Coverage (rating allowed)', 3.5) + c.s('Coverage (yards per target)', 3.5) + c.s('Coverage (catch rate allowed)', 3); return [
      [c.o >= 85 ? 'Lockdown corner' : 'Sticky in coverage', c.t('Coverage') * 1.2 + cov + (c.o >= 90 ? 3 : 0), 'Gives up very little when he is thrown at'],
      ['Ball hawk', c.x.dint >= 3 && c.pg('dint') * 24 + c.s('Interceptions', 2), `${f0(c.x.dint)} interceptions in ${f0(c.g)} games`],
      ['Pass breaker', c.pg('pd') >= .7 && c.pg('pd') * 6 + c.s('Pass breakups', 2.5), `${f0(c.x.pd)} passes broken up in ${f0(c.g)} games`],
      ['Physical corner', c.t('Tackling') + c.s('Tackling', 4) + (c.pg('tkl') >= 4.5 ? 2 : 0), c.pg('tkl') >= 3 ? `Comes up and hits: ${f1(c.pg('tkl'))} tackles a game` : 'Comes up and hits'],
      ['Playmaker', c.t('Ball skills') + c.s('Interceptions', 3) + c.s('Pass breakups', 2), 'Plays the ball, not just the man'],
      ['Gives up catches', c.o < 80 && c.w('Coverage (rating allowed)', 3) + c.w('Coverage (catch rate allowed)', 2.5) + c.w('Coverage (yards per target)', 2.5) - c.t('Coverage') * .4, 'Quarterbacks like throwing his way', 1],
    ]; },
    S: c => [
      ['Ball hawk', c.x.dint >= 3 && c.pg('dint') * 26 + c.s('Interceptions', 2), `${f0(c.x.dint)} interceptions in ${f0(c.g)} games`],
      ['Center fielder', c.t('Coverage') * 1.2 + c.s('Coverage (yards per target)', 4) + c.s('Coverage (rating allowed)', 4) + c.s('Pass breakups', 1.5), 'Covers ground in the deep middle'],
      ['Box safety', c.t('Run support') * 1.1 + c.s('Run stops (TFL)', 4), 'Plays like an extra linebacker against the run'],
      ['Enforcer', c.pg('tkl') >= 5 && (c.pg('tkl') - 3.6) * 2.4 + c.s('Tackles', 1.5), `From the back end, ${f1(c.pg('tkl'))} tackles a game`],
      ['Blitzing safety', c.t('Blitzing') + c.s('Blitzing', 4), c.x.sk >= 1.5 ? `A safety with ${f1(c.x.sk)} sacks in ${f0(c.g)} games` : 'Sent after the quarterback more than most'],
      ['Pass breaker', c.pg('pd') >= .45 && c.pg('pd') * 7 + c.s('Pass breakups', 2.5), `${f0(c.x.pd)} passes broken up in ${f0(c.g)} games`],
      ['Sure tackler', c.t('Tackling') + c.s('Tackling', 5), 'The last line, and he rarely misses'],
    ],
    K: c => { const pct = c.x.fga ? c.x.fg / c.x.fga * 100 : 0; return [
      ['Automatic', c.x.fga >= 12 && pct >= 88 && (pct - 80) * .7 + c.s('Accuracy', 2), `${f0(c.x.fg)} of ${f0(c.x.fga)} field goals, ${f0(pct)}%`],
      ['Big leg', c.t('Power') * 1.5 + c.s('Range (50+)', 5) + c.s('Long makes', 4), 'In range as soon as you cross midfield'],
      ['Shaky from range', c.x.fga >= 12 && pct < 80 && (80 - pct) * .6 + 3 + c.w('Accuracy', 2), `${f0(c.x.fg)} of ${f0(c.x.fga)} field goals, ${f0(pct)}%`, 1],
      ['Steady foot', 3 + c.t('Accuracy') + c.s('Extra points', 3), c.x.fga ? `${f0(c.x.fg)} of ${f0(c.x.fga)} field goals` : 'Does not miss the easy ones'],
    ]; },
    P: c => [
      ['Booming leg', 1 + c.t('Distance') + c.s('Gross average', 4), 'Flips the field with distance'],
      ['Coffin corner', 1.2 + c.t('Placement') + c.s('Inside the 20', 5) + c.s('Touchbacks', 2), 'Pins offenses near their goal line'],
      ['Field flipper', c.s('Net average', 6), 'Few returns, long net punts'],
    ],
  };
  // rookies you drafted: the scouting report is all there is until they play
  const DRAFT = {
    'Arm strength': 'Big arm', Accuracy: 'Pinpoint passer', 'Pocket poise': 'Ice in his veins', Mobility: 'Dual threat', 'Reads defenses': 'Quick study',
    Vision: 'Patient runner', Burst: 'Home-run hitter', 'Contact balance': 'Bruiser', 'Pass catching': 'Receiving back', 'Pass protection': 'Third-down back',
    'Route running': 'Route artist', Hands: 'Sure hands', 'Deep speed': 'Deep threat', 'Yards after catch': 'YAC monster', 'Contested catches': 'Jump-ball winner', Blocking: 'Blocking tight end', 'Seam speed': 'Seam stretcher', 'Red zone target': 'Red-zone threat',
    'Pass sets': 'Pass protector', Anchor: 'Anchor', 'Run blocking': 'Road grader', Length: 'Long reach', Footwork: 'Dancing feet', Pulling: 'Pulling guard', 'Hand fighting': 'Technician', Awareness: 'Smart blocker',
    'First step': 'Quick first step', Bend: 'Bends the edge', 'Power rush': 'Bull rusher', 'Run defense': 'Edge setter', Motor: 'High motor', Penetration: 'Gap shooter', 'Run stopping': 'Run stuffer', Power: 'Bull rusher', 'Hand usage': 'Technician',
    Range: 'Sideline to sideline', Tackling: 'Sure tackler', Coverage: 'Coverage backer', Blitzing: 'Blitzer', Instincts: 'Instinctive',
    'Man coverage': 'Sticky in coverage', 'Zone instincts': 'Zone reader', 'Ball skills': 'Ball hawk', Speed: 'Track speed', Press: 'Press corner', Versatility: 'Swiss Army knife',
    'Leg strength': 'Big leg', Clutch: 'Clutch kicker', Consistency: 'Steady foot', Kickoffs: 'Kickoff weapon', 'Hang time': 'Hang-time punter', Placement: 'Coffin corner', Directional: 'Coffin corner',
    'K:Accuracy': 'Automatic', 'P:Leg strength': 'Booming leg', 'P:Consistency': 'Field flipper', 'S:Range': 'Center fielder', 'IOL:Anchor': 'Anchor', 'OT:Hand fighting': 'Technician',
  };
  const GRP = {WR: 'REC', TE: 'REC', OT: 'OL', IOL: 'OL'}, MIN = 3.5, LOW = 1.6;   // a second tag has to fit well; a first one just has to fit best
  // the styles that fit him, best first: [{k, d, bad}]
  function styles(p, sims) {
    if (!p || !p.pos) return [];
    const y = p.why || {}, x = recent(p, sims), S = y.s || [], W = y.w || [];
    const c = {pos: p.pos, o: p.ovr, at: p.at, x, g: x.g, t: k => (p.at && p.at[k]) || 0, s: (k, v) => S.includes(k) ? v * (S[0] === k ? 1.15 : 1) : 0, w: (k, v) => W.includes(k) ? v : 0, pg: k => x.g ? (x[k] || 0) / x.g : 0};
    const span = x.n > 1 ? ' over his last two seasons' : '';
    const out = ((RULES[GRP[p.pos] || p.pos] || (() => []))(c)).filter(r => r[1] >= (r[3] ? MIN : LOW)).sort((a, b) => b[1] - a[1]).filter((r, i) => !i || r[1] >= MIN).map(([k, v, d, bad]) => ({k, v, d: d + (/\d/.test(d) && !/\(\d/.test(d) ? span : '') + '.', bad: !!bad}));
    if (!out.length && p.tr) for (const t of p.tr) { const k = DRAFT[p.pos + ':' + t] || DRAFT[t]; if (k && !out.some(x => x.k === k)) out.push({k, v: 4, d: `Scouts loved his ${t.toLowerCase()}. Now he has to show it.`, scout: true}); }
    return out;
  }
  const API = {styles, parse, DRAFT};
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.TAGS = API;
})(typeof globalThis !== 'undefined' ? globalThis : this);
