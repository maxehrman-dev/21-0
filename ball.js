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
   the first ~ come the picks that feel clever but that everyone has (15), and after the second the few worth 100.
   = joins other ways to say the same answer. Nothing here is just a list
   of teams, colleges or states: nobody can say which of those is rare. */
const THINGS = `
part of a football field: End zone, Goalpost=Goal posts=Uprights=Field goal | 50-yard line=Midfield=50, Sideline=Sidelines, Yard line=Yard lines, Goal line, Hash marks=Hashes=Hash, Red zone, Grass=Turf | Pylon=Pylons, Crossbar, Bench=Benches, Numbers=Yard numbers, Logo, 20-yard line=20, Lines=Line, 10-yard line | Tunnel, Line of scrimmage, Neutral zone, Backfield, Paint, Corner, Dirt, First down marker=Chains=Down marker, Back line=End line, Coach's box=Coaching box, Restraining line, Goalpost padding=Padding, Rubber pellets=Rubber, Inbounds line, Crown, Sprinklers, Wind ribbons=Ribbons, Field heating=Heating coils, Drainage, Arrows=Arrow ~ Pylon, Hash marks ~ Wind ribbons
a position in football: Quarterback=QB, Running back=RB, Wide receiver=WR=Receiver | Linebacker=LB, Tight end=TE, Kicker=K, Cornerback=CB=Corner, Safety=S, Center=C, Tackle=OT=Offensive tackle, Defensive end=DE, Punter=P, Lineman=Offensive lineman=Defensive lineman, Guard=OG=Offensive guard | Fullback=FB, Defensive tackle=DT, Nose tackle=NT=Nose guard, Long snapper=LS, Slot receiver=Slot, Edge=Edge rusher=Pass rusher, Free safety=FS, Strong safety=SS, Defensive back=DB, Halfback=HB, Left tackle, Right tackle, Middle linebacker=MLB=Mike | Holder, Nickel=Nickelback=Nickel corner, Kick returner=Returner, Punt returner, Outside linebacker=OLB, Inside linebacker=ILB, Left guard, Right guard, Tailback, Flanker, Split end, Gunner, Three technique=3 technique, H-back, Dimeback=Dime, Personal protector=Upback=Up back, Rover, Monster, Wingback, Slotback, Jammer, Will=Weakside linebacker, Sam=Strongside linebacker, X receiver, Z receiver, Scatback, Emergency quarterback, Bandit ~ Long snapper, Punter ~ Personal protector, Emergency quarterback
a football play: Hail Mary, Screen=Screen pass, Play action | Flea flicker, QB sneak=Sneak=Quarterback sneak=Tush push=Brotherly shove, Run, RPO=Run pass option, Draw=Draw play, Slant, Reverse, Jet sweep, Sweep, Field goal, Punt, Blitz, Pass, Handoff | Statue of Liberty, Philly Special, Hook and ladder=Hook and lateral, End around, Counter, Option, Power=Power run, Fake punt, Fake field goal, Halfback pass=HB pass, Onside kick, Bootleg=Naked bootleg, Double reverse, Double pass, Wheel route=Wheel, Go route=Go | Trap, Toss, Dive=HB dive, Zone read=Read option, Four verticals=4 verts=Four verts, Mesh, Triple option, Speed option, Iso=Isolation, Off tackle, Shovel pass, Tunnel screen, Bubble screen, Quarterback kneel=Kneel=Victory formation, Rollout, Inside zone, Outside zone, Stretch=Stretch run, Smash, Curl flats=Curl flat, Sluggo, Drag, Fumblerooski, Swinging gate, Spider 2 Y Banana, Annexation of Puerto Rico, Levels, Duo, Buck sweep, Yankee, Dagger, Wham, Pin and pull, Dropkick=Drop kick, Texas, Fake spike, Student body right, Packers sweep, 65 Toss Power Trap, Hide the ball, Belly, Swing pass, Mills concept=Mills, Music City Miracle, Stick ~ Flea flicker, Philly Special ~ Annexation of Puerto Rico, Spider 2 Y Banana
a route a receiver can run: Slant, Go=Fly=Streak=Go route=9 route, Post | Out, Curl=Hook, Corner=Flag, In=Dig, Hitch, Screen, Comeback, Crosser=Crossing=Cross | Drag, Wheel, Flat, Seam, Fade, Double move | Swing, Angle=Texas, Hitch and go=Sluggo=Slant and go, Out and up, Stick, Whip=Pivot=Return, Option=Choice, Bubble, Stop and go, Post corner, Quick out, Deep out, Skinny post=Glance=Bang 8, Arrow, China, Chair, Shallow, Sail, Jerk, Burst, Over, Bench, Dino, Spot, Zig, Rail, Scat, Banana, Leak, Pick=Rub, Checkdown ~ Hitch, Wheel ~ Banana
someone who has performed at a Super Bowl halftime: Beyoncé=Beyonce, Rihanna, Michael Jackson, Kendrick Lamar | Usher, Bad Bunny, Shakira, Prince, Eminem, Katy Perry, Jennifer Lopez=JLo=J Lo, Janet Jackson, Justin Timberlake, Lady Gaga, Snoop Dogg=Snoop, Dr. Dre, Bruno Mars, The Weeknd, SZA, Maroon 5=Adam Levine | Madonna, Coldplay=Chris Martin, 50 Cent, Mary J. Blige, Black Eyed Peas=Fergie, Paul McCartney, The Rolling Stones=Mick Jagger, U2=Bono, Bruce Springsteen, Travis Scott, Britney Spears, Aerosmith=Steven Tyler, NSYNC, Destiny's Child, Alicia Keys | The Who, Tom Petty, Red Hot Chili Peppers, Missy Elliott, Nelly, Lil Jon, Ludacris, H.E.R., Big Boi, Diana Ross, Stevie Wonder, Kid Rock, P. Diddy=Diddy=Puff Daddy, Lenny Kravitz, Will.i.am, Ricky Martin, Samuel L. Jackson, Serena Williams, J Balvin, Christina Aguilera, Anderson .Paak, Shania Twain, No Doubt=Gwen Stefani, Kelly Rowland, Michelle Williams, Slash, Sting, Phil Collins, Enrique Iglesias, Toni Braxton, Boyz II Men, Smokey Robinson, Queen Latifah, Martha Reeves, The Temptations, The Four Tops, ZZ Top, James Brown, Blues Brothers, Gloria Estefan, New Kids on the Block, Clint Black, Tanya Tucker, Travis Tritt, The Judds, Up with People, Chubby Checker, Elvis Presto, Pete Fountain, George Burns, Mickey Rooney, Big Bad Voodoo Daddy, Savion Glover, Tony Bennett, Patti LaBelle, Carol Channing, Ella Fitzgerald, Andy Williams, Al Hirt, The Rockettes, Grambling State band=Grambling, Mustard ~ Prince, Janet Jackson ~ Up with People, Elvis Presto
someone who has won Super Bowl MVP: Tom Brady, Patrick Mahomes, Jalen Hurts | Peyton Manning, Eli Manning, Nick Foles, Drew Brees, Aaron Rodgers, Cooper Kupp, Joe Montana, Julian Edelman, Von Miller, Jerry Rice, John Elway, Joe Flacco, Emmitt Smith, Troy Aikman, Steve Young, Ray Lewis, Kenneth Walker III=Kenneth Walker | Hines Ward, Kurt Warner, Terrell Davis, Terry Bradshaw, Santonio Holmes, Joe Namath, Bart Starr, Malcolm Smith, Marcus Allen, Roger Staubach, Franco Harris, Lynn Swann, Doug Williams, Phil Simms | Deion Branch, Desmond Howard, Dexter Jackson, Larry Brown, Ottis Anderson, Mark Rypien, John Riggins, Jim Plunkett, Fred Biletnikoff, Larry Csonka, Richard Dent, Len Dawson, Chuck Howley, Jake Scott, Harvey Martin, Randy White ~ Nick Foles, Malcolm Smith ~ Chuck Howley
someone who has won NFL MVP: Patrick Mahomes, Tom Brady, Lamar Jackson, Aaron Rodgers | Peyton Manning, Josh Allen, Matt Ryan, Cam Newton, Matthew Stafford, Adrian Peterson, Brett Favre, LaDainian Tomlinson, Joe Montana, Dan Marino, John Elway, Emmitt Smith, Barry Sanders, Steve Young, Kurt Warner, Jim Brown | Shaun Alexander, Marshall Faulk, Rich Gannon, Steve McNair, Lawrence Taylor, Terrell Davis, Walter Payton, O.J. Simpson=OJ, Thurman Thomas, Johnny Unitas, Terry Bradshaw | Boomer Esiason, Marcus Allen, Ken Stabler, Fran Tarkenton, Earl Campbell, Joe Theismann, Bart Starr, Paul Hornung, Y.A. Tittle, Ken Anderson, Jim Taylor, Brian Sipe, Bert Jones, Mark Moseley, Alan Page, Larry Brown, John Brodie, Roman Gabriel, Earl Morrall, Norm Van Brocklin, Gino Marchetti, Frank Gifford ~ Barry Sanders, Lawrence Taylor ~ Mark Moseley
a Heisman Trophy winner: Joe Burrow, Caleb Williams, Lamar Jackson, Tim Tebow, Johnny Manziel | Kyler Murray, Baker Mayfield, Jayden Daniels, Cam Newton, Travis Hunter, Derrick Henry, Reggie Bush, Jeremiah Smith, Fernando Mendoza, Bryce Young, DeVonta Smith, Marcus Mariota, Jameis Winston, Robert Griffin III=RG3=Robert Griffin, Bo Jackson, Barry Sanders, Mark Ingram, Herschel Walker, O.J. Simpson=OJ | Matt Leinart, Carson Palmer, Sam Bradford, Troy Smith, Ricky Williams, Charles Woodson, Eddie George, Doug Flutie, Tim Brown, Roger Staubach, Tony Dorsett, Marcus Allen, Earl Campbell, Archie Griffin | Eric Crouch, Jason White, Chris Weinke, Ron Dayne, Danny Wuerffel, Desmond Howard, Charlie Ward, Rashaan Salaam, Gino Torretta, Ty Detmer, Andre Ware, Vinny Testaverde, Paul Hornung, Jim Plunkett, Billy Sims, Mike Rozier, George Rogers, Charles White, Steve Spurrier, Johnny Rodgers, John Cappelletti, Pat Sullivan, Steve Owens, Jay Berwanger, Nile Kinnick, Davey O'Brien, Ernie Davis, Billy Cannon, Gary Beban, Mike Garrett, John Huarte, Terry Baker, Joe Bellino, Pete Dawkins, John David Crow, Howard Cassady=Hopalong Cassady, Alan Ameche, Johnny Lattner=John Lattner, Billy Vessels, Dick Kazmaier, Vic Janowicz, Leon Hart, Doak Walker, Johnny Lujack, Glenn Davis, Doc Blanchard, Les Horvath, Angelo Bertelli, Frank Sinkwich, Bruce Smith, Tom Harmon, Clint Frank, Larry Kelley ~ Tim Tebow, Bo Jackson ~ Jay Berwanger, Charlie Ward
a head coach who has won a Super Bowl: Bill Belichick, Andy Reid | Sean McVay, Nick Sirianni, Mike Tomlin, Pete Carroll, John Harbaugh, Sean Payton, Mike McCarthy, Tom Coughlin, Vince Lombardi, Doug Pederson, Bruce Arians, Tony Dungy, Mike Macdonald | Bill Parcells, Jon Gruden, Bill Cowher, Jimmy Johnson, Don Shula, Tom Landry, Bill Walsh, Mike Ditka, John Madden, Mike Shanahan, Joe Gibbs, Chuck Noll | Brian Billick, Dick Vermeil, Gary Kubiak, Mike Holmgren, Barry Switzer, George Seifert, Hank Stram, Tom Flores, Weeb Ewbank, Don McCafferty ~ Doug Pederson, John Madden ~ Don McCafferty
a football movie: Remember the Titans, The Blind Side, Rudy | Friday Night Lights, The Longest Yard, The Waterboy, Any Given Sunday, Varsity Blues, The Replacements, Little Giants, We Are Marshall, Invincible, Jerry Maguire, Draft Day, Concussion | Gridiron Gang, Necessary Roughness, Brian's Song, Radio, Leatherheads, When the Game Stands Tall, American Underdog, 80 for Brady, The Express, The Game Plan, Home Team, Silver Linings Playbook, Ace Ventura=Ace Ventura Pet Detective, Safety, Him | Wildcats, Semi-Tough, All the Right Moves, North Dallas Forty, Heaven Can Wait, Undefeated, Black Sunday, The Program, Facing the Giants, Woodlawn, Greater, Big Fan, The Comebacks, The Last Boy Scout, Air Bud: Golden Receiver=Golden Receiver, Two for the Money, 12 Mighty Orphans, Possums, Underdogs=The Underdoggs, Paper Lion, 23 Blast, Horse Feathers, The Freshman, Knute Rockne All American, Number One, The Best of Times, Gus, School Ties, Lucas, MASH=M*A*S*H, Johnny Be Good, Quarterback Princess, The Slaughter Rule, Second String, Touchback, National Champions, Everybody's All-American, Jim Thorpe All-American, The Junction Boys, Crazylegs, Trouble Along the Way, My All American ~ The Waterboy, Ace Ventura ~ Horse Feathers, Gus
a stat you would see in a box score: Touchdowns=TDs, Yards, Interceptions=INTs=Picks | Sacks, Completions, Receptions=Catches, Passing yards, Rushing yards, Tackles, Fumbles, Carries=Rushing attempts, Attempts=Pass attempts, Points=Score, Receiving yards, Targets, First downs, Field goals, Penalties, Turnovers | Time of possession, Passer rating=Quarterback rating=Rating, Punts, Completion percentage, Third down conversions=Third down percentage=3rd downs, QBR=Total QBR, Yards per carry=YPC, Forced fumbles, Passes defended=Pass breakups=PBU, Tackles for loss=TFL, Extra points=XP, Penalty yards, Total yards | QB hits=Quarterback hits, Yards per catch=Yards per reception, Return yards, Kick returns, Punt returns, Solo tackles, Assisted tackles=Assists, Fumble recoveries, Safeties=Safety, Red zone, Fourth down conversions=4th downs, Longest play=Long, Two-point conversions, Yards per attempt, Total plays=Plays, Punt average, Fumbles lost, Drives, Average, Touchbacks, Inside the 20, Net punting=Net yards, Sack yards lost=Yards lost, Snap counts=Snaps, Attendance, Yards after catch=YAC, Goal to go, Defensive touchdowns, Longest field goal, Kick return average, Blocked kicks, Yards per play, Officials, Scoring drives ~ Punts, Time of possession ~ Blocked kicks
an NFL announcer or TV analyst: Tony Romo, Tom Brady, Troy Aikman, Joe Buck | Cris Collinsworth, Al Michaels, Jim Nantz, John Madden, Michael Strahan, Mike Tirico, Erin Andrews, Greg Olsen, Terry Bradshaw, Howie Long, Stephen A. Smith, Pat McAfee, Peyton Manning, Eli Manning, Kevin Burkhardt, Shannon Sharpe | Kirk Herbstreit, Jimmy Johnson, Jon Gruden, Chris Berman, Pat Summerall, Bob Costas, Howard Cosell, Rich Eisen, Scott Hanson, Adam Schefter, Kurt Warner, J.J. Watt, Boomer Esiason, Randy Moss, Ryan Clark, Rob Gronkowski, Jason Kelce, Deion Sanders, Rex Ryan, Skip Bayless, Marcus Spears | Kay Adams, Ian Rapoport, Ian Eagle, Booger McFarland, Pam Oliver, Kevin Harlan, Dick Enberg, Phil Simms, Daryl Johnston=Moose Johnston, Dan Dierdorf, Frank Gifford, Mark Sanchez, Charissa Thompson, Tracy Wolfson, Melissa Stark, Joe Davis, Nate Burleson, James Brown, Curt Menefee, Kenny Albert, Jonathan Vilma, Trent Green, Louis Riddick, Mina Kimes, Lisa Salters, Laura Rutledge, Bill Cowher, Tony Dungy, Rodney Harrison, Chris Simms, Maria Taylor, Drew Brees, Richard Sherman, Ryan Fitzpatrick, Andrew Whitworth, Tedy Bruschi, Mike Greenberg, Dan Orlovsky, Kyle Brandt, Jay Glazer, Tom Rinaldi, Robert Griffin III=RG3, Andrew Siciliano, Adam Archuleta, Brian Griese, Colleen Wolfe, Kristina Pink, Adam Amin, Keith Jackson, Curt Gowdy, Ray Scott, Merlin Olsen, Myron Cope, Dennis Miller, Paul Maguire, Dick Stockton, Verne Lundquist, Beth Mowins, Spero Dedes, Andrew Catalon, Tony Kornheiser, Don Meredith, Dan Fouts, Tim Ryan, Charles Davis, James Lofton, Tiki Barber, Jason McCourty, Ross Tucker, Chris Myers, Suzy Kolber, Michele Tafoya, Aditi Kinkhabwala, Evan Washburn, Jenny Taft, Merril Hoge, Ron Jaworski, Tom Jackson, Irv Cross, Phyllis George, Brent Musburger, Jimmy the Greek, Hank Stram, Bill Walton ~ John Madden, Tony Romo ~ Dennis Miller
a football trophy or award: Lombardi Trophy=Vince Lombardi Trophy=Super Bowl trophy, Heisman=Heisman Trophy, MVP=Most Valuable Player | Rookie of the Year=Offensive rookie of the year=Defensive rookie of the year, Super Bowl MVP, Walter Payton Man of the Year=Man of the Year, Defensive Player of the Year=DPOY, Offensive Player of the Year=OPOY, Comeback Player of the Year, Coach of the Year, Super Bowl ring=Ring, Pro Bowl | All-Pro, Lamar Hunt Trophy=AFC Championship trophy, George Halas Trophy=Halas trophy=NFC Championship trophy, Biletnikoff Award=Biletnikoff, Butkus Award=Butkus, Doak Walker Award=Doak Walker, Davey O'Brien Award=Davey O'Brien, Hall of Fame, All-American, National championship trophy, Player of the Week | Outland Trophy=Outland, Maxwell Award=Maxwell, Bronko Nagurski Trophy=Nagurski, Chuck Bednarik Award=Bednarik, Jim Thorpe Award=Thorpe, Lou Groza Award=Groza, Ray Guy Award=Ray Guy, John Mackey Award=Mackey, Commander-in-Chief's Trophy=Commander in Chief, Paul Bunyan's Axe=Paul Bunyan Axe, Protector of the Year, Assistant Coach of the Year, Executive of the Year, Art Rooney Award=Art Rooney Sportsmanship, Little Brown Jug, Pro Bowl MVP, Old Oaken Bucket, Rimington Trophy=Rimington, Broyles Award=Broyles, Burlsworth Trophy=Burlsworth, Johnny Unitas Golden Arm=Golden Arm, Manning Award, Joe Moore Award=Joe Moore, Paul Hornung Award=Paul Hornung, Jet Award, Ted Hendricks Award, Bert Bell Award, Floyd of Rosedale, Egg Bowl trophy=Golden Egg, Old Brass Spittoon, Territorial Cup, Walter Camp Award=Walter Camp, Eddie Robinson Award, Iron Skillet, Ed Block Courage Award=Ed Block, Deacon Jones Award, Jim Brown Award, Slab of Bacon, Jeweled Shillelagh, Keg of Nails, Golden Boot, Land of Lincoln Trophy ~ Heisman, Hall of Fame ~ Floyd of Rosedale, Slab of Bacon, Old Brass Spittoon
an NFL player's nickname: Megatron, Prime Time=Primetime=Neon Deion, Beast Mode, Gronk | TB12=The GOAT=GOAT, King Henry, Sweetness, The Bus, OBJ, The Refrigerator=The Fridge=Refrigerator, Joe Cool, Mean Joe, Ochocinco=Chad Ochocinco=Ocho Cinco, Honey Badger, The Sheriff, Cheetah, CMC, Big Ben, Broadway Joe | Matty Ice, Fitzmagic, Danny Dimes, Minister of Defense, The Juice, Revis Island, The Playmaker, Nuk, Hollywood, LT, AD=All Day, CeeDee, Joe Shiesty=Joe Brrr, Tank, Snacks, Pacman, Captain America, Cadillac, Boomer, Scary Terry, Sauce, Bo Knows, The Gunslinger, Deebo, Hitman | Night Train, Toe=The Toe, Minshew Mania, Bullet Bob, The Assassin, White Shoes, Ironhead, The Snake, Sugar, The Tyler Rose=Tyler Rose, Slash, Too Tall, Hacksaw, Iron Mike, Mr. Irrelevant, Kong, The Edge, Superman, The Freak, Dirty Dan, Big Play Slay, Golden Boy, Jackpot, Meast, The Nigerian Nightmare=Nigerian Nightmare, The Comeback Kid, Captain Comeback, The Kansas Comet, Flash, Bam, Hollywood Brown, Playoff Lenny, Legatron, Crazylegs=Crazy Legs, Galloping Ghost=The Galloping Ghost, Manster, Concrete Charlie, The Stork=The Mad Stork=Mad Stork, The Intimidator, Dr. Doom, Secretary of Defense, Mercury, Deacon, Whizzer, Big Daddy, The Hogs, Bambi, Marion the Barbarian=The Barbarian, Dirty Waters, Smurf, Jaws, The Golden Greek, Slingin' Sammy=Slinging Sammy, Red, Papa Bear, Johnny Blood, Ghost to the Post, Touchdown Tommy, Bubba, The Hammer, Kick Em Jesse, He Hate Me, Automatic Otto, Fast Freddie, The Throwin' Samoan=Throwin Samoan, Bullet Bill ~ Ochocinco, The Refrigerator ~ Crazylegs, White Shoes, Concrete Charlie
someone who owns or has owned an NFL team: Jerry Jones, Robert Kraft | Al Davis, Mark Davis, Dan Snyder, Clark Hunt, Stan Kroenke, Stephen Ross, Jimmy Haslam, Jeffrey Lurie, Arthur Blank, Woody Johnson, Art Rooney=Rooney=Dan Rooney=Art Rooney II, John Mara=Wellington Mara=Mara, Tom Brady, Jim Irsay | David Tepper, Terry Pegula, Shad Khan, Mike Brown=Paul Brown, Josh Harris, George Halas, Magic Johnson, Gayle Benson, Virginia McCaskey=McCaskey=George McCaskey, Dean Spanos=Alex Spanos=Spanos, Jed York, Paul Allen, Jody Allen, Green Bay=The fans=City of Green Bay | Steve Bisciotti, Zygi Wilf=Wilf=Mark Wilf, Michael Bidwill=Bidwill=Bill Bidwill, Amy Adams Strunk, Cal McNair=Bob McNair, Sheila Ford Hamp=Sheila Hamp, Bryan Glazer=Glazer=Malcolm Glazer=Joel Glazer, Rob Walton, Steve Tisch, Tom Benson, Art Modell, Bud Adams, Lamar Hunt, Ralph Wilson, Jerry Richardson, Pat Bowlen, William Clay Ford=Bill Ford=Martha Ford, Curly Lambeau, Carlie Irsay-Gordon=Carlie Irsay, Robert Irsay, Jack Kent Cooke, Eddie DeBartolo=Eddie DeBartolo Jr., Georgia Frontiere, Red McCombs, Condoleezza Rice, Greg Penner, Mellody Hobson=Melody Hobson, Lewis Hamilton, Clint Murchison, Leon Hess, Victor Kiam, Norman Braman, Leonard Tose, Billy Sullivan, James Orthwein, Randy Lerner, Wayne Huizenga, Joe Robbie, Ken Behring, Hugh Culverhouse, Wayne Weaver, Carroll Rosenbloom, George Preston Marshall, Rankin Smith, Edgar Kaiser, John Mecom, Serena Williams, Venus Williams, Marc Anthony, Gloria Estefan, Bert Bell, Tim Mara, Edward Bennett Williams, Barron Hilton, Gene Klein ~ Green Bay, Magic Johnson ~ Condoleezza Rice, Lewis Hamilton
a famous NFL defense, unit or group: Legion of Boom=LOB, Steel Curtain, Greatest Show on Turf | Monsters of the Midway, 85 Bears=1985 Bears, Purple People Eaters, No Fly Zone, Doomsday Defense=Doomsday, The Triplets=Triplets, Bills Mafia | Fearsome Foursome, The Hogs=Hogs, Orange Crush, Sacksonville, Killer Bees=Killer B's, Air Coryell, Gang Green, 2000 Ravens, New York Sack Exchange=Sack Exchange, America's Team, West Coast Offense | No-Name Defense=No Name Defense, Dome Patrol, Big Blue Wrecking Crew=Big Blue, Electric Company, 46 defense, Cardiac Cards, Run and Shoot, Over the Hill Gang=Over-the-Hill Gang, The Smurfs=Fun Bunch=The Fun Bunch, The Posse=Posse, Soul Patrol, Grits Blitz=Gritz Blitz, Crunch Bunch, Million Dollar Backfield, Cardiac Cats, Three Amigos, Seven Blocks of Granite, Four Horsemen, Junkyard Dogs, Luv Ya Blue, Thunder and Lightning, Earth Wind and Fire, Smash and Dash ~ Legion of Boom, Bills Mafia ~ Over the Hill Gang, Electric Company
a football league other than the NFL: XFL, USFL, College football=NCAA=College | CFL=Canadian Football League, UFL=United Football League, AFL=American Football League, Arena League=Arena Football League=Arena football | NFL Europe=NFL Europa, AAF=Alliance of American Football, Flag football=Flag football league, High school football=High school, Pop Warner, Fantasy football=Fantasy | WFL=World Football League, AAFC=All-America Football Conference, Lingerie Football League=LFL=Legends Football League, IFL=Indoor Football League, SEC, Big Ten, ACC, Big 12, World League=World League of American Football=WLAF, Women's Football Alliance=WFA, European League of Football=ELF, Fan Controlled Football=FCF, X-League=X League, The Spring League=Spring League, AF2, FXFL, Regional Football League, German Football League=GFL, A7FL, Continental Football League, NAIA, LFA=Liga de Fútbol Americano, National Arena League, Major League Football, Pac-12, Ivy League, BAFA ~ Pop Warner, XFL ~ Lingerie Football League
a college football bowl game: Rose Bowl, Sugar Bowl, Orange Bowl | Cotton Bowl, Fiesta Bowl, Peach Bowl, Pop-Tarts Bowl=Pop Tarts Bowl, Super Bowl | Citrus Bowl, Gator Bowl, Alamo Bowl, Sun Bowl, Liberty Bowl, Holiday Bowl, Outback Bowl=ReliaQuest Bowl, Duke's Mayo Bowl=Mayo Bowl, Las Vegas Bowl, Music City Bowl, Famous Idaho Potato Bowl=Potato Bowl, Pinstripe Bowl, Texas Bowl | Military Bowl, Independence Bowl, Hawaii Bowl, Birmingham Bowl, Armed Forces Bowl, New Orleans Bowl, New Mexico Bowl, Cure Bowl, Boca Raton Bowl, Frisco Bowl, Camellia Bowl, Myrtle Beach Bowl, Bahamas Bowl, Fenway Bowl, First Responder Bowl, Quick Lane Bowl=GameAbove Sports Bowl, Cheez-It Bowl=Cheez It Bowl, Arizona Bowl=Snoop Dogg Arizona Bowl, LA Bowl, Salute to Veterans Bowl, Gasparilla Bowl, Bluebonnet Bowl, Poinsettia Bowl, Humanitarian Bowl, Beef O'Brady's Bowl, Little Caesars Pizza Bowl=Pizza Bowl, Meineke Car Care Bowl, Capital One Bowl, Emerald Bowl, Belk Bowl, Freedom Bowl, Aloha Bowl, Motor City Bowl, GoDaddy Bowl, Blockbuster Bowl, Raisin Bowl, Celebration Bowl, Rate Bowl, Senior Bowl ~ Pop-Tarts Bowl, Duke's Mayo Bowl ~ Bacardi Bowl, Galleryfurniture.com Bowl, Poulan Weed Eater Independence Bowl, Salad Bowl
a piece of football equipment: Helmet, Shoulder pads=Pads, Cleats=Shoes=Boots | Gloves, Jersey=Uniform, Football=Ball, Pants, Kicking tee=Tee, Face mask=Facemask, Chin strap=Chinstrap | Thigh pads, Knee pads, Visor=Eye shield, Girdle, Towel, Goalpost=Goal posts, Tackling dummy=Dummy, Down marker=Chains=First down chains, Pylon | Wristband=Playbook wristband=Wrist coach, Arm sleeve=Sleeves, Hip pads, Tailbone pad=Tail pad, Rib protector=Rib pads=Flak jacket, Neck roll=Neck collar=Cowboy collar, Back plate=Back pad, Elbow pads=Arm pads, Guardian cap, Hand warmer=Hand muff, Headset, Blocking sled=Sled, Kicking net, Jugs machine=Ball machine, Socks, Ankle brace=Ankle tape, Penalty flag=Flag, Whistle, Undershirt=Compression shirt ~ Mouthguard=Mouthpiece=Mouth guard, Cup=Jockstrap=Jock ~ Stickum
a football formation or coverage: Shotgun=Gun, I formation=I form=Power I, Cover 2=Cover two | Man coverage=Man to man=Cover 1=Cover one=Man, Zone=Zone coverage, Cover 3=Cover three, Nickel, 4-3=43 defense=Four three, 3-4=34 defense=Three four, Goal line=Goalline, Singleback=Single back=Ace, Empty=Empty backfield=Five wide | Dime, Pistol, Cover 4=Quarters=Cover four, Trips=Trips right=Trips left, Spread, Cover 0=Cover zero=Zero blitz, Blitz=All out blitz, Bunch, Under center, Press=Press coverage=Bump and run, Split back=Pro set=Split backs | Tampa 2=Tampa two, 46=46 defense=Bear defense=Bear front, Quarter, Cover 6=Cover six, Wishbone, Wing T, Double wing, Jumbo=Heavy, Flexbone=Triple option, Two-man under=2 man under=Cover 2 man=Two man, Big nickel, 5-2=52 defense=Five two, Prevent, Robber, 6-1, Single wing, Offset I, Maryland I, Full house=T formation, 4-4, 3-3-5, 4-2-5 ~ Victory=Victory formation=Kneel, Wildcat ~ Swinging gate
a football video game: Madden=Madden NFL=EA Madden, NFL Blitz=Blitz, NCAA Football=College Football 25=College Football 26=EA College Football=College Football=NCAA 14 | Tecmo Bowl=Tecmo Super Bowl=Super Tecmo Bowl, NFL Street, Retro Bowl, NFL 2K=NFL 2K5=ESPN NFL 2K5=2K5, Mutant League Football=Mutant Football League | NFL Fever=NFL Fever 2003, NFL GameDay=GameDay, Football Manager=Front Office Football=Football GM, All-Pro Football 2K8=All Pro Football, Axis Football, Maximum Football=Doug Flutie Maximum Football, Quarterback Club=NFL Quarterback Club, Joe Montana Football=Joe Montana Sportstalk Football, NFL Head Coach=Head Coach, Fantasy football=Fantasy | Blitz The League, Troy Aikman NFL Football, Emmitt Smith Football, John Elway's Quarterback, Capcom's MVP Football=MVP Football, Sterling Sharpe End 2 End=Sterling Sharpe, NFL Xtreme, Football Heroes, Electric football, Wild Card Football, Sunday Rivals, NFL Rivals, NFL Pro Era=Pro Era, Red Zone Rush ~ Backyard Football ~ 10-Yard Fight, Jerry Rice and Nitus' Dog Football
a call an NFL referee makes with hand signals: Touchdown, First down, Holding, False start | Incomplete pass=Incomplete=Incompletion, Pass interference=PI=Defensive pass interference=Offensive pass interference, Offside=Offsides=Neutral zone infraction, Field goal=Field goal good=It's good=Good, No good=Missed field goal, Unsportsmanlike conduct, Personal foul, Unnecessary roughness, Face mask=Facemask, Roughing the passer=Roughing, Penalty=Flag, Fumble=Ball direction=Change of possession, Interception | Delay of game, Illegal motion, Intentional grounding=Grounding, Touchback, Too many men=Too many men on the field=12 men, Horse collar=Horse collar tackle, Penalty declined=Declined=No penalty=No play, Ineligible man downfield=Ineligible receiver, Block in the back=Illegal block in the back, Fourth down, Dead ball, Illegal use of hands=Hands to the face=Illegal hands to the face, Start the clock=Clock runs=Wind the clock, Roughing the kicker=Running into the kicker, Illegal formation, Illegal substitution, Encroachment, Taunting, Chop block=Illegal cut=Cut block, Blindside block, Crackback block, Extra point, Two-point conversion, Stop the clock, Out of bounds=Out of bounds catch, Clipping, Illegal forward pass, Replay=Official review=Challenge | Loss of down, Tripping, Illegal touching, Illegal contact, Helping the runner=Pushing the runner, Reset the play clock=Reset the clock, Ejection=Disqualification=Player ejected, Uncatchable pass=Uncatchable, Illegal shift ~ Safety, Timeout ~ Tipped pass=Ball touched=Touched pass, Juggled pass=Bobbled pass=Juggled out of bounds
a way a football play can end: Touchdown, Tackle=Tackled=Getting tackled, Incomplete pass=Incomplete=Incompletion, Out of bounds=Run out of bounds=Step out of bounds | Sack, Interception=Pick=Intercepted, Fumble, Field goal, Kneel=Kneel down=Take a knee=Quarterback kneel, Spike=Spike the ball, Slide=Quarterback slide, Penalty=Flag, Whistle, Safety, First down, Turnover, Dropped pass=Drop, Punt | Touchback, Extra point, Two-point conversion, Throwaway=Throw it away, Missed field goal, Down by contact=Knee down=Knee touches, Fumble recovery=Recovered fumble=Fall on the ball, Pass breakup=Batted pass=Swatted pass=Tipped pass, Overthrow, Blocked kick=Blocked field goal=Blocked punt, Pick six, False start, Tackle for loss, Push out of bounds=Pushed out, Dive, Downed punt=Downing a punt, Injury, Delay of game, Gives himself up=Giving yourself up, Timeout, Clock runs out=Time runs out=Time expires=End of the half | Forward progress=Forward progress stopped, Helmet comes off=Lost helmet=Helmet falls off, Inadvertent whistle=Accidental whistle=Early whistle, Muffed punt=Muff, Intentional grounding, Backward pass out of bounds=Lateral out of bounds ~ Fair catch, Turnover on downs ~ Ball hits the scoreboard=Hits the video board=Hits the jumbotron=Hits the skycam=Hits a camera, Fumble out of the end zone=Fumble through the end zone
a kind of kick in football: Field goal, Punt, Kickoff=Kick off, Extra point=PAT=Point after | Blocked kick, Game winner=Game-winning kick, Fake punt=Fake kick, Fake field goal, Missed kick=Shank, Long field goal=Long kick, Short kick=Chip shot, Touchback, Icing the kicker=Iced kick, High kick=Hang time | Pooch kick=Pooch punt=Pooch, Soccer-style kick=Soccer style=Sidewinder, Free kick=Safety kick=Safety punt, Coffin corner=Coffin corner punt, Sky kick, Line drive=Line drive kick, Corner kick=Directional kick=Angled kick, Doink=Off the upright, End over end, Return kick=Punt return, Spiral punt, Ground kick=Bouncing kick=Dribble kick=Worm burner | Drop kick=Dropkick, Quick kick, Rugby punt=Rugby kick=Rugby style, Knuckleball=Knuckleball punt, Barefoot kick=Barefoot, Banana kick=Aussie punt=Australian punt=Drop punt ~ Onside kick, Squib kick=Squib ~ Fair catch kick, Toe kick=Straight-on kick=Toe punch=Straight ahead kick
a kind of pass in football: Hail Mary, Spiral=Perfect spiral, Screen=Screen pass, Deep ball=Bomb=Deep pass=Long pass=Deep | Lateral=Backward pass=Back pass, Short pass, Slant, Fade=Fade route, Bullet=Dart=Laser=Rope=Frozen rope, Lob=Lob pass=Floater, Play action, Forward pass, Touchdown pass, Checkdown=Dump off=Check down, Pitch=Toss=Option pitch, Interception, Incomplete pass, Quick pass | Back shoulder throw=Back shoulder=Back shoulder fade, Sidearm=Side arm, Underhand=Underhand pass, Flea flicker, Throwaway, Swing pass, Dime, Duck=Wounded duck=Wobbler, Bubble screen, Rainbow=Moon ball=Teardrop, RPO, Double pass, Halfback pass=HB pass=Running back pass, Spike, Pump fake, Rollout=Throw on the run=On the run, Over the middle=Crossing=Crosser, Out, Curl, Post, Corner, Seam, Wheel, Go=Streak=Fly, Hook and ladder=Hook and lateral, Philly Special, Tipped pass, Tight window, Bootleg, Tunnel screen, Hitch, Drag, Overhand, One-handed | Jump pass=Jump throw, Left-handed pass=Off-hand pass=Left handed=Lefty=Opposite hand, Behind the back=Behind-the-back pass, Tap pass=Touch pass=Jet pass=Push pass, Hospital ball=Hospital pass, Two-handed pass=Two handed=Chest pass ~ Shovel pass=Shuffle pass, No-look pass=No look ~ Pass to himself=Pass to yourself=Throw to yourself=Catch your own pass, Alley-oop=Alley oop
something a quarterback can do wrong: Throw an interception=Interception=Pick=Throw a pick, Fumble=Fumble the ball, Get sacked=Sack=Take a sack | Overthrow=Throw it too high=Throw too high=Overthrow a receiver, Underthrow, Miss an open receiver=Miss an open man=Not see an open receiver, Hold the ball too long=Hold on to the ball=Hold the ball, Throw a pick six=Pick six, Delay of game, Intentional grounding=Grounding, Incomplete pass=Throw an incompletion=Incompletion, Throw into coverage=Double coverage=Force a throw=Triple coverage, Bad read=Wrong read=Misread the defense, Bad decision, Bad pass=Bad throw=Inaccurate pass, Throw to the wrong team, False start | Strip sack=Get strip sacked, Safety=Take a safety, Burn a timeout=Waste a timeout, Call the wrong play=Wrong play=Bad play call=Bad audible, Botched handoff=Bad handoff=Miss a handoff, Slide too early=Slide short of the first down=Slide short, Slide late=Slide head first, Panic=Happy feet=Leave the pocket too early, Get hurt=Injury, Botched snap=Drop the snap=Fumble the snap=Mishandle the snap=Bad snap, Throw too hard, Throw behind the receiver, Throw off his back foot=Back foot=Throw across his body, Miss the blitz=Not see the blitz, Bad clock management=Run out of time=Waste time, Choke=Crack under pressure, Get benched, Trip=Fall down, Bad footwork=Bad mechanics, Not throw it away, Run backwards=Lose yards, Bobble the ball, Run instead of pass=Scramble too much, Late throw=Throw late, Kneel too early, Throw it to a lineman, Lose, Wrong formation, Throw it out of bounds on fourth down, Get a pass batted down=Batted pass=Tipped pass, Take too many hits, Turnover on downs, Trash talk=Taunting=Unsportsmanlike conduct | Throw past the line of scrimmage=Cross the line of scrimmage=Illegal forward pass, Hospital ball=Lead his receiver into a hit, Spike it on fourth down=Spike on fourth down, Forget what down it is=Lose track of downs=Forget the down, Throw a pass backwards=Throw it backwards=Backward pass ~ Butt fumble, Stare down a receiver=Stare down=Lock on to a receiver=Telegraph a pass ~ Run out of the end zone=Step out of the end zone=Run out the back of the end zone
an event on the NFL calendar: Super Bowl, Draft=NFL Draft, Playoffs=Postseason | Training camp, Combine=NFL Combine=Scouting combine, Free agency, Thanksgiving=Thanksgiving games=Thanksgiving football, Trade deadline, Pro Bowl=Pro Bowl Games, Preseason=Preseason games, Kickoff=Week 1=Opening night=Kickoff game=Opening day=Season opener, Wild card weekend=Wild card=Wildcard round, Bye week=Bye, Conference championships=AFC Championship=NFC Championship=Championship Sunday, Christmas games=Christmas, Regular season, Monday Night Football, Sunday Night Football, Thursday Night Football | OTAs=Organized team activities, Minicamp=Mandatory minicamp, Hall of Fame Game=HOF game, Schedule release, NFL Honors=MVP award=Awards, Divisional round=Divisional weekend, Cutdown day=Cut day=Roster cuts=Final cuts, Franchise tag deadline=Franchise tag, Hall of Fame induction=Hall of Fame enshrinement=Hall of Fame, Rookie minicamp=Rookie camp, Senior Bowl, Pro day=Pro days, International games=London game=Germany game, Super Bowl parade=Parade, Black Friday game, Offseason, Week 18=Last game=Final week, Media day=Super Bowl opening night, Voluntary workouts=Offseason workouts, Joint practices, Waiver deadline=Waivers, Mock draft, New Year's games, Salute to Service, Rivalry week, Undrafted free agency | Black Monday, New league year=League new year, Owners meetings=League meetings=Annual meeting, East-West Shrine Bowl=Shrine Bowl=Shrine Game, Fifth-year option deadline=Fifth-year option, Compensatory picks=Compensatory pick announcement, My Cause My Cleats=Cleats week ~ Hall of Fame Game, Schedule release ~ Supplemental draft, Legal tampering period=Legal tampering=Tampering period=Tampering=Negotiating window
a famous football play or game with a nickname: Immaculate Reception, Philly Special=Philly Philly, Helmet Catch=David Tyree catch, Butt Fumble | The Catch, Minneapolis Miracle=Minnesota Miracle=Stefon Diggs catch, Music City Miracle, Hail Mary, Beast Quake=Beastquake=Marshawn Lynch run, Tuck Rule=Tuck Rule Game, Ice Bowl, Wide Right, 28-3=28 to 3, Malcolm Butler interception=Butler interception=The Interception, Miami Miracle, Double Doink, Miracle at the Meadowlands=Miracle at the New Meadowlands, Kick Six, Tush push=Brotherly shove | The Drive, The Fumble, Fail Mary, Dez Caught It=Dez Bryant catch=Dez no catch, 13 Seconds, Odell catch=OBJ catch=Odell Beckham catch=One-handed catch, The Comeback, One Yard Short=The Tackle=The Longest Yard, Deflategate=Deflategate game, Hail Murray, Mile High Miracle, Miracle in Motown, NOLA No-Call=No call=Saints no call=The no call, Snow Bowl, Blackout Bowl=Blackout game=The blackout, The Play, Wide Left, Toe Tap=Santonio Holmes catch, Bounty Bowl, Seahawks goal line interception, Miracle at Michigan, Game of the Century, Statue of Liberty play=Boise State Statue of Liberty, Prayer at Jordan-Hare, Super Bowl Shuffle, Mud Bowl, The Block, The Miracle | Sea of Hands, Ghost to the Post, Fog Bowl, Red Right 88, Epic in Miami, Freezer Bowl, Greatest Game Ever Played=The Greatest Game, River City Relay, Body Bag Game, Bottlegate, Monday Night Miracle, Heidi Game=Heidi Bowl=Heidi ~ Holy Roller, Heisman pose ~ Snowplow Game=Snow plow game, Sneakers Game
a way an NFL player joins or leaves a team: Trade=Traded=Get traded, Draft=Drafted=Get drafted, Free agency=Sign as a free agent=Free agent, Cut=Released=Get cut=Release, Retire=Retirement | Waivers=Waived=Claimed off waivers=Waiver claim, Undrafted free agent=Undrafted=UDFA, Franchise tag=Tagged, Contract expires=Contract ends=Contract runs out, Practice squad, Injury=Injured reserve=IR=Get hurt, Suspended=Suspension=Banned, Sign a contract=Sign=Signing=New contract, Fired, Quit | Tryout=Workout, Holdout=Hold out, Transition tag, Called up from the practice squad=Elevated=Promoted, Come out of retirement=Unretire, Request a trade=Demand a trade=Trade request, Extension=Re-sign=Contract extension, Training camp invite=Training camp cut, PUP list=Physically unable to perform, June 1 cut=Post-June 1 cut, Option declined=Team option, Traded for a draft pick, Failed physical, Salary cap cut=Cap casualty, Arrested=Jail, Walk-on, Rookie camp tryout, Signed from another league=From the UFL=From the CFL, Change sports, Contract restructure, Waived injured | Supplemental draft, Offer sheet=Restricted free agent=Restricted free agency, International Player Pathway=International pathway, One-day contract=One day contract, Injury settlement, Commissioner's exempt list=Exempt list, Signed off another practice squad=Poached from a practice squad=Practice squad poaching ~ Franchise tag, Practice squad ~ Expansion draft, Poison pill=Poison pill contract
a football tradition: Lambeau Leap, Terrible Towel=Terrible Towels, Tailgating=Tailgate, Thanksgiving games=Thanksgiving football=Thanksgiving | Gatorade bath=Gatorade shower=Gatorade dump=Gatorade, Halftime show, Coin toss=Coin flip, National anthem, Cheesehead=Cheeseheads=Cheese hats, Skol chant=Skol, Tomahawk chop, Jumping through tables=Breaking tables=Table smashing=Bills tables, Dawg Pound, Homecoming, Marching band=Band, Cheerleaders, Super Bowl party=Super Bowl, Army-Navy game, Flyover, 12th Man=Twelfth man, Fight song, Handshake=Postgame handshake, Jump Around, Fly Eagles Fly=Eagles chant=E-A-G-L-E-S, Super Bowl parade=Parade, Spiking the ball=Touchdown spike, Touchdown celebration, Mascots | Who Dey=Who Dey chant, Who Dat=Who Dat chant, Running out of the tunnel=Tunnel run=Player introductions, Black Hole, Enter Sandman, Jersey swap, White Out=Penn State white out, Bowl games, Rivalry games=Rivalry week, Turkey leg=Thanksgiving turkey leg, Going to Disney World=Disney World, J-E-T-S=Jets chant, Pirate ship cannons=Cannons=Cannon, Senior night=Senior day, Super Bowl rings, Mr. Irrelevant, Gold jacket, Cowbells=Cowbell, Toomer's Corner=Toomers Corner rolling the trees, Midnight Yell, Renegade=Playing Renegade, Friday night lights, Monday Night Football, Fireworks, The wave, Facing the crowd, Rushing the field=Storming the field, Pregame huddle, Prayer circle, Helmet stickers, Face paint=Painting your face, Tearing down the goalposts=Goalposts, Draft hat=Draft hug, Snowball throwing, Snow games, The Grove, Powder puff=Turkey bowl, Fantasy draft, Watching the Lions, Sideline chant, Rose Bowl parade=Rose Parade, Hook em horns=Horns up, Roll Tide | War Eagle flight=War Eagle=Eagle flight, Ralphie=Ralphie run=Ralphie the Buffalo, Iowa Wave, Planting the spear=Chief Osceola=Osceola and Renegade, Play Like a Champion Today=Play Like a Champion sign, Sooner Schooner, Vol Navy, Script Ohio=Dotting the i ~ Terrible Towel, Mr. Irrelevant ~ Howard's Rock=Clemson rock=Touching the rock=Rubbing the rock, Gjallarhorn=Vikings horn=Blowing the horn
a way to get past a tackler: Juke=Juke move=Juke him, Stiff arm=Stiff-arm=Straight arm, Spin move=Spin | Hurdle=Hurdle him=Jump over him=Leap=Jump, Truck=Run him over=Truck stick=Truck him=Run through him, Outrun him=Speed=Run faster=Run, Cut=Cutback=Cut back, Dodge=Sidestep=Side step, Follow a blocker=Block=Get a block=Use a blocker, Dive, Fake him out=Fake=Head fake, Break the tackle=Break a tackle | Stutter step, Lower the shoulder=Lower your shoulder=Shoulder, Hesitation=Hesi=Hesitate, Duck=Duck under=Get low, High step, Push him=Shove, Change direction, Jump cut, Ankle breaker=Break his ankles, Lateral=Pitch it=Pass it, Pump fake, Shake=Shake him=Shake and bake, Keep your legs moving=Leg drive=Churn your legs, Crossover, Zigzag=Zig zag, Drag him=Carry him, Run around him, Stop and go=Change of pace, Slip away=Wiggle, Use the sideline=Run out of bounds, Roll off him, Slide, Swim move, Rip move, Throw the ball=Throw it, Be bigger, Double juke, Trip him, Reverse field, Knock his arms away=Slap his hands | Dead leg, Euro step=Eurostep, Limp leg, Jurdle, Stop short=Stop and let him fly by=Put on the brakes, Rocker step=Rock step ~ Hurdle, High step ~ Backward hurdle=Backwards hurdle=Jump backwards=Backwards jump=Reverse hurdle, Tear-away jersey=Tearaway jersey
a way to put points on the board: Touchdown=Score a touchdown, Field goal=Kick a field goal | Extra point=PAT, Two-point conversion=2-point conversion=Go for two, Pick six=Interception return=Interception returned for a touchdown, Rushing touchdown=Run it in=Run, Passing touchdown=Touchdown pass=Throw a touchdown=Touchdown catch=Receiving touchdown, Kick return=Kickoff return=Kick return touchdown, Punt return=Punt return touchdown, Quarterback sneak=QB sneak=Tush push, Hail Mary | Scoop and score=Fumble return=Fumble recovery, Blocked punt=Blocked punt return, Blocked field goal=Blocked field goal return=Blocked kick return, Defensive touchdown=Defensive score, Fumble recovery in the end zone=Recover a fumble in the end zone, Trick play, Onside kick returned, Screen pass, Sack in the end zone=Tackle in the end zone, Fake field goal, Fake punt, Philly Special, Lateral, Overtime touchdown=Walk-off, Flea flicker, Diving for the pylon=Pylon, Penalty in the end zone=Intentional grounding in the end zone, Muffed punt, Halfback pass | Drop kick=Dropkick, Fair catch kick, Defensive two-point conversion=Defensive two-point return=Defensive 2 point conversion, Missed field goal return=Kick six=Return a missed field goal, Holding in the end zone, Intentional safety=Taking a safety on purpose, Octopus ~ Safety, Pick six ~ One-point safety=1 point safety, Forfeit=Other team forfeits
something that happens at the Super Bowl every year: Halftime show=Halftime, Commercials=Ads=Super Bowl commercials | Coin toss=Coin flip, National anthem, Confetti, Trophy presentation=Lombardi Trophy=Trophy, MVP=MVP award=Super Bowl MVP, Gatorade bath=Gatorade shower=Gatorade dump=Gatorade, Someone wins=A team wins=Winning, Betting=Gambling=Bets, Touchdown=Touchdowns, Parties=Watch parties, Celebrities in the crowd=Celebrities, Kickoff, Interviews=Postgame interview, Football game=Football, Concert=Singing, Tackles, Celebration | Flyover, Media day=Opening night=Super Bowl opening night, Disney World ad=I'm going to Disney World=Disney World, Parade=Super Bowl parade, America the Beautiful, Lift Every Voice and Sing, Puppy Bowl, Prop bets, Movie trailers, Fireworks, Tailgating=Tailgate, Player introductions=Introductions, Radio row, Rings=Super Bowl ring, Someone loses=Losing=Crying, Champions hats and shirts=Championship hats=Champions shirts, Expensive tickets=Tickets, Penalties=Bad calls, Injury, Wings=Eating wings=Food=Snacks, Dancers, Turnover=Interception, Field goal, Sacks, Punt, Two teams play, Coaches speech, Field painted=Painted end zones, Controversy=Complaining, Pregame show=Pregame concert, Timeouts, Referees picked, Super Bowl squares=Squares, Predictions, Hall of Famer carries the trophy, New host city=Different city | Roman numerals=Roman numeral logo, New trophy is made=New trophy=Tiffany trophy, Jersey choice=Pick the jerseys=Home team picks jerseys, Halftime stage is built=Building the stage=Stage crew, Halftime performer works for free=Performer isn't paid, Call from the president=White House invite=President calls ~ Gatorade bath, Puppy Bowl ~ Losing team's champion shirts=Losers' shirts get donated=Losing team shirts=Wrong champion shirts, Gatorade color bet=Gatorade color=Betting on the Gatorade color
something the NFL has banned: Helmet-to-helmet hits=Helmet to helmet=Targeting=Head shots, Horse collar tackle=Horse collar, Steroids=PEDs=Performance enhancing drugs=Drugs | Taunting, Gambling=Betting, Grabbing the face mask=Face mask=Facemask, Hip-drop tackle=Hip drop, Fighting=Punching, Late hits=Late hit, Excessive celebration=Celebrations=Group celebrations, Hitting a defenseless receiver=Defenseless receiver, Cheating, Deflating footballs=Deflated balls=Deflategate, Stealing signs=Filming other teams=Spygate=Videotaping, Holding, Pass interference, Roughing the passer=Hitting the quarterback late, Weed=Marijuana, Weapons=Guns | Chop block=Chop blocks, Bounties=Bountygate=Bounty, Gun celebration=Finger guns=Gun gesture, Throat slash=Throat slashing, Blindside block=Blindside blocks, Crackback block, Spearing=Lowering the helmet=Leading with the helmet, Tripping, Leaping over the line=Jumping over the line=Jumping the line on kicks, Clothesline=Clothesline tackle, Props=Using props=Celebration props, Leather helmets=No helmet, Cell phones=Phones on the sideline, Clipping, Tampering, Eye gouging, Biting, Spitting, Kicking a player, Removing your helmet=Taking off your helmet, Low blocks=Cut blocks on kicks=Hitting low, Running start on kickoffs=Surprise onside kick=Old kickoff, Bad helmets=Certain helmets=Old helmets, Twerking=Hip thrusts, Drones, Signs with bad words, Bags=Big bags=Backpacks, Two-a-days, Salary cap cheating, Streaking, Laser pointers, Messages on cleats=Custom cleats=Writing on eye black | Stickum, Dunking on the goalpost=Goalpost dunk=Dunking the football=Dunking, Kickoff wedge=Wedge=Wedge blocking, Bandanas=Bandana=Durags, Tinted visors=Dark visors=Tinted visor ~ Stickum, Hip-drop tackle ~ Head slap=Head slaps, Tear-away jerseys=Tearaway jerseys=Tear away jersey, Oklahoma drill
a part of an NFL TV broadcast: Commercials=Commercial=Ads=Commercial break, Announcers=Commentators=Announcer=Commentary, Replay=Instant replay=Replays | Halftime show=Halftime, Score bug=Scoreboard=Score, Yellow line=First down line=Yellow first down line, Sideline reporter=Reporter, Kickoff, Pregame show=Pregame, Highlights, Interview=Interviews=Postgame interview=Player interview, Cameras=Camera, Theme song=Theme music=Music, Slow motion=Slow mo, Stats=Graphics=Statistics, Game clock=Clock, The game=Football, Coin toss, Analyst=Color commentator, Play-by-play | Skycam=Spidercam=Overhead camera=Cable cam, RedZone=NFL RedZone=Red Zone, Crowd shots=Fan shots=Crowd=Fans, Mic'd up=Mic'd up players, ManningCast, Down and distance, Play clock, Rules analyst=Rules expert, Postgame show, Injury update=Injury report, Coach interview, Starting lineups=Lineups, National anthem, Celebrity shots=Showing celebrities=Taylor Swift, Betting odds=Odds, Win probability, Next Gen Stats, Player of the game, Blimp shot=Blimp, Blue line=Line of scrimmage line, Drone shot, Promo=Show promos, Playoff picture=Standings, Fantasy stats, Zoom in=Close-up, Studio=Studio crew, Sponsor=Sponsored segment, Ticker=Scores from other games=Bottom line, Referee mic=Referee announcement=Penalty call, Opening song=Carrie Underwood=Intro song, Sound=Crowd noise, Keys to the game, All-22, Handheld camera=Sideline camera, Two-minute warning, Halftime report, Coach's challenge=Review, B-roll=City shots=Scenery shots, Trivia question | Telestrator=Drawing on the screen=Drawing on the replay, Pylon cam=Pylon camera, Parabolic microphone=Sideline microphones=Dish microphone=Field mics, Players say their college=Player introductions=Players introduce themselves, Turkey leg award=Thanksgiving turkey leg=Turducken ~ ManningCast, Blimp shot ~ Cleatus=Cleatus the robot=Fox robot=Dancing robot, TV timeout official=TV timeout guy=Orange sleeves guy=Orange gloves guy
a famous football quote: Playoffs=Playoffs?!=Playoffs? You kidding me?, You play to win the game, Show me the money, Omaha | I'm just here so I won't get fined, They are who we thought they were=We let them off the hook=Crown them, Clear eyes full hearts can't lose=Clear eyes full hearts, Winning isn't everything=Winning isn't everything it's the only thing, We're on to Cincinnati=On to Cincinnati, Do your job, I'm going to Disney World, Any given Sunday, You like that, Defense wins championships, How 'bout them Cowboys=How about them Cowboys, Let's go=LFG=Let's fucking go, Roll Tide, Fly Eagles Fly, Hut hut hike=Hut, Who dat, Skol, Go Pack Go | We want the ball and we're gonna score=We want the ball and we're going to score, That's my quarterback, I'm a man I'm 40=I'm a man, You mad bro=U mad bro, Just win baby, Relax=R-E-L-A-X, I love me some me, Sorry receiver like Crabtree=Don't you ever talk about me=Mediocre, Boom, Get your popcorn ready, Discount double check, Water sucks=Gatorade is better, Football is life, Left side strong side=Strong side, Touchdown Jesus, Are you ready for some football, He could go all the way, You complete me, It's a game of inches=Game of inches, Keep choppin' wood=Keep chopping wood=Pound the rock, You can do it, My mama said=Mama says, Bang bang Niner gang, Nobody believed in us, Next man up, We all we got we all we need=We all we got, It's not whether you get knocked down it's whether you get up=Get back up, Perfection is not attainable, Beast mode, I'm all about that action boss=I'm just bout that action boss | Win one for the Gipper=Gipper, The band is on the field=The band is out on the field, What the hell is going on out here=What the hell's going on out here, I guarantee it=I guarantee, Can't play with them can't win with them=Can't win with them=Can't do it, The standard is the standard ~ Just win baby, I'm a man I'm 40 ~ Diddly poo=We couldn't do diddly poo=We couldn't do diddly poo offensively, Matriculate the ball down the field=Keep matriculating the ball down the field=Matriculate
a kind of tackle or hit: Sack, Helmet to helmet=Helmet-to-helmet hit, Horse collar=Horse collar tackle, Big hit=Hard hit | Open field tackle=Open field, Hip-drop tackle=Hip drop, Late hit, Targeting, Solo tackle=Solo, Assisted tackle=Assist=Half tackle, Blindside hit=Blindside=Blind side=Blindside tackle, Tackle for loss=TFL, Face mask=Facemask, Form tackle=Wrap up=Wrap tackle, Shoulder tackle=Shoulder hit, Diving tackle=Dive tackle, Quarterback hit=QB hit, Full tackle | Gang tackle=Group tackle, Shoestring tackle=Shoestring, Ankle tackle, Arm tackle, Strip sack=Strip, Spear=Spearing, Clothesline=Close line, Leg tackle=Low tackle=Leg wrap, Goal line tackle=Goal line stand, Chase-down tackle=Tackle from behind=Chase down, Roughing the passer, Roughing the kicker, Body slam=Slam, Hit stick, Defenseless receiver hit=Hit on a defenseless receiver, Missed tackle, Jersey tackle=Jersey pull, Touchdown-saving tackle, Crackback=Crackback block, Push out of bounds=Pushing out of bounds, Trip=Tripping, Head-on tackle, Side tackle=Angle tackle, High tackle, Pancake, Flying tackle, Double hit=High low hit, Safety, Drag down tackle=Drag down, Truck, Ankle breaker, Block, Two-hand touch, Cheap shot, Bear hug, Chop=Chop tackle, Sideline tackle, Waist tackle, Pile on, Punch=Punch out, Knockout | Decleater=De-cleater, Suplex, Hawk tackle=Rugby tackle, Slobber knocker=Slobberknocker, Jacked up=You got jacked up, Head slap ~ Shoestring tackle, Clothesline ~ Peanut Punch=Peanut Tillman punch, Gator roll=Alligator roll=Gator tackle
a kind of block in football: Pancake=Pancake block, Pass block=Pass blocking=Pass protection, Run block=Run blocking, Blocked punt=Blocked kick=Punt block | Blindside block=Blind side=Blindside, Cut block=Cut, Chop block=Chop, Crackback block=Crackback, Double team=Double team block, Lead block=Lead, Block in the back=Illegal block in the back, Downfield block=Downfield, Blocked field goal=Field goal block, Chip block=Chip, Illegal block, Low block, Lineman block, Screen block=Screen | Trap block=Trap, Pull block=Pull=Pulling, Down block, Zone block=Zone blocking=Zone, Reach block=Reach, Seal block=Seal, Kick-out block=Kick out, Stalk block=Stalk, Combo block=Combo, Cross block, Man block=Man blocking, Drive block=Drive, Hook block, Scoop block=Scoop, Shoulder block, Open field block, Clip=Clipping, Slide protection=Slide, Lunge block, Goal line block, Blitz pickup=Blitz block, Kick return block, Bull block, Edge block, Backside block, Counter block, Body block, Push block, Extra point block=Blocked extra point, Fullback block=Iso block, Head up block, Cutoff block=Cut off block, Bench block, Hold, Two-hand block, Swing block | Peel back block=Peel block=Peelback, Slice block=Split block=Sift block, Wedge block=Wedge, Hinge block=Hinge, Pick play=Rub=Pick, Leverage block=Leaping block ~ Pancake, Chip block ~ Wham block=Wham, Fold block=Fold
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
# an event on the NFL calendar
Black Monday: The day after the regular season, when coaches get fired
New league year: It starts in March, not January
Owners meetings: Where rules change. It takes 24 of the 32 teams to agree
East-West Shrine Bowl: A college all-star game played since 1925 to help children's hospitals
Fifth-year option deadline: Only first-round picks have one
Compensatory picks: Extra draft picks for teams that lost free agents
My Cause My Cleats: Players wear cleats painted for a charity they pick
Supplemental draft: A summer draft for players who missed the real one. Cris Carter came from it
Legal tampering period: Two days when teams can make deals with free agents but can't sign them
# a famous football play or game with a nickname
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
# a way an NFL player joins or leaves a team
Supplemental draft: A summer draft for players who missed the real one
Offer sheet: The old team gets five days to match it
International Player Pathway: How Jordan Mailata went from rugby in Australia to the Eagles
One-day contract: Signed just to retire with a favorite old team
Injury settlement: The team pays for the weeks he'd miss, then lets him go
Commissioner's exempt list: He gets paid but can't play
Signed off another practice squad: The new team has to put him on its main roster
Expansion draft: The Texans took Tony Boselli first in 2002. He never played a game for them
Poison pill: A trick offer the old team couldn't match. The Vikings got Steve Hutchinson that way
# a football tradition
War Eagle flight: A live eagle circles the stadium before Auburn home games
Ralphie: Colorado's team runs out behind a live buffalo
Iowa Wave: The whole stadium turns and waves to kids in the hospital next door
Planting the spear: A rider on a horse throws a flaming spear into the field at Florida State
Play Like a Champion Today: Notre Dame players slap the sign on their way out
Sooner Schooner: A covered wagon pulled by ponies. It tipped over in 2019
Vol Navy: Tennessee fans come to the game by boat
Script Ohio: A sousaphone player gets to dot the i
Howard's Rock: Clemson players rub a rock from Death Valley, California, then run down the hill
Gjallarhorn: A giant horn someone special gets to blow before Vikings home games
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
One-point safety: It's in the rules, but no NFL game has ever had one
Forfeit: It goes in the books as 2-0
# something that happens at the Super Bowl every year
Roman numerals: Only Super Bowl 50 used regular numbers. Super Bowl L looked bad
New trophy is made: Tiffany makes a new one every year and the winner keeps it
Jersey choice: The home team picks its color. The AFC and NFC take turns
Halftime stage is built: Hundreds of people build it in minutes
Halftime performer works for free: The NFL pays for the show, but not the star
Call from the president: The winners usually get invited to the White House
Losing team's champion shirts: Shirts are printed for both teams. The losers' never get sold
Gatorade color bet: People really bet on what color gets dumped on the coach
# something the NFL has banned
Dunking on the goalpost: Banned in 2014, after Jimmy Graham knocked a goalpost crooked
Kickoff wedge: Three or more blockers side by side on a kickoff, banned in 2009
Bandanas: Banned under helmets in 2001
Tinted visors: Dark ones need a doctor's note
Head slap: Deacon Jones used it to beat blockers until it was banned in 1977
Tear-away jerseys: Greg Pruitt's kept ripping off in tacklers' hands. Banned in 1979
Oklahoma drill: Two players, one narrow lane, full speed. Banned from practice in 2019
# a part of an NFL TV broadcast
Telestrator: John Madden made drawing on the screen famous
Pylon cam: Tiny cameras are built into the orange pylons
Parabolic microphone: The clear dishes on the sideline that pick up the hits
Players say their college: Or their high school, or anything else they feel like saying
Turkey leg award: John Madden started it on Thanksgiving
Cleatus: Fox's dancing robot has a name
TV timeout official: Someone in long orange sleeves tells the referee when the ads are over
# a famous football quote
Win one for the Gipper: Knute Rockne to Notre Dame in 1928
The band is on the field: Cal beat Stanford in 1982 by running through the marching band
What the hell is going on out here: Vince Lombardi, yelling on the sideline
I guarantee it: Joe Namath before Super Bowl III. The Jets were huge underdogs and won
Can't play with them can't win with them: Mike Singletary, in his first game as 49ers coach
The standard is the standard: Mike Tomlin's favorite line
Diddly poo: Jim Mora on how his Saints played on offense in 1996. He quit the next day
Matriculate the ball down the field: Hank Stram, wearing a microphone in Super Bowl IV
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
Crown: Many grass fields are higher in the middle so rain runs off
Rubber pellets: Those black specks that fly up from fake grass are ground-up tires
Field heating: Lambeau Field has pipes under the grass to keep it from freezing
Coach's box: The painted area players and coaches aren't supposed to stand past
# a position in football
Personal protector: The last blocker in front of the punter
Emergency quarterback: Teams got a third-quarterback spot after the 49ers ran out of healthy ones in 2023
Gunner: The first one down the field on a punt
Jammer: His job is to slow down the gunner
H-back: Half tight end, half fullback. Joe Gibbs made it famous in Washington
Monster: A safety who lines up almost anywhere
# a football play
Annexation of Puerto Rico: From the movie Little Giants. The Panthers scored on it for real in 2011
Spider 2 Y Banana: Jon Gruden's favorite play
Fumblerooski: Put the ball on the ground on purpose and let a lineman run with it
Music City Miracle: The Titans beat the Bills with a kickoff lateral in the 1999 playoffs
65 Toss Power Trap: Hank Stram called it in Super Bowl IV, and it scored
Fake spike: Dan Marino beat the Jets with one in 1994
# a route a receiver can run
Banana: A curved run to the flat, in the shape of a banana
Chair: Out, then up. From above it looks like a chair
Dino: Fake inside, then break to the post
Whip: Break in, plant, and whip back out
# someone who has performed at a Super Bowl halftime
Up with People: This singing group did four halftime shows between 1976 and 1986
Elvis Presto: An Elvis magician who did a 3D card trick in 1989
Carol Channing: The first big star at a halftime show, in 1970
New Kids on the Block: Their 1991 show wasn't shown live because of Gulf War news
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
# a football movie
Horse Feathers: The Marx Brothers score a touchdown in a chariot in this 1932 comedy
Gus: A Disney movie about a mule that kicks field goals
MASH: It ends with a wild football game
Heaven Can Wait: Warren Beatty plays a Rams quarterback who comes back from the dead
Paper Lion: Based on a writer who really joined the Lions' training camp
# a stat you would see in a box score
Blocked kicks: Most NFL games don't have a single one
Sack yards lost: In the NFL they come off the team's passing yards, not the quarterback's
# an NFL announcer or TV analyst
Dennis Miller: A comedian who did Monday Night Football for two seasons
Phyllis George: A former Miss America who became a football TV pioneer in 1975
Myron Cope: The Steelers radio voice who invented the Terrible Towel
# a football trophy or award
Floyd of Rosedale: A bronze pig that Iowa and Minnesota play for
Slab of Bacon: Wisconsin and Minnesota lost it for almost 50 years
Old Brass Spittoon: Indiana and Michigan State play for a pot people used to spit in
Jeweled Shillelagh: Notre Dame and USC play for a decorated Irish club
Iron Skillet: SMU and TCU play for a frying pan
# an NFL player's nickname
Crazylegs: Elroy Hirsch, named for the way he ran
The Assassin: Jack Tatum, the hard-hitting Raiders safety
White Shoes: Billy Johnson, one of the first to dance after a touchdown
Night Train: Dick Lane, who intercepted 14 passes as a rookie
Concrete Charlie: Chuck Bednarik, who played both offense and defense
He Hate Me: Rod Smart wore it on the back of his XFL jersey
# someone who owns or has owned an NFL team
Condoleezza Rice: The former Secretary of State owns part of the Broncos
Lewis Hamilton: The Formula 1 champion owns part of the Broncos
Barron Hilton: Paris Hilton's grandfather was the Chargers' first owner
# a famous NFL defense, unit or group
Over the Hill Gang: George Allen's Washington team, full of old veterans
Dome Patrol: The Saints linebackers who all made the same Pro Bowl
Grits Blitz: The 1977 Falcons, who gave up only 129 points
Electric Company: They blocked for O.J. Simpson because they turned on the Juice
Seven Blocks of Granite: Fordham's line. One of them was Vince Lombardi
# a football league other than the NFL
Lingerie Football League: It grew out of a Super Bowl halftime special
Fan Controlled Football: Fans voted on the plays on their phones
World Football League: It lasted less than two seasons in the 1970s
All-America Football Conference: Where the Browns and 49ers started
# a college football bowl game
Bacardi Bowl: Auburn and Villanova tied in Cuba on New Year's Day 1937
Poulan Weed Eater Independence Bowl: Often called the worst bowl name ever
Galleryfurniture.com Bowl: A Houston furniture store put its website on a bowl game
Salad Bowl: A real bowl game in Phoenix around 1950
# a piece of football equipment
Stickum: Sticky goo receivers used to cover their hands in, until the NFL banned it in 1981
# a football formation or coverage
Swinging gate: Almost the whole line stands off to one side, away from the ball
Maryland I: Three backs in a straight line behind the quarterback
Single wing: Old-time football. The snap usually didn't go to the quarterback
# a football video game
10-Yard Fight: One of the first games you could buy for the Nintendo
Jerry Rice and Nitus' Dog Football: Yes, it's a real game, and yes, you play as dogs
Mutant League Football: Players could die, and you could bribe the referee
`;
const clean = s => String(s).normalize('NFD').replace(/[\u0300-\u036f.'’*!?]/g, '').toLowerCase().replace(/([a-z])\1{2,}/g, '$1$1').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim().replace(/^(the|a|an|some|my) (?=\S)/, '');
const NICK = {mike: 'michael', matt: 'matthew', chris: 'christopher', joe: 'joseph', nick: 'nicholas', dan: 'daniel', dave: 'david', rob: 'robert', bob: 'robert', bobby: 'robert', bill: 'william', will: 'william', tom: 'thomas', tommy: 'thomas', jim: 'james', jimmy: 'james', steve: 'steven', stephen: 'steven', tony: 'anthony', ben: 'benjamin', josh: 'joshua', alex: 'alexander', zach: 'zachary', zack: 'zachary', sam: 'samuel', ken: 'kenneth', kenny: 'kenneth', greg: 'gregory', jeff: 'jeffrey', jon: 'jonathan', drew: 'andrew', andy: 'andrew', pat: 'patrick', rich: 'richard', ron: 'ronald', don: 'donald', ed: 'edward', eddie: 'edward', cam: 'cameron', jake: 'jacob', nate: 'nathaniel', gabe: 'gabriel', charlie: 'charles'};
const SUF = /^(jr|sr|ii|iii|iv|v)$/;
const nameKey = s => { const w = clean(s).split(' ').filter((x, i) => !i || !SUF.test(x)); w[0] = NICK[w[0]] || w[0]; return w; };

let OF = null, BANK = null;
// every prompt, ready to look answers up in. PEOPLE is people.json
function bank(DATA, PEOPLE) {
  if (BANK && OF === PEOPLE) return BANK;
  const all = {}, decks = {list: [], number: [], did: [], men: [], college: [], draft: [], start: []};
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
    const P = {q: F.q, k: F.w ? 'who' : 'thing', u: F.u, x: F.x, L: null, N: {}}, at = {};
    P.rows = F.a.map(([n, c, ...also], i) => { P.N[n] = c; const keys = [n, ...also].map(F.w ? x => nameKey(x).join(' ') : clean).filter(k => k && !at[k] && (at[k] = 1)); return {n, r: rank(F, i), keys, last: F.w ? nameKey(n).slice(1).join(' ') : ''}; });
    P.L = P.rows; all[F.q] = P; decks[F.d].push(F.q);
  }
  for (const k of ['college', 'draft']) for (const [q, A] of PEOPLE[k]) { all[q] = {q, k, A}; decks[k].push(q); }
  OF = PEOPLE; return BANK = {all, decks};
}
// a counted answer's grade: how far down the list it stands, or how often it happened (c). The same count is always worth
// the same, and the rarest on the list is always worth 100
function rank({a, c}, i) {
  const n = a.length, at = j => a[j][1] ?? 1, k = at(i); let lo = i, hi = i; while (lo && at(lo - 1) === k) lo--; while (hi < n - 1 && at(hi + 1) === k) hi++;
  if (hi === n - 1) return 5; if (c) { const r = c.findIndex(x => k >= x); return r < 0 ? 4 : r; }
  const p = (lo + hi) / 2 / n, r = [.12, .25, .5, .78].findIndex(x => p < x); return r < 0 ? 4 : r;
}
// something worth knowing about an answer
const fact = (q, n) => { const P = BANK && BANK.all[q]; return (P && P.F && P.F[n]) || ''; };
// what was counted for this answer: "called 2 times since 2023"
function why(q, n) { const P = BANK && BANK.all[q]; if (!P || !P.u || P.N[n] == null) return ''; const c = P.N[n]; return P.u.replace('#', c.toLocaleString('en-US')).replace('~', c === 1 ? '' : 's').replace('*', c === 1 ? '' : 'es'); }

// how a list of players, most famous first, splits into the grades: a share of the list, but never fewer than so many of a
// full list of 25. The rest are 85, and the last tenth, whom hardly anyone remembers, 100
const CUTS = [[.03, 3], [.06, 5], [.12, 8], [.28, 13]];
const cut = (i, all) => { if (i >= Math.floor(all * .9)) return 5; const n = Math.min(all, 120), r = CUTS.findIndex(([c, k]) => i < Math.max(Math.ceil(k * Math.min(1, n / 25)), Math.round(c * n))); return r < 0 ? 4 : r; };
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
  if (VOF !== BANK) { VOF = BANK; VOC = new Set(); for (const p of Object.values(BANK.all)) if (p.x) continue; else if (p.L) for (const x of p.L) x.keys.forEach(k => VOC.add(k)); else for (const n of p.A) VOC.add(nameKey(n).join(' ')); }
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
  if (P.x) { const v = t.replace(/ to /, ' ').replace(/^(by|a) /, '').replace(/ ?(points?|pts?|yards?|yds?|yarder)$/, ''), x = P.L.find(x => x.keys.some(k => k === v || glue(k) === v)); return x ? {x, how: 'yes'} : null; }
  const m = look(P, t) || (u !== t && look(P, u)) || null; if (m && (m.how === 'yes' || P.k !== 'thing' || !t.includes(' '))) return m;
  const g = guess(P, t); return g && g.how === 'close' ? g : m || g;
}
const find = (P, text) => { const m = read(P, text); return m && m.how !== 'maybe' ? m.x : null; };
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
    if (k.length < 4) continue; const ear = n > 4 && snd.length > 2 && sound(k) === snd, s = slips(t, k, ear ? 4 : max); if (s <= (ear ? 4 : Math.min(max, k.length < 8 ? 1 : 3)) && s - (ear ? 1 : 0) < d) { d = s - (ear ? 1 : 0); best = y; }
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
function guess(P, t) {
  const L = answers(P); if (P.k !== 'thing' || t.length < 3 || !fits(P, t)) return maybe(P, t);
  const A = sense(t), size = W => W.reduce((n, w) => n + Math.max(2, w.length), 0); let best = null, top = 0, tie = 0, whole = false; const holds = new Set();
  for (const x of L) for (const k of x.keys) {
    if (k.length < 3) continue; const B = sense(k), hit = A.filter(a => B.some(b => alike(a, b))); if (!hit.length) continue; if (hit.length === A.length) holds.add(x);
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
  let best = null, d = 9; const max = Math.min(4, Math.floor(t.length * .34)); for (const y of answers(P)) for (const k of y.keys) { if (k.length < 4) continue; const s = slips(t, k, max); if (s <= max && s < d) { d = s; best = y; } }
  return best ? {x: best, how: 'maybe'} : null;
}

// ---------- the day's seven ----------
const QS = 7, SECS = 25;
const shuffled = (L, key) => L.slice().sort((a, b) => hashS(key + a) - hashS(key + b));
// Each deck is dealt in turn, so nothing comes back until the rest of its deck has been
const deal = (deck, k, n, per) => { const L = shuffled(deck, k); return Array.from({length: per}, (_, i) => L[(n * per + i) % L.length]); };
const open = (key, day, qs) => ({v: 7, key, day, qs, step: 'intro', i: 0, at: 0, ans: []});
// five lists, a number, and one about people: the kinds take turns, a kind a day
const FANS = ['men', 'did', 'start', 'college', 'draft'];
// How many dailies a day. The first is the one that counts: the streak, the leaderboard and friends. 1 puts it back to one a day
const DAILIES = 10;
// round: 1 is the daily. The ones after it go on through the same decks, so nothing comes back until all of a deck has been
function forDay(day, DATA, PEOPLE, round = 1) {
  const B = bank(DATA, PEOPLE).decks, n = dayNo(day) + 9999, m = round - 1, from = (d, now) => [...now, ...shuffled(B[d].filter(q => !now.includes(q)), 'more' + day)];
  const kind = i => FANS[i % FANS.length], turn = d => deal(B[d], d, Math.floor(n / FANS.length), 1), L = from('list', deal(B.list, 'list', n, 5)), N = from('number', deal(B.number, 'number', n, 1)), k = kind(n + m), W = from(k, turn(k));
  const [first, ...rest] = Array.from({length: 5}, (_, i) => L[(m * 5 + i) % L.length]); rest.push(N[m % N.length], W[Math.floor(m / FANS.length) % W.length]);
  return Object.assign(open('ball' + day + (m ? '-' + round : ''), day, [first, ...shuffled(rest, day)]), {n: round});
}
function practice(n, DATA, PEOPLE) {
  const B = bank(DATA, PEOPLE).decks, any = (d, k) => shuffled(B[d], k + n), [first, ...rest] = any('list', 'p').slice(0, 5);
  rest.push(any('number', 'p')[0], any(FANS[hashS('p' + n) % FANS.length], 'p')[0]); return open('try' + n, null, [first, ...shuffled(rest, 'q' + n)]);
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
  const P = bank(DATA, PEOPLE).all[R.qs[R.i]], t = String(text).trim().slice(0, 60); if (!clean(t)) return false;
  const its = answers(P).find(x => clean(x.n) === clean(t)), m = its ? {x: its, how: 'yes'} : read(P, t); if (!m) return {no: t, real: real(clean(t)) || real(nameKey(t).join(' '))}; 
  if (m.how !== 'yes' || (!P.x && !same(P, t, m.x.n))) { if (left(R, now) < ASK && R.ext !== R.i) { R.ext = R.i; R.at = now - (SECS - ASK) * 1000; } return {maybe: m.x.n}; }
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
  return a.y === 100 ? 'As rare as it gets!' : n >= 5 ? `${n} in a row. Unreal!` : n >= 3 ? `${n} in a row. On fire!` : n === 2 ? '2 in a row. Heating up!' : before && !before.y && a.y >= 60 ? 'Bounced right back!' : '';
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

const api = {GRADES, STARS, DAILIES, QS, SECS, dayNo, bank, answers, find, read, forDay, practice, ok, left, start, answer, why, fact, expire, finish, points, hot, hype, result, emoji, pack, unpack};
if (typeof module !== 'undefined') module.exports = api; else root.BK = api;
})(typeof self !== 'undefined' ? self : this);
