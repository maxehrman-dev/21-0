# 21-0 marketing strategy

## The pitch

**One line:** Take over any pro football team at Week 1 and try to build the first team to go 21-0.

**Why it works:** Every fan already thinks they could run their team better. 21-0 lets them prove it in about 20 minutes a season, on a phone, with no download and no account. The goal is a number everyone understands, and nobody in real life has ever reached it.

**What sets it apart from Madden Franchise and Pro Football GM:**

| | Madden Franchise | Pro Football GM | 21-0 |
|---|---|---|---|
| Time to first trade | Hours | Minutes | Under 5 minutes |
| Real rosters and contracts | Yes | Random players | Yes, as of Week 1, 2026 |
| Works on a phone browser | No | Awkward | Built for it |
| Something to share | No | No | Report card, run score, friend challenges |
| A reason to come back each week | No | No | Weekly challenge and leaderboard |

Lead with the trade deadline, not the simulation. The moment that sells it is "it's Week 9, you're 5-2, here are three offers for your linebacker."

## Who it's for

1. **Fans who play armchair GM** (the core). They live in trade-machine threads, mock drafts and cap Twitter. They want to be right about their team, and to show it.
2. **Fantasy players in the off weeks.** They're used to checking in weekly and talking trash in group chats, and the friend challenge is built for that.
3. **Lapsed Madden Franchise players.** They want the GM fantasy without a console or a 40-hour commitment.
4. **Sports-sim fans** (Football Manager, OOTP, Basketball GM). It's a small group, but they're vocal reviewers and they post.

Start with group 1. Groups 2 and 3 come along through shares.

## Built-in growth loops

The product already has three loops. Marketing's job is to start them, not to replace them.

1. **Challenge a friend.** You finish a run, send a link, and your friend plays your exact situation and sees both résumés side by side. They then send it back. This is the main growth engine: each finished run can bring in a new player who already has a reason to care.
2. **The weekly challenge.** Same team and same start for everyone, scored over 2 seasons, with a public leaderboard that resets every Monday. It gives people a reason to come back and a reason to post ("I put up 612 on Next Man Up, beat it").
3. **The report card.** A shareable card with grade, run score and headline. Every share works as an ad with the score as the hook.

**Track for each loop:** share rate per finished run, link opens per share, starts per open, and how many of those starts send a challenge back.

## Channels, in order

### 1. Reddit (weeks 1–4)
- **r/NFL** doesn't allow self-promotion. Don't post there directly. Instead, answer threads like "what would you do as GM" with a run result, when it's relevant and allowed.
- **Team subreddits** (32 of them) are the best fit. Post one per team, written for that team: "I took over the [Team] at Week 1 and tried to go 21-0. Here's what I traded." Read each sub's rules first, and message the mods when in doubt.
- **r/Madden, r/FootballManagerGames, r/ProFootballGM, r/WebGames, r/IndieGaming.** These are friendlier to a "made a free browser game" post, as long as you show a real result.
- What works there: a screenshot of the deadline or report card, one honest paragraph, a link, and replies to every comment.

### 2. Short video: TikTok, YouTube Shorts, Reels (weeks 2–12)
These formats need no face on camera and run 30–45 seconds:
- **"Can the worst team go 21-0?"** Worst-to-first mode, sped up, with the record counting up on screen.
- **"I fixed [Team] in 5 minutes."** Pick a team fans are angry about, make 3 trades, show the result.
- **"Every team rejected this trade."** Show GM trash talk and grudges; these quotes work as captions.
- **Weekly challenge recap:** the top score, how it was done, and "beat it."

Post 3–5 a week. Tie them to news: when a real team loses a star or slumps, post that team's run that night.

### 3. X / sports Twitter (ongoing)
- Reply to trade-deadline, cap and mock-draft accounts with a run result, not a link dump.
- Post the weekly leaderboard every Monday and the top run's résumé.
- Reach out to 10–20 cap and team-beat accounts. Offer "run your team, I'll share your score."

### 4. Discord and group chats
- Fantasy league chats are where friend challenges spread. Prompt people to share there ("Send it to your league") on the report card.
- Start a small Discord once there's demand (about 200 weekly players). Don't build it before then.

### 5. Podcasts and newsletters (month 2+)
- Pitch small team podcasts with a segment idea: "Our host tries to take the [Team] 21-0." They get content; you get a link read to the exact audience.
- Sports-sim newsletters and itch.io/web-game roundups.

### Paid: don't, yet
Hold off until the share-to-start rate shows the loops work. Then test about $200 on Reddit ads aimed at team subs, with the report card as the creative.

## Calendar: match the real football year

The game lives on real roster moments. Plan around them:

| When | Real event | Move |
|---|---|---|
| Now (mid-December) | Playoff races | "Could your team have gone 21-0?" Push the weekly challenge. |
| Jan–early Feb | Playoffs, Super Bowl | Weekly challenge with a playoff-team twist; post results during games. |
| Late Feb–March | Combine, free agency opens | Free agency clips: "I signed the top 3 free agents with $6M in cap space." |
| Late April | Draft | **Biggest moment of the year.** Draft-day content: "I traded up for the QB." |
| Summer | 2027 rosters set | **Relaunch with 2027 Week 1 rosters.** Treat it as a new season launch with fresh hooks for every team. |
| September | Kickoff | Weekly challenge tied to each real week. Season-long leaderboard. |

The roster refresh for the 2027 season is the single biggest marketing lever. A game with this year's rosters is news. One with last year's isn't.

## Before pushing hard: fix these first

1. **Add analytics.** There's no measurement right now. Turn on Vercel Web Analytics (privacy-friendly, no cookie banner) and track these events: run started, first trade, season finished, run finished, share tapped, challenge link opened, challenge accepted, weekly started.
2. **Make share links unfurl with the score.** A challenge link currently shows the generic preview image. A per-link preview image ("Sam scored 443. Beat it.") would greatly improve how many people open it. This needs a small serverless image endpoint.
3. **Legal check on names.** The game uses real team names and real player names and photos. There's a disclaimer, but real player names in a public game fall under NFLPA group licensing, and team names and logos are league trademarks. Before any paid push or monetization, get a quick legal opinion. Keep "NFL" out of marketing copy, ads and the title. Be ready with a fallback (city names, and a toggle for fictional or edited names) in case of a takedown.
4. **A landing view for strangers.** People arriving from a challenge link should land straight on the challenge (this works now). People arriving from a video should get one tap to the weekly challenge, not the full team picker.

## Metrics and targets (first 90 days)

| Metric | Why | Target |
|---|---|---|
| Finished-season rate | Is the first session good? | 40% of starts finish 2026 |
| Share rate per finished run | Does the loop start? | 15% |
| Opens per shared link | Is the hook strong? | 1.5 |
| Challenge accept rate | Does the invite convert? | 35% of opens |
| Weekly players | Retention | 1,000 by day 90 |
| Week-over-week return | Does the weekly hold? | 30% |

If the share rate is under 5%, fix the report card and end screens before spending more time on channels.

## 30 / 60 / 90 days

**Days 1–30: measure and seed**
- Ship analytics and the per-link preview image.
- Post in 8 team subs (the angriest fan bases first) and 3 game subs.
- Post 3 short videos a week and the weekly leaderboard every Monday.
- Talk to the first 20 players who send a challenge. Ask what made them share.

**Days 31–60: lean into what works**
- Double down on the best-performing channel and video format. Stop the worst one.
- Run a free agency and combine content push.
- Pitch 10 team podcasts.

**Days 61–90: draft and relaunch prep**
- Run a draft-week event: a special weekly challenge built around the draft, with a leaderboard.
- Build the 2027 roster refresh and a launch plan around it: announcement, 32 team posts, creator outreach.

## Copy bank

- "17-0. Then four playoff wins. Nobody has ever done it. Your turn."
- "You're 5-2 at the deadline. Buy or sell?"
- "Same team. Same Week 1. I scored 443 in 2 tries. Beat it."
- "This week's challenge: your QB is out for 8 weeks. Win anyway."
- "Fix your team in five minutes. No download."

Avoid: "NFL" in titles and ads, "realistic" without proof, and feature lists. Show one result instead of ten features.
