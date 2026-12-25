/* The daily challenge: Ball Knowledge. Seven "name something" football prompts, 25 seconds each. Keep trying until something
   counts: the first answer that fits is locked in, and only the clock ends a prompt with nothing. The rarer the answer, the
   more it is worth: every answer is a run of that many yards, and 100 goes the distance. Everyone gets the same seven each day.
   Wherever there is something to count, the count decides how rare an answer is (people.json, built by tools/facts.py). Players
   go by career (tools/people.py), and the lists written out below are ranked by hand.
   No DOM and no clock of its own: the game and the tests both use this file. */
(function (root) {
'use strict';
const hashS = str => { let x = 2166136261; for (const c of str) x = Math.imul(x ^ c.charCodeAt(0), 16777619) >>> 0; return x; };
function roll(...k) { let t = (hashS(k.join('|')) + 0x6D2B79F5) >>> 0; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
const DAY0 = Date.UTC(2026, 11, 22);
const dayNo = k => Math.round((Date.parse(k + 'T00:00:00Z') - DAY0) / 864e5) + 1;

// points, name, square. The last one is no answer
const GRADES = [[10, 'Common', '⬜'], [15, 'Familiar', '🟨'], [30, 'Uncommon', '🟩'], [60, 'Rare', '🟦'], [85, 'Epic', '🟪'], [100, 'Legendary', '💎'], [0, 'Out of time', '⬛']];

/* ---------- the prompts ----------
   Each: the prompt, then its answers in five groups split by |, from what everyone says (10) through 30, 60 and 85. After
   the first ~ come the picks that feel clever but that everyone has (15), and after the second the one worth 100.
   = joins other ways to say the same answer. Every answer is something
   that happens in a game, and there are no lists of teams, colleges or states: nobody can say which of those is rare. */
const THINGS = `
part of a football field: End zone, Goalpost=Goal posts=Uprights=Field goal=Field goal net=Net behind the goalpost | 50-yard line=Midfield=50=Middle of the field=Center of the field, Sideline=Sidelines, Yard line=Yard lines=30-yard line=30 yard line=40-yard line=40 yard line=5-yard line=5 yard line=1-yard line=1 yard line=2-yard line=2 yard line=25-yard line=25 yard line=35-yard line=35 yard line=45-yard line=45 yard line=15-yard line=15 yard line, Goal line, Hash marks=Hashes=Hash, Red zone, Grass=Turf, Scoreboard=Jumbotron=Video board, Stands=Seats=Bleachers | Pylon=Pylons, Crossbar, Bench=Benches, Numbers=Yard numbers, Logo, 20-yard line=20, Lines=Line, 10-yard line, Secondary, Pocket, Box=The box=Tackle box, Flat=The flats, Boundary=Boundary line, Locker room, Play clock=Clock=Game clock | Tunnel, Line of scrimmage, Neutral zone, Backfield, Corner, First down marker=Chains=Down marker=Chain gang, Back line=End line, Coach's box=Coaching box, Goalpost padding=Padding, Inbounds line, Wind ribbons=Ribbons, Field heating=Heating coils, Arrows=Arrow, Slot, Seam, Wide side of the field=Field side, Short side of the field=Boundary side, Lights=Stadium lights, Infill=Sand, Yard marker=Yard marker sign=Sideline marker, Stadium roof=Roof ~ Pylon, Hash marks ~ Wind ribbons
a position in football: Quarterback=QB=Backup quarterback=Backup QB=Second string quarterback=Third string quarterback, Running back=RB, Wide receiver=WR=Receiver=Pass catcher=Possession receiver | Linebacker=LB, Tight end=TE=Blocking tight end=Y tight end=Y receiver, Kicker=K=Emergency kicker, Cornerback=CB=Corner=Slot corner=Slot cornerback=Left cornerback=Right cornerback=Boundary corner=Field corner=Shutdown corner, Safety=S=Box safety=Deep safety=Center fielder, Center=C, Tackle=OT=Offensive tackle=Swing tackle, Defensive end=D end=DE, Punter=P, Lineman=Offensive lineman=Defensive lineman=O lineman=O line=D lineman=D line=Interior lineman=Interior offensive lineman=Sixth offensive lineman=Jumbo tight end, Guard=OG=Offensive guard | Fullback=FB, Defensive tackle=DT, Nose tackle=NT=Nose guard, Long snapper=LS, Slot receiver=Slot, Edge=Edge rusher=Pass rusher, Free safety=FS, Strong safety=SS, Defensive back=DB, Halfback=HB, Left tackle, Right tackle, Middle linebacker=MLB=Mike, Special teamer=Special teams, Left end, Right end | Holder, Nickel=Nickelback=Nickel corner, Kick returner=Returner=Return man=Kick return man, Punt returner, Outside linebacker=OLB, Inside linebacker=ILB, Left guard, Right guard, Tailback, Flanker, Split end, Gunner, Three technique=3 technique, H-back, Dimeback=Dime, Personal protector=Upback=Up back, Rover, Monster, Wingback, Slotback, Will=Weakside linebacker, Sam=Strongside linebacker, X receiver, Z receiver, Scatback, Bandit, Kickoff specialist, Blocking back, Spy=Quarterback spy, Weakside end, Strongside end, Third down back=Pass catching back, Change of pace back, Power back, Middle guard, Wedge buster, Five technique, One technique, Deep threat, Two-way player=Ironman, Personal protector ~ Long snapper, Punter ~ Emergency quarterback
a football play: Hail Mary, Screen=Screen pass=Screen and go=Fake screen=Jailbreak screen=Slip screen=Running back screen=RB screen=Smoke screen=Smoke, Play action | Flea flicker, QB sneak=Sneak=Quarterback sneak=Tush push=Brotherly shove, Run, RPO=Run pass option, Draw=Draw play=Quarterback draw=QB draw, Slant=Slant flat=Double slants, Reverse=Triple reverse, Jet sweep, Sweep=Pin pull sweep=Fly sweep=Quarterback sweep=Power sweep, Field goal, Punt=Pooch punt, Blitz=Corner blitz=Safety blitz=Zero blitz=Cover zero=Zone blitz, Pass=Quick pass=Quick slant=Touchdown pass, Handoff=Fake handoff=Fake=Delayed handoff=Delay, Kickoff=Kick off, Extra point=PAT, Two-point conversion=Two point conversion, Spike=Spike the ball, Lateral=Laterals | Statue of Liberty, Philly Special, Hook and ladder=Hook and lateral, End around, Counter=Counter trey=GT counter=Quarterback counter, Option=Midline option=Midline, Power=Power run=Power read=Quarterback power=QB power, Fake punt, Fake field goal, Halfback pass=HB pass, Onside kick=Surprise onside kick, Bootleg=Naked bootleg=Boot=Naked, Double reverse, Double pass, Wheel route=Wheel=Post wheel, Go route=Go, Punt return, Kick return, Wildcat, Double move, Scramble, Up the middle=Run up the middle, Pitch=Pitch play, Deep ball=Bomb=Long pass, Rub route=Pick play, Trick play, Hitch | Trap, Toss=Crack toss, Dive=HB dive=Fullback dive, Zone read=Read option, Four verticals=4 verts=Four verts=Verticals, Mesh, Triple option, Speed option, Iso=Isolation, Off tackle, Shovel pass, Tunnel screen, Bubble screen, Quarterback kneel=Kneel=Victory formation, Rollout=Sprint out, Inside zone, Outside zone, Stretch=Stretch run, Smash, Curl flats=Curl flat, Sluggo, Drag, Fumblerooski, Swinging gate, Spider 2 Y Banana, Levels, Duo, Buck sweep=Wing T buck sweep, Yankee, Dagger, Wham, Pin and pull, Dropkick=Drop kick, Texas, Fake spike, Student body right, Packers sweep, Belly, Swing pass, Mills concept=Mills, Music City Miracle, Stick, Split zone, Dart, Veer, Lead=Lead draw, Waggle, Scissors, Spacing, Snag, Shallow cross=Shallow, Y cross, Flood=Sail, Double post, Throwback=Throwback screen, Quick kick, Squib kick, Free kick, Fire zone, Buck lateral, Sleeper play, Polish goal line=Polish, Intentional safety, Spider 2 Y Banana ~ Flea flicker, Philly Special ~ Annexation of Puerto Rico
a route a receiver can run: Slant=Quick slant, Go=Fly=Streak=Go route=9 route, Post=Deep post | Out=Square out=Speed out=Blaze out, Curl=Hook, Corner=Flag=Deep corner, In=Dig, Hitch, Screen, Comeback, Crosser=Crossing=Cross=Deep cross=Crossing route, Go deep=Deep | Drag, Wheel, Flat, Seam, Fade, Double move, Skinny, Square in, Back shoulder | Swing, Angle=Texas, Hitch and go=Sluggo=Slant and go, Out and up, Stick, Whip=Pivot=Return, Option=Choice, Bubble, Stop and go, Post corner, Quick out, Deep out, Skinny post=Glance=Bang 8, Arrow, China, Chair, Shallow, Sail, Jerk, Over, Bench, Spot, Zig, Scat, Leak, Pick=Rub=Rub route, Checkdown, Out and in, Corner post, Stutter go=Stutter and go, Snag ~ Hitch, Wheel ~ Banana
someone who has won Super Bowl MVP: Tom Brady, Patrick Mahomes, Jalen Hurts | Peyton Manning, Eli Manning, Nick Foles, Drew Brees, Aaron Rodgers, Cooper Kupp, Joe Montana, Julian Edelman, Von Miller, Jerry Rice, John Elway, Joe Flacco, Emmitt Smith, Troy Aikman, Steve Young, Ray Lewis, Kenneth Walker III=Kenneth Walker | Hines Ward, Kurt Warner, Terrell Davis, Terry Bradshaw, Santonio Holmes, Joe Namath, Bart Starr, Malcolm Smith, Marcus Allen, Roger Staubach, Franco Harris, Lynn Swann, Doug Williams, Phil Simms | Deion Branch, Desmond Howard, Dexter Jackson, Larry Brown, Ottis Anderson, Mark Rypien, John Riggins, Jim Plunkett, Fred Biletnikoff, Larry Csonka, Richard Dent, Len Dawson, Jake Scott, Harvey Martin, Randy White ~ Nick Foles, Malcolm Smith ~ Chuck Howley
someone who has won NFL MVP: Patrick Mahomes, Tom Brady, Lamar Jackson, Aaron Rodgers | Peyton Manning, Josh Allen, Matt Ryan, Cam Newton, Matthew Stafford, Adrian Peterson, Brett Favre, LaDainian Tomlinson, Joe Montana, Dan Marino, John Elway, Emmitt Smith, Barry Sanders, Steve Young, Kurt Warner, Jim Brown | Shaun Alexander, Marshall Faulk, Rich Gannon, Steve McNair, Lawrence Taylor, Terrell Davis, Walter Payton, O.J. Simpson=OJ, Thurman Thomas, Johnny Unitas, Terry Bradshaw | Boomer Esiason, Marcus Allen, Ken Stabler, Fran Tarkenton, Earl Campbell, Joe Theismann, Bart Starr, Paul Hornung, Y.A. Tittle, Ken Anderson, Jim Taylor, Brian Sipe, Bert Jones, Alan Page, Larry Brown, John Brodie, Roman Gabriel, Earl Morrall, Norm Van Brocklin, Gino Marchetti, Frank Gifford, Mel Hein, Parker Hall, Ace Parker, Don Hutson, Sid Luckman, Frank Sinkwich, Bob Waterfield, Bill Dudley, Otto Graham, Joe Schmidt, Charlie Conerly=Charley Conerly ~ Barry Sanders, Lawrence Taylor ~ Mark Moseley
a Heisman Trophy winner: Joe Burrow, Caleb Williams, Lamar Jackson, Tim Tebow, Johnny Manziel | Kyler Murray, Baker Mayfield, Jayden Daniels, Cam Newton, Travis Hunter, Derrick Henry, Reggie Bush, Jeremiah Smith, Fernando Mendoza, Bryce Young, DeVonta Smith, Marcus Mariota, Jameis Winston, Robert Griffin III=RG3=Robert Griffin, Bo Jackson, Barry Sanders, Mark Ingram, Herschel Walker, O.J. Simpson=OJ | Matt Leinart, Carson Palmer, Sam Bradford, Troy Smith, Ricky Williams, Charles Woodson, Eddie George, Doug Flutie, Tim Brown, Roger Staubach, Tony Dorsett, Marcus Allen, Earl Campbell, Archie Griffin | Eric Crouch, Jason White, Chris Weinke, Ron Dayne, Danny Wuerffel, Desmond Howard, Rashaan Salaam, Gino Torretta, Ty Detmer, Andre Ware, Vinny Testaverde, Paul Hornung, Jim Plunkett, Billy Sims, Mike Rozier, George Rogers, Charles White, Steve Spurrier, Johnny Rodgers, John Cappelletti, Pat Sullivan, Steve Owens, Jay Berwanger, Nile Kinnick, Davey O'Brien, Ernie Davis, Billy Cannon, Gary Beban, Mike Garrett, John Huarte, Terry Baker, Joe Bellino, Pete Dawkins, John David Crow, Howard Cassady=Hopalong Cassady, Alan Ameche, Johnny Lattner=John Lattner, Billy Vessels, Dick Kazmaier, Vic Janowicz, Leon Hart, Doak Walker, Johnny Lujack, Glenn Davis, Doc Blanchard, Les Horvath, Angelo Bertelli, Frank Sinkwich, Bruce Smith, Tom Harmon, Clint Frank, Larry Kelley, Jay Berwanger ~ Tim Tebow, Bo Jackson ~ Charlie Ward
a head coach who has won a Super Bowl: Bill Belichick, Andy Reid | Sean McVay, Nick Sirianni, Mike Tomlin, Pete Carroll, John Harbaugh, Sean Payton, Mike McCarthy, Tom Coughlin, Vince Lombardi, Doug Pederson, Bruce Arians, Tony Dungy, Mike Macdonald | Bill Parcells, Jon Gruden, Bill Cowher, Jimmy Johnson, Don Shula, Tom Landry, Bill Walsh, Mike Ditka, John Madden, Mike Shanahan, Joe Gibbs, Chuck Noll | Brian Billick, Dick Vermeil, Gary Kubiak, Mike Holmgren, Barry Switzer, George Seifert, Hank Stram, Tom Flores, Weeb Ewbank ~ Doug Pederson, John Madden ~ Don McCafferty
a stat you would see in a box score: Touchdowns=TDs=Passing touchdowns=TD passes=Rushing touchdowns=Receiving touchdowns=Touchdown percentage, Yards=Yards per game=Punting yards=Punt yards=Air yards=Yards per punt=Yards per kick=Yards before contact=Yards after contact=Yards from scrimmage=Scrimmage yards=All-purpose yards, Interceptions=INTs=Picks=Pick sixes=Interceptions returned for touchdowns=Interception yards=Interception return yards=Interception percentage | Sacks=Times sacked=Sacks allowed, Completions=Yards per completion, Receptions=Catches, Passing yards, Rushing yards, Tackles=Combined tackles=Total tackles, Fumbles, Carries=Rushing attempts=Rushes, Attempts=Pass attempts=Red zone attempts, Points=Score=Total points=Final score=Quarter by quarter score=Score by quarter=Points by quarter=Kicking points, Receiving yards, Targets=Yards per target, First downs=First downs by penalty=Passing first downs=Rushing first downs=First downs allowed, Field goals=Field goal percentage=Field goals attempted=Missed field goals, Penalties, Turnovers, Turnover margin=Turnover differential | Time of possession, Passer rating=Quarterback rating=Rating, Punts=Longest punt, Completion percentage, Third down conversions=Third down percentage=3rd downs, QBR=Total QBR, Yards per carry=YPC, Forced fumbles=Fumbles forced, Passes defended=Pass breakups=PBU, Tackles for loss=TFL, Extra points=XP=Extra points made, Penalty yards, Total yards, Fourth downs, Third downs, Drops, Missed tackles, Longest catch=Longest reception, Kickoffs, Quarterback hurries=Hurries=Pressures, Catch percentage=Catch rate, Fair catches, Starters=Starting lineup | QB hits=Quarterback hits, Yards per catch=Yards per reception, Return yards=Punt return yards=Kick return yards=Fumble return yards, Kick returns, Punt returns, Solo tackles, Assisted tackles=Assists, Fumble recoveries, Safeties=Safety, Red zone, Fourth down conversions=4th downs, Longest play=Long=Longest run=Longest rush, Two-point conversions=Two-point attempts, Yards per attempt, Total plays=Plays=Pass plays=Rushing plays, Punt average, Fumbles lost, Drives=Time per drive, Touchbacks=Kickoff touchbacks, Inside the 20, Net punting=Net yards, Sack yards lost=Yards lost=Sack yards=Yards lost on sacks, Snap counts=Snaps, Yards after catch=YAC, Goal to go, Defensive touchdowns, Longest field goal, Kick return average, Blocked kicks=Punts blocked, Yards per play, Scoring drives, Games played, Games started, EPA=Expected points added, Win probability, Success rate, Three and outs, Field position=Average starting field position, Explosive plays=Big plays, Broken tackles, Kneel downs, Spikes, Touches, Scoring summary ~ Punts, Time of possession ~ Blocked kicks
an NFL player's nickname: Megatron, Prime Time=Primetime=Neon Deion, Beast Mode, Gronk | TB12=The GOAT=GOAT, King Henry, Sweetness, The Bus, OBJ, The Refrigerator=The Fridge=Refrigerator, Joe Cool, Mean Joe, Ochocinco=Chad Ochocinco=Ocho Cinco, Honey Badger, The Sheriff, Cheetah=Tyreek Cheetah, CMC, Big Ben, Broadway Joe, Johnny Football=Money Manziel=Money, Showtime, Mr. Unlimited=DangeRuss, JJettas=Jettas, Saquads, Tom Terrific, A-Rod=ARod | Matty Ice, Fitzmagic, Danny Dimes, Minister of Defense, The Juice, Revis Island, The Playmaker, Nuk, Hollywood, LT, AD=All Day, CeeDee, Joe Shiesty=Joe Brrr, Tank, Snacks, Pacman, Captain America, Cadillac, Scary Terry, Sauce, Bo Knows, The Gunslinger, Deebo, Hitman, Smokin' Jay=Smokin Jay Cutler, Sweet Feet, Kamtrak=Bam Bam=Bam Bam Kam, Jimmy G, Swamp Fox, The Law Firm, Muscle Hamster, T.O.=TO, Shady, JSN, ARSB=Sun God=The Sun God, MHJ=Marv, The Ice Man=Iceman, White Rhino, Pork Chop=Porkchop, Batman, Kirko Chainz, Skattebo=Skatteboat | Night Train, Minshew Mania, Bullet Bob, The Assassin, White Shoes, Ironhead, The Snake, The Tyler Rose=Tyler Rose, Slash, Too Tall, Hacksaw, Iron Mike, Mr. Irrelevant, Kong, The Edge, Superman, The Freak, Dirty Dan, Big Play Slay, Golden Boy, Jackpot, Meast, The Nigerian Nightmare=Nigerian Nightmare, The Comeback Kid, Captain Comeback, The Kansas Comet, Flash=Flash 80, Hollywood Brown, Playoff Lenny, Legatron, Crazylegs=Crazy Legs, Galloping Ghost=The Galloping Ghost, Manster, The Stork=The Mad Stork=Mad Stork, The Intimidator, Dr. Doom, Secretary of Defense, Mercury, Deacon, Whizzer, Big Daddy, The Hogs, Bambi, Marion the Barbarian=The Barbarian, Dirty Waters, Jaws, The Golden Greek, Slingin' Sammy=Slinging Sammy, Papa Bear, Johnny Blood, Ghost to the Post, Touchdown Tommy, The Hammer, He Hate Me, Automatic Otto, Fast Freddie, The Throwin' Samoan=Throwin Samoan, Bullet Bill, The Diesel=Diesel=Riggo, The Human Joystick, X-Factor, The Punky QB, Bad Moon=Bad Moon Rison, The Rocket=Rocket, The Human Highlight Film, The Rifleman, Captain Kirk, Dandy Don, Jurgy=Sonny, Air McNair, The Big Cat=Big Cat, The Tooz=Tooz, Samurai Mike, Mongo, Danimal, Too Mean, Ocho=Chad Ocho, Housh, Jake the Snake, The Flying Dutchman, Hopalong=Hopalong Cassady, The Horse=Iron Horse, The Blonde Bomber=Blond Bomber, Pot Roast=Potroast, Red Rifle, The Amish Rifle, Vanilla Vick, Cobra=The Cobra, Big Game Torry, Crazylegs, White Shoes ~ Ochocinco, The Refrigerator ~ Concrete Charlie
a famous NFL or college defense, unit or group with a nickname: Legion of Boom=LOB, Steel Curtain, Greatest Show on Turf | Monsters of the Midway, 85 Bears=1985 Bears, Purple People Eaters, No Fly Zone, Doomsday Defense=Doomsday, The Triplets=Triplets, Dirty Birds | Fearsome Foursome=Fearsome Foursome Chargers=Original Fearsome Foursome, The Hogs=Hogs, Orange Crush, Sacksonville, Killer Bees=Killer B's, Air Coryell, Gang Green, 2000 Ravens, New York Sack Exchange=Sack Exchange, America's Team, West Coast Offense, 2015 Broncos=Broncos defense, Perfect Dolphins=1972 Dolphins, 2002 Buccaneers=Buccaneers defense, Patriots dynasty | No-Name Defense=No Name Defense, Dome Patrol, Big Blue Wrecking Crew=Big Blue, 46 defense, Cardiac Cards, Run and Shoot, Over the Hill Gang=Over-the-Hill Gang, The Smurfs=Fun Bunch=The Fun Bunch, The Posse=Posse, Soul Patrol, Grits Blitz=Gritz Blitz, Crunch Bunch, Million Dollar Backfield, Cardiac Cats, Three Amigos, Seven Blocks of Granite, Four Horsemen, Junkyard Dogs, Luv Ya Blue, Thunder and Lightning, Earth Wind and Fire, Smash and Dash, Sack Lake City, Blitzburgh, Marks Brothers, Mr. Inside and Mr. Outside, Sonic and Knuckles, Williams Wall, K-Gun, Umbrella Defense, Cardiac Kids, Bulls on Parade, The Replacements=Scabs, 1976 Steelers, Steagles, Card-Pitt, Over the Hill Gang ~ Legion of Boom ~ Electric Company
a piece of football equipment: Helmet, Shoulder pads=Pads, Cleats=Shoes=Boots=Turf shoes | Gloves, Jersey=Uniform=Practice jersey=Pinnie, Football=Ball, Pants, Kicking tee=Tee, Face mask=Facemask, Chin strap=Chinstrap | Thigh pads, Knee pads, Visor=Eye shield, Girdle, Towel, Goalpost=Goal posts, Tackling dummy=Dummy, Down marker=Chains=First down chains, Pylon, Tablet=Surface tablet=iPad, Ear pads=Jaw pads, Spikes, Tape=Athletic tape, Compression shorts=Compression pants=Spandex, Shoulder brace, Knee brace, Eye black, Sideline jacket=Jacket=Parka, Helmet decal=Helmet sticker, Ball bag, Play card=Play sheet=Wristband play sheet | Wristband=Playbook wristband=Wrist coach, Arm sleeve=Sleeves, Hip pads, Tailbone pad=Tail pad, Rib protector=Rib pads=Flak jacket, Neck roll=Neck collar=Cowboy collar, Back plate=Back pad=Back pads, Elbow pads=Arm pads=Forearm pads, Guardian cap, Hand warmer=Hand muff, Headset, Blocking sled=Sled, Kicking net, Jugs machine=Ball machine, Socks, Ankle brace=Ankle tape, Penalty flag=Flag=Flags=Flag football belt, Whistle=Whistle lanyard, Undershirt=Compression shirt=Under Armour, Helmet radio=Helmet speaker=Green dot, Shin guards, Hand pads=Hand wraps, Nose strip, Kidney pads, Tackling ring=Tackle wheel, Blocking pads=Blocking shield=Bag, Kicking shoe=Square toe shoe, Kicking holder=Kick holder, Bean bag, Chest pad=Heart guard ~ Mouthguard=Mouthpiece=Mouth guard, Cup=Jockstrap=Jock=Athletic supporter=Jock strap ~ Stickum
a football formation or coverage: Shotgun=Gun, I formation=I form=Power I, Cover 2=Cover two=Cover 2 invert | Man coverage=Man to man=Cover 1=Cover one=Man=Man free, Zone=Zone coverage, Cover 3=Cover three=Cover 3 match=Rip Liz, Nickel, 4-3=43 defense=Four three=4-3 under, 3-4=34 defense=Three four, Goal line=Goalline=6-5 goal line, Singleback=Single back=Ace, Empty=Empty backfield=Five wide=5 wide, Four wide=4 wide, Two tight ends=Double tight, Tight end formation | Dime, Pistol, Cover 4=Quarters=Cover four, Trips=Trips right=Trips left=Trips bunch=Y trips, Spread, Cover 0=Cover zero=Zero blitz, Blitz=All out blitz, Bunch=Tight bunch, Under center, Press=Press coverage=Bump and run, Split back=Pro set=Split backs, Double coverage=Double team, Cover 7, Quads, Punt formation, Field goal formation, Kickoff formation, Off coverage, Match coverage, Strong I=Strong, Weak I=Weak, Twins, Hands team, Wing, Two high=Two-high safety, Single high, 11 personnel=11, 12 personnel=12, 21 personnel=21, Overload, Loaded box=Stacked box, Stack, 5-3, No huddle=Hurry-up | Tampa 2=Tampa two, 46=46 defense=Bear defense=Bear front=Bear=46 bear, Quarter, Cover 6=Cover six, Wishbone, Wing T, Double wing, Jumbo=Heavy, Flexbone=Triple option, Two-man under=2 man under=Cover 2 man=Two man, Big nickel, 5-2=52 defense=Five two, Prevent, Robber, 6-1, Single wing, Offset I, Maryland I, Full house=T formation, 4-4, 3-3-5=3-5-3=3-3 stack, 4-2-5, Notre Dame box, Air raid, Run and shoot, Veer, Diamond, Emory and Henry, Unbalanced=Unbalanced line, Tackle over, Dollar=Dollar defense, Tite front=Tite, Odd front, Even front, Over front=Over=4-3 over, Wide 9, 6-2, 5-1, 2-4-5, 3-2-6, 4-1-6, 5-4, Eagle defense=Eagle, Umbrella=Umbrella defense, Fire zone, Bracket=Bracket coverage, Box and one=Box and 1, Triangle and two, Spy, Pattern match, Cloud, Y-off, Split T, Short punt=Short punt formation, Double slot, Gap 8, 10 personnel=10, 13 personnel=13, 22 personnel=22, Max protect, Amoeba, Psycho, NASCAR=Nascar package, Desert swarm ~ Victory=Victory formation=Kneel=Kneel formation, Wildcat ~ Swinging gate
a call an NFL referee makes with hand signals: Touchdown, First down=Automatic first down, Holding=Defensive holding, False start | Incomplete pass=Incomplete=Incompletion, Pass interference=PI=Defensive pass interference=Offensive pass interference=Pass interference offense, Offside=Offsides=Neutral zone infraction=Offside on a kickoff, Field goal=Field goal good=It's good=Good=Kick is good, No good=Missed field goal, Unsportsmanlike conduct, Personal foul, Unnecessary roughness, Face mask=Facemask, Roughing the passer=Roughing, Interception | Delay of game, Illegal motion, Intentional grounding=Grounding, Touchback, Too many men=Too many men on the field=12 men, Horse collar=Horse collar tackle, Penalty declined=Declined=No penalty=No play, Ineligible man downfield=Ineligible receiver, Block in the back=Illegal block in the back=Illegal block, Fourth down, Dead ball, Illegal use of hands=Hands to the face=Illegal hands to the face, Start the clock=Clock runs=Wind the clock=Wind it, Roughing the kicker=Running into the kicker, Illegal formation, Illegal substitution, Encroachment, Taunting, Chop block=Illegal cut=Cut block, Blindside block, Crackback block, Extra point, Two-point conversion, Stop the clock, Out of bounds=Out of bounds catch=Player out of bounds=Kickoff out of bounds, Clipping, Illegal forward pass, Offsetting penalties, Hip-drop tackle, Fair catch, Turnover on downs, Half the distance, Low block, Down by contact=Down, Ready for play=Ready to play, Forward progress | Loss of down, Tripping, Illegal touching, Illegal contact, Helping the runner=Pushing the runner, Reset the play clock=Reset the clock, Ejection=Disqualification=Player ejected, Uncatchable pass=Uncatchable, Illegal shift, Touching a forward pass, Invalid fair catch signal, Kick catch interference=Fair catch interference, Leaping, Disconcerting signals, Batting=Illegal bat, Illegal kick, Pushing or pulling, Time in, Illegal double-team block, Peel back block, Backward pass, Repeat the down=Replay the down, Tipped pass=Ball touched=Touched pass=Tipped ball ~ Safety, Timeout=TV timeout ~ Juggled pass=Bobbled pass=Juggled out of bounds
a way a football play can end: Touchdown=Returned for a touchdown=Punt return touchdown=Walk in touchdown, Tackle=Tackled=Getting tackled, Incomplete pass=Incomplete=Incompletion, Out of bounds=Run out of bounds=Step out of bounds=Pass out of bounds=Throw it out of bounds=Kick out of bounds=Punt out of bounds=Batted out of bounds | Sack=Strip sack, Interception=Pick=Intercepted, Fumble=Forced fumble, Field goal, Kneel=Kneel down=Take a knee=Quarterback kneel, Spike=Spike the ball, Slide=Quarterback slide, Penalty=Flag=Offensive penalty=Personal foul, Whistle, Safety=Tackled in the end zone=One-point safety, First down, Turnover, Dropped pass=Drop, Punt, Caught in the end zone, Pass interference, Holding | Touchback, Extra point=Extra point missed, Two-point conversion, Throwaway=Throw it away, Missed field goal, Down by contact=Knee down=Knee touches=Player down=Knee hits the ground, Fumble recovery=Recovered fumble=Fall on the ball, Pass breakup=Batted pass=Swatted pass=Tipped pass, Overthrow, Blocked kick=Blocked field goal=Blocked punt, Pick six, False start, Tackle for loss, Push out of bounds=Pushed out, Dive, Downed punt=Downing a punt, Injury, Delay of game, Gives himself up=Giving yourself up, Timeout, Clock runs out=Time runs out=Time expires=End of the half=End of the quarter=End of the game, Kick goes in=Made kick, Bad snap, Scoop and score, Ball stops rolling, Referee stops it=Referee blows it dead, Offside, Horse collar, Goal line stand, No gain, Loss of yards, Lateral, Encroachment, Stripped, Kicked out of the end zone, Forced out, Falls down=Slip, Review, Too many men on the field | Forward progress=Forward progress stopped, Helmet comes off=Lost helmet=Helmet falls off, Inadvertent whistle=Accidental whistle=Early whistle, Muffed punt=Muff, Intentional grounding, Backward pass out of bounds=Lateral out of bounds, Kick returned, Fan on the field=Streaker, Animal on the field, Simultaneous catch, Illegal touching, Muffed snap, Ball hits a wire, Doink, Illegal forward pass, Downed kickoff, Ineligible receiver touches it, Fumble out of the end zone=Fumble through the end zone ~ Fair catch, Turnover on downs ~ Ball hits the scoreboard=Hits the video board=Hits the jumbotron=Hits the skycam=Hits a camera
a kind of kick in football: Field goal=50-yard field goal=50 yarder=Short field goal=Hail Mary field goal, Punt=Quarterback punt, Kickoff=Kick off, Extra point=PAT=Point after | Blocked kick, Game winner=Game-winning kick, Fake punt=Fake kick, Fake field goal, Missed kick=Shank=Shanked kick, Long field goal=Long kick, Touchback, Icing the kicker=Iced kick | Pooch kick=Pooch punt=Pooch, Soccer-style kick=Soccer style=Sidewinder, Free kick=Safety kick=Safety punt=Free kick after a safety, Coffin corner=Coffin corner punt, Sky kick, Line drive=Line drive kick, Doink=Off the upright=Kick off the upright, End over end, Spiral punt, Hook=Hooked kick, Left-footed kick, Wide right, Wide left, Kick out of bounds, Place kick=Placekick, Kick from the tee, Off the crossbar | Drop kick=Dropkick, Quick kick, Rugby punt=Rugby kick=Rugby style, Knuckleball=Knuckleball punt, Barefoot kick=Barefoot, Banana kick=Aussie punt=Australian punt=Drop punt, Illegal kick, Toe kick=Straight-on kick=Toe punch=Straight ahead kick=Straight kick ~ Onside kick=Onside recovery kick=Surprise onside kick, Squib kick=Squib ~ Fair catch kick
a kind of pass in football: Hail Mary, Spiral=Perfect spiral, Screen=Screen pass=Swing screen=Wide receiver screen=WR screen=Running back screen=Center screen=Middle screen=Jailbreak screen=Slip screen=Tight end screen, Deep ball=Bomb=Deep pass=Long pass=Deep | Lateral=Backward pass=Back pass, Short pass, Slant=Quick slant, Fade=Fade route=Slot fade, Bullet=Dart=Laser=Rope=Frozen rope=Fastball, Lob=Lob pass=Floater, Play action, Forward pass, Touchdown pass, Checkdown=Dump off=Check down, Pitch=Toss=Option pitch, Interception, Incomplete pass, Quick pass, Jump ball, Trick play pass | Back shoulder throw=Back shoulder=Back shoulder fade, Sidearm=Side arm, Underhand=Underhand pass, Flea flicker, Throwaway, Swing pass, Dime, Duck=Wounded duck=Wobbler=Wobbly pass, Bubble screen, Rainbow=Moon ball=Teardrop, RPO, Double pass, Halfback pass=HB pass=Running back pass, Spike, Pump fake, Rollout=Throw on the run=On the run=Quarterback scramble throw=Pass on the run=Sprint out=Sprint-out pass, Over the middle=Crossing=Crosser=Crossing route, Out, Curl, Post, Corner, Seam=Tight end seam, Wheel, Go=Streak=Fly, Hook and ladder=Hook and lateral, Philly Special, Tipped pass, Tight window, Bootleg=Naked bootleg, Tunnel screen, Hitch, Drag, Overhand, One-handed, Heave, Overthrown=Overthrow, Underthrown=Underthrow, Dropped pass, Flick, Comeback, Outlet pass=Safety valve, Pick six, Two-point conversion, Quick out, High pass, Reverse pass, Wide receiver pass, Throw across the body=Across the body, Off-platform=Off platform, Batted pass, Spot pass, Timing pass, 50-50 ball=50/50 ball, Sluggo, Flat pass=Flat, Back foot throw, Completed pass=Completion, Post corner, Out and up, Red zone pass | Jump pass=Jump throw, Left-handed pass=Off-hand pass=Left handed=Lefty=Opposite hand, Behind the back=Behind-the-back pass, Tap pass=Touch pass=Jet pass=Push pass=Jet sweep pass=Pop pass, Hospital ball=Hospital pass, Two-handed pass=Two handed=Chest pass, Buttonhook, Throwback pass=Throwback, Illegal forward pass, Fumblerooski, Tackle eligible pass, Statue of Liberty pass, Hole shot, Waggle, Choice route, Off his back foot, Knuckleball, Pick play, Stick, Dig, Whip, Bucket throw=In the bucket, Overhead pass=Overhead throw, Alley-oop=Alley oop ~ Shovel pass=Shuffle pass, No-look pass=No look ~ Pass to himself=Pass to yourself=Throw to yourself=Catch your own pass
something a quarterback can do wrong: Throw an interception=Interception=Pick=Throw a pick, Fumble=Fumble the ball, Get sacked=Sack=Take a sack=Get tackled | Overthrow=Throw it too high=Throw too high=Overthrow a receiver, Underthrow, Miss an open receiver=Miss an open man=Not see an open receiver, Hold the ball too long=Hold on to the ball=Hold the ball, Throw a pick six=Pick six, Delay of game, Intentional grounding=Grounding, Incomplete pass=Throw an incompletion=Incompletion, Throw into coverage=Double coverage=Force a throw=Triple coverage=Forced throw=Force it=Throw into double coverage, Bad read=Wrong read=Misread the defense, Bad decision, Bad pass=Bad throw=Inaccurate pass=Bad throw on the run, Throw to the wrong team, False start, Run out of bounds, Miss a throw=Miss a pass | Strip sack=Get strip sacked, Safety=Take a safety, Burn a timeout=Waste a timeout, Call the wrong play=Wrong play=Bad play call=Bad audible, Botched handoff=Bad handoff=Miss a handoff, Slide too early=Slide short of the first down=Slide short, Slide late=Slide head first, Botched snap=Drop the snap=Fumble the snap=Mishandle the snap=Bad snap=Drop the ball, Throw too hard, Throw behind the receiver, Throw off his back foot=Back foot=Throw across his body, Miss the blitz=Not see the blitz, Bad clock management=Run out of time=Waste time, Get benched, Trip=Fall down=Slip, Bad footwork=Bad mechanics, Not throw it away, Run backwards=Lose yards, Bobble the ball, Run instead of pass=Scramble too much, Late throw=Throw late, Kneel too early, Throw it to a lineman, Wrong formation, Throw it out of bounds on fourth down, Get a pass batted down=Batted pass=Tipped pass, Take too many hits, Turnover on downs, Lock onto one receiver, Not slide, Miss an audible=Not audible, Run into his own lineman=Run into his own player, Step out of bounds, Bad pitch, Run the wrong way, Take a big hit, Throw a dirt ball=Throw it in the dirt=Throw it short, Illegal shift=Illegal motion, Double clutch, Wrong snap count, Get the play in late, Lose his helmet, Miss a wide open touchdown, Not read the defense, Go the wrong way on a handoff, Get ejected=Get kicked out, Take a knee at the wrong time, Taunt, Drop a pass, Not protect the ball, Pump fake and lose it, Celebrate too early, Not get the first down | Throw past the line of scrimmage=Cross the line of scrimmage=Illegal forward pass, Hospital ball=Lead his receiver into a hit, Spike it on fourth down=Spike on fourth down, Forget what down it is=Lose track of downs=Forget the down, Throw a pass backwards=Throw it backwards=Backward pass, Tip the play=Give the play away, Throw two forward passes, Catch his own pass, Throw to an ineligible receiver, Fumble out of the end zone, Wrong cadence, Throw from past the line, Lead the receiver into a hit, Not reset his feet=Not set his feet, Drift in the pocket=Drop back too far, Hold the ball too low=Carry the ball loosely, Pat the ball ~ Butt fumble, Stare down a receiver=Stare down=Lock on to a receiver=Telegraph a pass ~ Run out of the end zone=Step out of the end zone=Run out the back of the end zone
a famous NFL or college play or game with a nickname: Immaculate Reception, Philly Special=Philly Philly, Helmet Catch=David Tyree catch=Tyree catch, Butt Fumble | The Catch, Minneapolis Miracle=Minnesota Miracle=Stefon Diggs catch=Diggs catch, Music City Miracle, Hail Mary, Beast Quake=Beastquake=Marshawn Lynch run, Tuck Rule=Tuck Rule Game, Ice Bowl, Wide Right=Wide Right I=Wide Right II, 28-3=28 to 3, Malcolm Butler interception=Butler interception=The Interception, Miami Miracle, Double Doink, Miracle at the Meadowlands=Miracle at the New Meadowlands=New Miracle at the Meadowlands=Miracle at the Meadowlands 2, Kick Six, Tush push=Brotherly shove, Miracle at the Met=Miracle in Minneapolis | The Drive, The Fumble, Fail Mary, Dez Caught It=Dez Bryant catch=Dez no catch, 13 Seconds, The Comeback, One Yard Short=The Tackle=The Longest Yard, Hail Murray, Mile High Miracle, Miracle in Motown, NOLA No-Call=No call=Saints no call=The no call, Snow Bowl, Blackout Bowl=Blackout game=The blackout, The Play, Wide Left, Toe Tap=Santonio Holmes catch, Bounty Bowl, Miracle at Michigan, Game of the Century, Prayer at Jordan-Hare, Mud Bowl, The Catch II=Catch 2=Catch II, Kick Bama Kick, Bush Push, Fifth Down Game=Fifth down, Choke at Doak, Punt Bama Punt=Punt Bama Punt!, The Bluegrass Miracle=Bluegrass Miracle, Harbaugh Bowl=Harbowl=Har-Bowl, Manning Bowl, Kelce Bowl, Doug Flutie drop kick, Jets Giants Snoopy Bowl=Snoopy Bowl, Iron Bowl, Red River Shootout, Egg Bowl, Backyard Brawl, Bedlam, World's Largest Outdoor Cocktail Party, The Game, Holy War, Army Navy=Army-Navy Game, Battle of New York, Battle of Florida, Battle of Texas, Battle of LA, Ray Lewis fourth and 29=Hey Diddle Diddle Ray Rice up the middle=4th and 29, 4th and 26=Fourth and 26 | Sea of Hands, Ghost to the Post, Fog Bowl, Red Right 88, Epic in Miami, Freezer Bowl, Greatest Game Ever Played=The Greatest Game, River City Relay, Body Bag Game, Bottlegate, Monday Night Miracle, Heidi Game=Heidi Bowl=Heidi, Clock Play=Fake Spike=Fake spike game, The Hit, The Hook and Lateral=Hook and Lateral, Leon Lett snow=Leon Lett Thanksgiving, Wrong Way Marshall=Wrong Way Run=Wrong way Riegels, Pottsville Maroons, Instant Replay Game, 47 Gap Horn Boss, Bo Over Boz=Bo runs over Bosworth, The Longest Game=Longest game, Garo's Gaffe=Garo Yepremian pass, Flea Kicker, The Immaculate Interception=Immaculate Interception, Lawrence Taylor hit on Theismann, Snowplow Game=Snow plow game ~ Holy Roller, Heisman pose ~ Sneakers Game
a way to get past a tackler: Juke=Juke move=Juke him, Stiff arm=Stiff-arm=Straight arm, Spin move=Spin=Spin back=Reverse spin | Hurdle=Hurdle him=Jump over him=Leap=Jump=Jump over the pile=Leap over, Truck=Run him over=Truck stick=Truck him=Run through him, Outrun him=Speed=Run faster=Run=Run past him=Beat him with speed=Straight-line speed=Speed cut, Cut=Cutback=Cut back=One cut=Cut across the grain=Cut against the grain, Dodge=Sidestep=Side step, Follow a blocker=Block=Get a block=Use a blocker=Throw a block, Dive, Fake him out=Fake=Head fake=Head and shoulders fake=Shoulder fake=Fake a throw, Break the tackle=Break a tackle=Run through his arms, Zig, Burst=Accelerate=Hit the gas, Twist, Roll | Stutter step, Lower the shoulder=Lower your shoulder=Shoulder, Hesitation=Hesi=Hesitate, High step, Push him=Shove=Push off, Change direction, Jump cut=Jump to the side, Ankle breaker=Break his ankles, Lateral=Pitch it=Pass it, Pump fake, Shake=Shake him=Shake and bake, Keep your legs moving=Leg drive=Churn your legs, Zigzag=Zig zag, Drag him=Carry him, Run around him, Stop and go=Change of pace=Change of speed, Slip away=Wiggle, Use the sideline=Run out of bounds, Roll off him, Slide, Throw the ball=Throw it, Double juke, Reverse field, Knock his arms away=Slap his hands, Jab step, Look one way go the other=Look off, Split two defenders=Split the defenders, Hit the hole, Bounce it outside, Hop step=Hop=Skip, Swat his hands=Hand fight, Tiptoe=Tightrope, Turn the corner, Step over him, Weave, Bulldoze=Bull rush, Pass to a teammate=Handoff, Fight for yards=Second effort, Fall forward, Plant and go, Sprint, Use your quickness=Agility, Swerve, Pull free=Wriggle free, Make him miss, Bounce off him=Bounce off | Dead leg, Euro step=Eurostep, Limp leg, Jurdle, Stop short=Stop and let him fly by=Put on the brakes, Rocker step=Rock step, Pirouette, Forearm shiver, 360, Tear-away jersey=Tearaway jersey ~ Hurdle, High step ~ Backward hurdle=Backwards hurdle=Jump backwards=Backwards jump=Reverse hurdle
a way to put points on the board: Touchdown=Score a touchdown=Walk-off touchdown, Field goal=Kick a field goal=Last-second field goal=Game-winning field goal=50-yard field goal=Overtime field goal | Extra point=PAT, Two-point conversion=2-point conversion=Go for two=Fake extra point, Pick six=Interception return=Interception returned for a touchdown, Rushing touchdown=Run it in=Run=Touchdown run=Long run=Breakaway run=Quarterback run=QB run=Goal line run, Passing touchdown=Touchdown pass=Throw a touchdown=Touchdown catch=Receiving touchdown, Kick return=Kickoff return=Kick return touchdown, Punt return=Punt return touchdown, Quarterback sneak=QB sneak=Tush push, Hail Mary, Long pass=Deep ball=Bomb | Scoop and score=Fumble return=Fumble recovery=Strip sack touchdown=Strip sack, Blocked punt=Blocked punt return=Punt blocked out of the end zone, Blocked field goal=Blocked field goal return=Blocked kick return, Defensive touchdown=Defensive score, Fumble recovery in the end zone=Recover a fumble in the end zone, Trick play, Onside kick returned, Screen pass, Sack in the end zone=Tackle in the end zone=Tackle in their end zone, Fake field goal, Fake punt, Philly Special, Lateral=Hook and lateral=Hook and ladder, Flea flicker, Diving for the pylon=Pylon, Penalty in the end zone=Intentional grounding in the end zone, Muffed punt=Punt muffed in the end zone, Halfback pass, Reverse, Play action pass, Draw play=Draw, Jet sweep, Fullback dive=Dive, Wildcat, Statue of Liberty, Slant, Fade=Fade route, Jump over the pile=Leap over the pile, Double pass, Triple option, QB scramble=Scramble, Offensive lineman touchdown=Big man touchdown, Bootleg, Running back pass, Fumble in the end zone, Wide receiver pass, Post, Go route, Fumble forward into the end zone=Holy Roller, Quarterback catch | Drop kick=Dropkick, Fair catch kick, Defensive two-point conversion=Defensive two-point return=Defensive 2 point conversion=Blocked extra point returned, Missed field goal return=Kick six=Return a missed field goal, Holding in the end zone, Intentional safety=Taking a safety on purpose, Illegal block in the end zone, Stepping out of the back of the end zone, Running the wrong way, Drop-kicked extra point, Awarded touchdown ~ Safety, Pick six ~ Octopus
a kind of tackle or hit: Sack, Helmet to helmet=Helmet-to-helmet hit, Horse collar=Horse collar tackle, Big hit=Hard hit=Hard tackle=Rough tackle=Big tackle=Crushing hit=Violent hit | Open field tackle=Open field, Hip-drop tackle=Hip drop, Late hit, Targeting, Solo tackle=Solo, Assisted tackle=Assist=Half tackle, Blindside hit=Blindside=Blind side=Blindside tackle, Tackle for loss=TFL, Face mask=Facemask, Form tackle=Wrap up=Wrap tackle=Wrap-up tackle, Shoulder tackle=Shoulder hit, Diving tackle=Dive tackle, Quarterback hit=QB hit, Illegal hit=Dirty hit | Gang tackle=Group tackle, Shoestring tackle=Shoestring, Ankle tackle, Arm tackle, Strip sack=Strip, Spear=Spearing=Spear tackle, Clothesline=Close line, Leg tackle=Low tackle=Leg wrap, Goal line tackle=Goal line stand, Chase-down tackle=Tackle from behind=Chase down, Roughing the passer, Roughing the kicker, Body slam=Slam, Hit stick, Defenseless receiver hit=Hit on a defenseless receiver, Missed tackle, Jersey tackle=Jersey pull, Touchdown-saving tackle, Crackback=Crackback block, Push out of bounds=Pushing out of bounds, Trip=Tripping=Trip tackle, High tackle, Flying tackle, Double hit=High low hit, Drag down tackle=Drag down, Cheap shot, Bear hug, Chop=Chop tackle, Sideline tackle, Waist tackle, Pile on, Leaping tackle, Bull rush, Chest tackle=Chest to chest, Roll-up tackle, Hair tackle=Dreadlock tackle, Forced fumble=Strip tackle, Launch, Crown of the helmet hit, Knee tackle=Tackle at the knees, Forearm hit=Forearm, Tackle in the backfield, Kickoff tackle, Special teams tackle, Team tackle, One-handed tackle=One-arm tackle, Two-man tackle, Stuff, Pull down tackle=Pull down, Pursuit tackle, Tackle out of bounds, Unnecessary roughness, Take down=Takedown, Peel back | Decleater=De-cleater, Suplex, Hawk tackle=Rugby tackle, Slobber knocker=Slobberknocker, Jacked up=You got jacked up, Head slap, Profile tackle, Seatbelt tackle, Rip tackle, Tackle by a kicker, Gator roll=Alligator roll=Gator tackle ~ Shoestring tackle, Clothesline ~ Peanut Punch=Peanut Tillman punch
a kind of block in football: Pancake=Pancake block, Pass block=Pass blocking=Pass protection=Pass pro=Pocket protection=Pocket=Max protection=Max protect=Man protection, Run block=Run blocking, Blocked punt=Blocked kick=Punt block | Blindside block=Blind side=Blindside, Cut block=Cut, Chop block=Chop, Crackback block=Crackback, Double team=Double team block, Lead block=Lead=Post-lead block, Block in the back=Illegal block in the back, Downfield block=Downfield, Blocked field goal=Field goal block, Chip block=Chip, Illegal block, Low block=High-low block=High low, Lineman block, Screen block=Screen, Tight end block, Block from behind, Running back block, Wide receiver block | Trap block=Trap=Snatch and trap=Snatch trap, Pull block=Pull=Pulling=False pull=Skip pull=Dart pull, Down block, Zone block=Zone blocking=Zone, Reach block=Reach, Seal block=Seal, Kick-out block=Kick out, Stalk block=Stalk, Combo block=Combo, Cross block=Cross-body block, Man block=Man blocking, Drive block=Drive, Hook block, Scoop block=Scoop, Open field block, Clip=Clipping, Slide protection=Slide=Half-slide protection=Half slide, Goal line block, Blitz pickup=Blitz block, Kick return block, Backside block, Extra point block=Blocked extra point, Cutoff block=Cut off block, Hold, Base block, Gap block, Angle block, Shield block, Second-level block, One-on-one block, Arc block, Decoy block, Linebacker block, Influence block, Big-on-big protection=Big on big, Triple team | Peel back block=Peel block=Peelback, Slice block=Split block=Sift block=Split flow block, Wedge block=Wedge, Hinge block=Hinge=Gap hinge, Pick play=Rub=Pick, Leverage block=Leaping block, Ace block, Deuce block, Inline block=In-line block, Insert block=Insert, Log block, Crab block, Scramble block, G block=G scheme, Fan block, Wall-off block=Wall off, Hat on a hat, Climb block, BOB, Punt shield, Quick set block, Wham block=Wham ~ Pancake, Chip block ~ Fold block=Fold
a way to stop the clock: Timeout=Call a timeout=Time out, Incomplete pass=Incompletion=Throw it incomplete, Run out of bounds=Run out=Out of bounds=Get out of bounds=Go out of bounds=Step out of bounds, Spike the ball=Spike=Clock it | Penalty=Flag=Foul, Injury=Injured player=Injury timeout, Touchdown=Score a touchdown=Score=Scoring, Two-minute warning=Two minute timeout, End of the quarter=End of quarter=Quarter ends=Halftime=End of the half=End of the game, Throw it away=Throwaway=Throw the ball away | Field goal=Kick a field goal=Missed field goal, Punt=Punt the ball, Interception=Turnover=Throw an interception=Change of possession, Fair catch, Touchback, Challenge=Coach's challenge=Throw the challenge flag=Challenge flag, Instant replay review=Replay review=Replay=Review=Booth review=Official review, Sack in the end zone=Safety, TV timeout=Commercial=Commercial break=Television timeout, Extra point=PAT, Two-point conversion, Drop the pass=Dropped pass=Drop, Turnover on downs=Fail on fourth down, Fumble recovered by the defense=Fumble=Lose a fumble, Measurement=Measure for the first down=Chain measurement=Bring out the chains, Batted pass=Pass breakup=Tipped pass | Referee timeout=Official's timeout=Administrative stoppage, False start, Delay of game, Intentional grounding, Too many men on the field=Too many men=12 men on the field, Kick return=Kickoff return=Kickoff, Pick six, Fumble out of bounds, Helmet comes off=Lose a helmet, Illegal substitution, Broken equipment=Equipment problem=Equipment repair, Clock error=Reset the clock=Clock malfunction, Lightning=Weather delay=Weather, Fan on the field=Someone runs on the field, Ejection=Fight, First down in college=First down, Punt return ~ Two-minute warning ~ Fake an injury=Faking an injury=Fake injury
something a receiver can do wrong: Drop the ball=Drop a pass=Drop=Dropped pass, Run the wrong route=Miss the route=Wrong route, Fumble=Fumble the ball=Lose the ball | Step out of bounds=Go out of bounds=Run out of bounds, Offensive pass interference=Pass interference=OPI=Push off=Pushing off, False start=Move early=Jump early, Line up offside=Offside=Offsides, Not get open=Fail to get open=Get covered, Miss a block=Not block=Bad block=Whiff on a block, Tip it to a defender=Tip the ball=Tip it for an interception=Bobble it into an interception | Bobble the ball=Bobble=Juggle the ball, Holding=Hold, Cut the route short=Run it short=Short of the first down=Stop short of the sticks, Alligator arms=Short arm it=Not reach for the ball, Slip=Fall=Fall down=Trip, Not get both feet in=One foot in=Only get one foot down=Not get two feet down, Give up on the route=Stop running=Quit on the route=Loaf, Look away too early=Take his eyes off the ball=Not look the ball in, Not look for the ball=Not turn around=Not look back, Run before he catches it=Turn upfield too soon, Mistime the jump=Jump too early=Jump too late, Miss the signal=Miss the audible=Wrong play=Not know the play, Line up wrong=Wrong formation=Line up in the wrong spot, Get jammed=Get jammed at the line, Let the defender get inside=Get boxed out=Get outmuscled, Drop the ball before the goal line=Let go of the ball too early=Celebrate too early=Celebrate early, Taunting=Taunt, Illegal motion=Illegal shift, Round off the route=Rounded route=Sloppy route=Bad route | Not come back to the ball=Not fight for the ball=Wait for the ball, Body catch=Catch with his body=Use his body, Tip the route=Give away the route, Not cover the line of scrimmage=Not on the line of scrimmage=Cover up the tight end=Illegal formation, Carry it in the wrong arm=Carry the ball loosely=Not tuck the ball, Run backwards=Lose yards, Illegal block=Block in the back=Crackback block, Face mask=Grab a face mask, Not get out of bounds=Stay in bounds, Illegal touching=Go out and come back in, Double move takes too long=Take too long, Run into another receiver=Collide with a teammate, Try a one-handed catch=One hand it=Go one-handed, Unsportsmanlike conduct ~ Alligator arms ~ Catch a pass he should knock down=Catch it on fourth down=Fail to knock it down
something a kicker or punter can do wrong: Miss=Miss the field goal=Miss a kick=Miss the kick, Get blocked=Get it blocked=Blocked kick=Blocked punt, Miss the extra point=Miss an extra point=Missed extra point, Shank it=Shank=Shanked punt | Kick it out of bounds=Out of bounds=Kick out of bounds, Kick it short=Not kick it far enough=Not kick far enough=Short=Come up short=Not enough leg, Wide right=Miss right, Wide left=Miss left, Hit the upright=Hit the post=Doink=Hit the crossbar=Hit the goalpost, Slip=Fall=Fall down=Trip, Drop the snap=Fumble the snap=Muff the snap=Bobble the snap | Kick it too low=Low kick=Kick it low, Whiff=Miss the ball=Kick air, Outkick the coverage=Outkick his coverage=Kick it too far, Kick it into the end zone=Touchback=Boom it into the end zone, Take too long=Too slow=Hold it too long, Hook it=Hook=Pull it=Pull it left, Slice it=Slice=Push it=Push it right, Fail an onside kick=Bad onside kick=Mess up the onside kick, Miss the tackle=Missed tackle=Not tackle the returner, Kick it to a great returner=Kick to the best returner=Punt it to the returner=Punt to a dangerous returner, Punt it straight up=No distance=Short punt, Line drive punt=Kick a line drive=Not enough hang time=No hang time, Choke=Miss the game winner=Miss under pressure, Drop the ball badly=Bad drop, Misjudge the wind=Forget the wind=Ignore the wind, Look up too early=Lift his head=Take his eye off the ball, Offside on the kickoff=Offside=Offsides, Delay of game=Let the clock run out, Get tackled=Get sacked=Run with it and get tackled | Kick it into his own lineman=Hit his own player=Kick it into his own man, Hit the ground first=Stub his toe=Kick the ground, Touch his knee down=Knee down=Take a knee by accident, Start too early=Mistime his steps=Bad steps=Bad approach=Wrong steps, Plant his foot wrong=Bad plant foot=Bad plant, Kick the holder's hand=Kick the holder, Short of the landing zone=Miss the landing zone, Bad spin=Not get a spiral=Wobbly punt, Botch a fake=Mess up a fake=Bad fake, Kick it twice=Double kick, Flop=Fake being hit=Act like he was hit, Step out of the end zone=Step on the end line=Safety, Kick to the wrong side=Wrong side=Punt it to the wrong side, Kick it off the tee too soon=Kick before the whistle ~ Hit the upright ~ Throw an interception=Pass it to the other team
a mistake a defense can make: Miss a tackle=Missed tackle=Bad tackle=Bad tackling, Pass interference=Defensive pass interference=DPI, Offside=Offsides=Jump offside=Jump early, Blow the coverage=Blown coverage=Leave a man open=Leave someone open=Busted coverage | Roughing the passer=Hit the quarterback late, Give up a touchdown=Let them score=Give up the big play=Give up a big play, Too many men on the field=Too many men=Too many players=12 men on the field=Twelve men, Holding=Defensive holding, Bite on the fake=Bite on play action=Fall for play action=Fall for the fake, Face mask=Grab the face mask=Facemask, Late hit=Unnecessary roughness=Personal foul, Drop an interception=Dropped interception=Drop the interception, Get beat deep=Let a receiver get behind=Get beat | Lose contain=Let the quarterback out=Let the quarterback scramble=Lose the edge, Illegal contact, Miss the snap=Not be set=Not lined up=Line up wrong, Encroachment=Neutral zone infraction, Blitz and leave a man open=Bad blitz=Blitz at the wrong time=Not get home on the blitz, Not cover the running back=Forget the running back=Leave the back open, Helmet to helmet=Targeting, Horse collar=Horse collar tackle, Cover the wrong man=Two men cover the same receiver=Miscommunication=Bad communication, Over pursue=Overrun the play=Overpursue=Take a bad angle=Bad angle, Not wrap up=Go for the big hit=Try to knock him out, Too few men on the field=10 men on the field=Ten men, Let the ball get outside=Not set the edge=Fail to set the edge, Give up a first down on third and long=Give up third and long=Give up third down, Play too soft=Give too much cushion=Play too far off, Not get pressure=No pass rush=No pressure, Illegal use of hands=Hands to the face, Taunting=Taunt=Celebrate too much, Leave the middle open=Leave the seam open, Unsportsmanlike conduct, Bite on a double move=Bite on the double move, Hit out of bounds=Hit him out of bounds, Low hit on the quarterback=Hit the quarterback low, Fall down=Slip=Trip | Jump on the hard count=Fall for the hard count, Not recover the fumble=Fail to fall on the fumble=Miss the fumble=Pick up the fumble instead of falling on it, Run into a teammate=Collide with a teammate=Get picked, Leave his gap=Miss his gap=Wrong gap=Lose gap discipline, Not turn around=Not look for the ball=Not look back, Intercept it instead of knocking it down=Pick it on fourth down, Fumble the interception=Fumble it back=Fumble after an interception, Hold on a stop=Penalty on third down=Penalty on a stop, Let him get out of bounds=Let them get out of bounds, Forget the tight end=Leave the tight end open, Sit back in prevent=Prevent defense=Play prevent, Wrong personnel=Wrong package=Get caught in the wrong personnel, Waste a timeout=Burn a timeout, Lose the ball in the air=Misjudge the ball, Stop playing=Quit before the whistle=Give up on the play, Fail to touch him down=Not touch him down, Disconcerting signals, Hip-drop tackle ~ Too many men on the field ~ Knock it up instead of down=Tip it to a receiver=Bat it to a receiver
a decision a head coach makes during a game: Go for it on fourth down=Go for it=Go for it on 4th, Call a timeout=Timeout=Use a timeout, Challenge a play=Challenge=Throw the challenge flag=Throw the red flag, Punt=Punt it, Kick a field goal=Field goal=Kick it, Go for two=Two-point conversion=Go for 2 | Which play to call=Play call=Call a play=Pick the play, Bench a player=Bench the quarterback=Change quarterbacks=Switch quarterbacks=Pull the quarterback, Onside kick=Try an onside kick, Kick the extra point=Extra point, Run or pass=Run the ball=Pass the ball=Throw the ball=Run it, Take a knee=Kneel=Kneel it out=Run out the clock, Accept or decline a penalty=Decline a penalty=Accept a penalty=Decline the penalty, Blitz=Send a blitz=Call a blitz | Defer=Defer to the second half=Coin toss choice=Kick or receive=Receive the ball, Trick play=Call a trick play, Fake punt, Fake field goal, Ice the kicker=Freeze the kicker, Save his timeouts=Save a timeout=Hold on to his timeouts, Rest the starters=Pull the starters=Put in the backups, Go no huddle=No huddle=Hurry up=Speed up the tempo, Put an injured player back in=Play an injured player=Sit an injured player, Try a long field goal, Change the defense=Switch the coverage=Double team a receiver=Man or zone, Spike the ball=Clock it, Halftime adjustments=Adjust at halftime, Squib kick=Squib it, Let them score=Let the other team score, Kick it deep=Kick it away, Play conservative=Play it safe=Sit on the lead, Be aggressive=Take a shot=Take a deep shot, Quarterback sneak=Sneak it, Which way to kick=Which end zone to defend=Take the wind | Take a safety=Intentional safety=Take a safety on purpose, Take a delay of game=Take a penalty on purpose, Try a Hail Mary=Hail Mary, Let the clock run=Run the clock down=Drain the clock, Take the ball in overtime=Overtime choice=Kick in overtime, Who returns kicks=Who returns punts, Change the play caller=Take over the play calling, Bring in the hands team=Hands team, Which players dress for the play=Personnel=Substitute=Sub players=Substitution, Bring in a different kicker, Rekick=Make them kick again=Kick again, Punt out of bounds, Go for the win in regulation=Play for overtime=Play for the tie, Argue with the referee=Yell at the referee, Fair catch kick=Try a fair catch kick ~ Ice the kicker ~ Take points off the board=Take the points off the board
something a quarterback does before the snap: Call the play=Say the play=Tell them the play=Call the play in the huddle, Huddle=Huddle up=Break the huddle, Audible=Call an audible=Change the play=Omaha, Read the defense=Look at the defense=Read the coverage=Scan the defense, Say hike=Hike=Hut=Say hut=Yell hike=Set hut | Point=Point at the linebacker=Point out the mike=Identify the mike=Mike=Call out the mike, Send a man in motion=Motion=Put someone in motion=Signal motion, Clap=Clap his hands, Look at his wristband=Check his wristband=Wristband, Hard count=Use a hard count=Try to draw them offside=Draw them offside, Cadence=Snap count=Say the snap count=Call the cadence, Line up under center=Under center=Get under center, Line up in shotgun=Shotgun=Get in shotgun | Look at the play clock=Check the play clock=Watch the play clock=Check the clock, Lift his leg=Leg kick=Raise his foot=Stomp his foot, Call a timeout=Timeout, Listen to the coach=Listen to the headset=Get the play from the coach=Hear the play, Lick his fingers=Lick his hands, Look for the blitz=Find the blitz=Spot the blitz, Move the running back=Move the back=Switch the running back's side, Change the protection=Set the protection=Slide the protection=Adjust the protection, Hand signals=Signal the receivers=Signal=Give a hand signal, Look at the safeties=Count the safeties=Check the safeties, Wipe his hands=Use his towel=Dry his hands, Line everyone up=Line them up=Get everyone set=Get the team lined up, Check the down and distance=Look at the down marker=Look at the scoreboard, Kill the play=Kill kill=Kill call=Check to the other play, Put his hands out=Show his hands=Get his hands ready, Yell=Shout=Scream, Quiet the crowd=Ask the crowd to be quiet, Set his feet=Get set=Get in his stance, Wait=Pause=Let the clock run | Cover his ears=Hold his helmet=Put his hands over his ears, Silent count=Use a silent count, Dummy call=Fake audible=Fake call, Call a color=Say a color=Blue 80=Say a number, Tap the center=Touch the center, Can the play=Can can, Alert=Call an alert, Check with me=Look to the sideline=Look at the sideline, Move the tight end=Shift the tight end=Shift=Shift the formation, Put in his mouthguard=Mouthguard, Buckle his chin strap=Chin strap, Find the matchup=Look for a mismatch=Find the mismatch, Hurry to the line=Run to the line=No huddle, Count the box=Count the men in the box=Count the defenders, Look off the defense=Not look at his target, Blow into his hands=Warm his hands ~ Hard count=Use a hard count ~ Line up as a receiver=Line up out wide=Split out wide
a reason the referees look at a replay: Was it a catch=See if he caught it=Catch=Catch or no catch=Did he catch it=Incomplete or complete, Touchdown=Was it a touchdown=Did he score=Scoring play, Fumble=Was it a fumble=Did he fumble, In or out of bounds=Toe tap=Toe drag=Out of bounds=Was he in bounds=Feet in bounds=Sideline catch=Both feet in | Did he cross the goal line=Break the plane=Did he break the plane=Did the ball cross the goal line, Interception=Was it an interception=Turnover, Was his knee down=Knee down=Was he down=Down by contact, Did he get the first down=First down=Spot of the ball=Ball spot=The spot=Where to spot the ball, Coach's challenge=Bad call=Wrong call=Challenge=A coach challenged it, Fumble or incomplete pass=Was his arm going forward=Tuck rule=Incomplete pass or fumble | Who recovered the ball=Who recovered=Fumble recovery=Recovery, Too many men on the field=Too many men=12 men on the field=Twelve men, Did it hit the ground=Did the ball touch the ground=Trap=Trapped ball, Time left on the clock=The clock=Clock=How much time is left, Was the kick good=Field goal=Was the field goal good, Did he step out=Stepped out=Foot on the line, Hit the pylon=Pylon=Did he hit the pylon, Muffed punt=Did the ball touch him=Did he touch the punt=Touched kick, Targeting=Helmet to helmet, Forward or backward pass=Was the pass backward=Lateral=Forward lateral, Ejection=Should he be ejected=Fight, Safety=Was it a safety, Touchback=Did it go in the end zone, Tipped pass=Was the pass tipped=Was it tipped, Past the line of scrimmage=Did he throw it past the line=Was he over the line, Pass interference, Simultaneous catch=Who had possession=Possession | Intentional grounding=Was it grounding, Was he touched=Did anyone touch him=Contact, Was the punt downed before the goal line=Downed punt, Did he give himself up=Slide=Quarterback slide, Roughing the passer, Face mask, Ball hit the wire=Ball hit the scoreboard=Did it hit something, Snap got off in time=Was the snap in time=Did they snap it in time, Onside kick went ten yards=Did the onside kick go 10 yards=Onside kick, Illegal touching=Ineligible receiver, Which foul gets enforced=Penalty enforcement=Where to enforce the penalty, Blocked kick=Was the kick tipped=Was the punt tipped, Did he drop it before the goal line=Dropped it before scoring ~ Tipped pass ~ Which down it is=What down it is=Number of downs
a way a drive can end: Touchdown=Score a touchdown=TD, Punt=Punt it, Field goal=Kick a field goal=Made field goal, Interception=Throw an interception=Pick, Fumble=Lose a fumble=Lost fumble | Turnover on downs=Fail on fourth down=Fourth down stop=Downs, Missed field goal=Miss a field goal, End of the half=Halftime=Half ends=Time runs out=Clock runs out, End of the game=Game ends=Game over, Safety=Sacked in the end zone=Sack in the end zone, Blocked field goal=Blocked kick, Blocked punt | Pick six=Interception returned for a touchdown, Kneel down=Take a knee=Kneel=Victory formation, Fumble returned for a touchdown=Scoop and score=Strip sack touchdown, Rushing touchdown=Touchdown run, Passing touchdown=Touchdown pass, Strip sack=Strip sack fumble, Three and out, Failed fake punt=Fake punt fails, Hail Mary=Failed Hail Mary, Walk-off field goal=Game-winning field goal=Game winner, Walk-off touchdown=Game-winning touchdown, Goal line stand=Stopped at the goal line, Interception in the end zone=End zone interception=Red zone interception, Fumbled snap=Bad snap=Botched snap, Failed fake field goal=Fake field goal fails, Fourth down sack=Sack on fourth down | Fumbled handoff=Botched handoff, Snap over the punter's head=Bad snap on a punt, Intentional safety=Take a safety on purpose, Shanked punt=Bad punt, Holding in the end zone=Penalty in the end zone, Coffin corner punt, Punter gets tackled=Tackle the punter, Quick kick, Intentional grounding in the end zone=Grounding in the end zone, Missed field goal returned for a touchdown=Kick six, Overtime ends=Tie game=Tie, Botched hold=Fumbled hold=Bad hold, Lateral gets intercepted=Failed lateral=Lateral goes wrong, Fumbled by the receiver=Receiver fumbles ~ Turnover on downs, Safety ~ Fumble out of the end zone=Fumble through the end zone
a move a pass rusher uses: Spin move=Spin, Swim move=Swim, Bull rush=Bull, Rip move=Rip | Speed rush=Speed=Run around him=Beat him around the edge=Edge rush, Jump the snap=Time the snap=Get a good jump=Quick first step, Push=Push him back=Shove, Stunt=Line stunt, Blitz, Stiff arm=Long arm=Stab=One-arm bull rush, Juke=Fake=Head fake, Club=Club move, Swat his hands=Hand swipe=Swipe=Swat=Slap his hands=Knock his hands down | Chop=Chop his hands=Hand chop=Double chop, Stutter step=Stutter=Stutter rush, Inside move=Cut inside=Counter inside=Inside counter, Dip=Dip his shoulder=Dip and rip=Bend=Bend the edge=Dip and bend, Twist=Tackle end twist, Punch=Strike, Jump over him=Jump=Leap=Hurdle, Pull him down=Arm drag=Snatch=Pull, Split two blockers=Split the double team, Speed to power=Speed into power, Cross chop, Counter move=Counter=Second move, Hands up=Put his hands up=Bat the ball, Shoulder dip, Crossover=Crossover step, Get low=Low man wins=Leverage, Loop=Loop around | Euro step=Euro, Hump move=Hump, Push pull=Push-pull=Push and pull, Arm over=Over arm, Slap and swim=Club and swim, Club and rip, Forklift=Lift his arms, Two-hand swipe=Double swipe, Shed the block=Shed=Block shedding, Side scissors=Scissors, Icepick=Spin and counter, Grab and go=Grab his shoulder, Hesitation=Hesitation move, T-E stunt=End tackle stunt=ET stunt, Slant=Slant inside, Contain rush=Contain=Mush rush, Trap his hand=Trap the hand, Jab step=Jab, Delayed blitz=Delayed rush=Delay, Up and under=Under move, Head slap=Slap his helmet ~ Get low ~ Ghost move=Ghost=Ghost rush
something a referee does during a game: Throw a flag=Throw flags=Call a penalty=Throw the flag=Call penalties, Blow the whistle=Blow his whistle=Whistle, Signal a touchdown=Raise his arms=Put his arms up=Signal touchdown=Call a touchdown, Flip the coin=Coin toss=Do the coin toss=Toss the coin | Announce the penalty=Announce a penalty=Talk on the microphone=Turn on his mic=Explain the penalty, Spot the ball=Place the ball=Put the ball down=Set the ball, Watch the replay=Check the monitor=Look at the monitor=Look at the replay=Review a play=Review the play=Go under the hood, Signal first down=Point for a first down=First down signal=Call a first down, Make a bad call=Miss a call=Bad call=Blow a call, Measure for a first down=Measure=Bring out the chains=Call for the chains, Stop the clock=Wave his arms, Eject a player=Kick a player out=Throw a player out, Hand signals=Make hand signals=Signal, Talk to the coach=Talk to a coach=Explain a call to the coach | Break up a fight=Break up fights=Separate players, Start the clock=Wind the clock, Call a timeout=Signal timeout=Grant a timeout, Rule it incomplete=Signal incomplete=Call it incomplete, Pick up the flag=Pick up a flag=Wave off the flag, Huddle with the other officials=Talk to the other referees=Confer=Discuss the call, Count the players=Count players, Get yelled at=Get booed, Get knocked down=Get hit=Get run over, Rule on a field goal=Signal field goal good=Signal no good, Pull players off the pile=Dig through the pile=Unpile players=Clear the pile, Run with the play=Run=Follow the play, Hold the ball=Carry the ball=Get the ball=Throw the ball, Warn a player=Warn a coach=Give a warning, Call offsetting penalties=Offsetting penalties, Walk off the yards=Mark off the penalty=Step off the penalty, Overturn a call=Change the call=Reverse the call, Give the two-minute warning=Two-minute warning, Wait for the TV timeout=Wait for the commercial=TV timeout, Stand behind the quarterback=Watch the quarterback, Watch the line=Watch the sideline=Watch the play, Ask the coach to accept or decline=Accept or decline, End the game=End the quarter, Rule him down=Say he is down=Call him down, Signal a safety=Call a safety, Kick off the game=Start the game | Throw his bean bag=Drop the bean bag=Throw a bean bag=Bean bag, Throw his hat=Drop his hat=Throw his cap, Reset the play clock=Pump the play clock, Turn his mic off=Forget to turn off his mic=Leave his mic on, Say the wrong team=Say the wrong number, Swap the ball=Bring in a new ball=Dry the ball=Change the ball, Check a player's equipment=Check equipment=Send a player off for his equipment, Talk to New York=Talk to the replay center, Stand under the goalposts=Stand under the uprights, Hold off the snap=Stand over the ball=Stand over the center, Keep track of the down=Move the band on his fingers=Count the downs, Call the captains=Meet the captains=Talk to the captains, Jog backwards=Run backwards, Send a player out for a concussion check=Send a hurt player off ~ Pick up the flag ~ Use an index card=Check the spot with an index card
something that can happen on a kickoff or punt: Touchback, Fair catch, Return for a touchdown=Kick return touchdown=Punt return touchdown=Touchdown=Return touchdown=Run it back, Fumble=Fumbled return | Out of bounds=Kick goes out of bounds=Goes out of bounds, Blocked punt=Blocked kick=Block, Muff=Muffed punt=Muffed kick=Muff the punt=Drop the ball, Onside kick, Big return=Long return=Return=Kick return=Punt return, Tackle=Tackle the returner, Fake punt, Squib kick, Illegal block in the back=Block in the back=Holding=Penalty, Big hit | Downed punt=Down the punt=Downed inside the 5=Down it, Shanked punt=Shank=Bad punt, Offside=Offsides, Running into the kicker=Run into the kicker, Roughing the kicker, Injury, Bad snap=Snap over the punter's head=Fumbled snap, Reverse=Reverse on the return, Lateral=Lateral on the return, Kick goes through the end zone=Kick it out of the end zone=Out of the end zone, Coffin corner, Fair catch interference=Kick catch interference, Punter makes the tackle=Kicker makes the tackle=Kicker tackle, Ball takes a bounce=Good bounce=Bad bounce=Lucky bounce, Turnover, Recovered onside kick=Onside recovery=Recover the onside kick, Kick it short=Short kick=Pooch kick, Runs it out of the end zone=Take it out of the end zone, Let it bounce=Let it roll=Let it go, Returner lets it hit him=Ball hits a player=Hits a blocker, Gunner gets there first=Gunner tackle, Blindside block, Safety | Rekick=Kick again=Re-kick, Ball blows off the tee=Falls off the tee=Ball falls off the tee, Kick lands short of the landing zone=Short of the landing zone, Illegal touching, Punt goes backwards=Backwards punt, Punt hits the scoreboard=Hits the scoreboard=Hits a wire, Too many men on the field=Too many men=Twelve men, Player steps out and comes back in=Goes out of bounds and comes back, Punter runs for a first down=Punter runs it=Punter runs, Punter throws a pass=Punter pass, Throw across the field=Lateral across the field=Throwback, Invalid fair catch signal=Bad fair catch signal, Double catch=Two players collide=Returners collide, Kicker slips=Punter slips, Horse collar=Face mask, Ball stops on the goal line=Downed on the goal line=Stops at the 1, Punt blocked for a touchdown=Blocked punt touchdown, Fair catch kick=Free kick after a fair catch ~ Muff ~ Whiffed punt=Punter misses the ball=Punter whiffs
`;
/* What is worth knowing about an answer: shown when it is given, and next to it in what you could have said. A prompt, then
   its answers. Every answer worth 100 on a list above has one. */
const FACTS = `
# a call an NFL referee makes with hand signals
Loss of down: Both hands go behind the head
Tripping: The referee taps one foot against the back of the other leg
Illegal touching: Fingertips touch both shoulders
Illegal contact: One open hand pushed straight out
Helping the runner: Both hands push down and forward, like shoving a car
Reset the play clock: One arm pumped means 25 seconds, both arms means 40
Ejection: The thumb goes up and out, just like a baseball umpire
Uncatchable pass: One flat hand waved over the head
Illegal shift: Both hands sweep out to the sides
Tipped pass: The fingertips of both hands brush together
Juggled pass: Both hands bounce up and down in front of the chest
# a way a football play can end
Forward progress: The ball is spotted at the furthest point the runner got to, even if he was carried back
Helmet comes off: If the ball carrier loses his helmet, the play is dead on the spot
Inadvertent whistle: A whistle blown by mistake still stops the play
Muffed punt: The kicking team can recover it but can't run with it
Intentional grounding: Do it from your own end zone and it's a safety
Backward pass out of bounds: It counts as a fumble, not an incomplete pass
Ball hits the scoreboard: A punt hit the giant screen in Dallas in 2009. The down gets replayed
Fumble out of the end zone: Fumble it out of the other team's end zone and they get the ball at the 20
# a kind of kick in football
Drop kick: Doug Flutie made one in his last game, the first in the NFL since 1941
Quick kick: A surprise punt before fourth down, so nobody is back to return it
Rugby punt: The punter runs to the side first, then kicks on the move
Knuckleball: It doesn't spin, so it wobbles and is hard to catch
Barefoot kick: Tony Franklin and Rich Karlis both kicked in the NFL with no shoe on
Banana kick: Borrowed from Australian football, where kickers make the ball curve
Fair catch kick: Cameron Dicker made one from 57 yards in 2024, the first since 1976
Toe kick: Mark Moseley was the last regular NFL kicker to do it, in 1986
# a kind of pass in football
Jump pass: Tim Tebow made it famous at Florida
Left-handed pass: Patrick Mahomes completed one against Denver in 2018, and he's right-handed
Behind the back: Patrick Mahomes hit Travis Kelce with one in a 2024 preseason game
Tap pass: It goes forward, so a drop is just an incomplete pass, not a fumble
Hospital ball: A throw that hangs so long the receiver gets crushed
Two-handed pass: Legal, as long as it goes forward from behind the line
Pass to himself: Brett Favre's first NFL completion was to Brett Favre
Alley-oop: The 49ers made it a play in 1957, with R.C. Owens leaping over everyone
# something a quarterback can do wrong
Throw past the line of scrimmage: It costs five yards and the down
Hospital ball: A slow, high throw that gets the receiver crushed
Spike it on fourth down: It counts as a play, so the other team gets the ball
Forget what down it is: Tom Brady held up four fingers in 2020 after fourth down was already gone
Throw a pass backwards: If nobody catches it, it's a live fumble
Run out of the end zone: Dan Orlovsky did it in 2008. The Lions lost by two and finished 0-16
# a famous NFL or college play or game with a nickname
Sea of Hands: In 1974 Clarence Davis caught it between three Dolphins and ended their title run
Ghost to the Post: Dave Casper, nicknamed the Ghost, set up a double-overtime Raiders win in 1977
Fog Bowl: Eagles and Bears, 1988. Fans and TV cameras could barely see the field
Red Right 88: The play call that got the Browns intercepted when a field goal would have won it
Epic in Miami: Kellen Winslow had to be helped off the field after the Chargers won in overtime
Freezer Bowl: The Bengals beat the Chargers at 9 below zero to reach the Super Bowl
Greatest Game Ever Played: Colts and Giants, 1958. The first NFL title game to go to overtime
River City Relay: The Saints scored on three laterals as time ran out, then missed the extra point
Body Bag Game: So many Washington quarterbacks got hurt that a running back finished the game
Bottlegate: Cleveland fans threw bottles after officials reviewed a play too late
Monday Night Miracle: The Jets scored 30 in the fourth quarter to catch the Dolphins in 2000
Heidi Game: NBC cut away to the movie Heidi. The Raiders scored twice while nobody could watch
Snowplow Game: A man on work release from prison plowed a spot for the Patriots' winning kick
Sneakers Game: The Giants switched to basketball shoes on the ice and won the 1934 title
# a way to get past a tackler
Dead leg: Go limp on one leg for a second so he freezes, then burst
Euro step: Borrowed from basketball: one long step each way
Limp leg: Let the leg go loose and his hands slide right off
Jurdle: A juke and a hurdle in one move
Stop short: Hit the brakes and let him fly by
Rocker step: Lean back like you're stopping, then take off again
Backward hurdle: Saquon Barkley jumped over a Jaguar backwards in 2024
Tear-away jersey: It ripped off in the tackler's hands, so the NFL banned it
# a way to put points on the board
Drop kick: Doug Flutie made one in his last game, the first in the NFL since 1941
Fair catch kick: Cameron Dicker made one from 57 yards in 2024, the first since 1976
Defensive two-point conversion: Return a failed two-point try all the way. Legal in the NFL since 2015
Missed field goal return: Antonio Cromartie took one back 109 yards in 2007
Holding in the end zone: If the offense holds in its own end zone, it's a safety
Intentional safety: The Ravens gave up two points on purpose at the end of a Super Bowl, and won
Octopus: One player scores the touchdown and the two-point try. Jalen Hurts did it in a Super Bowl
# a kind of tackle or hit
Decleater: A hit so hard both feet leave the ground
Suplex: Straight out of wrestling, and a sure flag
Hawk tackle: Pete Carroll's Seahawks learned it from rugby to keep their heads out of it
Slobber knocker: An old word for a hit that knocks the spit out of you
Jacked up: ESPN used to have a whole segment of these
Head slap: Deacon Jones used it on blockers until it was banned in 1977
Peanut Punch: Charles "Peanut" Tillman punched the ball loose over and over for the Bears
Gator roll: Grab the legs and roll until he falls
# a kind of block in football
Peel back block: Blocking back toward your own end zone. Often a flag
Slice block: A tight end cuts across behind the line to hit the far side
Wedge block: Blockers side by side. Banned on NFL kickoffs in 2009
Hinge block: Step inside, then swing back like a door
Pick play: One receiver gets in the way of another's defender. Not always legal
Leverage block: Climbing on a teammate to block a kick is a penalty
Wham block: Leave a big lineman alone, then hit him from the side
Fold block: Two linemen trade places, one looping behind the other
# part of a football field
Wind ribbons: The little strips on top of the goalposts show kickers the wind
Field heating: Lambeau Field has pipes under the grass to keep it from freezing
Coach's box: The painted area players and coaches aren't supposed to stand past
# a position in football
Personal protector: The last blocker in front of the punter
Emergency quarterback: Teams got a third-quarterback spot after the 49ers ran out of healthy ones in 2023
Gunner: The first one down the field on a punt
H-back: Half tight end, half fullback. Joe Gibbs made it famous in Washington
Monster: A safety who lines up almost anywhere
# a football play
Annexation of Puerto Rico: From the movie Little Giants. The Panthers scored on it for real in 2011
Spider 2 Y Banana: Jon Gruden's favorite play
Fumblerooski: Put the ball on the ground on purpose and let a lineman run with it
Music City Miracle: The Titans beat the Bills with a kickoff lateral in the 1999 playoffs
Fake spike: Dan Marino beat the Jets with one in 1994
# a route a receiver can run
Banana: A curved run to the flat, in the shape of a banana
Chair: Out, then up. From above it looks like a chair
Whip: Break in, plant, and whip back out
# someone who has won Super Bowl MVP
Chuck Howley: The only MVP from the losing team
Desmond Howard: The only one to win it as a returner
Jake Scott: He won it for the only perfect team, the 1972 Dolphins
Harvey Martin: He shared it with Randy White, the only time two players won
Randy White: He shared it with Harvey Martin, the only time two players won
# someone who has won NFL MVP
Mark Moseley: The only kicker ever to win it
Alan Page: He later became a judge on the Minnesota Supreme Court
# a Heisman Trophy winner
Jay Berwanger: The first winner, and the first player ever drafted. He never played in the NFL
Charlie Ward: He skipped the NFL and played for the New York Knicks
Nile Kinnick: Iowa's stadium is named after him
Pete Dawkins: He became an Army general
Larry Kelley: The second winner, and the first one the trophy was called the Heisman for
# a head coach who has won a Super Bowl
Don McCafferty: He won it as a rookie head coach with the Colts
George Seifert: He won it in his first season after taking over for Bill Walsh
Tom Flores: The first Latino head coach to win one
Hank Stram: He wore a microphone during the game
Weeb Ewbank: He won titles with both the Colts and the Jets
# a stat you would see in a box score
Blocked kicks: Most NFL games don't have a single one
Sack yards lost: In the NFL they come off the team's passing yards, not the quarterback's
# an NFL player's nickname
Crazylegs: Elroy Hirsch, named for the way he ran
The Assassin: Jack Tatum, the hard-hitting Raiders safety
White Shoes: Billy Johnson, one of the first to dance after a touchdown
Night Train: Dick Lane, who intercepted 14 passes as a rookie
Concrete Charlie: Chuck Bednarik, who played both offense and defense
He Hate Me: Rod Smart wore it on the back of his XFL jersey
# a famous NFL or college defense, unit or group with a nickname
Over the Hill Gang: George Allen's Washington team, full of old veterans
Dome Patrol: The Saints linebackers who all made the same Pro Bowl
Grits Blitz: The 1977 Falcons, who gave up only 129 points
Electric Company: They blocked for O.J. Simpson because they turned on the Juice
Seven Blocks of Granite: Fordham's line. One of them was Vince Lombardi
# a piece of football equipment
Stickum: Sticky goo receivers used to cover their hands in, until the NFL banned it in 1981
# a football formation or coverage
Swinging gate: Almost the whole line stands off to one side, away from the ball
Maryland I: Three backs in a straight line behind the quarterback
Single wing: Old-time football. The snap usually didn't go to the quarterback
# a way to stop the clock
Fake an injury: The league can fine a team and take draft picks for it
Two-minute warning: Only the NFL used to have it. College football added one in 2024
# something a receiver can do wrong
Catch a pass he should knock down: On fourth down, an interception can give his team worse field position
Alligator arms: When a receiver pulls his arms in because he hears a hit coming
# something a kicker or punter can do wrong
Throw an interception: Garo Yepremian did it in Super Bowl VII after a blocked field goal
# a mistake a defense can make
Knock it up instead of down: On a Hail Mary, defenders are taught to bat it straight at the ground
# a decision a head coach makes during a game
Take points off the board: Accept a penalty after a made field goal, give the three back and go for seven
# something a quarterback does before the snap
Line up as a receiver: It is how the Philly Special started, with Nick Foles moving off to the side
Hard count: A loud, uneven cadence meant to make the defense jump
# a reason the referees look at a replay
Which down it is: Colorado scored on a fifth down against Missouri in 1990 and the officials missed it
# a way a drive can end
Fumble out of the end zone: Lose it out of the other team's end zone and they get the ball at the 20
# a move a pass rusher uses
Head slap: Deacon Jones was famous for it. The NFL banned it in 1977
Ghost move: The rusher fakes contact, then ducks under the blocker's hands
# something a referee does during a game
Use an index card: Gene Steratore slid one between the ball and the chains in Dallas in 2017
# something that can happen on a kickoff or punt
Whiffed punt: Sean Landeta did it in the wind in Chicago in the 1985 playoffs. The Bears scored
`;
const clean = s => String(s).normalize('NFD').replace(/[\u0300-\u036f.'’*!?]/g, '').toLowerCase().replace(/([a-z])\1{2,}/g, '$1$1').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim().replace(/^(the|a|an|some|my) (?=\S)/, '');
const NICK = {mike: 'michael', matt: 'matthew', chris: 'christopher', joe: 'joseph', nick: 'nicholas', dan: 'daniel', dave: 'david', rob: 'robert', bob: 'robert', bobby: 'robert', bill: 'william', will: 'william', tom: 'thomas', tommy: 'thomas', jim: 'james', jimmy: 'james', steve: 'steven', stephen: 'steven', tony: 'anthony', ben: 'benjamin', josh: 'joshua', alex: 'alexander', zach: 'zachary', zack: 'zachary', sam: 'samuel', ken: 'kenneth', kenny: 'kenneth', greg: 'gregory', jeff: 'jeffrey', jon: 'jonathan', drew: 'andrew', andy: 'andrew', pat: 'patrick', rich: 'richard', ron: 'ronald', don: 'donald', ed: 'edward', eddie: 'edward', cam: 'cameron', jake: 'jacob', nate: 'nathaniel', gabe: 'gabriel', charlie: 'charles'};
const SUF = /^(jr|sr|ii|iii|iv|v)$/;
const nameKey = s => { const w = clean(s).split(' ').filter((x, i) => !i || !SUF.test(x)); w[0] = NICK[w[0]] || w[0]; return w; };

let OF = null, BANK = null;
// every prompt, ready to look answers up in. PEOPLE is people.json
function bank(DATA, PEOPLE) {
  if (BANK && OF === PEOPLE) return BANK;
  const all = {}, decks = {list: [], did: [], men: [], college: [], draft: [], start: []};
  for (const line of THINGS.trim().split('\n')) {
    const i = line.indexOf(': '), q = line.slice(0, i), L = [];
    const [main, clever, gem] = line.slice(i + 2).split(' ~ '), at = {}, put = (x, r) => {
      const [n, ...also] = x.trim().split('='), keys = [n, ...also].map(clean), had = keys.map(k => at[k]).find(Boolean);
      if (had && r !== 1 && r !== 5) return; const a = had || {n, r, keys: []}; if (!had) L.push(a); a.r = r; for (const k of keys) if (!at[k]) { at[k] = a; a.keys.push(k); } };
    main.split(' | ').forEach((g, r) => g.split(', ').forEach(x => put(x, [0, 2, 3, 4, 4][r]))); clever.split(', ').forEach(x => put(x, 1)); gem.split(', ').forEach(x => put(x, 5));
    all[q] = {q, k: 'thing', L, F: {}}; decks[MEN.test(q) ? 'men' : 'list'].push(q);
  }
  let on = null;
  for (const line of FACTS.trim().split('\n')) {
    if (line.startsWith('# ')) { on = all[line.slice(2)]; continue; }
    const i = line.indexOf(': '), k = clean(line.slice(0, i)), x = on.L.find(x => x.keys.includes(k)); on.F[x ? x.n : '?' + line.slice(0, i)] = line.slice(i + 2);
  }
  // the counted ones: rows of [name, count, other ways to say it...]
  for (const F of PEOPLE.fact.concat(PEOPLE.start)) {
    const P = {q: F.q, k: F.w ? 'who' : 'thing', u: F.u, L: null, N: {}}, at = {};
    P.rows = F.a.map(([n, c, ...also], i) => { P.N[n] = c; const keys = [n, ...also].map(F.w ? x => nameKey(x).join(' ') : clean).filter(k => k && !at[k] && (at[k] = 1)); return {n, r: rank(F, i), keys, last: F.w ? nameKey(n).slice(1).join(' ') : ''}; });
    P.L = P.rows; all[F.q] = P; decks[F.d].push(F.q);
  }
  for (const k of ['college', 'draft']) for (const [q, A] of PEOPLE[k]) { all[q] = {q, k, A}; decks[k].push(q); }
  OF = PEOPLE; return BANK = {all, decks};
}
// a counted answer's grade: how far down the list it stands. The same count is always worth
// the same, but for the last on the list: the only one worth 100
function rank({a}, i) {
  const n = a.length, at = j => a[j][1] ?? 1, k = at(i); let lo = i, hi = i; while (lo && at(lo - 1) === k) lo--; while (hi < n - 1 && at(hi + 1) === k) hi++;
  if (i === n - 1) return 5; if (hi === n - 1) return 4;
  const p = (lo + hi) / 2 / n, r = [.12, .25, .5, .78].findIndex(x => p < x); return r < 0 ? 4 : r;
}
// a prompt about football in general: college answers count too, and the game says so
const college = q => !!BANK && BANK.decks.list.includes(q) && !/NFL/.test(q);
// something worth knowing about an answer
const fact = (q, n) => { const P = BANK && BANK.all[q]; return (P && P.F && P.F[n]) || ''; };
// what was counted for this answer: "called 2 times since 2023"
function why(q, n) { const P = BANK && BANK.all[q]; if (!P || !P.u || P.N[n] == null) return ''; const c = P.N[n]; return P.u.replace('#', c.toLocaleString('en-US')).replace('~', c === 1 ? '' : 's').replace('*', c === 1 ? '' : 'es'); }

// how a list of players, most famous first, splits into the grades: a share of the list, but never fewer than so many of a
// full list of 25. The rest are 85, and the last one 100
const CUTS = [[.03, 3], [.06, 5], [.12, 8], [.28, 13]];
const cut = (i, all) => { if (i === all - 1) return 5; const n = Math.min(all, 120), r = CUTS.findIndex(([c, k]) => i < Math.max(Math.ceil(k * Math.min(1, n / 25)), Math.round(c * n))); return r < 0 ? 4 : r; };
function answers(P) {      // [{n, r, keys}], made the first time it is needed
  if (!P.L) {      // two men of one name are one answer, as famous as the better known
    const seen = new Set(), A = P.A.map(n => [n, nameKey(n)]).filter(([, w]) => { const k = w.join(' '); return !seen.has(k) && seen.add(k); });
    P.L = A.map(([n, w], i) => ({n, r: cut(i, A.length), keys: [w.join(' ')], last: w.slice(1).join(' ')}));
  }
  return P.L;
}
// how many slips apart two words are, up to a limit
function slips(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1; let p = Array.from({length: b.length + 1}, (_, i) => i), pp = null;
  for (let i = 1; i <= a.length; i++) { const c = [i]; for (let j = 1; j <= b.length; j++) { c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (pp && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) c[j] = Math.min(c[j], pp[j - 2] + 1); } pp = p; p = c; }
  return p[b.length];
}
const glue = s => s.replace(/ /g, '');
const MEN = /^(someone|a head coach|a Heisman|an NFL announcer|a quarterback who has started a Super)/;
const FILL = /^(the|a|an|to|of|his|her|your|their|my|you|they|it|and)$/;
const stem = w => { const x = w.replace(/ies$/, 'y').replace(/(..)(ing|ed|es|s)$/, '$1').replace(/e$/, ''); return x.replace(/(.)\1$/, '$1'); };
const stems = s => s.split(' ').filter(w => !FILL.test(w)).map(stem).join('');
// how a word sounds, roughly: "mahomez" and "mahomes", "quaterback" and "quarterback"
const sound = s => glue(s).replace(/ph/g, 'f').replace(/^kn/, 'n').replace(/^wr/, 'r').replace(/ck|q/g, 'k').replace(/c(?=[eiy])|z/g, 's').replace(/c/g, 'k').replace(/x/g, 'ks').replace(/gh/g, '').replace(/(?!^)[aeiouyhw]/g, '').replace(/(.)\1+/g, '$1');
// every answer to every prompt: something that is spelled right but does not fit is wrong, not a typo
let VOC = null, VOF = null;
function real(t) {
  if (VOF !== BANK) { VOF = BANK; VOC = new Set(); for (const p of Object.values(BANK.all)) if (p.L) for (const x of p.L) x.keys.forEach(k => VOC.add(k)); else for (const n of p.A) VOC.add(nameKey(n).join(' ')); }
  return VOC.has(t);
}
const isMen = P => P.k !== 'thing' || MEN.test(P.q);
// the answer someone meant: {x, how}. how: 'yes' as typed, 'fixed' a slip put right, 'close' the same thing in other words, 'maybe' a guess to ask about
const SHORT = {td: 'touchdown', tds: 'touchdowns', fg: 'field goal', fgs: 'field goals', endzone: 'end zone', qb: 'quarterback', qbs: 'quarterbacks', hof: 'hall of fame', int: 'interception', ints: 'interceptions', st: 'state'};
function read(P, text) {
  const m = readAs(P, text); if ((m && m.how === 'yes') || P.k !== 'thing') return m;
  const t = clean(text), l = t.split(' ').map(w => SHORT[w] || w).join(' ').replace(/^pick 6/, 'pick six'), x = l !== t ? readAs(P, l) : null; return x && x.how !== 'maybe' ? x : m;
}
function readAs(P, text) {
  const t = clean(text), u = t.replace(/ (plays?|route|stadium|field|penalty|movie|team|trophy|award|celebration|coach|defense|injury|pass|run)$/, '');
  const kin = P.F ? ['bowl', 'trophy', 'award', 'block', 'tackle', 'kick', 'pass'].filter(w => P.q.includes(w)).map(w => t + ' ' + w) : [], whole = kin.length && answers(P).find(x => x.keys.some(k => kin.includes(k)));      // "orange" is the Orange Bowl
  const m = look(P, t) || (whole ? {x: whole, how: 'yes'} : null) || (u !== t && look(P, u)) || null; if (m && m.how === 'yes') return m;
  // a slip or two in the spelling comes before an answer that only shares a word
  const known = real(t), c = known ? null : [t, u, ...kin].map((v, i) => { const c = near(P, v); return c && {x: c.x, d: c.d + (i ? .05 : 0)}; }).filter(Boolean).sort((a, b) => a.d - b.d)[0]; if (c && c.d <= .17) return {x: c.x, how: 'fixed'};
  if (m && (P.k !== 'thing' || !t.includes(' '))) return m;
  const g = guess(P, t); if (g && g.how === 'close') return g; if (c && c.d <= .24) return {x: c.x, how: 'fixed'};
  return m || (c && c.d <= .27 ? {x: c.x, how: 'maybe'} : g);
}
const find = (P, text) => { const m = read(P, text); return m && m.how !== 'maybe' ? m.x : null; };
// how far off the spelling is. When both end in the same everyday word, only what comes before it is compared: "dust bowl" is not the LA Bowl
const TAIL = / (bowl|block|tackle|kick|pass|trophy|award|route|play|league|formation|coverage|hit|punt|throw|line|shot|football|stadium)$/;
function off(t, k, max) {
  const a = t.match(TAIL), b = k.match(TAIL); if (!a || !b || a[1] !== b[1]) return slips(t, k, max);
  const x = t.slice(0, a.index), y = k.slice(0, b.index), m = Math.min(max, x.length < 4 ? 0 : x.length < 8 ? 1 : 2), n = slips(x, y, m); return n > m ? 99 : n;
}
// ---- spelling ----
// what a slip costs. The ones thumbs and ears make, a key next door, a letter doubled, a vowel or a sound mixed up, cost less
// than a letter that makes no sense, so the answer that was meant comes out nearest
const KEYS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'], SPOT = {}; KEYS.forEach((r, y) => [...r].forEach((c, x) => SPOT[c] = [x + y * .5, y]));
const LIKE = ['aeiouy', 'ckq', 'szc', 'gj', 'fv', 'dt', 'mn', 'bp'], COST = {};
const swap = (a, b) => a === b ? 0 : COST[a + b] ??= LIKE.some(g => g.includes(a) && g.includes(b)) ? .55 : SPOT[a] && SPOT[b] && Math.hypot(SPOT[a][0] - SPOT[b][0], SPOT[a][1] - SPOT[b][1]) < 1.3 ? .6 : 1;
function cost(a, b, max) {
  if (Math.abs(a.length - b.length) * .45 > max) return 99; const one = (s, i) => s[i] === s[i - 1] || s[i] === s[i + 1] ? .45 : /[aeiouhy]/.test(s[i]) ? .75 : .9;
  let p = [0], pp = null; for (let j = 1; j <= b.length; j++) p[j] = p[j - 1] + one(b, j - 1);
  for (let i = 1; i <= a.length; i++) {
    const c = [p[0] + one(a, i - 1)]; let low = c[0]; for (let j = 1; j <= b.length; j++) {
      let v = Math.min(p[j] + one(a, i - 1), c[j - 1] + one(b, j - 1), p[j - 1] + swap(a[i - 1], b[j - 1])); if (pp && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, pp[j - 2] + .7);
      c[j] = v; if (v < low) low = v; }
    if (low > max + 1) return 99; pp = p; p = c;
  }
  return p[b.length];
}
const heard = s => s.replace(/ph/g, 'f').replace(/shun|sion/g, 'tion').replace(/kw/g, 'qu').replace(/ght/g, 't').replace(/ck/g, 'k');
// the nearest answer and how near: 0 is the same, .3 is a third of its letters wrong. Spaces are free. With as many words in both, each has to be close
function near(P, t) {
  const last = isMen(P), A = t.split(' '), g = glue(t), h = heard(g), T = t.match(TAIL); if (g.length < 3) return null; let best = null, top = .36;
  for (const x of answers(P)) for (const [k, b, B, hb, tail] of x.near || (x.near = [...new Set(last ? [...x.keys, clean(x.n), lastName(x)] : x.keys)].map(k => [k, glue(k), k.split(' '), heard(glue(k)), k.match(TAIL)]))) {
    if (b.length < 4) continue; const n = Math.max(g.length, b.length), max = top * n; if (Math.abs(g.length - b.length) * .45 > max) continue;
    let common = 0; for (const c of b) if (g.includes(c)) common++; if ((b.length - common) * .55 > max) continue;
    let d = cost(g, b, max); if (h !== g || hb !== b) d = Math.min(d, .3 + cost(h, hb, max)); if (d / n >= top) continue;
    if (A.length === B.length && A.length > 1 && A.some((w, i) => cost(w, B[i], 9) > Math.max(w.length < 4 ? 1 : 1.3, .42 * Math.max(w.length, B[i].length)))) continue;
    if (tail && T && tail[1] === T[1]) { const v = t.slice(0, T.index), w = k.slice(0, tail.index); if (cost(v, w, 9) > Math.max(.8, .3 * w.length)) continue; }
    top = d / n; best = x;
  }
  return best && {x: best, d: top};
}
const lastName = x => x.last || (x.last = nameKey(x.n).slice(1).join(' ') || '-');
function look(P, raw) {
  const L = answers(P), who = P.k !== 'thing', t = who ? nameKey(raw).join(' ') : raw; if (!t) return null;
  const yes = x => x ? {x, how: 'yes'} : null, by = f => L.find(x => x.keys.some(f));
  let x = by(k => k === t) || by(k => glue(k) === glue(t)); if (x || t.length < 2) return yes(x);
  if (isMen(P)) {
    const same = /last name/.test(P.q) ? [] : L.filter(x => lastName(x) === t); if (same.length) return {x: same[0], how: same.length > 1 ? 'close' : 'yes'};      // which Manning?
    if (!who) { const u = nameKey(raw).join(' '); x = L.find(x => nameKey(x.n).join(' ') === u); if (x) return yes(x); }
  } else { const s = stems(t); if (s.length > 2) x = by(k => stems(k) === s); if (x) return yes(x); }
  if (real(t)) return null;
  const n = t.length, max = n < 4 ? 0 : n < 8 ? 1 : n < 12 ? 2 : 3, snd = sound(t); if (!max) return null;
  let best = null, d = 9;
  for (const y of L) for (const k of isMen(P) && !/last name/.test(P.q) ? [...y.keys, lastName(y)] : y.keys) {
    if (k.length < 4) continue; const ear = n > 4 && snd.length > 2 && sound(k) === snd, s = off(t, k, ear ? 4 : max); if (s <= (ear ? 4 : Math.min(max, k.length < 8 ? 1 : 3)) && s - (ear ? 1 : 0) < d) { d = s - (ear ? 1 : 0); best = y; }
  }
  return best ? {x: best, how: 'fixed'} : null;
}
// words that mean the same here, a group a line
const SAME = `yell scream shout holler cheer
ref referee refs official umpire zebra
qb quarterback
rb halfback tailback
hurt injury injure
booze alcohol liquor
tv television telly
pants trousers slacks
friend buddy pal homie
car vehicle automobile
money cash
house home
mom mother mama
dad father
kid child children
bathroom restroom toilet
couch sofa
shoe sneaker cleat
hat cap
shirt tee tshirt
hoodie sweatshirt
jacket coat
field turf grass
fan crowd audience spectator people
throw toss chuck hurl
catch grab snag
hit smash crush
screen jumbotron scoreboard
foul penalty
award trophy
police cop
doctor medic physician
announcer commentator broadcaster sportscaster
cold freezing chilly frigid
hot heat
sleep nap snooze
fight brawl
garbage trash rubbish
phone cellphone smartphone iphone
picture photo selfie
soda pop coke
sandwich sub hoagie
bbq barbecue barbeque
tired exhausted fatigue
bad terrible awful poor
good great
lose loss
win victory
plane airplane
wife spouse
speak talk chat
stretch stretching
hug embrace
applaud clap
jewelry bling
mansion estate
singer vocalist
dancer dancing
swear curse cuss
stand standing
pick interception int
steal strip
stop prevent
shout yelling
teammate player
helmet headgear
jersey uniform
stairs steps
sick ill illness sickness
broke broken busted
food snack
internet wifi
lost losing
celebrate celebration
smart intelligent clever
fast quick speedy
strong powerful
big large huge
rich wealthy
boat yacht
gym weightroom
smell odor
umbrella parasol
sweat perspire`;
const EXTRA = /^(big|large|huge|little|small|really|very|some|lot|lots|bunch|get|gets|getting|got|go|goes|going|have|has|having|be|being|is|are|was|for|on|in|at|with|from|into|out|by|too|so|this|that|these|those|its|own|i|me|we|some|one|more|other|another|new|old|nfl|football|people|someone|guy|guys|person|thing|stuff)$/;
let MEAN = null;
const mean = w => { if (!MEAN) { MEAN = {}; for (const l of SAME.split('\n')) { const g = l.split(' '); for (const x of g) MEAN[stem(x)] = MEAN[stem(x)] || stem(g[0]); } } const x = stem(w); return MEAN[x] || x; };
const sense = k => { const W = k.split(' ').filter(w => !FILL.test(w)), M = W.filter(w => !EXTRA.test(w)); return [...new Set((M.length ? M : W).map(mean))]; };
const alike = (a, b) => a === b || (a.length > 4 && b.length > 4 && slips(a, b, 1) <= 1);
// a prompt about a letter or a word still means that letter or word
function fits(P, t) { const l = /starts with (\w)$/.exec(P.q), w = /word with "(\w+)"/.exec(P.q); return l ? t[0] === l[1].toLowerCase() : w ? t.includes(w[1]) : true; }
// the words half a list is made of, like "bowl" or "block": sharing only those says nothing about which one was meant
function dull(P) {
  if (P.dull) return P.dull; const n = new Map(), L = answers(P); for (const x of L) for (const w of new Set(x.keys.flatMap(sense))) n.set(w, (n.get(w) || 0) + 1);
  return P.dull = new Set([...n].filter(([, c]) => c > Math.max(5, L.length * .07)).map(([w]) => w));
}
function guess(P, t) {
  const L = answers(P); if (P.k !== 'thing' || t.length < 3 || !fits(P, t)) return maybe(P, t);
  const A = sense(t), D = dull(P), own = A.some(a => !D.has(a)), size = W => W.reduce((n, w) => n + Math.max(2, w.length), 0); let best = null, top = 0, tie = 0, whole = false; const holds = new Set();
  for (const x of L) for (const k of x.keys) {
    if (k.length < 3) continue; const B = sense(k), hit = A.filter(a => B.some(b => alike(a, b))); if (!hit.length || (own && hit.every(a => D.has(a)))) continue; if (hit.length === A.length) holds.add(x);
    // how much of the two is shared. All of the answer inside what was typed is nearly the same thing
    const h = size(hit), v = Math.max(h / (size(A) + size(B) - h), hit.length === B.length ? .62 + h / 1e3 : 0); if (v > top) { top = v; best = x; tie = 0; whole = hit.length === B.length; } else if (v === top && x !== best) tie++;
  }
  if (!whole && holds.size > 1) tie++;      // "illegal" fits half the list
  // said in other words, or the only answer with that word in it
  if (best && ((top >= .6 && (whole || !tie)) || (!tie && top >= .4 && !real(t)))) return {x: best, how: 'close'};
  return maybe(P, t) || (best && !tie && top >= .3 && !real(t) ? {x: best, how: 'maybe'} : null);
}
function maybe(P, raw) {      // spelled too far off to be sure
  const who = P.k !== 'thing', t = who ? nameKey(raw).join(' ') : raw; if (t.length < 4 || real(t) || !fits(P, t)) return null;
  let best = null, d = 9; const max = Math.min(4, Math.floor(t.length * .34)); for (const y of answers(P)) for (const k of y.keys) { if (k.length < 4) continue; const s = off(t, k, max); if (s <= max && s < d) { d = s; best = y; } }
  return best ? {x: best, how: 'maybe'} : null;
}

// ---------- the day's seven ----------
const QS = 7, SECS = 25;
const shuffled = (L, key) => L.slice().sort((a, b) => hashS(key + a) - hashS(key + b));
// Each deck is dealt in turn, so nothing comes back until the rest of its deck has been
const deal = (deck, k, n, per) => { const L = shuffled(deck, k); return Array.from({length: per}, (_, i) => L[(n * per + i) % L.length]); };
const open = (key, day, qs) => ({v: 7, key, day, qs, step: 'intro', i: 0, at: 0, ans: []});
// six lists and one about people: the kinds take turns, a kind a day
const FANS = ['men', 'did', 'start', 'college', 'draft'];
// How many dailies a day. The first is the one that counts: the streak, the leaderboard and friends. 1 puts it back to one a day
const DAILIES = 10;
// round: 1 is the daily. The ones after it go on through the same decks, so nothing comes back until all of a deck has been
function forDay(day, DATA, PEOPLE, round = 1) {
  const B = bank(DATA, PEOPLE).decks, n = dayNo(day) + 9999, m = round - 1, from = (d, now) => [...now, ...shuffled(B[d].filter(q => !now.includes(q)), 'more' + day)];
  const kind = i => FANS[i % FANS.length], turn = d => deal(B[d], d, Math.floor(n / FANS.length), 1), L = from('list', deal(B.list, 'list', n, 6)), k = kind(n + m), W = from(k, turn(k));
  const [first, ...rest] = Array.from({length: 6}, (_, i) => L[(m * 6 + i) % L.length]); rest.push(W[Math.floor(m / FANS.length) % W.length]);
  return Object.assign(open('ball' + day + (m ? '-' + round : ''), day, [first, ...shuffled(rest, day)]), {n: round});
}
function practice(n, DATA, PEOPLE) {
  const B = bank(DATA, PEOPLE).decks, any = (d, k) => shuffled(B[d], k + n), [first, ...rest] = any('list', 'p').slice(0, 6);
  rest.push(any(FANS[hashS('p' + n) % FANS.length], 'p')[0]); return open('try' + n, null, [first, ...shuffled(rest, 'q' + n)]);
}
const ok = (R, DATA, PEOPLE) => !!R && R.v === 7 && Array.isArray(R.qs) && R.qs.length === QS && Array.isArray(R.ans) && R.qs.every(q => bank(DATA, PEOPLE).all[q]);

// ---------- playing ----------
const left = (R, now) => R.step !== 'ask' ? 0 : Math.max(0, Math.min(SECS, SECS - (now - R.at) / 1000));
function start(R, now) {
  if (R.step === 'shown' && R.ans.length < QS) R.i++; else if (R.step !== 'intro') return false;
  R.step = 'ask'; R.at = now; return true;
}
// what each grade could have been: one example of each, never the one given
function shelf(P, key, not) { const L = answers(P); return [5, 4, 3, 2, 1, 0].map(r => { let M = L.filter(x => x.r === r && x.n !== not); if (r > 3 && P.F) { const K = M.filter(x => P.F[x.n]); if (K.length) M = K; } return M.length ? [r, M[Math.floor(roll(key, P.q, r) * M.length)].n] : null; }).filter(Boolean); }
function close(R, a, DATA, PEOPLE) { a.y = GRADES[a.g][0]; a.also = shelf(bank(DATA, PEOPLE).all[R.qs[R.i]], R.key, a.n); R.ans.push(a); R.step = 'shown'; return true; }
// The first answer that fits is locked in. Anything else costs nothing but time: {no: what was typed, real: it is an answer to
// something else}. An answer under any other name than the one typed is never locked in without asking: {maybe: the answer}.
// Sending that name confirms it. Whoever is asked gets five seconds to do so, once a prompt
const ASK = 5;
const same = (P, t, n) => { const a = clean(t), b = clean(n); return stem(glue(a)) === stem(glue(b)) || stems(a) === stems(b) || (isMen(P) && nameKey(t).join(' ') === nameKey(n).join(' ')); };
function answer(R, text, DATA, PEOPLE, now) {
  if (R.step !== 'ask') return false; if (left(R, now) <= 0) return expire(R, DATA, PEOPLE, now);
  const P = bank(DATA, PEOPLE).all[R.qs[R.i]], t = String(text).trim().slice(0, 80); if (!clean(t)) return false;
  const its = answers(P).find(x => clean(x.n) === clean(t)), m = its ? {x: its, how: 'yes'} : read(P, t); if (!m) return {no: t, real: real(clean(t)) || real(nameKey(t).join(' '))}; 
  if (m.how !== 'yes' || !same(P, t, m.x.n)) { if (left(R, now) < ASK && R.ext !== R.i) { R.ext = R.i; R.at = now - (SECS - ASK) * 1000; } return {maybe: m.x.n}; }
  return close(R, {n: m.x.n, g: m.x.r}, DATA, PEOPLE);
}
function expire(R, DATA, PEOPLE, now) { if (R.step !== 'ask' || left(R, now) > 0) return false; close(R, {n: '', g: 6, late: 1}, DATA, PEOPLE); return true; }
const finish = R => { if (R.step !== 'shown' || R.ans.length < QS) return false; R.step = 'over'; return true; };

// ---------- the score ----------
// how many answers in a row, up to now, were worth 60 or more
const hot = R => { let n = 0; for (let i = R.ans.length - 1; i >= 0 && R.ans[i].y >= 60; i--) n++; return n; };
// the one line worth shouting after an answer, or nothing
function hype(R) {
  const a = R.ans[R.ans.length - 1]; if (!a || !a.y) return '';
  const n = hot(R), before = R.ans[R.ans.length - 2];
  return a.y === 100 ? 'The one answer worth 100!' : n >= 5 ? `${n} in a row. Unreal!` : n >= 3 ? `${n} in a row. On fire!` : n === 2 ? '2 in a row. Heating up!' : before && !before.y && a.y >= 60 ? 'Bounced right back!' : '';
}
// the whole day gets one of the same names
const DAYS = [[600, 'Legendary'], [455, 'Epic'], [315, 'Rare'], [175, 'Uncommon'], [1, 'Common'], [0, 'Blank']];
const STARS = [150, 280, 390];
const points = R => R.ans.reduce((t, a) => t + a.y, 0);
function result(R) {
  const score = points(R), best = R.ans.map((a, i) => ({n: a.n, g: a.g, y: a.y, q: R.qs[i]})).filter(a => a.y).sort((a, b) => b.y - a.y)[0] || null;
  return {score, best, stars: STARS.filter(n => score >= n).length, label: DAYS.find(d => score >= d[0])[1] + ' day', grid: R.ans.map(a => a.g).join(''), pts: R.ans.map(a => a.y), rec: `${R.ans.filter(a => a.y).length}/${QS}`};
}
const emoji = grid => [...String(grid)].map(x => (GRADES[+x] || GRADES[6])[2]).join('');
// a friend's score in a link: the day, and the points of each answer. Never the answers
const pack = (no, pts) => [no, ...pts].join('.');
function unpack(s) {
  const L = String(s || '').split('.').map(x => /^\d{1,5}$/.test(x) ? +x : NaN); if (L.length !== QS + 1 || L.some(isNaN) || L[0] < 1 || L.slice(1).some(x => !GRADES.some(g => g[0] === x))) return null;
  return {no: L[0], pts: L.slice(1), score: L.slice(1).reduce((a, b) => a + b, 0)};
}

const api = {clean, college, GRADES, STARS, DAILIES, QS, SECS, dayNo, bank, answers, find, read, forDay, practice, ok, left, start, answer, why, fact, expire, finish, points, hot, hype, result, emoji, pack, unpack};
if (typeof module !== 'undefined') module.exports = api; else root.BK = api;
})(typeof self !== 'undefined' ? self : this);
