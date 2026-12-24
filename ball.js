/* The daily challenge: Ball Knowledge. Seven "name something" football prompts, 25 seconds each. Keep trying until something
   counts: the first answer that fits is locked in, and only the clock ends a prompt with nothing. The rarer the answer, the
   more it is worth and the further it drives the ball. Everyone gets the same seven each day.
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
const GRADES = [[10, 'Checkdown', '⬜'], [15, 'Trick play', '🟨'], [30, 'Crosser', '🟩'], [60, 'Deep ball', '🟦'], [85, 'Bomb', '🟪'], [100, 'Hail Mary', '💎'], [0, 'Incomplete', '⬛']];

/* ---------- the prompts ----------
   Each: the prompt, then its answers in five groups split by |, from what everyone says (10) through 30, 60 and 85. After
   the first ~ come the picks that feel clever but that everyone has (15), and after the second the one answer worth 100.
   = joins other ways to say the same answer. Team nicknames also work with their city. */
const THINGS = `
part of a football field: End zone, Goalpost=Goal posts=Uprights=Field goal | 50-yard line=Midfield=50, Sideline=Sidelines, Yard line=Yard lines, Goal line, Hash marks=Hashes=Hash, Red zone, Grass=Turf | Pylon=Pylons, Crossbar, Bench=Benches, Numbers=Yard numbers, Logo, 20-yard line=20, Lines=Line, 10-yard line | Tunnel, Line of scrimmage, Neutral zone, Backfield, Paint, Corner, Dirt, First down marker=Chains=Down marker, Back line=End line, Coach's box=Coaching box, Restraining line, Goalpost padding=Padding, Rubber pellets=Rubber, Inbounds line, Crown, Sprinklers, Wind ribbons=Ribbons, Field heating=Heating coils, Drainage, Arrows=Arrow ~ Pylon, Hash marks ~ Wind ribbons
a position in football: Quarterback=QB, Running back=RB, Wide receiver=WR=Receiver | Linebacker=LB, Tight end=TE, Kicker=K, Cornerback=CB=Corner, Safety=S, Center=C, Tackle=OT=Offensive tackle, Defensive end=DE, Punter=P, Lineman=Offensive lineman=Defensive lineman, Guard=OG=Offensive guard | Fullback=FB, Defensive tackle=DT, Nose tackle=NT=Nose guard, Long snapper=LS, Slot receiver=Slot, Edge=Edge rusher=Pass rusher, Free safety=FS, Strong safety=SS, Defensive back=DB, Halfback=HB, Left tackle, Right tackle, Middle linebacker=MLB=Mike | Holder, Nickel=Nickelback=Nickel corner, Kick returner=Returner, Punt returner, Outside linebacker=OLB, Inside linebacker=ILB, Left guard, Right guard, Tailback, Flanker, Split end, Gunner, Three technique=3 technique, H-back, Dimeback=Dime, Personal protector=Upback=Up back, Rover, Monster, Wingback, Slotback, Jammer, Will=Weakside linebacker, Sam=Strongside linebacker, X receiver, Z receiver, Scatback, Emergency quarterback, Bandit ~ Long snapper, Punter ~ Personal protector
a football play: Hail Mary, Screen=Screen pass, Play action | Flea flicker, QB sneak=Sneak=Quarterback sneak=Tush push=Brotherly shove, Run, RPO=Run pass option, Draw=Draw play, Slant, Reverse, Jet sweep, Sweep, Field goal, Punt, Blitz, Pass, Handoff | Statue of Liberty, Philly Special, Hook and ladder=Hook and lateral, End around, Counter, Option, Power=Power run, Fake punt, Fake field goal, Halfback pass=HB pass, Onside kick, Bootleg=Naked bootleg, Double reverse, Double pass, Wheel route=Wheel, Go route=Go | Trap, Toss, Dive=HB dive, Zone read=Read option, Four verticals=4 verts=Four verts, Mesh, Triple option, Speed option, Iso=Isolation, Off tackle, Shovel pass, Tunnel screen, Bubble screen, Quarterback kneel=Kneel=Victory formation, Rollout, Inside zone, Outside zone, Stretch=Stretch run, Smash, Curl flats=Curl flat, Sluggo, Drag, Fumblerooski, Swinging gate, Spider 2 Y Banana, Annexation of Puerto Rico, Levels, Duo, Buck sweep, Yankee, Dagger, Wham, Pin and pull, Dropkick=Drop kick, Texas, Fake spike, Student body right, Packers sweep, 65 Toss Power Trap, Hide the ball, Belly, Swing pass, Mills concept=Mills, Music City Miracle, Stick ~ Flea flicker, Philly Special ~ Annexation of Puerto Rico
a route a receiver can run: Slant, Go=Fly=Streak=Go route=9 route, Post | Out, Curl=Hook, Corner=Flag, In=Dig, Hitch, Screen, Comeback, Crosser=Crossing=Cross | Drag, Wheel, Flat, Seam, Fade, Double move | Swing, Angle=Texas, Hitch and go=Sluggo=Slant and go, Out and up, Stick, Whip=Pivot=Return, Option=Choice, Bubble, Stop and go, Post corner, Quick out, Deep out, Skinny post=Glance=Bang 8, Arrow, China, Chair, Shallow, Sail, Jerk, Burst, Over, Bench, Dino, Spot, Zig, Rail, Scat, Banana, Leak, Pick=Rub, Checkdown ~ Hitch, Wheel ~ Banana
someone who has performed at a Super Bowl halftime: Beyoncé=Beyonce, Rihanna, Michael Jackson, Kendrick Lamar | Usher, Bad Bunny, Shakira, Prince, Eminem, Katy Perry, Jennifer Lopez=JLo=J Lo, Janet Jackson, Justin Timberlake, Lady Gaga, Snoop Dogg=Snoop, Dr. Dre, Bruno Mars, The Weeknd, SZA, Maroon 5=Adam Levine | Madonna, Coldplay=Chris Martin, 50 Cent, Mary J. Blige, Black Eyed Peas=Fergie, Paul McCartney, The Rolling Stones=Mick Jagger, U2=Bono, Bruce Springsteen, Travis Scott, Britney Spears, Aerosmith=Steven Tyler, NSYNC, Destiny's Child, Alicia Keys | The Who, Tom Petty, Red Hot Chili Peppers, Missy Elliott, Nelly, Lil Jon, Ludacris, H.E.R., Big Boi, Diana Ross, Stevie Wonder, Kid Rock, P. Diddy=Diddy=Puff Daddy, Lenny Kravitz, Will.i.am, Ricky Martin, Samuel L. Jackson, Serena Williams, J Balvin, Christina Aguilera, Anderson .Paak, Shania Twain, No Doubt=Gwen Stefani, Kelly Rowland, Michelle Williams, Slash, Sting, Phil Collins, Enrique Iglesias, Toni Braxton, Boyz II Men, Smokey Robinson, Queen Latifah, Martha Reeves, The Temptations, The Four Tops, ZZ Top, James Brown, Blues Brothers, Gloria Estefan, New Kids on the Block, Clint Black, Tanya Tucker, Travis Tritt, The Judds, Up with People, Chubby Checker, Elvis Presto, Pete Fountain, George Burns, Mickey Rooney, Big Bad Voodoo Daddy, Savion Glover, Tony Bennett, Patti LaBelle, Carol Channing, Ella Fitzgerald, Andy Williams, Al Hirt, The Rockettes, Grambling State band=Grambling, Mustard ~ Prince, Janet Jackson ~ Up with People
someone who has won Super Bowl MVP: Tom Brady, Patrick Mahomes, Jalen Hurts | Peyton Manning, Eli Manning, Nick Foles, Drew Brees, Aaron Rodgers, Cooper Kupp, Joe Montana, Julian Edelman, Von Miller, Jerry Rice, John Elway, Joe Flacco, Emmitt Smith, Troy Aikman, Steve Young, Ray Lewis, Kenneth Walker III=Kenneth Walker | Hines Ward, Kurt Warner, Terrell Davis, Terry Bradshaw, Santonio Holmes, Joe Namath, Bart Starr, Malcolm Smith, Marcus Allen, Roger Staubach, Franco Harris, Lynn Swann, Doug Williams, Phil Simms | Deion Branch, Desmond Howard, Dexter Jackson, Larry Brown, Ottis Anderson, Mark Rypien, John Riggins, Jim Plunkett, Fred Biletnikoff, Larry Csonka, Richard Dent, Len Dawson, Chuck Howley, Jake Scott, Harvey Martin, Randy White ~ Nick Foles, Malcolm Smith ~ Chuck Howley
someone who has won NFL MVP: Patrick Mahomes, Tom Brady, Lamar Jackson, Aaron Rodgers | Peyton Manning, Josh Allen, Matt Ryan, Cam Newton, Matthew Stafford, Adrian Peterson, Brett Favre, LaDainian Tomlinson, Joe Montana, Dan Marino, John Elway, Emmitt Smith, Barry Sanders, Steve Young, Kurt Warner, Jim Brown | Shaun Alexander, Marshall Faulk, Rich Gannon, Steve McNair, Lawrence Taylor, Terrell Davis, Walter Payton, O.J. Simpson=OJ, Thurman Thomas, Johnny Unitas, Terry Bradshaw | Boomer Esiason, Marcus Allen, Ken Stabler, Fran Tarkenton, Earl Campbell, Joe Theismann, Bart Starr, Paul Hornung, Y.A. Tittle, Ken Anderson, Jim Taylor, Brian Sipe, Bert Jones, Mark Moseley, Alan Page, Larry Brown, John Brodie, Roman Gabriel, Earl Morrall, Norm Van Brocklin, Gino Marchetti, Frank Gifford ~ Barry Sanders, Lawrence Taylor ~ Mark Moseley
a Heisman Trophy winner: Joe Burrow, Caleb Williams, Lamar Jackson, Tim Tebow, Johnny Manziel | Kyler Murray, Baker Mayfield, Jayden Daniels, Cam Newton, Travis Hunter, Derrick Henry, Reggie Bush, Jeremiah Smith, Fernando Mendoza, Bryce Young, DeVonta Smith, Marcus Mariota, Jameis Winston, Robert Griffin III=RG3=Robert Griffin, Bo Jackson, Barry Sanders, Mark Ingram, Herschel Walker, O.J. Simpson=OJ | Matt Leinart, Carson Palmer, Sam Bradford, Troy Smith, Ricky Williams, Charles Woodson, Eddie George, Doug Flutie, Tim Brown, Roger Staubach, Tony Dorsett, Marcus Allen, Earl Campbell, Archie Griffin | Eric Crouch, Jason White, Chris Weinke, Ron Dayne, Danny Wuerffel, Desmond Howard, Charlie Ward, Rashaan Salaam, Gino Torretta, Ty Detmer, Andre Ware, Vinny Testaverde, Paul Hornung, Jim Plunkett, Billy Sims, Mike Rozier, George Rogers, Charles White, Steve Spurrier, Johnny Rodgers, John Cappelletti, Pat Sullivan, Steve Owens, Jay Berwanger, Nile Kinnick, Davey O'Brien, Ernie Davis, Billy Cannon, Gary Beban, Mike Garrett, John Huarte, Terry Baker, Joe Bellino, Pete Dawkins, John David Crow, Howard Cassady=Hopalong Cassady, Alan Ameche, Johnny Lattner=John Lattner, Billy Vessels, Dick Kazmaier, Vic Janowicz, Leon Hart, Doak Walker, Johnny Lujack, Glenn Davis, Doc Blanchard, Les Horvath, Angelo Bertelli, Frank Sinkwich, Bruce Smith, Tom Harmon, Clint Frank, Larry Kelley ~ Tim Tebow, Bo Jackson ~ Jay Berwanger
a head coach who has won a Super Bowl: Bill Belichick, Andy Reid | Sean McVay, Nick Sirianni, Mike Tomlin, Pete Carroll, John Harbaugh, Sean Payton, Mike McCarthy, Tom Coughlin, Vince Lombardi, Doug Pederson, Bruce Arians, Tony Dungy, Mike Macdonald | Bill Parcells, Jon Gruden, Bill Cowher, Jimmy Johnson, Don Shula, Tom Landry, Bill Walsh, Mike Ditka, John Madden, Mike Shanahan, Joe Gibbs, Chuck Noll | Brian Billick, Dick Vermeil, Gary Kubiak, Mike Holmgren, Barry Switzer, George Seifert, Hank Stram, Tom Flores, Weeb Ewbank, Don McCafferty ~ Doug Pederson, John Madden ~ Don McCafferty
a football movie: Remember the Titans, The Blind Side, Rudy | Friday Night Lights, The Longest Yard, The Waterboy, Any Given Sunday, Varsity Blues, The Replacements, Little Giants, We Are Marshall, Invincible, Jerry Maguire, Draft Day, Concussion | Gridiron Gang, Necessary Roughness, Brian's Song, Radio, Leatherheads, When the Game Stands Tall, American Underdog, 80 for Brady, The Express, The Game Plan, Home Team, Silver Linings Playbook, Ace Ventura=Ace Ventura Pet Detective, Safety, Him | Wildcats, Semi-Tough, All the Right Moves, North Dallas Forty, Heaven Can Wait, Undefeated, Black Sunday, The Program, Facing the Giants, Woodlawn, Greater, Big Fan, The Comebacks, The Last Boy Scout, Air Bud: Golden Receiver=Golden Receiver, Two for the Money, 12 Mighty Orphans, Possums, Underdogs=The Underdoggs, Paper Lion, 23 Blast, Horse Feathers, The Freshman, Knute Rockne All American, Number One, The Best of Times, Gus, School Ties, Lucas, MASH=M*A*S*H, Johnny Be Good, Quarterback Princess, The Slaughter Rule, Second String, Touchback, National Champions, Everybody's All-American, Jim Thorpe All-American, The Junction Boys, Crazylegs, Trouble Along the Way, My All American ~ The Waterboy, Ace Ventura ~ Horse Feathers
a college football team nickname: Crimson Tide, Bulldogs, Tigers | Buckeyes, Longhorns, Wolverines, Gators, Sooners, Fighting Irish, Trojans, Ducks, Seminoles, Hurricanes, Volunteers=Vols, Wildcats, Nittany Lions | Badgers, Hawkeyes, Aggies, Razorbacks, Gamecocks, Cornhuskers=Huskers, Spartans, Rebels, Hokies, Huskies, Bruins, Cowboys, Sun Devils, Buffaloes, Bears, Hoosiers, Eagles | Mountaineers, Red Raiders, Horned Frogs, Cyclones, Jayhawks, Boilermakers, Terrapins=Terps, Scarlet Knights, Golden Gophers=Gophers, Fighting Illini=Illini, Cardinals, Cavaliers=Wahoos, Tar Heels, Blue Devils, Wolfpack, Demon Deacons, Yellow Jackets, Orange, Panthers, Beavers, Cougars, Golden Bears, Cardinal, Commodores, Broncos, Knights, Bearcats, Owls, Rams, Falcons, Midshipmen, Black Knights, Utes, Mustangs, Bison, Chanticleers, Ragin' Cajuns, Thundering Herd, Zips, Golden Flashes, RedHawks, Chippewas, Blazers, Hilltoppers, Jaguars, Dukes, Monarchs, Green Wave, Golden Hurricane, Roadrunners, Miners, Lobos, Aztecs, Rainbow Warriors, Minutemen, Mean Green, Pirates, Bulls, Bobcats, Rockets, Vandals, Red Wolves, Warhawks, 49ers, Bearkats, Jackrabbits, Grizzlies, Penguins, Leathernecks, Salukis, Lumberjacks, Great Danes, Phoenix, Catamounts, Spiders, Paladins, Wolf Pack ~ Ducks, Sooners ~ Fighting Pickles=Banana Slugs=Horned Frogs
a stat you would see in a box score: Touchdowns=TDs, Yards, Interceptions=INTs=Picks | Sacks, Completions, Receptions=Catches, Passing yards, Rushing yards, Tackles, Fumbles, Carries=Rushing attempts, Attempts=Pass attempts, Points=Score, Receiving yards, Targets, First downs, Field goals, Penalties, Turnovers | Time of possession, Passer rating=Quarterback rating=Rating, Punts, Completion percentage, Third down conversions=Third down percentage=3rd downs, QBR=Total QBR, Yards per carry=YPC, Forced fumbles, Passes defended=Pass breakups=PBU, Tackles for loss=TFL, Extra points=XP, Penalty yards, Total yards | QB hits=Quarterback hits, Yards per catch=Yards per reception, Return yards, Kick returns, Punt returns, Solo tackles, Assisted tackles=Assists, Fumble recoveries, Safeties=Safety, Red zone, Fourth down conversions=4th downs, Longest play=Long, Two-point conversions, Yards per attempt, Total plays=Plays, Punt average, Fumbles lost, Drives, Average, Touchbacks, Inside the 20, Net punting=Net yards, Sack yards lost=Yards lost, Snap counts=Snaps, Attendance, Yards after catch=YAC, Goal to go, Defensive touchdowns, Longest field goal, Kick return average, Blocked kicks, Yards per play, Officials, Scoring drives ~ Punts, Time of possession ~ Blocked kicks
an NFL announcer or TV analyst: Tony Romo, Tom Brady, Troy Aikman, Joe Buck | Cris Collinsworth, Al Michaels, Jim Nantz, John Madden, Michael Strahan, Mike Tirico, Erin Andrews, Greg Olsen, Terry Bradshaw, Howie Long, Stephen A. Smith, Pat McAfee, Peyton Manning, Eli Manning, Kevin Burkhardt, Shannon Sharpe | Kirk Herbstreit, Jimmy Johnson, Jon Gruden, Chris Berman, Pat Summerall, Bob Costas, Howard Cosell, Rich Eisen, Scott Hanson, Adam Schefter, Kurt Warner, J.J. Watt, Boomer Esiason, Randy Moss, Ryan Clark, Rob Gronkowski, Jason Kelce, Deion Sanders, Rex Ryan, Skip Bayless, Marcus Spears | Kay Adams, Ian Rapoport, Ian Eagle, Booger McFarland, Pam Oliver, Kevin Harlan, Dick Enberg, Phil Simms, Daryl Johnston=Moose Johnston, Dan Dierdorf, Frank Gifford, Mark Sanchez, Charissa Thompson, Tracy Wolfson, Melissa Stark, Joe Davis, Nate Burleson, James Brown, Curt Menefee, Kenny Albert, Jonathan Vilma, Trent Green, Louis Riddick, Mina Kimes, Lisa Salters, Laura Rutledge, Bill Cowher, Tony Dungy, Rodney Harrison, Chris Simms, Maria Taylor, Drew Brees, Richard Sherman, Ryan Fitzpatrick, Andrew Whitworth, Tedy Bruschi, Mike Greenberg, Dan Orlovsky, Kyle Brandt, Jay Glazer, Tom Rinaldi, Robert Griffin III=RG3, Andrew Siciliano, Adam Archuleta, Brian Griese, Colleen Wolfe, Kristina Pink, Adam Amin, Keith Jackson, Curt Gowdy, Ray Scott, Merlin Olsen, Myron Cope, Dennis Miller, Paul Maguire, Dick Stockton, Verne Lundquist, Beth Mowins, Spero Dedes, Andrew Catalon, Tony Kornheiser, Don Meredith, Dan Fouts, Tim Ryan, Charles Davis, James Lofton, Tiki Barber, Jason McCourty, Ross Tucker, Chris Myers, Suzy Kolber, Michele Tafoya, Aditi Kinkhabwala, Evan Washburn, Jenny Taft, Merril Hoge, Ron Jaworski, Tom Jackson, Irv Cross, Phyllis George, Brent Musburger, Jimmy the Greek, Hank Stram, Bill Walton ~ John Madden, Tony Romo ~ Dennis Miller
a football trophy or award: Lombardi Trophy=Vince Lombardi Trophy=Super Bowl trophy, Heisman=Heisman Trophy, MVP=Most Valuable Player | Rookie of the Year=Offensive rookie of the year=Defensive rookie of the year, Super Bowl MVP, Walter Payton Man of the Year=Man of the Year, Defensive Player of the Year=DPOY, Offensive Player of the Year=OPOY, Comeback Player of the Year, Coach of the Year, Super Bowl ring=Ring, Pro Bowl | All-Pro, Lamar Hunt Trophy=AFC Championship trophy, George Halas Trophy=Halas trophy=NFC Championship trophy, Biletnikoff Award=Biletnikoff, Butkus Award=Butkus, Doak Walker Award=Doak Walker, Davey O'Brien Award=Davey O'Brien, Hall of Fame, All-American, National championship trophy, Player of the Week | Outland Trophy=Outland, Maxwell Award=Maxwell, Bronko Nagurski Trophy=Nagurski, Chuck Bednarik Award=Bednarik, Jim Thorpe Award=Thorpe, Lou Groza Award=Groza, Ray Guy Award=Ray Guy, John Mackey Award=Mackey, Commander-in-Chief's Trophy=Commander in Chief, Paul Bunyan's Axe=Paul Bunyan Axe, Protector of the Year, Assistant Coach of the Year, Executive of the Year, Art Rooney Award=Art Rooney Sportsmanship, Little Brown Jug, Pro Bowl MVP, Old Oaken Bucket, Rimington Trophy=Rimington, Broyles Award=Broyles, Burlsworth Trophy=Burlsworth, Johnny Unitas Golden Arm=Golden Arm, Manning Award, Joe Moore Award=Joe Moore, Paul Hornung Award=Paul Hornung, Jet Award, Ted Hendricks Award, Bert Bell Award, Floyd of Rosedale, Egg Bowl trophy=Golden Egg, Old Brass Spittoon, Territorial Cup, Walter Camp Award=Walter Camp, Eddie Robinson Award, Iron Skillet, Ed Block Courage Award=Ed Block, Deacon Jones Award, Jim Brown Award, Slab of Bacon, Jeweled Shillelagh, Keg of Nails, Golden Boot, Land of Lincoln Trophy ~ Heisman, Hall of Fame ~ Floyd of Rosedale
an NFL player's nickname: Megatron, Prime Time=Primetime=Neon Deion, Beast Mode, Gronk | TB12=The GOAT=GOAT, King Henry, Sweetness, The Bus, OBJ, The Refrigerator=The Fridge=Refrigerator, Joe Cool, Mean Joe, Ochocinco=Chad Ochocinco=Ocho Cinco, Honey Badger, The Sheriff, Cheetah, CMC, Big Ben, Broadway Joe | Matty Ice, Fitzmagic, Danny Dimes, Minister of Defense, The Juice, Revis Island, The Playmaker, Nuk, Hollywood, LT, AD=All Day, CeeDee, Joe Shiesty=Joe Brrr, Tank, Snacks, Pacman, Captain America, Cadillac, Boomer, Scary Terry, Sauce, Bo Knows, The Gunslinger, Deebo, Hitman | Night Train, Toe=The Toe, Minshew Mania, Bullet Bob, The Assassin, White Shoes, Ironhead, The Snake, Sugar, The Tyler Rose=Tyler Rose, Slash, Too Tall, Hacksaw, Iron Mike, Mr. Irrelevant, Kong, The Edge, Superman, The Freak, Dirty Dan, Big Play Slay, Golden Boy, Jackpot, Meast, The Nigerian Nightmare=Nigerian Nightmare, The Comeback Kid, Captain Comeback, The Kansas Comet, Flash, Bam, Hollywood Brown, Playoff Lenny, Legatron, Crazylegs=Crazy Legs, Galloping Ghost=The Galloping Ghost, Manster, Concrete Charlie, The Stork=The Mad Stork=Mad Stork, The Intimidator, Dr. Doom, Secretary of Defense, Mercury, Deacon, Whizzer, Big Daddy, The Hogs, Bambi, Marion the Barbarian=The Barbarian, Dirty Waters, Smurf, Jaws, The Golden Greek, Slingin' Sammy=Slinging Sammy, Red, Papa Bear, Johnny Blood, Ghost to the Post, Touchdown Tommy, Bubba, The Hammer, Kick Em Jesse, He Hate Me, Automatic Otto, Fast Freddie, The Throwin' Samoan=Throwin Samoan, Bullet Bill ~ Ochocinco, The Refrigerator ~ Crazylegs
someone who owns or has owned an NFL team: Jerry Jones, Robert Kraft | Al Davis, Mark Davis, Dan Snyder, Clark Hunt, Stan Kroenke, Stephen Ross, Jimmy Haslam, Jeffrey Lurie, Arthur Blank, Woody Johnson, Art Rooney=Rooney=Dan Rooney=Art Rooney II, John Mara=Wellington Mara=Mara, Tom Brady, Jim Irsay | David Tepper, Terry Pegula, Shad Khan, Mike Brown=Paul Brown, Josh Harris, George Halas, Magic Johnson, Gayle Benson, Virginia McCaskey=McCaskey=George McCaskey, Dean Spanos=Alex Spanos=Spanos, Jed York, Paul Allen, Jody Allen, Green Bay=The fans=City of Green Bay | Steve Bisciotti, Zygi Wilf=Wilf=Mark Wilf, Michael Bidwill=Bidwill=Bill Bidwill, Amy Adams Strunk, Cal McNair=Bob McNair, Sheila Ford Hamp=Sheila Hamp, Bryan Glazer=Glazer=Malcolm Glazer=Joel Glazer, Rob Walton, Steve Tisch, Tom Benson, Art Modell, Bud Adams, Lamar Hunt, Ralph Wilson, Jerry Richardson, Pat Bowlen, William Clay Ford=Bill Ford=Martha Ford, Curly Lambeau, Carlie Irsay-Gordon=Carlie Irsay, Robert Irsay, Jack Kent Cooke, Eddie DeBartolo=Eddie DeBartolo Jr., Georgia Frontiere, Red McCombs, Condoleezza Rice, Greg Penner, Mellody Hobson=Melody Hobson, Lewis Hamilton, Clint Murchison, Leon Hess, Victor Kiam, Norman Braman, Leonard Tose, Billy Sullivan, James Orthwein, Randy Lerner, Wayne Huizenga, Joe Robbie, Ken Behring, Hugh Culverhouse, Wayne Weaver, Carroll Rosenbloom, George Preston Marshall, Rankin Smith, Edgar Kaiser, John Mecom, Serena Williams, Venus Williams, Marc Anthony, Gloria Estefan, Bert Bell, Tim Mara, Edward Bennett Williams, Barron Hilton, Gene Klein ~ Green Bay, Magic Johnson ~ Condoleezza Rice
a US state with no NFL team: Alabama, Alaska, Hawaii | Oregon, Oklahoma, Montana, Kentucky, Utah, Idaho, Iowa, Kansas, Arkansas, Nebraska, Mississippi, Wyoming | South Carolina, North Dakota, South Dakota, New Mexico, Maine, Vermont, West Virginia | Connecticut, Virginia, Rhode Island, New Hampshire, Delaware ~ Alaska, Hawaii ~ Delaware
a famous NFL defense, unit or group: Legion of Boom=LOB, Steel Curtain, Greatest Show on Turf | Monsters of the Midway, 85 Bears=1985 Bears, Purple People Eaters, No Fly Zone, Doomsday Defense=Doomsday, The Triplets=Triplets, Bills Mafia | Fearsome Foursome, The Hogs=Hogs, Orange Crush, Sacksonville, Killer Bees=Killer B's, Air Coryell, Gang Green, 2000 Ravens, New York Sack Exchange=Sack Exchange, America's Team, West Coast Offense | No-Name Defense=No Name Defense, Dome Patrol, Big Blue Wrecking Crew=Big Blue, Electric Company, 46 defense, Cardiac Cards, Run and Shoot, Over the Hill Gang=Over-the-Hill Gang, The Smurfs=Fun Bunch=The Fun Bunch, The Posse=Posse, Soul Patrol, Grits Blitz=Gritz Blitz, Crunch Bunch, Million Dollar Backfield, Cardiac Cats, Three Amigos, Seven Blocks of Granite, Four Horsemen, Junkyard Dogs, Luv Ya Blue, Thunder and Lightning, Earth Wind and Fire, Smash and Dash ~ Legion of Boom, Bills Mafia ~ Over the Hill Gang
a football league other than the NFL: XFL, USFL, College football=NCAA=College | CFL=Canadian Football League, UFL=United Football League, AFL=American Football League, Arena League=Arena Football League=Arena football | NFL Europe=NFL Europa, AAF=Alliance of American Football, Flag football=Flag football league, High school football=High school, Pop Warner, Fantasy football=Fantasy | WFL=World Football League, AAFC=All-America Football Conference, Lingerie Football League=LFL=Legends Football League, IFL=Indoor Football League, SEC, Big Ten, ACC, Big 12, World League=World League of American Football=WLAF, Women's Football Alliance=WFA, European League of Football=ELF, Fan Controlled Football=FCF, X-League=X League, The Spring League=Spring League, AF2, FXFL, Regional Football League, German Football League=GFL, A7FL, Continental Football League, NAIA, LFA=Liga de Fútbol Americano, National Arena League, Major League Football, Pac-12, Ivy League, BAFA ~ Pop Warner, XFL ~ Lingerie Football League
an old NFL team name that is gone: Redskins=Washington Redskins, Oilers=Houston Oilers, Oakland Raiders | San Diego Chargers, St. Louis Rams=Saint Louis Rams, Washington Football Team, Baltimore Colts, Los Angeles Raiders=LA Raiders | St. Louis Cardinals=Saint Louis Cardinals, Boston Patriots, Phoenix Cardinals, Tennessee Oilers, Chicago Cardinals | New York Titans=Titans of New York, Dallas Texans, Decatur Staleys=Chicago Staleys=Staleys, Portsmouth Spartans, Canton Bulldogs, Frankford Yellow Jackets, Pottsville Maroons, Cleveland Rams, Boston Redskins, Boston Braves, Akron Pros, Duluth Eskimos, Providence Steam Roller=Providence Steamrollers, Steagles, Card-Pitt, Pittsburgh Pirates, Brooklyn Dodgers, New York Yanks=New York Yankees, Dayton Triangles, Rock Island Independents, Oorang Indians, Massillon Tigers, Columbus Panhandles, Hammond Pros, Muncie Flyers, Rochester Jeffersons, Racine Legion, Buffalo Bisons, Cleveland Bulldogs, Milwaukee Badgers, Detroit Panthers, Kansas City Cowboys, Boston Yanks, Brooklyn Tigers, Staten Island Stapletons, Evansville Crimson Giants, Tonawanda Kardex ~ Oilers, Washington Football Team ~ Steagles
an NFL team mascot, by name or what it is: Eagle=Swoop, Bear=Staley Da Bear=Staley, Lion=Roary | Dolphin=T.D.=TD, Falcon=Freddie Falcon, Panther=Sir Purr, Ram=Rampage, Viking=Viktor=Viktor the Viking, Bird, Raven=Poe, Cowboy=Rowdy, Wolf=KC Wolf | Horse=Bronco=Miles=Thunder, Cat, Jaguar=Jaxson de Ville=Jaxson, Tiger=Who Dey, Dog=Gumbo, Bull=Toro, Bison=Buffalo=Billy Buffalo, Pirate=Captain Fear, Patriot=Pat Patriot, Seahawk=Blitz, Cardinal=Big Red, Hawk=Taima, Raccoon=T-Rac | Steely McBeam, Sourdough Sam, Blue=Colt, Chomps, Raider Rusher, Sir Saint, Saint Bernard, Pig=Hog=Major Tuddy, Miner=Prospector, Brownie the Elf=Elf=Brownie, Minuteman ~ KC Wolf=Wolf, T-Rac=Raccoon ~ Steely McBeam
a college football bowl game: Rose Bowl, Sugar Bowl, Orange Bowl | Cotton Bowl, Fiesta Bowl, Peach Bowl, Pop-Tarts Bowl=Pop Tarts Bowl, Super Bowl | Citrus Bowl, Gator Bowl, Alamo Bowl, Sun Bowl, Liberty Bowl, Holiday Bowl, Outback Bowl=ReliaQuest Bowl, Duke's Mayo Bowl=Mayo Bowl, Las Vegas Bowl, Music City Bowl, Famous Idaho Potato Bowl=Potato Bowl, Pinstripe Bowl, Texas Bowl | Military Bowl, Independence Bowl, Hawaii Bowl, Birmingham Bowl, Armed Forces Bowl, New Orleans Bowl, New Mexico Bowl, Cure Bowl, Boca Raton Bowl, Frisco Bowl, Camellia Bowl, Myrtle Beach Bowl, Bahamas Bowl, Fenway Bowl, First Responder Bowl, Quick Lane Bowl=GameAbove Sports Bowl, Cheez-It Bowl=Cheez It Bowl, Arizona Bowl=Snoop Dogg Arizona Bowl, LA Bowl, Salute to Veterans Bowl, Gasparilla Bowl, Bluebonnet Bowl, Poinsettia Bowl, Humanitarian Bowl, Beef O'Brady's Bowl, Little Caesars Pizza Bowl=Pizza Bowl, Meineke Car Care Bowl, Capital One Bowl, Emerald Bowl, Belk Bowl, Freedom Bowl, Aloha Bowl, Motor City Bowl, GoDaddy Bowl, Blockbuster Bowl, Salad Bowl, Celebration Bowl, Rate Bowl, Senior Bowl ~ Pop-Tarts Bowl, Duke's Mayo Bowl ~ Bacardi Bowl=Raisin Bowl=Galleryfurniture.com Bowl=Poulan Weed Eater Independence Bowl
a channel or app that shows football: ESPN, NBC, CBS | Fox, ABC, Amazon Prime=Prime Video=Prime, Netflix, YouTube TV=YouTube, NFL Network, Peacock, NFL RedZone=RedZone | Hulu, Paramount+=Paramount Plus=Paramount, NFL+=NFL Plus=NFL app, DirecTV=Sunday Ticket, ESPN+=ESPN Plus, Big Ten Network=BTN, SEC Network, Fox Sports=FS1, Sling=Sling TV, Fubo=FuboTV | ACC Network, ESPN2, ESPNU, Telemundo, Univision, TNT, TBS, truTV, CBS Sports Network, FS2, Nickelodeon, Disney+=Disney Plus, HBO Max=Max, Twitch, Tubi, The CW=CW, USA Network, Longhorn Network, Twitter=X, DAZN, Sky Sports, Yahoo Sports, Pac-12 Network, Roku, Philo, TikTok, Facebook, UniMás=Unimas, Xfinity=Comcast, Dish ~ Nickelodeon, Netflix ~ Disney XD=DuMont
`;
const clean = s => String(s).normalize('NFD').replace(/[\u0300-\u036f.'’*!?]/g, '').toLowerCase().replace(/([a-z])\1{2,}/g, '$1$1').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim().replace(/^(the|a|an|some|my) (?=\S)/, '');
const NICK = {mike: 'michael', matt: 'matthew', chris: 'christopher', joe: 'joseph', nick: 'nicholas', dan: 'daniel', dave: 'david', rob: 'robert', bob: 'robert', bobby: 'robert', bill: 'william', will: 'william', tom: 'thomas', tommy: 'thomas', jim: 'james', jimmy: 'james', steve: 'steven', stephen: 'steven', tony: 'anthony', ben: 'benjamin', josh: 'joshua', alex: 'alexander', zach: 'zachary', zack: 'zachary', sam: 'samuel', ken: 'kenneth', kenny: 'kenneth', greg: 'gregory', jeff: 'jeffrey', jon: 'jonathan', drew: 'andrew', andy: 'andrew', pat: 'patrick', rich: 'richard', ron: 'ronald', don: 'donald', ed: 'edward', eddie: 'edward', cam: 'cameron', jake: 'jacob', nate: 'nathaniel', gabe: 'gabriel', charlie: 'charles'};
const SUF = /^(jr|sr|ii|iii|iv|v)$/;
const nameKey = s => { const w = clean(s).split(' ').filter((x, i) => !i || !SUF.test(x)); w[0] = NICK[w[0]] || w[0]; return w; };

let OF = null, BANK = null;
// every prompt, ready to look answers up in. PEOPLE is people.json
function bank(DATA, PEOPLE) {
  if (BANK && OF === PEOPLE) return BANK;
  const nick = {}; for (const t of Object.values(DATA.teams)) { const c = t.name.slice(0, -t.nick.length - 1), ab = {'Los Angeles': 'LA', 'New York': 'NY', 'New England': 'NE', 'Kansas City': 'KC', 'Tampa Bay': 'Tampa', 'San Francisco': 'SF'}[c]; nick[t.nick] = [t.name, c, ...(ab ? [ab, `${ab} ${t.nick}`] : [])]; }
  const all = {}, decks = {list: [], men: [], team: [], school: [], count: [], college: [], draft: [], start: []};
  for (const line of THINGS.trim().split('\n')) {
    const i = line.indexOf(': '), q = line.slice(0, i), team = /^an NFL team/.test(q), L = [];
    const [main, clever, gem] = line.slice(i + 2).split(' ~ '), at = {}, put = (x, r) => {
      const [n, ...also] = x.trim().split('='), keys = [n, ...also, ...(team && nick[n] || [])].map(clean), had = keys.map(k => at[k]).find(Boolean);
      if (had && r !== 1 && r !== 5) return; const a = had || {n, r, keys: []}; if (!had) L.push(a); a.r = r; for (const k of keys) if (!at[k]) { at[k] = a; a.keys.push(k); } };
    main.split(' | ').forEach((g, r) => g.split(', ').forEach(x => put(x, [0, 2, 3, 4, 4][r]))); clever.split(', ').forEach(x => put(x, 1)); put(gem, 5);
    all[q] = {q, k: 'thing', L}; decks[MEN.test(q) ? 'men' : 'list'].push(q);
  }
  // the counted ones: rows of [name, count, other ways to say it...]
  for (const F of PEOPLE.fact.concat(PEOPLE.start)) {
    const start = PEOPLE.start.includes(F), P = {q: F.q, k: F.w ? 'who' : 'thing', u: F.u, x: F.x, L: null, N: {}}, at = {};
    P.rows = F.a.map(([n, c, ...also], i) => { P.N[n] = c; const keys = [n, ...also, ...(/^an NFL team/.test(F.q) && nick[n] || [])].map(F.w ? x => nameKey(x).join(' ') : clean).filter(k => k && !at[k] && (at[k] = 1)); return {n, r: rank(F, i), keys, last: F.w ? nameKey(n).slice(1).join(' ') : ''}; });
    P.L = P.rows; all[F.q] = P; decks[start ? 'start' : MEN.test(F.q) ? 'men' : /^an NFL team/.test(F.q) ? 'team' : /^a college/.test(F.q) ? 'school' : 'count'].push(F.q);
  }
  for (const k of ['college', 'draft']) for (const [q, A] of PEOPLE[k]) { all[q] = {q, k, A}; decks[k].push(q); }
  OF = PEOPLE; return BANK = {all, decks};
}
// a counted answer's grade: how far down the list it stands, or how often it happened (c). The same count is always worth
// the same. The rarest is worth 100, unless more than two share it
function rank({a, c}, i) {
  const n = a.length, at = j => a[j][1] ?? 1, k = at(i); let lo = i, hi = i; while (lo && at(lo - 1) === k) lo--; while (hi < n - 1 && at(hi + 1) === k) hi++;
  if (hi === n - 1) return hi - lo < 2 ? 5 : 4; if (c) { const r = c.findIndex(x => k >= x); return r < 0 ? 4 : r; }
  const p = (lo + hi) / 2 / n, r = [.12, .25, .5, .78].findIndex(x => p < x); return r < 0 ? 4 : r;
}
// what was counted for this answer: "called 2 times since 2023"
function why(q, n) { const P = BANK && BANK.all[q]; if (!P || !P.u || P.N[n] == null) return ''; const c = P.N[n]; return P.u.replace('#', c.toLocaleString('en-US')).replace('~', c === 1 ? '' : 's'); }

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
function read(P, text) {
  const t = clean(text), u = t.replace(/ (plays?|route|stadium|field|penalty|movie|team|trophy|award|celebration|coach|defense|injury|pass|run)$/, '');
  if (P.x) { const x = P.L.find(x => x.keys.some(k => k === t.replace(/ to /, ' ') || glue(k) === t)); return x ? {x, how: 'yes'} : null; }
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
    x = !/last name/.test(P.q) && L.find(x => lastName(x) === t); if (x) return yes(x);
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
  const A = sense(t), size = W => W.reduce((n, w) => n + Math.max(2, w.length), 0); let best = null, top = 0, tie = 0, whole = false; const holds = new Set(), team = /NFL team/.test(P.q);
  if (!team) for (const x of L) for (const k of x.keys) {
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
const open = (key, day, qs) => ({v: 5, key, day, qs, step: 'intro', i: 0, at: 0, ans: []});
// two lists, a team, a college, something counted, someone from football, and one about players
const FANS = ['start', 'college', 'draft'];
function forDay(day, DATA, PEOPLE) {
  const B = bank(DATA, PEOPLE).decks, n = dayNo(day) + 9999, k = FANS[n % 3], [first, ...rest] = deal(B.list, 'list', n, 2);
  for (const d of ['team', 'school', 'count', 'men']) rest.push(deal(B[d], d, n, 1)[0]); rest.push(deal(B[k], k, Math.floor(n / 3), 1)[0]);
  return open('ball' + day, day, [first, ...shuffled(rest, day)]);
}
function practice(n, DATA, PEOPLE) {
  const B = bank(DATA, PEOPLE).decks, any = (d, k) => shuffled(B[d], k + n), [first, ...rest] = any('list', 'p').slice(0, 2);
  for (const d of ['team', 'school', 'count', 'men', FANS[hashS('p' + n) % 3]]) rest.push(any(d, 'p')[0]); return open('try' + n, null, [first, ...shuffled(rest, 'q' + n)]);
}
const ok = (R, DATA, PEOPLE) => !!R && R.v === 5 && Array.isArray(R.qs) && R.qs.length === QS && Array.isArray(R.ans) && R.qs.every(q => bank(DATA, PEOPLE).all[q]);

// ---------- playing ----------
const left = (R, now) => R.step !== 'ask' ? 0 : Math.max(0, Math.min(SECS, SECS - (now - R.at) / 1000));
function start(R, now) {
  if (R.step === 'shown' && R.ans.length < QS) R.i++; else if (R.step !== 'intro') return false;
  R.step = 'ask'; R.at = now; return true;
}
// what each grade could have been: one example of each, never the one given
function shelf(P, key, not) { const L = answers(P); return [5, 4, 3, 2, 1, 0].map(r => { const M = L.filter(x => x.r === r && x.n !== not); return M.length ? [r, M[Math.floor(roll(key, P.q, r) * M.length)].n] : null; }).filter(Boolean); }
function close(R, a, DATA, PEOPLE) { a.y = GRADES[a.g][0]; a.also = shelf(bank(DATA, PEOPLE).all[R.qs[R.i]], R.key, a.n); R.ans.push(a); R.step = 'shown'; return true; }
// The first answer that fits is locked in. Anything else costs nothing but time: {no: what was typed, real: it is an answer to
// something else}. If it is close to something, it asks: {maybe: the answer}
function answer(R, text, DATA, PEOPLE, now) {
  if (R.step !== 'ask') return false; if (left(R, now) <= 0) return expire(R, DATA, PEOPLE, now);
  const P = bank(DATA, PEOPLE).all[R.qs[R.i]], t = String(text).trim().slice(0, 60); if (!clean(t)) return false;
  const m = read(P, t); if (!m) return {no: t, real: real(clean(t)) || real(nameKey(t).join(' '))}; if (m.how === 'maybe') return {maybe: m.x.n};
  return close(R, Object.assign({n: m.x.n, g: m.x.r}, m.how !== 'yes' ? {from: t} : null), DATA, PEOPLE);
}
function expire(R, DATA, PEOPLE, now) { if (R.step !== 'ask' || left(R, now) > 0) return false; close(R, {n: '', g: 6, late: 1}, DATA, PEOPLE); return true; }
const finish = R => { if (R.step !== 'shown' || R.ans.length < QS) return false; R.step = 'over'; return true; };

// ---------- the score ----------
// The seven answers are one drive from your own goal line. A touchdown takes 600 points: seven answers worth 85 are not enough.
// Without one the drive ends at their 21 or before, so nobody is stopped at the 1
const TD = 600, spot = pts => pts >= TD ? 100 : Math.floor(pts / 7.5);
const where = y => y >= 100 ? 'the end zone' : y === 50 ? 'midfield' : y < 1 ? 'your goal line' : y < 50 ? `your ${y}` : `their ${100 - y}`;
// how many answers in a row, up to now, were worth 60 or more
const hot = R => { let n = 0; for (let i = R.ans.length - 1; i >= 0 && R.ans[i].y >= 60; i--) n++; return n; };
// the one line worth shouting after an answer, or nothing
function hype(R) {
  const a = R.ans[R.ans.length - 1]; if (!a || !a.y) return '';
  const n = hot(R), to = points(R), b = spot(to), was = spot(to - a.y), before = R.ans[R.ans.length - 2];
  return to >= TD && to - a.y < TD ? 'Touchdown!' : a.y === 100 ? 'As rare as it gets!' : n >= 5 ? `${n} in a row. Unreal!` : n >= 3 ? `${n} in a row. On fire!` : was < 50 && b >= 50 ? 'Across midfield!' : n === 2 ? '2 in a row. Heating up!' : before && !before.y && a.y >= 60 ? 'Bounced right back!' : '';
}
// the last answer, with the end zone still in reach
const forTD = R => R.ans.length === QS - 1 && points(R) < TD && points(R) + 100 >= TD;
const STARS = [150, 280, 390];
const points = R => R.ans.reduce((t, a) => t + a.y, 0);
function result(R) {
  const score = points(R), best = R.ans.map((a, i) => ({n: a.n, g: a.g, y: a.y, q: R.qs[i]})).filter(a => a.y).sort((a, b) => b.y - a.y)[0] || null;
  return {score, best, stars: STARS.filter(n => score >= n).length, label: score >= TD ? 'Touchdown' : score < 8 ? 'Went nowhere' : `Drove to ${where(spot(score))}`, grid: R.ans.map(a => a.g).join(''), pts: R.ans.map(a => a.y), rec: `${R.ans.filter(a => a.y).length}/${QS}`};
}
const emoji = grid => [...String(grid)].map(x => (GRADES[+x] || GRADES[6])[2]).join('');
// a friend's score in a link: the day, and the points of each answer. Never the answers
const pack = (no, pts) => [no, ...pts].join('.');
function unpack(s) {
  const L = String(s || '').split('.').map(x => /^\d{1,5}$/.test(x) ? +x : NaN); if (L.length !== QS + 1 || L.some(isNaN) || L[0] < 1 || L.slice(1).some(x => !GRADES.some(g => g[0] === x))) return null;
  return {no: L[0], pts: L.slice(1), score: L.slice(1).reduce((a, b) => a + b, 0)};
}

const api = {GRADES, STARS, QS, SECS, dayNo, bank, answers, find, read, forDay, practice, ok, left, start, answer, why, expire, finish, points, hot, hype, forTD, spot, where, TD, result, emoji, pack, unpack};
if (typeof module !== 'undefined') module.exports = api; else root.BK = api;
})(typeof self !== 'undefined' ? self : this);
