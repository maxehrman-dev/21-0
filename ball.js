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
   = joins other ways to say the same answer. Three rules keep these fair. Every answer is the name of something real, one
   that fans and announcers use, never a description somebody made up. Every prompt has an edge: an answer is on the list
   or it is not, with nothing to argue about. And the points follow how many fans would say it. The prompts about people
   are at the bottom: their points come from how often each one is looked up (people.json, tools/fame.py). */
const THINGS = `
a part of a football field: End zone, Goalpost=Goal posts=Field goal=Field goal net=Net behind the goalpost, 50-yard line=Midfield=Fifty=50=Middle of the field=Center of the field | Sideline=Sidelines, Goal line, Red zone, Yard line=Yard lines=30-yard line=30 yard line=40-yard line=40 yard line=5-yard line=5 yard line=1-yard line=1 yard line=25-yard line=25 yard line=45-yard line=45 yard line=15-yard line=15 yard line, Numbers=Yard numbers | Crossbar, Logo, 20-yard line=20, 10-yard line, Line of scrimmage, Boundary=Boundary line, Grass=Turf, Bench=Benches, Corner, Back line=End line, Box=The box=Tackle box, Pocket, Upright=Uprights, Lines=Line | Neutral zone, Backfield, First down marker=Chains=Down marker=Chain gang, Coach's box=Coaching box, Goalpost padding=Padding, Inbounds line, Field heating=Heating coils, Slot, Seam, Flat=The flats, Secondary, Wide side of the field=Field side, Short side of the field=Boundary side, Infill=Sand, Arrows=Arrow, Tunnel, Play clock=Clock=Game clock, Extra point line=Two-yard line=2-yard line, Kickoff line=35-yard line, Landing zone=Kickoff landing zone, Coffin corner=Coffin corner punt, Team area=Bench area ~ Hash marks=Hashes=Hash, Pylon=Pylons ~ Wind ribbons=Ribbons
a position in football: Quarterback=QB=Backup quarterback=Backup QB=Second string quarterback=Third string quarterback, Running back=RB, Wide receiver=WR=Receiver=Pass catcher=Possession receiver | Linebacker=LB, Tight end=TE=Blocking tight end=Y tight end=Y receiver, Kicker=K=Emergency kicker, Cornerback=CB=Corner=Slot corner=Slot cornerback=Left cornerback=Right cornerback=Boundary corner=Field corner=Shutdown corner, Safety=S=Box safety=Deep safety=Center fielder, Center=C, Guard=OG=Offensive guard, Tackle=OT=Offensive tackle=Swing tackle, Defensive end=D end=DE, Lineman=Offensive lineman=Defensive lineman=O lineman=O line=D lineman=D line=Interior lineman=Interior offensive lineman=Sixth offensive lineman=Jumbo tight end | Fullback=FB, Defensive tackle=DT, Nose tackle=NT=Nose guard, Slot receiver=Slot, Edge=Edge rusher=Pass rusher, Free safety=FS, Strong safety=SS, Defensive back=DB, Halfback=HB, Left tackle, Right tackle, Middle linebacker=MLB=Mike, Special teamer=Special teams, Left end, Right end | Holder, Nickel=Nickelback=Nickel corner, Kick returner=Returner=Return man=Kick return man, Punt returner, Outside linebacker=OLB, Inside linebacker=ILB, Left guard, Right guard, Tailback, Flanker, Split end, Gunner, H-back, Dimeback=Dime, Rover, Monster, Wingback, Slotback, Will=Weakside linebacker, Sam=Strongside linebacker, X receiver, Z receiver, Scatback, Bandit, Kickoff specialist, Blocking back, Third down back=Pass catching back, Middle guard, Wedge buster, Three technique=3 technique, Five technique, Emergency quarterback ~ Punter=P, Long snapper=LS ~ Personal protector=Upback=Up back
a running play: Draw=Draw play, Sweep=Pin pull sweep=Fly sweep=Quarterback sweep=Power sweep, QB sneak=Sneak=Quarterback sneak, Handoff=Fake handoff=Fake=Delayed handoff=Delay | Counter=Quarterback counter, Option, Reverse=Triple reverse, Dive=HB dive, Toss, Up the middle=Run up the middle, Scramble, Run=Run play=Rush | Power=Power run=Power read, Trap, Zone read=Read option, Inside zone, Outside zone, Pitch=Pitch play, End around, Triple option, Off tackle, Bootleg=Naked bootleg=Boot=Naked, Wildcat, Quarterback kneel=Kneel=Victory formation, QB draw=Quarterback draw, RPO=Run pass option, Goal line dive=Goal line plunge | Iso=Isolation, Speed option, Stretch=Stretch run, Duo, Buck sweep=Wing T buck sweep, Wham, Pin and pull, Split zone, Dart, Veer, Lead=Lead draw, Belly, Packers sweep, Double reverse, Fumblerooski, Fake punt, Counter trey=GT counter, Midline=Midline option, QB power=Quarterback power, Fullback dive=Fullback belly, Crack toss, Rollout=Sprint out, Zone=Zone run=Zone coverage ~ Jet sweep, Tush push=Brotherly shove ~ Student body right
a trick play: Flea flicker, Fake punt, Philly Special | Fake field goal, Reverse=Triple reverse, Halfback pass=HB pass, Double pass, Onside kick | Double reverse, End around, Fake spike, Wide receiver pass=Receiver pass=WR pass, Wildcat, Lateral=Laterals, Fumblerooski, Fake handoff, Direct snap=Direct snap to the running back, Trick kickoff=Surprise onside kick, Pump fake | Swinging gate, Sleeper play, Quick kick, Throwback=Throwback screen, Music City Miracle, Double reverse pass=Reverse flea flicker=Reverse pass, Tackle eligible=Offensive lineman pass=Big man touchdown=Lineman touchdown, Hidden ball trick=Hidden ball, Fake kneel=Fake knee, Jump pass=Jump throw, Punt return throwback=Punt return lateral, Fake extra point, Intentional safety ~ Statue of Liberty, Hook and ladder=Hook and lateral ~ Annexation of Puerto Rico
a route a receiver can run: Slant=Quick slant, Go=Fly=Streak=Go route=9 route, Post=Deep post | Out=Square out=Speed out=Blaze out, Curl=Hook, Corner=Flag=Deep corner, In=Dig, Screen, Comeback, Crosser=Crossing=Cross=Deep cross=Crossing route | Drag, Flat, Seam, Fade, Double move, Skinny, Square in, Back shoulder, Deep out, Skinny post=Glance=Bang 8, Quick out | Swing, Angle=Texas, Hitch and go=Sluggo=Slant and go, Out and up, Stick, Whip=Pivot=Return, Option=Choice, Bubble, Stop and go, Post corner, Arrow, Chair, Shallow, Sail, Jerk, Over, Bench, Spot, Zig, Leak, Pick=Rub=Rub route, Checkdown, Corner post, China, Snag ~ Hitch, Wheel ~ Banana
a kind of pass in football: Hail Mary, Screen=Screen pass=Swing screen=Wide receiver screen=WR screen=Running back screen=Center screen=Middle screen=Jailbreak screen=Slip screen=Tight end screen, Spiral=Perfect spiral | Lateral=Back pass, Play action, Bullet=Dart=Laser=Rope=Frozen rope=Fastball, Lob=Lob pass=Floater, Forward pass, Checkdown=Dump off=Check down, Pitch=Toss=Option pitch, Deep ball=Bomb=Deep pass=Long pass=Deep, Short pass, Interception, Incomplete pass, Touchdown pass, Slant=Quick slant, Fade=Fade route=Slot fade | Back shoulder throw=Back shoulder=Back shoulder fade, Sidearm=Side arm, Underhand=Underhand pass, Flea flicker, Throwaway, Swing pass, Dime, Duck=Wounded duck=Wobbler=Wobbly pass, Bubble screen, Rainbow=Moon ball=Teardrop, Double pass, Halfback pass=HB pass=Running back pass, Spike, Jump ball, Tunnel screen, Hook and ladder=Hook and lateral, Bootleg=Naked bootleg, Tipped pass, Outlet pass=Safety valve, Heave, RPO, Overthrown=Overthrow, Underthrown=Underthrow, Quick pass, 50-50 ball=50/50 ball, Out, Curl, Post, Corner, Seam=Tight end seam, Wheel, Go=Streak=Fly, Hitch, Drag, Comeback | Jump pass=Jump throw, Left-handed pass=Off-hand pass=Left handed=Lefty=Opposite hand, Behind the back=Behind-the-back pass, Tap pass=Touch pass=Jet pass=Push pass=Jet sweep pass=Pop pass, Hospital ball=Hospital pass, Two-handed pass=Two handed=Chest pass, Throwback pass=Throwback, Illegal forward pass, Tackle eligible pass, Hole shot, Knuckleball, Alley-oop=Alley oop, Timing pass, Batted pass, Backward pass, Choice route, Bucket throw=In the bucket, One-handed ~ Shovel pass=Shuffle pass, No-look pass=No look ~ Pass to himself=Pass to yourself=Throw to yourself=Catch your own pass
a kind of kick in football: Field goal=50-yard field goal=50 yarder=Short field goal=Hail Mary field goal, Punt=Quarterback punt, Kickoff=Kick off | Extra point=PAT=Point after, Fake punt=Fake kick, Fake field goal, Blocked kick, Touchback | Pooch kick=Pooch punt=Pooch, Free kick=Free kick after a safety, Coffin corner=Coffin corner punt, Soccer-style kick=Soccer style=Sidewinder, Place kick=Placekick, Sky kick, Line drive=Line drive kick, Spiral punt, Doink=Off the upright=Kick off the upright | Drop kick=Dropkick, Quick kick, Rugby punt=Rugby kick=Rugby style, Knuckleball=Knuckleball punt, Barefoot kick=Barefoot, Banana kick=Aussie punt=Australian punt=Drop punt, Toe kick=Straight-on kick=Toe punch=Straight ahead kick=Straight kick, End over end, Safety kick=Kick after a safety=Safety punt, Illegal kick ~ Onside kick=Onside recovery kick=Surprise onside kick, Squib kick=Squib ~ Fair catch kick
a kind of block in football: Pass block=Pass blocking=Pass protection=Pass pro=Pocket protection=Pocket=Max protection=Max protect=Man protection, Run block=Run blocking, Pancake=Pancake block | Blindside block=Blind side=Blindside, Cut block=Cut, Crackback block=Crackback, Double team=Double team block, Lead block=Lead=Post-lead block, Block in the back=Illegal block in the back, Low block=High-low block=High low, Blocked punt=Blocked kick=Punt block, Blocked field goal=Field goal block | Trap block=Trap=Snatch and trap=Snatch trap, Pull block=Pull=Pulling=False pull=Skip pull=Dart pull, Down block, Zone block=Zone blocking=Zone, Reach block=Reach, Seal block=Seal, Kick-out block=Kick out, Combo block=Combo, Drive block=Drive, Clip=Clipping, Downfield block=Downfield, Stalk block=Stalk, Open field block, Man block=Man blocking, Hold, Slide protection=Slide=Half-slide protection=Half slide, Blitz pickup=Blitz block, Cross block=Cross-body block, Screen block=Screen, Extra point block=Blocked extra point | Peel back block=Peel block=Peelback, Slice block=Split block=Sift block=Split flow block, Wedge block=Wedge, Hinge block=Hinge=Gap hinge, Hook block, Scoop block=Scoop, Cutoff block=Cut off block, Pick play=Rub=Pick, Ace block, Deuce block, Arc block, Log block, Scramble block, Wham block=Wham, Angle block, Base block, Triple team, Influence block, Insert block=Insert, Gap block, Climb block, Fan block ~ Chop block=Chop, Chip block=Chip ~ Fold block=Fold
a kind of tackle or hit: Horse collar=Horse collar tackle, Helmet to helmet=Helmet-to-helmet hit, Sack | Open field tackle=Open field, Hip-drop tackle=Hip drop, Late hit, Targeting, Solo tackle=Solo, Assisted tackle=Assist=Half tackle, Blindside hit=Blindside=Blind side=Blindside tackle, Tackle for loss=TFL, Face mask=Facemask, Form tackle=Wrap up=Wrap tackle=Wrap-up tackle, Diving tackle=Dive tackle, Big hit=Hard hit=Hard tackle=Rough tackle=Big tackle=Crushing hit=Violent hit | Gang tackle=Group tackle, Ankle tackle, Arm tackle, Strip sack=Strip, Spear=Spearing=Spear tackle, Goal line tackle=Goal line stand, Chase-down tackle=Tackle from behind=Chase down, Roughing the passer, Body slam=Slam, Hit stick, Shoulder tackle=Shoulder hit, Crackback=Crackback block, Trip=Tripping=Trip tackle, Touchdown-saving tackle, Cheap shot, Push out of bounds=Pushing out of bounds, Missed tackle, Leg tackle=Low tackle=Leg wrap, High tackle, Flying tackle, Unnecessary roughness, Roughing the kicker, Defenseless receiver hit=Hit on a defenseless receiver, Forced fumble=Strip tackle, Quarterback hit=QB hit, Bear hug, Pile on, Leaping tackle, Chop=Chop tackle | Decleater=De-cleater, Suplex, Hawk tackle=Rugby tackle, Slobber knocker=Slobberknocker, Jacked up=You got jacked up, Head slap, Profile tackle, Rip tackle, Tackle by a kicker, Gator roll=Alligator roll=Gator tackle ~ Shoestring tackle=Shoestring, Clothesline=Close line ~ Peanut Punch=Peanut Tillman punch
a formation an offense lines up in: Shotgun=Gun, I formation=I form, Under center | Singleback=Single back, Empty=Empty backfield, Spread, Goal line=Goalline=6-5 goal line, Trips=Trips right=Trips left=Trips bunch=Y trips, Four wide=4 wide, Pistol, No huddle=Hurry-up, Two tight ends=Double tight | Bunch=Tight bunch, Split back=Split backs, Quads, Twins, Strong I=Strong, Weak I=Weak, Wing, Punt formation, Field goal formation, Five wide=5 wide, Stack, 11 personnel=11, 12 personnel=12, 21 personnel=21, Tight end formation, Kickoff formation | Wishbone, Wing T, Double wing, Jumbo=Heavy, Flexbone=Triple option, Single wing, Offset I, Maryland I, Full house, Air raid, Run and shoot, Veer, Diamond, Unbalanced=Unbalanced line, Tackle over, Split T, Short punt=Short punt formation, Double slot, Swinging gate, 10 personnel=10, 13 personnel=13, 22 personnel=22, Power I, T formation, Ace=Ace formation, Pro set, Y-off, Emory and Henry ~ Wildcat, Victory=Victory formation=Kneel=Kneel formation ~ Notre Dame box
a defense or coverage a team can play: Cover 2=Cover two=Cover 2 invert, Blitz=All out blitz, Man coverage=Cover one=Man=Man free, Zone=Zone coverage | Cover 3=Cover three=Cover 3 match=Rip Liz, Nickel, 4-3=43 defense=Four three=4-3 under, 3-4=34 defense=Three four, Double coverage=Double team, Goal line=Goalline=6-5 goal line | Cover 0=Cover zero=Zero blitz, Cover 1, Cover 4=Quarters=Cover four, Dime, Press=Press coverage, Man to man=Man-to-man, Two high=Two-high safety, Single high, Bump and run, Off coverage, Match coverage, Loaded box=Stacked box, Zone blitz, Bear | 46=46 defense=Bear defense=Bear front=46 bear, Quarter, Cover 6=Cover six, Cover 5, Cover 7, Two-man under=2 man under=Cover 2 man=Two man, Big nickel, 5-2=52 defense=Five two, Robber, 6-1, 4-4, 3-3-5=3-5-3=3-3 stack, 4-2-5, Dollar=Dollar defense, Tite front=Tite, Odd front, Even front, Over front=Over=4-3 over, Under front, Wide 9, 6-2, 5-3, 5-1, 2-4-5, 3-2-6, 4-1-6, 5-4, Eagle defense=Eagle, Fire zone, Bracket=Bracket coverage, Box and one=Box and 1, Triangle and two, Spy, Pattern match, Cloud, Gap 8, Amoeba, Psycho, Flex=Flex defense, Overload ~ Tampa 2=Tampa two, Prevent ~ Umbrella=Umbrella defense
a stat you would see in a box score: Touchdowns=TDs=Passing touchdowns=TD passes=Rushing touchdowns=Receiving touchdowns=Touchdown percentage, Yards=Yards per game=Punting yards=Punt yards=Air yards=Yards per punt=Yards per kick=Yards before contact=Yards after contact=Yards from scrimmage=Scrimmage yards=All-purpose yards, Interceptions=INTs=Picks=Pick sixes=Interceptions returned for touchdowns=Interception yards=Interception return yards=Interception percentage | Sacks=Times sacked=Sacks allowed, Completions=Yards per completion, Receptions=Catches, Passing yards, Rushing yards, Tackles=Combined tackles=Total tackles, Fumbles, Carries=Rushing attempts=Rushes, Attempts=Pass attempts=Red zone attempts, Points=Score=Total points=Final score=Quarter by quarter score=Score by quarter=Points by quarter=Kicking points, Receiving yards, Targets=Yards per target, First downs=First downs by penalty=Passing first downs=Rushing first downs=First downs allowed, Field goals=Field goal percentage=Field goals attempted=Missed field goals, Penalties, Turnovers | Passer rating=Quarterback rating=Rating, Completion percentage, Third down conversions=Third down percentage=3rd downs, QBR=Total QBR, Yards per carry=YPC, Forced fumbles=Fumbles forced, Passes defended=Pass breakups=PBU, Tackles for loss=TFL, Extra points=XP=Extra points made, Penalty yards, Total yards, Fourth downs, Third downs, Longest catch=Longest reception, Turnover margin=Turnover differential, Kickoffs | QB hits=Quarterback hits, Yards per catch=Yards per reception, Return yards=Punt return yards=Kick return yards=Fumble return yards, Kick returns, Punt returns, Solo tackles, Assisted tackles=Assists, Fumble recoveries, Safeties=Safety, Red zone, Fourth down conversions=4th downs, Longest play=Long=Longest run=Longest rush, Two-point conversions=Two-point attempts, Yards per attempt, Total plays=Plays=Pass plays=Rushing plays, Punt average, Fumbles lost, Drives=Time per drive, Touchbacks=Kickoff touchbacks, Inside the 20, Net punting=Net yards, Sack yards lost=Yards lost=Sack yards=Yards lost on sacks, Goal to go, Defensive touchdowns, Longest field goal, Kick return average, Yards per play, Fair catches, Snap counts=Snaps, Yards after catch=YAC, Drops, Missed tackles, Quarterback hurries=Hurries=Pressures, Catch percentage=Catch rate ~ Time of possession, Punts=Longest punt ~ Blocked kicks=Punts blocked
something a football player wears: Helmet, Shoulder pads=Pads, Cleats=Shoes=Boots=Turf shoes, Jersey=Uniform=Practice jersey=Pinnie | Gloves, Pants, Face mask=Facemask, Chin strap=Chinstrap, Knee pads, Thigh pads, Socks | Visor=Eye shield, Girdle, Towel, Compression shorts=Compression pants=Spandex, Eye black, Wristband=Playbook wristband=Wrist coach, Arm sleeve=Sleeves, Shoulder brace, Knee brace, Undershirt=Compression shirt=Under Armour, Spikes, Tape=Athletic tape, Ear pads=Jaw pads, Sideline jacket=Jacket=Parka, Helmet decal=Helmet sticker, Leg sleeve=Calf sleeve=Leg sleeves, Jock strap=Jockstrap=Jock | Hip pads, Tailbone pad=Tail pad, Neck roll=Neck collar=Cowboy collar, Back plate=Back pad=Back pads, Elbow pads=Arm pads=Forearm pads, Guardian cap, Hand warmer=Hand muff, Ankle brace=Ankle tape, Helmet radio=Helmet speaker=Green dot, Hand pads=Hand wraps, Nose strip, Kidney pads, Kicking shoe=Square toe shoe, Chest pad=Heart guard, Shin guards, Captain's patch=Captain patch=C patch=Captain's C, Headband=Bandana, Do-rag=Durag=Skull cap=Skullcap, Belt=Football belt, Name plate=Nameplate=Name on the back, Cast=Club=Hand cast, Turf toe plate=Turf toe insert=Shoe insert=Insoles, Stickum ~ Mouthguard=Mouthpiece=Mouth guard, Cup=Athletic supporter ~ Flak jacket=Rib protector=Rib pads=Rib pad=Rib guard=Rib vest
an NFL player's nickname: Megatron, Prime Time=Primetime=Neon Deion, Beast Mode, Gronk | TB12=The GOAT=GOAT, King Henry, Sweetness, The Bus, OBJ, The Refrigerator=The Fridge=Refrigerator, Joe Cool, Mean Joe, Ochocinco=Chad Ochocinco=Ocho Cinco, Honey Badger, The Sheriff, Cheetah=Tyreek Cheetah, CMC, Big Ben, Broadway Joe, Johnny Football=Money Manziel=Money, Mr. Unlimited=DangeRuss, JJettas=Jettas, A-Rod=ARod | Matty Ice, Fitzmagic, Danny Dimes, Minister of Defense, The Juice, Revis Island, The Playmaker, Nuk, Hollywood, LT, AD=All Day, CeeDee, Joe Shiesty=Joe Brrr, Tank, Snacks, Pacman, Captain America, Cadillac, Scary Terry, Sauce, Bo Knows, The Gunslinger, Deebo, Hitman, Smokin' Jay=Smokin Jay Cutler, Sweet Feet, Jimmy G, Swamp Fox, The Law Firm, Muscle Hamster, T.O.=TO, Shady, JSN, ARSB=Sun God=The Sun God, MHJ=Marv, The Ice Man=Iceman, Pork Chop=Porkchop, Batman, Kirko Chainz, Skattebo=Skatteboat | Night Train, Minshew Mania, Bullet Bob, The Assassin, White Shoes, Ironhead, The Snake, The Tyler Rose=Tyler Rose, Slash, Too Tall, Hacksaw, Iron Mike, Mr. Irrelevant, Kong, The Edge, Superman, The Freak, Big Play Slay, Golden Boy, The Nigerian Nightmare=Nigerian Nightmare, The Comeback Kid, Captain Comeback, The Kansas Comet, Flash=Flash 80, Hollywood Brown, Playoff Lenny, Legatron, Crazylegs=Crazy Legs, Galloping Ghost=The Galloping Ghost, Manster, The Stork=The Mad Stork=Mad Stork, The Intimidator, Dr. Doom, Secretary of Defense, Mercury, Deacon, Whizzer, Big Daddy, Bambi, Marion the Barbarian=The Barbarian, Dirty Waters, Jaws, The Golden Greek, Slingin' Sammy=Slinging Sammy, Papa Bear, Johnny Blood, Touchdown Tommy, The Hammer, He Hate Me, Automatic Otto, Fast Freddie, The Throwin' Samoan=Throwin Samoan, The Diesel=Diesel=Riggo, The Human Joystick, X-Factor, The Punky QB, Bad Moon=Bad Moon Rison, The Human Highlight Film, The Rifleman, Captain Kirk, Dandy Don, Jurgy=Sonny, Air McNair, The Big Cat=Big Cat, The Tooz=Tooz, Samurai Mike, Mongo, Danimal, Ocho=Chad Ocho, Housh, Jake the Snake, The Flying Dutchman, Hopalong=Hopalong Cassady, The Blonde Bomber=Blond Bomber, Pot Roast=Potroast, Red Rifle, The Amish Rifle, Vanilla Vick, Cobra=The Cobra, Big Game Torry, Crazylegs, White Shoes ~ Ochocinco, The Refrigerator ~ Concrete Charlie
a famous group of teammates with a nickname: Legion of Boom=LOB, Steel Curtain, Greatest Show on Turf | Monsters of the Midway, Purple People Eaters, No Fly Zone, Doomsday Defense=Doomsday, The Triplets=Triplets, Dirty Birds | Fearsome Foursome=Fearsome Foursome Chargers=Original Fearsome Foursome, The Hogs=Hogs, Orange Crush, Sacksonville, Killer Bees=Killer B's, Gang Green, New York Sack Exchange=Sack Exchange | No-Name Defense=No Name Defense, Dome Patrol, Big Blue Wrecking Crew=Big Blue, Cardiac Cards, Over the Hill Gang=Over-the-Hill Gang, The Smurfs=Fun Bunch=The Fun Bunch, The Posse=Posse, Soul Patrol, Grits Blitz=Gritz Blitz, Crunch Bunch, Million Dollar Backfield, Cardiac Cats, Three Amigos, Seven Blocks of Granite, Four Horsemen, Junkyard Dogs, Luv Ya Blue, Earth Wind and Fire, Smash and Dash, Sack Lake City, Blitzburgh, Marks Brothers, Mr. Inside and Mr. Outside, Sonic and Knuckles, Williams Wall, Cardiac Kids, Bulls on Parade, Steagles, Card-Pitt, Over the Hill Gang, Air Coryell, Thunder and Lightning ~ Legion of Boom ~ Electric Company
a famous football game or play with a nickname: Immaculate Reception, Philly Special=Philly Philly, Helmet Catch=David Tyree catch=Tyree catch, Butt Fumble | The Catch, Minneapolis Miracle=Minnesota Miracle=Stefon Diggs catch=Diggs catch, Music City Miracle, Beast Quake=Beastquake=Marshawn Lynch run, Tuck Rule=Tuck Rule Game, Ice Bowl, Wide Right=Wide Right I=Wide Right II, Malcolm Butler interception=Butler interception=The Interception, Miami Miracle, Double Doink, Miracle at the Meadowlands=Miracle at the New Meadowlands=New Miracle at the Meadowlands=Miracle at the Meadowlands 2, Kick Six, 28-3=28 to 3 | The Drive, The Fumble, Fail Mary, Dez Caught It=Dez Bryant catch=Dez no catch, 13 Seconds, The Comeback, One Yard Short=The Tackle=The Longest Yard, Hail Murray, Mile High Miracle, Miracle in Motown, NOLA No-Call=No call=Saints no call=The no call, Snow Bowl, The Play, Bounty Bowl, Miracle at Michigan, Game of the Century, Prayer at Jordan-Hare, Mud Bowl, The Catch II=Catch 2=Catch II, Bush Push, Fifth Down Game=Fifth down, Choke at Doak, Punt Bama Punt=Punt Bama Punt!, The Bluegrass Miracle=Bluegrass Miracle, Harbaugh Bowl=Harbowl=Har-Bowl, Manning Bowl, Ray Lewis fourth and 29=Hey Diddle Diddle Ray Rice up the middle=4th and 29, 4th and 26=Fourth and 26 | Sea of Hands, Ghost to the Post, Fog Bowl, Red Right 88, Epic in Miami, Freezer Bowl, Greatest Game Ever Played=The Greatest Game, River City Relay, Body Bag Game, Bottlegate, Monday Night Miracle, Heidi Game=Heidi Bowl=Heidi, Clock Play=Fake Spike=Fake spike game, The Hit, The Hook and Lateral=Hook and Lateral, Leon Lett snow=Leon Lett Thanksgiving, Wrong Way Marshall=Wrong Way Run=Wrong way Riegels, Bo Over Boz=Bo runs over Bosworth, The Longest Game=Longest game, Garo's Gaffe=Garo Yepremian pass, Flea Kicker, Lawrence Taylor hit on Theismann, Snowplow Game=Snow plow game, Blackout Bowl=Blackout game=The blackout ~ Holy Roller ~ Sneakers Game
a college football rivalry with a name: Iron Bowl=Alabama Auburn=Auburn Alabama, The Game=Michigan Ohio State=Ohio State Michigan, Red River Rivalry=Red River Shootout=Red River=Texas Oklahoma=Red River Showdown | World's Largest Outdoor Cocktail Party=Florida Georgia=Georgia Florida=Cocktail Party, Bedlam=Oklahoma Oklahoma State=Bedlam Series, Holy War=BYU Utah=Utah BYU, Backyard Brawl=Pitt West Virginia, Apple Cup=Washington Washington State | Third Saturday in October=Alabama Tennessee, Clean Old-Fashioned Hate=Georgia Georgia Tech, Civil War=Oregon Oregon State=Oregon Civil War, Big Game=The Big Game=Cal Stanford, Sunshine Showdown=Florida Florida State, Palmetto Bowl=Clemson South Carolina=Palmetto State rivalry, Commonwealth Cup=Virginia Virginia Tech, Duel in the Desert=Arizona Arizona State=Territorial Cup, Lone Star Showdown=Texas Texas A&M, Deep South's Oldest Rivalry=Auburn Georgia, Old Oaken Bucket=Indiana Purdue, Cy-Hawk=Cy-Hawk Game=Iowa Iowa State=Cy-Hawk Trophy, Paul Bunyan's Axe=Paul Bunyan=Minnesota Wisconsin=Axe Game, Bayou Classic=Grambling Southern, Crosstown Showdown=Crosstown rivalry=USC UCLA=Victory Bell, Border War=Kansas Missouri | Magic City Classic, Brawl of the Wild=Montana Montana State=Cat-Griz, War on I-4=Central Florida South Florida, Farmageddon=Iowa State Kansas State, Rocky Mountain Showdown=Colorado Colorado State, Governor's Cup=Kentucky Louisville, Little Brown Jug=Michigan Minnesota, Floyd of Rosedale=Iowa Minnesota, Land of Lincoln Trophy=Illinois Northwestern, Sunflower Showdown=Kansas Kansas State, Magnolia Bowl=LSU Ole Miss, Golden Boot=Battle for the Golden Boot=Arkansas LSU, Southwest Classic=Arkansas Texas A&M, Battle of the Brothers=Utah Utah State, Old Wagon Wheel=BYU Utah State, Heroes Game=Heroes Trophy=Iowa Nebraska, Jeweled Shillelagh=Notre Dame USC, Black Diamond Trophy=Virginia Tech West Virginia, Soul Bowl=Alcorn State Jackson State=Capital City Classic, Florida Classic=Bethune-Cookman Florida A&M, Battle of the Real HU=Howard Hampton=The Real HU, Battle of I-75=Bowling Green Toledo, Iron Skillet=Battle for the Iron Skillet=SMU TCU, Fremont Cannon=Nevada UNLV=Battle for Nevada, Chief Caddo=Northwestern State Stephen F. Austin, Ireland Trophy=Boston College Notre Dame, Battle Line Rivalry=Arkansas Missouri, Commander in Chief's Trophy=Commander-in-Chief's Trophy, Bronze Boot=Colorado State Wyoming=Wyoming Colorado State, South's Oldest Rivalry=North Carolina Virginia, Kegs of Nails=Keg of Nails=Cincinnati Louisville, Battle for the Bones=Battle of the Bones=Memphis UAB=The Bones, Textile Bowl=Clemson NC State, Harvard Yale=The Harvard Yale game, Shula Bowl=FAU FIU=Florida Atlantic Florida International, Illibuck=Illibuck Trophy=Illinois Ohio State, Old Brass Spittoon=Indiana Michigan State, Paul Bunyan Trophy=Michigan Michigan State, Freedom Trophy=Nebraska Wisconsin, Land Grant Trophy=Michigan State Penn State, Monon Bell=Monon Bell Classic=DePauw Wabash, The Rivalry=Lafayette Lehigh=Lehigh Lafayette, Biggest Little Game in America=Amherst Williams, Turkey Day Classic=Alabama State Tuskegee, State Fair Classic=Grambling Prairie View, Battle of the Piney Woods=Sam Houston Stephen F. Austin, Friends of Coal Bowl=Marshall West Virginia, Battle of I-10=Silver Spade=New Mexico State UTEP, Rio Grande Rivalry=New Mexico New Mexico State, Beehive Boot=Beehive State ~ Army Navy=Army-Navy Game=Army vs Navy, Egg Bowl=Golden Egg=Mississippi State Ole Miss=Ole Miss Mississippi State ~ Slab of Bacon
a move a runner uses to beat a tackler: Juke=Juke move=Juke him, Stiff arm=Stiff-arm=Straight arm, Spin move=Spin=Spin back=Reverse spin | Truck=Run him over=Truck stick=Truck him=Run through him, Cut=Cutback=Cut back=One cut=Cut across the grain=Cut against the grain, Dive, Stutter step, Lower the shoulder=Lower your shoulder=Shoulder, Break the tackle=Break a tackle=Run through his arms, Dodge=Sidestep=Side step, Fake him out=Fake=Head fake=Head and shoulders fake=Shoulder fake=Fake a throw | Jump cut=Jump to the side, Ankle breaker=Break his ankles, Hesitation=Hesi=Hesitate, Jab step, Hop step=Hop=Skip, Double juke, Reverse field, Stop and go=Change of pace=Change of speed, Change direction, Keep your legs moving=Leg drive=Churn your legs, Bounce it outside, Tiptoe=Tightrope, Pump fake, Split two defenders=Split the defenders, Follow a blocker=Block=Get a block=Use a blocker=Throw a block, Outrun him=Speed=Run faster=Run=Run past him=Beat him with speed=Straight-line speed=Speed cut, Lateral=Pitch it=Pass it, Shake=Shake him=Shake and bake, Slip away=Wiggle, Weave | Dead leg, Euro step=Eurostep, Limp leg, Jurdle, Stop short=Stop and let him fly by=Put on the brakes, Rocker step=Rock step, Pirouette, Forearm shiver, 360 ~ Hurdle=Hurdle him=Jump over him=Leap=Jump=Jump over the pile=Leap over, High step ~ Backward hurdle=Backwards hurdle=Jump backwards=Backwards jump=Reverse hurdle
a move a pass rusher uses: Spin move=Spin, Swim move=Swim, Bull rush=Bull, Rip move=Rip | Speed rush=Speed=Run around him=Beat him around the edge=Edge rush, Club=Club move, Stiff arm=Long arm=Stab=One-arm bull rush, Twist=Tackle end twist, Chop=Chop his hands=Hand chop=Double chop, Blitz, Push=Push him back=Shove | Dip=Dip his shoulder=Dip and rip=Bend=Bend the edge=Dip and bend, Punch=Strike, Speed to power=Speed into power, Cross chop, Counter move=Counter=Second move, Inside move=Cut inside=Counter inside=Inside counter, Swat his hands=Hand swipe=Swipe=Swat=Slap his hands=Knock his hands down, Stutter step=Stutter=Stutter rush, Loop=Loop around, Split two blockers=Split the double team, Jump over him=Jump=Leap=Hurdle, Hands up=Put his hands up=Bat the ball, Juke=Fake=Head fake, Pull him down=Arm drag=Snatch=Pull | Euro step=Euro, Hump move=Hump, Push pull=Push-pull=Push and pull, Arm over=Over arm, Slap and swim=Club and swim, Club and rip, Forklift=Lift his arms, Two-hand swipe=Double swipe, Side scissors=Scissors, Icepick=Spin and counter, Hesitation=Hesitation move, Jab step=Jab, Delayed blitz=Delayed rush=Delay, Up and under=Under move, Head slap=Slap his helmet, T-E stunt=End tackle stunt=ET stunt ~ Jump the snap=Time the snap=Get a good jump=Quick first step, Stunt=Line stunt ~ Ghost move=Ghost=Ghost rush
someone who has won Super Bowl MVP: Tom Brady, Patrick Mahomes, Jalen Hurts | Peyton Manning, Eli Manning, Nick Foles, Drew Brees, Aaron Rodgers, Cooper Kupp, Joe Montana, Julian Edelman, Von Miller, Jerry Rice, John Elway, Joe Flacco, Emmitt Smith, Troy Aikman, Steve Young, Ray Lewis, Kenneth Walker III=Kenneth Walker | Hines Ward, Kurt Warner, Terrell Davis, Terry Bradshaw, Santonio Holmes, Joe Namath, Bart Starr, Malcolm Smith, Marcus Allen, Roger Staubach, Franco Harris, Lynn Swann, Doug Williams, Phil Simms | Deion Branch, Desmond Howard, Dexter Jackson, Larry Brown, Ottis Anderson, Mark Rypien, John Riggins, Jim Plunkett, Fred Biletnikoff, Larry Csonka, Richard Dent, Len Dawson, Jake Scott, Harvey Martin, Randy White ~ Nick Foles, Malcolm Smith ~ Chuck Howley
someone who has won NFL MVP: Patrick Mahomes, Tom Brady, Lamar Jackson, Aaron Rodgers | Peyton Manning, Josh Allen, Matt Ryan, Cam Newton, Matthew Stafford, Adrian Peterson, Brett Favre, LaDainian Tomlinson, Joe Montana, Dan Marino, John Elway, Emmitt Smith, Barry Sanders, Steve Young, Kurt Warner, Jim Brown | Shaun Alexander, Marshall Faulk, Rich Gannon, Steve McNair, Lawrence Taylor, Terrell Davis, Walter Payton, O.J. Simpson=OJ, Thurman Thomas, Johnny Unitas, Terry Bradshaw | Boomer Esiason, Marcus Allen, Ken Stabler, Fran Tarkenton, Earl Campbell, Joe Theismann, Bart Starr, Paul Hornung, Y.A. Tittle, Ken Anderson, Jim Taylor, Brian Sipe, Bert Jones, Alan Page, Larry Brown, John Brodie, Roman Gabriel, Earl Morrall, Norm Van Brocklin, Gino Marchetti, Frank Gifford, Mel Hein, Parker Hall, Ace Parker, Don Hutson, Sid Luckman, Frank Sinkwich, Bob Waterfield, Bill Dudley, Otto Graham, Joe Schmidt, Charlie Conerly=Charley Conerly ~ Barry Sanders, Lawrence Taylor ~ Mark Moseley
a Heisman Trophy winner: Joe Burrow, Caleb Williams, Lamar Jackson, Tim Tebow, Johnny Manziel | Kyler Murray, Baker Mayfield, Jayden Daniels, Cam Newton, Travis Hunter, Derrick Henry, Reggie Bush, Jeremiah Smith, Fernando Mendoza, Bryce Young, DeVonta Smith, Marcus Mariota, Jameis Winston, Robert Griffin III=RG3=Robert Griffin, Bo Jackson, Barry Sanders, Mark Ingram, Herschel Walker, O.J. Simpson=OJ | Matt Leinart, Carson Palmer, Sam Bradford, Troy Smith, Ricky Williams, Charles Woodson, Eddie George, Doug Flutie, Tim Brown, Roger Staubach, Tony Dorsett, Marcus Allen, Earl Campbell, Archie Griffin | Eric Crouch, Jason White, Chris Weinke, Ron Dayne, Danny Wuerffel, Desmond Howard, Rashaan Salaam, Gino Torretta, Ty Detmer, Andre Ware, Vinny Testaverde, Paul Hornung, Jim Plunkett, Billy Sims, Mike Rozier, George Rogers, Charles White, Steve Spurrier, Johnny Rodgers, John Cappelletti, Pat Sullivan, Steve Owens, Jay Berwanger, Nile Kinnick, Davey O'Brien, Ernie Davis, Billy Cannon, Gary Beban, Mike Garrett, John Huarte, Terry Baker, Joe Bellino, Pete Dawkins, John David Crow, Howard Cassady=Hopalong Cassady, Alan Ameche, Johnny Lattner=John Lattner, Billy Vessels, Dick Kazmaier, Vic Janowicz, Leon Hart, Doak Walker, Johnny Lujack, Glenn Davis, Doc Blanchard, Les Horvath, Angelo Bertelli, Frank Sinkwich, Bruce Smith, Tom Harmon, Clint Frank, Larry Kelley, Jay Berwanger ~ Tim Tebow, Bo Jackson ~ Charlie Ward
a head coach who has won a Super Bowl: Bill Belichick, Andy Reid | Sean McVay, Nick Sirianni, Mike Tomlin, Pete Carroll, John Harbaugh, Sean Payton, Mike McCarthy, Tom Coughlin, Vince Lombardi, Doug Pederson, Bruce Arians, Tony Dungy, Mike Macdonald | Bill Parcells, Jon Gruden, Bill Cowher, Jimmy Johnson, Don Shula, Tom Landry, Bill Walsh, Mike Ditka, John Madden, Mike Shanahan, Joe Gibbs, Chuck Noll | Brian Billick, Dick Vermeil, Gary Kubiak, Mike Holmgren, Barry Switzer, George Seifert, Hank Stram, Tom Flores, Weeb Ewbank ~ Doug Pederson, John Madden ~ Don McCafferty
`;
/* What is worth knowing about an answer: shown when it is given, and next to it in what you could have said. A prompt, then
   its answers. Every answer worth 100 on a list above has one. */
const FACTS = `
# a part of a football field
Wind ribbons: The little strips on top of the goalposts show kickers the wind
Field heating: Lambeau Field has pipes under the grass to keep it from freezing
Coach's box: The painted area players and coaches aren't supposed to stand past
# a position in football
Personal protector: The last blocker in front of the punter
Emergency quarterback: Teams got a third-quarterback spot after the 49ers ran out of healthy ones in 2023
Gunner: The first one down the field on a punt
H-back: Half tight end, half fullback. Joe Gibbs made it famous in Washington
Monster: A safety who lines up almost anywhere
# a running play
Student body right: USC's famous sweep, where nearly the whole team ran the same way
Tush push: The Eagles made it so hard to stop that other teams tried to get it banned
Counter trey: Joe Gibbs won Super Bowls with it in Washington
Fumblerooski: Nebraska scored with it in the 1984 Orange Bowl. The guard carried the ball
# a trick play
Annexation of Puerto Rico: From the movie Little Giants. The Panthers scored on it for real in 2011
Fumblerooski: Put the ball on the ground on purpose and let a lineman run with it
Music City Miracle: The Titans beat the Bills with a kickoff lateral in the 1999 playoffs
Fake spike: Dan Marino beat the Jets with one in 1994
Quick kick: A surprise punt before fourth down, so nobody is back to return it
Jump pass: Tim Tebow made it famous at Florida
Intentional safety: The Ravens gave up two points on purpose at the end of a Super Bowl, and won
Swinging gate: Almost the whole line stands off to one side, away from the ball
# a route a receiver can run
Banana: A curved run to the flat, in the shape of a banana
Chair: Out, then up. From above it looks like a chair
Whip: Break in, plant, and whip back out
# a kind of pass in football
Jump pass: Tim Tebow made it famous at Florida
Left-handed pass: Patrick Mahomes completed one against Denver in 2018, and he's right-handed
Behind the back: Patrick Mahomes hit Travis Kelce with one in a 2024 preseason game
Tap pass: It goes forward, so a drop is just an incomplete pass, not a fumble
Hospital ball: A throw that hangs so long the receiver gets crushed
Two-handed pass: Legal, as long as it goes forward from behind the line
Pass to himself: Brett Favre's first NFL completion was to Brett Favre
Alley-oop: The 49ers made it a play in 1957, with R.C. Owens leaping over everyone
Knuckleball: It doesn't spin, so it wobbles and is hard to catch
# a kind of kick in football
Drop kick: Doug Flutie made one in his last game, the first in the NFL since 1941
Quick kick: A surprise punt before fourth down, so nobody is back to return it
Rugby punt: The punter runs to the side first, then kicks on the move
Knuckleball: It doesn't spin, so it wobbles and is hard to catch
Barefoot kick: Tony Franklin and Rich Karlis both kicked in the NFL with no shoe on
Banana kick: Borrowed from Australian football, where kickers make the ball curve
Fair catch kick: Cameron Dicker made one from 57 yards in 2024, the first since 1976
Toe kick: Mark Moseley was the last regular NFL kicker to do it, in 1986
# a kind of block in football
Peel back block: Blocking back toward your own end zone. Often a flag
Slice block: A tight end cuts across behind the line to hit the far side
Wedge block: Blockers side by side. Banned on NFL kickoffs in 2009
Hinge block: Step inside, then swing back like a door
Pick play: One receiver gets in the way of another's defender. Not always legal
Wham block: Leave a big lineman alone, then hit him from the side
Fold block: Two linemen trade places, one looping behind the other
# a kind of tackle or hit
Decleater: A hit so hard both feet leave the ground
Suplex: Straight out of wrestling, and a sure flag
Hawk tackle: Pete Carroll's Seahawks learned it from rugby to keep their heads out of it
Slobber knocker: An old word for a hit that knocks the spit out of you
Jacked up: ESPN used to have a whole segment of these
Head slap: Deacon Jones used it on blockers until it was banned in 1977
Peanut Punch: Charles "Peanut" Tillman punched the ball loose over and over for the Bears
Gator roll: Grab the legs and roll until he falls
# a formation an offense lines up in
Notre Dame box: Knute Rockne's favorite. The backs stood in a square, then shifted
Emory and Henry: Named after a small college in Virginia
Diamond: Backs on three sides of a quarterback in the pistol
Swinging gate: Almost the whole line stands off to one side, away from the ball
Maryland I: Three backs in a straight line behind the quarterback
Single wing: Old-time football. The snap usually didn't go to the quarterback
# a defense or coverage a team can play
Umbrella: The 1950 Giants used it to hold the great Cleveland Browns to zero points
46: Named after Doug Plank, who wore number 46 for the Bears
Flex: Tom Landry's own defense in Dallas
# a stat you would see in a box score
Blocked kicks: Most NFL games don't have a single one
Sack yards lost: In the NFL they come off the team's passing yards, not the quarterback's
# something a football player wears
Flak jacket: Made for quarterback Dan Pastorini in 1978, when he had broken ribs
Stickum: Sticky goo receivers used to cover their hands in, until the NFL banned it in 1981
Guardian cap: The soft shell that goes over a helmet
# an NFL player's nickname
Crazylegs: Elroy Hirsch, named for the way he ran
The Assassin: Jack Tatum, the hard-hitting Raiders safety
White Shoes: Billy Johnson, one of the first to dance after a touchdown
Night Train: Dick Lane, who intercepted 14 passes as a rookie
Concrete Charlie: Chuck Bednarik, who played both offense and defense
He Hate Me: Rod Smart wore it on the back of his XFL jersey
# a famous group of teammates with a nickname
Over the Hill Gang: George Allen's Washington team, full of old veterans
Dome Patrol: The Saints linebackers who all made the same Pro Bowl
Grits Blitz: The 1977 Falcons, who gave up only 129 points
Electric Company: They blocked for O.J. Simpson because they turned on the Juice
Seven Blocks of Granite: Fordham's line. One of them was Vince Lombardi
# a famous football game or play with a nickname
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
Music City Miracle: The Titans beat the Bills with a kickoff lateral in the 1999 playoffs
Fake spike: Dan Marino beat the Jets with one in 1994
# a college football rivalry with a name
Slab of Bacon: Minnesota and Wisconsin's first trophy. It went missing in the 1940s and turned up in 1994
Farmageddon: Iowa State against Kansas State
Clean Old-Fashioned Hate: Georgia against Georgia Tech
Bronze Boot: Colorado State against Wyoming. The boot was worn in Vietnam
Keg of Nails: Cincinnati against Louisville
Little Brown Jug: Michigan against Minnesota, for a water jug left behind in 1903
# a move a runner uses to beat a tackler
Dead leg: Go limp on one leg for a second so he freezes, then burst
Euro step: Borrowed from basketball: one long step each way
Limp leg: Let the leg go loose and his hands slide right off
Jurdle: A juke and a hurdle in one move
Stop short: Hit the brakes and let him fly by
Rocker step: Lean back like you're stopping, then take off again
Backward hurdle: Saquon Barkley jumped over a Jaguar backwards in 2024
# a move a pass rusher uses
Head slap: Deacon Jones was famous for it. The NFL banned it in 1977
Ghost move: The rusher fakes contact, then ducks under the blocker's hands
Euro step: Borrowed from basketball: one long step each way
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
`;
const clean = s => String(s).normalize('NFD').replace(/[\u0300-\u036f.'’*!?]/g, '').toLowerCase().replace(/([a-z])\1{2,}/g, '$1$1').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim().replace(/^(the|a|an|some|my) (?=\S)/, '');
const NICK = {mike: 'michael', matt: 'matthew', chris: 'christopher', joe: 'joseph', nick: 'nicholas', dan: 'daniel', dave: 'david', rob: 'robert', bob: 'robert', bobby: 'robert', bill: 'william', will: 'william', tom: 'thomas', tommy: 'thomas', jim: 'james', jimmy: 'james', steve: 'steven', stephen: 'steven', tony: 'anthony', ben: 'benjamin', josh: 'joshua', alex: 'alexander', zach: 'zachary', zack: 'zachary', sam: 'samuel', ken: 'kenneth', kenny: 'kenneth', greg: 'gregory', jeff: 'jeffrey', jon: 'jonathan', drew: 'andrew', andy: 'andrew', pat: 'patrick', rich: 'richard', ron: 'ronald', don: 'donald', ed: 'edward', eddie: 'edward', cam: 'cameron', jake: 'jacob', nate: 'nathaniel', gabe: 'gabriel', charlie: 'charles'};
const SUF = /^(jr|sr|ii|iii|iv|v)$/;
const nameKey = s => { const w = clean(String(s).replace(/ \(.*/, '')).split(' ').filter((x, i) => !i || !SUF.test(x)); w[0] = NICK[w[0]] || w[0]; return w; };

let OF = null, BANK = null;
// every prompt, ready to look answers up in. PEOPLE is people.json
function bank(DATA, PEOPLE) {
  if (BANK && OF === PEOPLE) return BANK;
  const all = {}, decks = {list: [], twist: [], both: [], place: [], star: []}, views = n => PEOPLE.views[bare(n)] || 0;
  for (const line of THINGS.trim().split('\n')) {
    const i = line.indexOf(': '), q = line.slice(0, i), L = [];
    const [main, clever, gem] = line.slice(i + 2).split(' ~ '), at = {}, put = (x, r) => {
      const [n, ...also] = x.trim().split('='), keys = [n, ...also].map(clean), had = keys.map(k => at[k]).find(Boolean);
      if (had && r !== 1 && r !== 5) return; const a = had || {n, r, keys: []}; if (!had) L.push(a); a.r = r; for (const k of keys) if (!at[k]) { at[k] = a; a.keys.push(k); } };
    main.split(' | ').forEach((g, r) => g.split(', ').forEach(x => put(x, [0, 2, 3, 4, 4][r]))); clever.split(', ').forEach(x => put(x, 1)); gem.split(', ').forEach(x => put(x, 5));
    // people go by how often they are looked up, like everyone else in the game. Only the one worth 100 is picked by hand
    if (MEN.test(q)) { L.sort((a, b) => (a.r === 5) - (b.r === 5) || views(b.n) - views(a.n)); L.forEach((x, i) => x.r = cut(i, L.length)); }
    all[q] = {q, k: 'thing', L, F: {}}; decks[MEN.test(q) ? 'star' : 'list'].push(q);
  }
  let on = null;
  for (const line of FACTS.trim().split('\n')) {
    if (line.startsWith('# ')) { on = all[line.slice(2)]; continue; }
    const i = line.indexOf(': '), k = clean(line.slice(0, i)), x = on.L.find(x => x.keys.includes(k)); on.F[x ? x.n : '?' + line.slice(0, i)] = line.slice(i + 2);
  }
  // the counted ones: rows of [name, count, other ways to say it...]
  for (const F of PEOPLE.fact.concat(PEOPLE.start)) {
    const P = {q: F.q, k: F.w ? 'who' : 'thing', u: F.u, L: null, N: {}}, at = {};
    P.rows = F.a.map(([n, c, ...also], i) => { P.N[n] = c; const keys = [n, ...also].map(F.w ? x => nameKey(x).join(' ') : clean).filter(k => k && !at[k] && (at[k] = 1)); return {n, r: F.w ? cut(i, F.a.length) : rank(F, i), keys, last: F.w ? nameKey(n).slice(1).join(' ') : ''}; });
    P.L = P.rows; all[F.q] = P; decks[{start: 'place', list: 'list'}[F.d] || 'star'].push(F.q);
  }
  // every other list of people, the most looked up first and the one worth 100 last, with what makes it special
  for (const [k, d] of [['college', 'place'], ['twist', 'twist'], ['both', 'both']]) for (const [q, A, note] of PEOPLE[k]) { all[q] = {q, k, A, F: note ? {[A[A.length - 1]]: note} : {}}; decks[d].push(q); }
  OF = PEOPLE; return BANK = {all, decks};
}
// a counted answer's grade: how far down the list it stands. The same count is always worth
// the same, but for the last on the list: the only one worth 100
function rank({a}, i) {
  const n = a.length, at = j => a[j][1] ?? 1, k = at(i); let lo = i, hi = i; while (lo && at(lo - 1) === k) lo--; while (hi < n - 1 && at(hi + 1) === k) hi++;
  if (i === n - 1) return 5; if (hi === n - 1) return 4;
  const p = (lo + hi) / 2 / n, r = [.08, .12, .27, .55].findIndex(x => p < x); return r < 0 ? 4 : r;
}
// a prompt about football in general: college answers count too, and the game says so
const college = q => !!BANK && BANK.decks.list.includes(q) && !/NFL|college/.test(q);
// something worth knowing about an answer
const fact = (q, n) => { const P = BANK && BANK.all[q]; return (P && P.F && P.F[n]) || ''; };
const bare = n => n.replace(/,? (Jr\.?|Sr\.?|I{2,3}|IV|V)$/, '').toLowerCase().replace(/[^a-z]/g, '');
// why it is worth what it is: "called 2 times since 2023", or how often the player is looked up on Wikipedia
function why(q, n) {
  const P = BANK && BANK.all[q]; if (!P) return ''; const c = P.N && P.N[n], v = isMen(P) && OF.views[bare(n)];
  return P.u && c != null ? P.u.replace('#', c.toLocaleString('en-US')).replace('~', c === 1 ? '' : 's').replace('*', c === 1 ? '' : 'es') : v ? `looked up ${v.toLocaleString('en-US')} times a month` : '';
}

// how a list of people, the most looked up first, splits into the grades: a share of the list, the same as Krillion's own
// lists. In a very long one the grades stop growing, since nobody can name 400 players. The last one is worth 100
const CUTS = [[.08, 2], [.12, 3], [.27, 5], [.55, 8]];
const cut = (i, all) => { if (i === all - 1) return 5; const n = Math.min(all, 150), r = CUTS.findIndex(([c, k]) => i < Math.max(k, Math.round(c * n))); return r < 0 ? 4 : r; };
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
const MEN = /^(someone|a head coach|a Heisman|a quarterback who has started a Super)/;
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
  const kin = P.k === 'thing' ? ['bowl', 'trophy', 'award', 'block', 'tackle', 'kick', 'pass'].filter(w => P.q.includes(w)).map(w => t + ' ' + w) : [], whole = kin.length && answers(P).find(x => x.keys.some(k => kin.includes(k)));      // "orange" is the Orange Bowl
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
    const same = /last name (is|with)/.test(P.q) ? [] : L.filter(x => lastName(x) === t); if (same.length) return {x: same[0], how: same.length > 1 ? 'close' : 'yes'};      // which Manning?
    if (!who) { const u = nameKey(raw).join(' '); x = L.find(x => nameKey(x.n).join(' ') === u); if (x) return yes(x); }
  } else { const s = stems(t); if (s.length > 2) x = by(k => stems(k) === s); if (x) return yes(x); }
  if (real(t)) return null;
  const n = t.length, max = n < 4 ? 0 : n < 8 ? 1 : n < 12 ? 2 : 3, snd = sound(t); if (!max) return null;
  let best = null, d = 9;
  for (const y of L) for (const k of isMen(P) && !/last name (is|with)/.test(P.q) ? [...y.keys, lastName(y)] : y.keys) {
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
const open = (key, day, qs) => ({v: 8, key, day, qs, step: 'intro', i: 0, at: 0, ans: []});
// Three things in football, then four about people: something few have done, two teams, a team or a college, and a name everyone knows
const PLAN = [['list', 3], ['twist', 1], ['both', 1], ['place', 1], ['star', 1]];
// How many dailies a day. The first is the one that counts: the streak, the leaderboard and friends. 1 puts it back to one a day
const DAILIES = 10;
// round: 1 is the daily. The ones after it go on through the same decks, so nothing comes back until all of a deck has been
function forDay(day, DATA, PEOPLE, round = 1) {
  const B = bank(DATA, PEOPLE).decks, n = dayNo(day) + 9999, m = round - 1, from = (d, now) => [...now, ...shuffled(B[d].filter(q => !now.includes(q)), 'more' + day)];
  const [first, ...rest] = PLAN.flatMap(([d, per]) => { const L = from(d, deal(B[d], d, n, per)); return Array.from({length: per}, (_, i) => L[(m * per + i) % L.length]); });
  return Object.assign(open('ball' + day + (m ? '-' + round : ''), day, [first, ...shuffled(rest, day)]), {n: round});
}
function practice(n, DATA, PEOPLE) {
  const B = bank(DATA, PEOPLE).decks, [first, ...rest] = PLAN.flatMap(([d, per]) => shuffled(B[d], 'p' + n).slice(0, per));
  return open('try' + n, null, [first, ...shuffled(rest, 'q' + n)]);
}
const ok = (R, DATA, PEOPLE) => !!R && R.v === 8 && Array.isArray(R.qs) && R.qs.length === QS && Array.isArray(R.ans) && R.qs.every(q => bank(DATA, PEOPLE).all[q]);

// ---------- playing ----------
const left = (R, now) => R.step !== 'ask' ? 0 : Math.max(0, Math.min(SECS, SECS - (now - R.at) / 1000));
function start(R, now) {
  if (R.step === 'shown' && R.ans.length < QS) R.i++; else if (R.step !== 'intro') return false;
  R.step = 'ask'; R.at = now; return true;
}
// what each grade could have been: one example of each, with something to say about it if there is one, never the one given
function shelf(P, key, not) { const L = answers(P); return [5, 4, 3, 2, 1, 0].map(r => { let M = L.filter(x => x.r === r && x.n !== not); const K = M.filter(x => fact(P.q, x.n) || why(P.q, x.n)); if (K.length) M = K; return M.length ? [r, M[Math.floor(roll(key, P.q, r) * M.length)].n] : null; }).filter(Boolean); }
function close(R, a, DATA, PEOPLE) { a.y = GRADES[a.g][0]; a.also = shelf(bank(DATA, PEOPLE).all[R.qs[R.i]], R.key, a.n); R.ans.push(a); R.step = 'shown'; return true; }
// The first answer that fits is locked in. Anything else costs nothing but time: {no: what was typed, real: it is an answer to
// something else}. An answer under any other name than the one typed is never locked in without asking: {maybe: the answer}.
// Sending that name confirms it. Whoever is asked gets five seconds to do so, once a prompt
const ASK = 5;
const same = (P, t, n) => { const a = clean(t), b = clean(n); return stem(glue(a)) === stem(glue(b)) || stems(a) === stems(b) || (isMen(P) && !/\(/.test(n) && nameKey(t).join(' ') === nameKey(n).join(' ')); };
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
// a friend's score in a link: the day, the points of each answer, and which of the day's dailies it was if not the first. Never the answers
const pack = (no, pts, n) => [no, ...pts, ...(n > 1 ? [n] : [])].join('.');
function unpack(s) {
  const L = String(s || '').split('.').map(x => /^\d{1,5}$/.test(x) ? +x : NaN), n = L.length === QS + 2 ? L.pop() : 1; if (L.length !== QS + 1 || L.some(isNaN) || !(n >= 1 && n <= 99) || L[0] < 1 || L.slice(1).some(x => !GRADES.some(g => g[0] === x))) return null;
  return {no: L[0], n, pts: L.slice(1), score: L.slice(1).reduce((a, b) => a + b, 0)};
}

const who = q => !!BANK && isMen(BANK.all[q]);
const api = {clean, college, who, GRADES, STARS, DAILIES, QS, SECS, dayNo, bank, answers, find, read, forDay, practice, ok, left, start, answer, why, fact, expire, finish, points, hot, hype, result, emoji, pack, unpack};
if (typeof module !== 'undefined') module.exports = api; else root.BK = api;
})(typeof self !== 'undefined' ? self : this);
