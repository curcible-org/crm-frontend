// The larger cities of each state, province and some other countries, the largest first. Only to pick from while somebody types: any other town can be typed.
const LIST = `AL:Birmingham,Huntsville,Montgomery,Mobile,Tuscaloosa,Hoover,Auburn
AK:Anchorage,Fairbanks,Juneau
AZ:Phoenix,Tucson,Mesa,Chandler,Gilbert,Glendale,Scottsdale,Peoria,Tempe,Surprise,Goodyear,Flagstaff,Yuma,Sedona
AR:Little Rock,Fayetteville,Fort Smith,Springdale,Jonesboro,Rogers,Bentonville
CA:Los Angeles,San Diego,San Jose,San Francisco,Fresno,Sacramento,Long Beach,Oakland,Bakersfield,Anaheim,Stockton,Riverside,Irvine,Santa Ana,Chula Vista,Fremont,Santa Clarita,San Bernardino,Modesto,Fontana,Oxnard,Huntington Beach,Glendale,Ontario,Santa Rosa,Pasadena,Berkeley,Santa Barbara,Santa Monica,Palo Alto,Napa,Santa Cruz,Palm Springs,Malibu
CO:Denver,Colorado Springs,Aurora,Fort Collins,Lakewood,Thornton,Arvada,Boulder,Greeley,Pueblo,Aspen,Vail
CT:Bridgeport,Stamford,New Haven,Hartford,Waterbury,Norwalk,Danbury,Greenwich
DE:Wilmington,Dover,Newark
DC:Washington
FL:Jacksonville,Miami,Tampa,Orlando,St. Petersburg,Port St. Lucie,Cape Coral,Hialeah,Tallahassee,Fort Lauderdale,Pembroke Pines,Hollywood,Gainesville,Coral Springs,Clearwater,Palm Bay,West Palm Beach,Lakeland,Boca Raton,Miami Beach,Naples,Fort Myers,Sarasota,Pensacola,Daytona Beach,Key West
GA:Atlanta,Columbus,Augusta,Macon,Savannah,Athens,Sandy Springs,Roswell,Alpharetta,Marietta
HI:Honolulu,Hilo,Kailua,Lahaina
ID:Boise,Meridian,Nampa,Idaho Falls,Coeur d'Alene
IL:Chicago,Aurora,Joliet,Naperville,Rockford,Springfield,Elgin,Peoria,Champaign,Evanston
IN:Indianapolis,Fort Wayne,Evansville,South Bend,Carmel,Fishers,Bloomington,Lafayette
IA:Des Moines,Cedar Rapids,Davenport,Sioux City,Iowa City,Ames
KS:Wichita,Overland Park,Kansas City,Olathe,Topeka,Lawrence
KY:Louisville,Lexington,Bowling Green,Owensboro,Covington
LA:New Orleans,Baton Rouge,Shreveport,Lafayette,Lake Charles
ME:Portland,Lewiston,Bangor,Bar Harbor
MD:Baltimore,Columbia,Germantown,Silver Spring,Frederick,Rockville,Gaithersburg,Bethesda,Annapolis,Ocean City
MA:Boston,Worcester,Springfield,Cambridge,Lowell,Brockton,Quincy,Salem,Plymouth
MI:Detroit,Grand Rapids,Warren,Sterling Heights,Ann Arbor,Lansing,Dearborn,Flint,Troy,Kalamazoo,Traverse City
MN:Minneapolis,St. Paul,Rochester,Bloomington,Duluth,Brooklyn Park,Plymouth
MS:Jackson,Gulfport,Southaven,Biloxi,Hattiesburg,Oxford
MO:Kansas City,St. Louis,Springfield,Columbia,Independence,Lee's Summit,Branson
MT:Billings,Missoula,Great Falls,Bozeman,Helena,Whitefish
NE:Omaha,Lincoln,Bellevue,Grand Island
NV:Las Vegas,Henderson,Reno,North Las Vegas,Sparks,Carson City
NH:Manchester,Nashua,Concord,Portsmouth
NJ:Newark,Jersey City,Paterson,Elizabeth,Edison,Trenton,Princeton,Hoboken,Atlantic City,Cherry Hill
NM:Albuquerque,Las Cruces,Rio Rancho,Santa Fe,Taos
NY:New York City,Buffalo,Yonkers,Rochester,Syracuse,Albany,New Rochelle,White Plains,Ithaca,Saratoga Springs,Brooklyn,Queens,Manhattan,Bronx,Staten Island
NC:Charlotte,Raleigh,Greensboro,Durham,Winston-Salem,Fayetteville,Cary,Wilmington,High Point,Concord,Asheville,Chapel Hill
ND:Fargo,Bismarck,Grand Forks,Minot
OH:Columbus,Cleveland,Cincinnati,Toledo,Akron,Dayton,Canton,Dublin,Youngstown
OK:Oklahoma City,Tulsa,Norman,Broken Arrow,Edmond
OR:Portland,Eugene,Salem,Gresham,Hillsboro,Beaverton,Bend,Medford,Ashland
PA:Philadelphia,Pittsburgh,Allentown,Reading,Erie,Scranton,Bethlehem,Lancaster,Harrisburg,York,State College
PR:San Juan,Ponce,Carolina
RI:Providence,Warwick,Cranston,Newport
SC:Charleston,Columbia,North Charleston,Mount Pleasant,Greenville,Rock Hill,Myrtle Beach,Hilton Head Island
SD:Sioux Falls,Rapid City
TN:Nashville,Memphis,Knoxville,Chattanooga,Clarksville,Murfreesboro,Franklin,Gatlinburg
TX:Houston,San Antonio,Dallas,Austin,Fort Worth,El Paso,Arlington,Corpus Christi,Plano,Lubbock,Laredo,Irving,Garland,Frisco,McKinney,Amarillo,Grand Prairie,Brownsville,Killeen,Denton,Waco,The Woodlands,Round Rock,Allen,Richardson,Sugar Land,College Station,Galveston,Fredericksburg
UT:Salt Lake City,West Valley City,Provo,West Jordan,Orem,Sandy,Ogden,St. George,Park City,Moab
VT:Burlington,Montpelier,Stowe
VA:Virginia Beach,Chesapeake,Norfolk,Richmond,Arlington,Newport News,Alexandria,Hampton,Roanoke,Charlottesville,Williamsburg,Fairfax
WA:Seattle,Spokane,Tacoma,Vancouver,Bellevue,Kent,Everett,Renton,Redmond,Kirkland,Olympia,Bellingham
WV:Charleston,Huntington,Morgantown
WI:Milwaukee,Madison,Green Bay,Kenosha,Racine,Appleton,Lake Geneva
WY:Cheyenne,Casper,Laramie,Jackson
AB:Calgary,Edmonton,Red Deer,Lethbridge,Medicine Hat,Airdrie,Banff,Canmore
BC:Vancouver,Surrey,Burnaby,Richmond,Victoria,Abbotsford,Coquitlam,Langley,Kelowna,Kamloops,Nanaimo,Whistler,Tofino
MB:Winnipeg,Brandon
NB:Moncton,Saint John,Fredericton
NL:St. John's
NT:Yellowknife
NS:Halifax,Dartmouth,Sydney
NU:Iqaluit
ON:Toronto,Ottawa,Mississauga,Brampton,Hamilton,London,Markham,Vaughan,Kitchener,Windsor,Richmond Hill,Oakville,Burlington,Oshawa,Barrie,Sudbury,St. Catharines,Cambridge,Kingston,Guelph,Waterloo,Ajax,Milton,Niagara Falls,Peterborough,Niagara-on-the-Lake
PE:Charlottetown
QC:Montreal,Quebec City,Laval,Gatineau,Longueuil,Sherbrooke,Trois-Rivières,Mont-Tremblant
SK:Saskatoon,Regina
YT:Whitehorse
United Kingdom:London,Birmingham,Manchester,Glasgow,Liverpool,Leeds,Bristol,Edinburgh,Cardiff,Belfast
Ireland:Dublin,Cork,Galway
Australia:Sydney,Melbourne,Brisbane,Perth,Adelaide,Gold Coast
New Zealand:Auckland,Wellington,Christchurch,Queenstown
India:Mumbai,Delhi,Bengaluru,Hyderabad,Ahmedabad,Chennai,Kolkata,Pune,Jaipur,Surat
United Arab Emirates:Dubai,Abu Dhabi
France:Paris,Lyon,Nice
Germany:Berlin,Hamburg,Munich,Frankfurt
Spain:Madrid,Barcelona
Italy:Rome,Milan,Florence,Venice
Netherlands:Amsterdam
Singapore:Singapore
Mexico:Mexico City,Guadalajara,Cancún,Tulum`;
/** “Austin, TX” and “Paris, France”: the largest of every state first, and the states with many large ones a little sooner. */
export const CITIES = LIST.split('\n').flatMap((line) => { const [of, names] = line.split(':'); return names.split(',').map((name, at) => ({ name: `${name}, ${of}`, at: ['CA', 'TX', 'FL', 'NY', 'ON'].includes(of) ? at - 1 : at })); }).sort((x, y) => x.at - y.at).map((x) => x.name);
