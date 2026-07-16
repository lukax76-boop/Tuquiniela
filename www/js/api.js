// Sports database and API Simulator module
import { t } from './lang.js';
import { getCurrentUser, isSupabaseConfigured } from './auth.js?v=23.2';
import { supabase } from './supabase.js?v=23.2';

export const CONFIG_FORCE_ALL_LEAGUES_ACTIVE = false; // Set to true to override and enable all leagues during tests

export const leagues = {
  "premier-league": { name: "Premier League", sport: "soccer", hasDraw: true, flag: "🇬🇧" },
  "laliga": { name: "LaLiga", sport: "soccer", hasDraw: true, flag: "🇪🇸" },
  "serie-a": { name: "Serie A", sport: "soccer", hasDraw: true, flag: "🇮🇹" },
  "bundesliga": { name: "Bundesliga", sport: "soccer", hasDraw: true, flag: "🇩🇪" },
  "ligue-1": { name: "Ligue 1", sport: "soccer", hasDraw: true, flag: "🇫🇷" },
  "champions-league": { name: "UEFA Champions League", sport: "soccer", hasDraw: true, flag: "🇪🇺" },
  "libertadores": { name: "Conmebol Libertadores", sport: "soccer", hasDraw: true, flag: "🏆" },
  "mlb": { name: "MLB", sport: "baseball", hasDraw: false, flag: "🇺🇸" },
  "nba": { name: "NBA", sport: "basketball", hasDraw: false, flag: "🏀" },
  "nfl": { name: "NFL", sport: "football", hasDraw: false, flag: "🏈" },
  "nhl": { name: "NHL", sport: "hockey", hasDraw: false, flag: "🏒" },
  "lmb": { name: "LMB", sport: "baseball", hasDraw: false, flag: "🇲🇽" },
  "lmp": { name: "LMP", sport: "baseball", hasDraw: false, flag: "⚾" },
  "liga-mx": { name: "Liga MX", sport: "soccer", hasDraw: true, flag: "🇲🇽" }
};

// Dynamically compute active leagues based on current real-world calendar months
const currentMonth = new Date().getMonth() + 1; // 1-indexed (Jan = 1, Dec = 12)

const leagueSeasons = {
  "premier-league": [8, 9, 10, 11, 12, 1, 2, 3, 4, 5], // Aug - May
  "laliga": [8, 9, 10, 11, 12, 1, 2, 3, 4, 5],         // Aug - May
  "serie-a": [8, 9, 10, 11, 12, 1, 2, 3, 4, 5],         // Aug - May
  "bundesliga": [8, 9, 10, 11, 12, 1, 2, 3, 4, 5],      // Aug - May
  "ligue-1": [8, 9, 10, 11, 12, 1, 2, 3, 4, 5],         // Aug - May
  "champions-league": [9, 10, 11, 12, 1, 2, 3, 4, 5, 6],// Sept - June
  "libertadores": [2, 3, 4, 5, 6, 7, 8, 9, 10, 11],     // Feb - Nov
  "mlb": [4, 5, 6, 7, 8, 9, 10, 11],                    // Apr - Nov
  "nba": [10, 11, 12, 1, 2, 3, 4, 5, 6],                // Oct - June
  "nfl": [9, 10, 11, 12, 1, 2],                         // Sept - Feb
  "nhl": [10, 11, 12, 1, 2, 3, 4, 5, 6],                // Oct - June
  "lmb": [4, 5, 6, 7, 8, 9],                            // Apr - Sept
  "lmp": [10, 11, 12, 1],                               // Oct - Jan
  "liga-mx": [7, 8, 9, 10, 11, 12, 1, 2, 3, 4, 5]       // July - May
};

Object.keys(leagues).forEach(id => {
  if (CONFIG_FORCE_ALL_LEAGUES_ACTIVE) {
    leagues[id].active = true;
  } else {
    const activeMonths = leagueSeasons[id] || [];
    leagues[id].active = activeMonths.includes(currentMonth);
  }
});

const defaultTeams = {
  "premier-league": ["Man City", "Arsenal", "Liverpool", "Aston Villa", "Tottenham", "Chelsea", "Man United", "Newcastle"],
  "laliga": ["Real Madrid", "Barcelona", "Girona", "Atletico Madrid", "Athletic Club", "Real Sociedad", "Real Betis", "Valencia"],
  "serie-a": ["Inter Milan", "AC Milan", "Juventus", "Atalanta", "Bologna", "AS Roma", "Lazio", "Fiorentina"],
  "bundesliga": ["Bayer Leverkusen", "Bayern Munich", "VfB Stuttgart", "RB Leipzig", "Dortmund", "Frankfurt", "Hoffenheim", "Freiburg"],
  "ligue-1": ["PSG", "Monaco", "Lille", "Brest", "Nice", "Lens", "Marseille", "Lyon"],
  "champions-league": ["Real Madrid", "Man City", "Bayern Munich", "PSG", "Inter Milan", "Dortmund", "Arsenal", "Barcelona"],
  "libertadores": ["Fluminense", "Boca Juniors", "River Plate", "Palmeiras", "Flamengo", "Sao Paulo", "LDU Quito", "Peñarol"],
  "mlb": [
    "New York Yankees", "Boston Red Sox",
    "Houston Astros", "Texas Rangers",
    "Los Angeles Dodgers", "San Francisco Giants",
    "Atlanta Braves", "Philadelphia Phillies",
    "Chicago Cubs", "St. Louis Cardinals",
    "Baltimore Orioles", "Toronto Blue Jays",
    "Cleveland Guardians", "Minnesota Twins",
    "Arizona Diamondbacks", "San Diego Padres",
    "Seattle Mariners", "Oakland Athletics",
    "New York Mets", "Washington Nationals",
    "Cincinnati Reds", "Pittsburgh Pirates",
    "Tampa Bay Rays", "Chicago White Sox"
  ],
  "nba": [
    "Boston Celtics", "Dallas Mavericks",
    "Los Angeles Lakers", "Golden State Warriors",
    "Milwaukee Bucks", "Denver Nuggets",
    "Miami Heat", "Phoenix Suns",
    "Chicago Bulls", "New York Knicks",
    "Philadelphia 76ers", "Brooklyn Nets",
    "Los Angeles Clippers", "Houston Rockets",
    "San Antonio Spurs", "Memphis Grizzlies"
  ],
  "nfl": ["KC Chiefs", "SF 49ers", "Baltimore Ravens", "Dallas Cowboys", "Buffalo Bills", "Philly Eagles", "Detroit Lions", "Miami Dolphins"],
  "nhl": [
    "Florida Panthers", "Edmonton Oilers",
    "New York Rangers", "Dallas Stars",
    "Boston Bruins", "Vegas Golden Knights",
    "Toronto Maple Leafs", "Colorado Avalanche",
    "Detroit Red Wings", "Montreal Canadiens",
    "Chicago Blackhawks", "Pittsburgh Penguins",
    "Washington Capitals", "Tampa Bay Lightning",
    "Seattle Kraken", "Vancouver Canucks"
  ],
  "lmb": ["Diablos Rojos", "Sultanes Monterrey", "Leones Yucatán", "Toros Tijuana", "Acereros Monclova", "Pericos Puebla", "El Águila Veracruz", "Guerreros Oaxaca"],
  "lmp": ["Tomateros Culiacán", "Naranjeros Hermosillo", "Venados Mazatlán", "Yaquis Obregón", "Cañeros Los Mochis", "Charros Jalisco", "Águilas Mexicali", "Mayos Navojoa"],
  "liga-mx": ["América", "Guadalajara", "Cruz Azul", "Pumas UNAM", "Tigres UANL", "Monterrey", "Toluca", "Pachuca"]
};

// Simulated Current System Time
// We start it at 2026-06-28 14:00 (matching user's local metadata)
let clockManipulated = false;

export function getSimulatedTime() {
  const localTime = Date.now();
  if (!clockManipulated) {
    const lastSaved = parseInt(localStorage.getItem("tuquiniela_last_active_time") || "0", 10);
    if (localTime >= lastSaved) {
      localStorage.setItem("tuquiniela_last_active_time", localTime.toString());
    } else {
      clockManipulated = true;
      console.warn("[SECURITY] Clock manipulation detected! Local clock went backwards.");
    }
  }
  return localTime;
}

export function setSimulatedTime(timestamp) {
  // Discard simulation changes since dev panel was removed
}

// Initialize Fixtures database in LocalStorage if empty
export function initSportsDatabase() {
  const version = localStorage.getItem("tuquiniela_db_version");
  if (version !== "23.2") {
    localStorage.removeItem("tuquiniela_sports_db");
    localStorage.removeItem("tuquiniela_last_active_time");
    localStorage.removeItem("tuquiniela_pools");
    localStorage.setItem("tuquiniela_db_version", "23.2");
    clockManipulated = false;
  }
  let db = localStorage.getItem("tuquiniela_sports_db");
  if (!db) {
    db = generateMockDatabase();
    localStorage.setItem("tuquiniela_sports_db", JSON.stringify(db));
  } else {
    db = JSON.parse(db);
  }
  return db;
}

export function saveSportsDatabase(db) {
  localStorage.setItem("tuquiniela_sports_db", JSON.stringify(db));
}

const teamLogos = {
  // Premier League
  "Man City": "https://crests.football-data.org/65.png",
  "Arsenal": "https://crests.football-data.org/57.png",
  "Liverpool": "https://crests.football-data.org/64.png",
  "Aston Villa": "https://crests.football-data.org/58.png",
  "Tottenham": "https://crests.football-data.org/73.png",
  "Chelsea": "https://crests.football-data.org/61.png",
  "Man United": "https://crests.football-data.org/66.png",
  "Newcastle": "https://crests.football-data.org/67.png",
  
  // LaLiga
  "Real Madrid": "https://crests.football-data.org/86.png",
  "Barcelona": "https://crests.football-data.org/81.png",
  "Girona": "https://crests.football-data.org/298.png",
  "Atletico Madrid": "https://crests.football-data.org/78.png",
  "Athletic Club": "https://crests.football-data.org/77.png",
  "Real Sociedad": "https://crests.football-data.org/92.png",
  "Real Betis": "https://crests.football-data.org/90.png",
  "Valencia": "https://crests.football-data.org/95.png",

  // Serie A
  "Inter Milan": "https://crests.football-data.org/108.png",
  "AC Milan": "https://crests.football-data.org/98.png",
  "Juventus": "https://crests.football-data.org/109.png",
  "Atalanta": "https://crests.football-data.org/102.png",
  "Bologna": "https://crests.football-data.org/103.png",
  "AS Roma": "https://crests.football-data.org/100.png",
  "Lazio": "https://crests.football-data.org/110.png",
  "Fiorentina": "https://crests.football-data.org/99.png",

  // Bundesliga
  "Bayer Leverkusen": "https://crests.football-data.org/3.png",
  "Bayern Munich": "https://crests.football-data.org/5.png",
  "VfB Stuttgart": "https://crests.football-data.org/10.png",
  "RB Leipzig": "https://crests.football-data.org/721.png",
  "Dortmund": "https://crests.football-data.org/4.png",
  "Frankfurt": "https://crests.football-data.org/19.png",
  "Hoffenheim": "https://crests.football-data.org/2.png",
  "Freiburg": "https://crests.football-data.org/17.png",

  // Ligue 1
  "PSG": "https://crests.football-data.org/524.png",
  "Monaco": "https://crests.football-data.org/548.png",
  "Lille": "https://crests.football-data.org/521.png",
  "Brest": "https://crests.football-data.org/512.png",
  "Nice": "https://crests.football-data.org/522.png",
  "Lens": "https://crests.football-data.org/546.png",
  "Marseille": "https://crests.football-data.org/516.png",
  "Lyon": "https://crests.football-data.org/523.png",

  // CONMEBOL Libertadores
  "Fluminense": "https://a.espncdn.com/i/teamlogos/soccer/500/3445.png",
  "Fluminense-RJ": "https://a.espncdn.com/i/teamlogos/soccer/500/3445.png",
  "Boca Juniors": "https://a.espncdn.com/i/teamlogos/soccer/500/5.png",
  "River Plate": "https://a.espncdn.com/i/teamlogos/soccer/500/16.png",
  "Palmeiras": "https://a.espncdn.com/i/teamlogos/soccer/500/2029.png",
  "Palmeiras-SP": "https://a.espncdn.com/i/teamlogos/soccer/500/2029.png",
  "Flamengo": "https://a.espncdn.com/i/teamlogos/soccer/500/819.png",
  "Flamengo-RJ": "https://a.espncdn.com/i/teamlogos/soccer/500/819.png",
  "Sao Paulo": "https://a.espncdn.com/i/teamlogos/soccer/500/2026.png",
  "São Paulo": "https://a.espncdn.com/i/teamlogos/soccer/500/2026.png",
  "Sao Paulo-SP": "https://a.espncdn.com/i/teamlogos/soccer/500/2026.png",
  "LDU Quito": "https://a.espncdn.com/i/teamlogos/soccer/500/4816.png",
  "Liga de Quito": "https://a.espncdn.com/i/teamlogos/soccer/500/4816.png",
  "Peñarol": "https://a.espncdn.com/i/teamlogos/soccer/500/2683.png",
  "Penarol": "https://a.espncdn.com/i/teamlogos/soccer/500/2683.png",
  "Cerro Porteño": "https://a.espncdn.com/i/teamlogos/soccer/500/2671.png",
  "Cerro Porteno": "https://a.espncdn.com/i/teamlogos/soccer/500/2671.png",
  "Platense": "https://a.espncdn.com/i/teamlogos/soccer/500/7764.png",
  "Coquimbo Unido": "https://a.espncdn.com/i/teamlogos/soccer/500/8186.png",
  "Rosario Central": "https://a.espncdn.com/i/teamlogos/soccer/500/17.png",
  "Corinthians": "https://a.espncdn.com/i/teamlogos/soccer/500/874.png",
  "Corinthians-SP": "https://a.espncdn.com/i/teamlogos/soccer/500/874.png",
  "Cruzeiro": "https://a.espncdn.com/i/teamlogos/soccer/500/2022.png",
  "Mirassol": "https://a.espncdn.com/i/teamlogos/soccer/500/9169.png",
  "Deportes Tolima": "https://a.espncdn.com/i/teamlogos/soccer/500/5489.png",
  "Independiente del Valle": "https://a.espncdn.com/i/teamlogos/soccer/500/17086.png",
  "Estudiantes La Plata": "https://a.espncdn.com/i/teamlogos/soccer/500/8.png",
  "Estudiantes de La Plata": "https://a.espncdn.com/i/teamlogos/soccer/500/8.png",
  "Universidad Católica (CHI)": "https://a.espncdn.com/i/teamlogos/soccer/500/885.png",
  "Universidad Católica": "https://a.espncdn.com/i/teamlogos/soccer/500/885.png",
  "Independiente Rivadavia": "https://a.espncdn.com/i/teamlogos/soccer/500/9744.png",

  // MLB
  "Arizona Diamondbacks": "https://a.espncdn.com/i/teamlogos/mlb/500/ari.png",
  "Atlanta Braves": "https://a.espncdn.com/i/teamlogos/mlb/500/atl.png",
  "Baltimore Orioles": "https://a.espncdn.com/i/teamlogos/mlb/500/bal.png",
  "Boston Red Sox": "https://a.espncdn.com/i/teamlogos/mlb/500/bos.png",
  "Chicago White Sox": "https://a.espncdn.com/i/teamlogos/mlb/500/cws.png",
  "Chicago Cubs": "https://a.espncdn.com/i/teamlogos/mlb/500/chc.png",
  "Cincinnati Reds": "https://a.espncdn.com/i/teamlogos/mlb/500/cin.png",
  "Cleveland Guardians": "https://a.espncdn.com/i/teamlogos/mlb/500/cle.png",
  "Colorado Rockies": "https://a.espncdn.com/i/teamlogos/mlb/500/col.png",
  "Detroit Tigers": "https://a.espncdn.com/i/teamlogos/mlb/500/det.png",
  "Houston Astros": "https://a.espncdn.com/i/teamlogos/mlb/500/hou.png",
  "Kansas City Royals": "https://a.espncdn.com/i/teamlogos/mlb/500/kc.png",
  "Los Angeles Angels": "https://a.espncdn.com/i/teamlogos/mlb/500/laa.png",
  "Los Angeles Dodgers": "https://a.espncdn.com/i/teamlogos/mlb/500/lad.png",
  "Miami Marlins": "https://a.espncdn.com/i/teamlogos/mlb/500/mia.png",
  "Milwaukee Brewers": "https://a.espncdn.com/i/teamlogos/mlb/500/mil.png",
  "Minnesota Twins": "https://a.espncdn.com/i/teamlogos/mlb/500/min.png",
  "New York Mets": "https://a.espncdn.com/i/teamlogos/mlb/500/nym.png",
  "New York Yankees": "https://a.espncdn.com/i/teamlogos/mlb/500/nyy.png",
  "Oakland Athletics": "https://a.espncdn.com/i/teamlogos/mlb/500/oak.png",
  "Philadelphia Phillies": "https://a.espncdn.com/i/teamlogos/mlb/500/phi.png",
  "Pittsburgh Pirates": "https://a.espncdn.com/i/teamlogos/mlb/500/pit.png",
  "San Diego Padres": "https://a.espncdn.com/i/teamlogos/mlb/500/sd.png",
  "San Francisco Giants": "https://a.espncdn.com/i/teamlogos/mlb/500/sf.png",
  "Seattle Mariners": "https://a.espncdn.com/i/teamlogos/mlb/500/sea.png",
  "St. Louis Cardinals": "https://a.espncdn.com/i/teamlogos/mlb/500/stl.png",
  "Tampa Bay Rays": "https://a.espncdn.com/i/teamlogos/mlb/500/tb.png",
  "Texas Rangers": "https://a.espncdn.com/i/teamlogos/mlb/500/tex.png",
  "Toronto Blue Jays": "https://a.espncdn.com/i/teamlogos/mlb/500/tor.png",
  "Washington Nationals": "https://a.espncdn.com/i/teamlogos/mlb/500/wsh.png",

  // NBA
  "Boston Celtics": "https://a.espncdn.com/i/teamlogos/nba/500/bos.png",
  "Dallas Mavericks": "https://a.espncdn.com/i/teamlogos/nba/500/dal.png",
  "Los Angeles Lakers": "https://a.espncdn.com/i/teamlogos/nba/500/lal.png",
  "LA Lakers": "https://a.espncdn.com/i/teamlogos/nba/500/lal.png",
  "Golden State Warriors": "https://a.espncdn.com/i/teamlogos/nba/500/gs.png",
  "Golden State": "https://a.espncdn.com/i/teamlogos/nba/500/gs.png",
  "Milwaukee Bucks": "https://a.espncdn.com/i/teamlogos/nba/500/mil.png",
  "Denver Nuggets": "https://a.espncdn.com/i/teamlogos/nba/500/den.png",
  "Miami Heat": "https://a.espncdn.com/i/teamlogos/nba/500/mia.png",
  "Phoenix Suns": "https://a.espncdn.com/i/teamlogos/nba/500/phx.png",
  "Chicago Bulls": "https://a.espncdn.com/i/teamlogos/nba/500/chi.png",
  "New York Knicks": "https://a.espncdn.com/i/teamlogos/nba/500/ny.png",
  "Philadelphia 76ers": "https://a.espncdn.com/i/teamlogos/nba/500/phi.png",
  "Brooklyn Nets": "https://a.espncdn.com/i/teamlogos/nba/500/bkn.png",
  "Los Angeles Clippers": "https://a.espncdn.com/i/teamlogos/nba/500/lac.png",
  "LA Clippers": "https://a.espncdn.com/i/teamlogos/nba/500/lac.png",
  "Houston Rockets": "https://a.espncdn.com/i/teamlogos/nba/500/hou.png",
  "San Antonio Spurs": "https://a.espncdn.com/i/teamlogos/nba/500/sas.png",
  "Memphis Grizzlies": "https://a.espncdn.com/i/teamlogos/nba/500/mem.png",

  // NFL
  "KC Chiefs": "https://a.espncdn.com/i/teamlogos/nfl/500/kc.png",
  "SF 49ers": "https://a.espncdn.com/i/teamlogos/nfl/500/sf.png",
  "Baltimore Ravens": "https://a.espncdn.com/i/teamlogos/nfl/500/bal.png",
  "Dallas Cowboys": "https://a.espncdn.com/i/teamlogos/nfl/500/dal.png",
  "Buffalo Bills": "https://a.espncdn.com/i/teamlogos/nfl/500/buf.png",
  "Philly Eagles": "https://a.espncdn.com/i/teamlogos/nfl/500/phi.png",
  "Detroit Lions": "https://a.espncdn.com/i/teamlogos/nfl/500/det.png",
  "Miami Dolphins": "https://a.espncdn.com/i/teamlogos/nfl/500/mia.png",

  // NHL
  "Florida Panthers": "https://a.espncdn.com/i/teamlogos/nhl/500/fla.png",
  "Edmonton Oilers": "https://a.espncdn.com/i/teamlogos/nhl/500/edm.png",
  "New York Rangers": "https://a.espncdn.com/i/teamlogos/nhl/500/nyr.png",
  "NY Rangers": "https://a.espncdn.com/i/teamlogos/nhl/500/nyr.png",
  "Dallas Stars": "https://a.espncdn.com/i/teamlogos/nhl/500/dal.png",
  "Boston Bruins": "https://a.espncdn.com/i/teamlogos/nhl/500/bos.png",
  "Vegas Golden Knights": "https://a.espncdn.com/i/teamlogos/nhl/500/vgk.png",
  "Vegas Knights": "https://a.espncdn.com/i/teamlogos/nhl/500/vgk.png",
  "Toronto Maple Leafs": "https://a.espncdn.com/i/teamlogos/nhl/500/tor.png",
  "Colorado Avalanche": "https://a.espncdn.com/i/teamlogos/nhl/500/col.png",
  "Detroit Red Wings": "https://a.espncdn.com/i/teamlogos/nhl/500/det.png",
  "Montreal Canadiens": "https://a.espncdn.com/i/teamlogos/nhl/500/mtl.png",
  "Chicago Blackhawks": "https://a.espncdn.com/i/teamlogos/nhl/500/chi.png",
  "Pittsburgh Penguins": "https://a.espncdn.com/i/teamlogos/nhl/500/pit.png",
  "Washington Capitals": "https://a.espncdn.com/i/teamlogos/nhl/500/wsh.png",
  "Tampa Bay Lightning": "https://a.espncdn.com/i/teamlogos/nhl/500/tb.png",
  "Seattle Kraken": "https://a.espncdn.com/i/teamlogos/nhl/500/sea.png",
  "Vancouver Canucks": "https://a.espncdn.com/i/teamlogos/nhl/500/van.png",

  // LMB (Mexican Baseball)
  "Diablos Rojos": "https://upload.wikimedia.org/wikipedia/commons/c/c5/Diablos_Rojos_del_M%C3%A9xico.png",
  "Sultanes Monterrey": "https://upload.wikimedia.org/wikipedia/commons/f/ff/Logo_Sultanes_Monterrey.png",
  "Leones Yucatán": "https://upload.wikimedia.org/wikipedia/commons/6/6f/Leones_de_Yucat%C3%A1n_logo.png",
  "Toros Tijuana": "https://upload.wikimedia.org/wikipedia/commons/1/12/Toros_de_Tijuana_logo.png",
  "Acereros Monclova": "https://upload.wikimedia.org/wikipedia/commons/7/7b/Acereros_de_Monclova_logo.png",
  "Pericos Puebla": "https://upload.wikimedia.org/wikipedia/commons/f/ff/Pericos_de_Puebla_logo.png",
  "El Águila Veracruz": "https://upload.wikimedia.org/wikipedia/commons/5/52/El_%C3%81guila_de_Veracruz_logo.png",
  "Guerreros Oaxaca": "https://upload.wikimedia.org/wikipedia/commons/c/c9/Guerreros_de_Oaxaca_logo.png",

  // LMP (Mexican Winter Baseball)
  "Tomateros Culiacán": "https://upload.wikimedia.org/wikipedia/commons/1/17/Tomateros_de_Culiac%C3%A1n.png",
  "Naranjeros Hermosillo": "https://upload.wikimedia.org/wikipedia/commons/b/b3/Naranjeros_de_Hermosillo.png",
  "Venados Mazatlán": "https://upload.wikimedia.org/wikipedia/commons/b/bb/Venados_de_Mazatl%C3%A1n.png",
  "Yaquis Obregón": "https://upload.wikimedia.org/wikipedia/commons/0/07/Yaquis_de_Obreg%C3%A1n.png",
  "Cañeros Los Mochis": "https://upload.wikimedia.org/wikipedia/commons/a/ab/Ca%C3%B1eros_de_Los_Mochis.png",
  "Charros Jalisco": "https://upload.wikimedia.org/wikipedia/commons/d/de/Charros_de_Jalisco.png",
  "Águilas Mexicali": "https://upload.wikimedia.org/wikipedia/commons/2/23/%C3%81guilas_de_Mexicali.png",
  "Mayos Navojoa": "https://upload.wikimedia.org/wikipedia/commons/3/3f/Mayos_de_Navojoa.png",

  // Liga MX
  "América": "https://a.espncdn.com/i/teamlogos/soccer/500/227.png",
  "America": "https://a.espncdn.com/i/teamlogos/soccer/500/227.png",
  "Guadalajara": "https://a.espncdn.com/i/teamlogos/soccer/500/219.png",
  "Chivas": "https://a.espncdn.com/i/teamlogos/soccer/500/219.png",
  "Cruz Azul": "https://a.espncdn.com/i/teamlogos/soccer/500/218.png",
  "Pumas UNAM": "https://a.espncdn.com/i/teamlogos/soccer/500/233.png",
  "Pumas": "https://a.espncdn.com/i/teamlogos/soccer/500/233.png",
  "Tigres UANL": "https://a.espncdn.com/i/teamlogos/soccer/500/232.png",
  "Tigres": "https://a.espncdn.com/i/teamlogos/soccer/500/232.png",
  "Monterrey": "https://a.espncdn.com/i/teamlogos/soccer/500/220.png",
  "Toluca": "https://a.espncdn.com/i/teamlogos/soccer/500/223.png",
  "Pachuca": "https://a.espncdn.com/i/teamlogos/soccer/500/234.png",
  "Necaxa": "https://a.espncdn.com/i/teamlogos/soccer/500/229.png",
  "Atlante FC": "https://a.espncdn.com/i/teamlogos/soccer/500/226.png",
  "Atlante": "https://a.espncdn.com/i/teamlogos/soccer/500/226.png",
  "Tijuana": "https://a.espncdn.com/i/teamlogos/soccer/500/10125.png",
  "Xolos": "https://a.espncdn.com/i/teamlogos/soccer/500/10125.png",
  "León": "https://a.espncdn.com/i/teamlogos/soccer/500/228.png",
  "Leon": "https://a.espncdn.com/i/teamlogos/soccer/500/228.png",
  "Atlas": "https://a.espncdn.com/i/teamlogos/soccer/500/216.png",
  "Atlético San Luis": "https://a.espncdn.com/i/teamlogos/soccer/500/15720.png",
  "Atlético de San Luis": "https://a.espncdn.com/i/teamlogos/soccer/500/15720.png",
  "Atletico San Luis": "https://a.espncdn.com/i/teamlogos/soccer/500/15720.png",
  "FC Juárez": "https://a.espncdn.com/i/teamlogos/soccer/500/17851.png",
  "FC Juarez": "https://a.espncdn.com/i/teamlogos/soccer/500/17851.png",
  "Puebla": "https://a.espncdn.com/i/teamlogos/soccer/500/231.png",
  "Santos Laguna": "https://a.espncdn.com/i/teamlogos/soccer/500/225.png",
  "Santos": "https://a.espncdn.com/i/teamlogos/soccer/500/225.png",
  "Querétaro": "https://a.espncdn.com/i/teamlogos/soccer/500/222.png",
  "Queretaro": "https://a.espncdn.com/i/teamlogos/soccer/500/222.png"
};

// Generate the sports schedules
function generateMockDatabase() {
  const db = {};
  for (const [leagueId, leagueInfo] of Object.entries(leagues)) {
    db[leagueId] = {
      activeMatchday: 1,
      tournamentStartTime: null,
      matchdays: {}
    };
  }
  return db;
}

// Complete the active matchday for a league (simulate scores & update leaderboard points)
export function simulateCompleteMatchday(leagueId) {
  // Simulation disabled in production mode
}

// Recalculate scores for all joined pools
export function recalculateAllPoolsScores(leagueId, matchdayCompleted) {
  const pools = JSON.parse(localStorage.getItem("tuquiniela_pools") || "[]");
  const users = JSON.parse(localStorage.getItem("tuquiniela_users") || "[]");
  const db = initSportsDatabase();
  const matches = db[leagueId].matchdays[matchdayCompleted];

  let modified = false;

  pools.forEach(pool => {
    // Only calculate if the pool matches the league/sport
    if (pool.sport !== leagueId) return;

    // We recalculate leaderboards
    // Each user in pool.participants
    // Initial scores or reset
    if (!pool.leaderboard) {
      pool.leaderboard = {};
    }

    pool.participants.forEach(userEmail => {
      // Find the user alias
      const userObj = users.find(u => u.email === userEmail);
      const alias = userObj ? userObj.alias : userEmail;

      if (!pool.leaderboard[userEmail]) {
        pool.leaderboard[userEmail] = { alias: alias, points: 0 };
      }

      // Sum points
      // If pool type is 'matchday', we only count matches of the *current* matchday.
      // If pool type is 'tournament', we accumulate points for ALL completed matchdays.
      let totalPoints = 0;
      
      const userPreds = pool.predictions && pool.predictions[userEmail] ? pool.predictions[userEmail] : {};

      if (pool.type === 'matchday') {
        const poolMd = pool.matchday || 1;
        const matchdayMatches = db[leagueId].matchdays[poolMd] || [];
        const matchdayPreds = userPreds[poolMd] || {};
        matchdayMatches.forEach(m => {
          if (m.status === 'completed') {
            const pred = matchdayPreds[m.id];
            if (pred && pred === m.result) {
              totalPoints += 1;
            }
          }
        });
        pool.leaderboard[userEmail].points = totalPoints;
      } else {
        // Tournament: accumulate points of all completed matchdays
        let accumulatedPoints = 0;
        const isDaily = leagueId === "mlb" || leagueId === "nba" || leagueId === "nhl";
        const keys = isDaily ? Object.keys(db[leagueId].matchdays) : ["1", "2", "3", "4", "5"];
        
        keys.forEach(key => {
          const matchdayMatches = db[leagueId].matchdays[key] || [];
          if (matchdayMatches.length > 0) {
            const isCompleted = matchdayMatches.every(match => match.status === 'completed');
            if (isCompleted) {
              const mPreds = userPreds[key] || {};
              matchdayMatches.forEach(match => {
                const pred = mPreds[match.id];
                if (pred && pred === match.result) {
                  accumulatedPoints += 1;
                }
              });
            }
          }
        });
        pool.leaderboard[userEmail].points = accumulatedPoints;
      }
    });

    modified = true;
  });

  if (modified) {
    localStorage.setItem("tuquiniela_pools", JSON.stringify(pools));
  }
}

// REAL SPORTS API INTEGRATION (THE ODDS API)
export const CONFIG_USE_REAL_API = true; // Set to true to fetch from The Odds API in production
export const THE_ODDS_API_KEY = "a069c873bd1ce9e57b8ff8839e66f2ca";

const theOddsApiSportsMap = {
  "premier-league": "soccer_epl",
  "laliga": "soccer_spain_la_liga",
  "serie-a": "soccer_italy_serie_a",
  "bundesliga": "soccer_germany_bundesliga",
  "ligue-1": "soccer_france_ligue_one",
  "champions-league": "soccer_uefa_champions_league",
  "libertadores": "soccer_conmebol_copa_libertadores",
  "nfl": "americanfootball_nfl",
  "nba": "basketball_nba",
  "mlb": "baseball_mlb",
  "nhl": "icehockey_nhl",
  "liga-mx": "soccer_mexico_ligamx"
};

export async function fetchAndSyncRealSportsData(leagueId) {
  if (isSupabaseConfigured) {
    try {
      const { data: dbRows, error: dbErr } = await supabase
        .from('cached_matches')
        .select('*')
        .eq('sport_key', leagueId);
        
      if (!dbErr && dbRows && dbRows.length > 0) {
        const db = initSportsDatabase();
        if (db[leagueId]) {
          db[leagueId].matchdays = {};
          
          dbRows.forEach(row => {
            const mdKey = row.matchday_key;
            if (!db[leagueId].matchdays[mdKey]) {
              db[leagueId].matchdays[mdKey] = [];
            }
            db[leagueId].matchdays[mdKey].push({
              id: row.match_id,
              homeTeam: row.home_team,
              homeLogo: row.home_logo,
              awayTeam: row.away_team,
              awayLogo: row.away_logo,
              startTime: parseInt(row.start_time, 10),
              status: row.status,
              homeScore: row.home_score,
              awayScore: row.away_score,
              result: row.home_score !== null && row.away_score !== null 
                ? (row.home_score > row.away_score ? 'home' : (row.home_score < row.away_score ? 'away' : 'draw'))
                : null
            });
          });
          saveSportsDatabase(db);
        }
      }
    } catch (e) {
      console.error("Failed to fetch matches from Supabase:", e);
    }
  }

  if (!CONFIG_USE_REAL_API || THE_ODDS_API_KEY === "TU_API_KEY_AQUI" || !theOddsApiSportsMap[leagueId]) {
    return false;
  }

  const cacheKey = `tuquiniela_last_sync_${leagueId}`;
  const lastSync = parseInt(localStorage.getItem(cacheKey) || "0", 10);
  
  const db = initSportsDatabase();
  const hasAnyMatches = db[leagueId] && Object.values(db[leagueId].matchdays).some(matches => matches.length > 0);
  
  // Safeguard: Only administrators can query the external Odds API to preserve monthly quotas
  const currentUser = getCurrentUser();
  const isAdmin = currentUser && currentUser.role === "admin";
  
  if (!isAdmin && hasAnyMatches) {
    return false;
  }
  
  if (hasAnyMatches && (Date.now() - lastSync < 10 * 60 * 1000)) {
    console.log(`[API] Rate-limit cache hit for ${leagueId}. Using stored matches.`);
    return false;
  }

  const sportKey = theOddsApiSportsMap[leagueId];
  const scoresUrl = `https://api.the-odds-api.com/v4/sports/${sportKey}/scores?apiKey=${THE_ODDS_API_KEY}&daysFrom=3`;
  const oddsUrl = `https://api.the-odds-api.com/v4/sports/${sportKey}/odds?apiKey=${THE_ODDS_API_KEY}&regions=us`;

  try {
    const [scoresRes, oddsRes] = await Promise.all([
      fetch(scoresUrl, { cache: "no-store" }),
      fetch(oddsUrl, { cache: "no-store" })
    ]);

    if (!scoresRes.ok) {
      if (scoresRes.status === 401) {
        const bodyText = await scoresRes.text();
        if (bodyText.includes("OUT_OF_USAGE_CREDITS")) {
          localStorage.setItem("tuquiniela_api_quota_exceeded", "true");
        }
      }
      throw new Error(`HTTP error! status: ${scoresRes.status}`);
    }
    localStorage.removeItem("tuquiniela_api_quota_exceeded");
    const apiScores = await scoresRes.json();
    let apiOdds = [];
    if (oddsRes.ok) {
      apiOdds = await oddsRes.json();
    }

    if (!Array.isArray(apiScores) || !Array.isArray(apiOdds)) {
      throw new Error("Invalid API response format");
    }

    // Merge odds and scores
    const combinedMap = {};
    apiOdds.forEach(m => {
      combinedMap[m.id] = {
        id: m.id,
        home_team: m.home_team,
        away_team: m.away_team,
        commence_time: m.commence_time,
        completed: false,
        scores: null
      };
    });
    apiScores.forEach(m => {
      combinedMap[m.id] = {
        id: m.id,
        home_team: m.home_team,
        away_team: m.away_team,
        commence_time: m.commence_time,
        completed: m.completed,
        scores: m.scores
      };
    });

    const apiMatches = Object.values(combinedMap);

    // Save rate-limit sync time
    localStorage.setItem(cacheKey, Date.now().toString());

    const db = initSportsDatabase();
    if (!db[leagueId]) return false;

    let databaseUpdated = false;
    let clearedMatchdays = {}; // Track cleared matchdays in this sync cycle

    apiMatches.forEach((m, idx) => {
      let homeScore = null;
      let awayScore = null;
      let result = null;

      if (m.completed && Array.isArray(m.scores)) {
        const homeScoreObj = m.scores.find(s => s.name === m.home_team);
        const awayScoreObj = m.scores.find(s => s.name === m.away_team);
        if (homeScoreObj) homeScore = parseInt(homeScoreObj.score, 10);
        if (awayScoreObj) awayScore = parseInt(awayScoreObj.score, 10);
        
        if (homeScore !== null && awayScore !== null) {
          result = homeScore > awayScore ? 'home' : (homeScore < awayScore ? 'away' : 'draw');
        }
      }

      // Check if match already exists in our database
      let matchFound = false;
      const keys = Object.keys(db[leagueId].matchdays);
      for (const key of keys) {
        const matchIndex = db[leagueId].matchdays[key].findIndex(existing => existing.id === m.id);
        if (matchIndex !== -1) {
          matchFound = true;
          const existingMatch = db[leagueId].matchdays[key][matchIndex];
          
           // Only update if it is not completed in our database
           if (existingMatch.status !== 'completed') {
             existingMatch.status = m.completed ? 'completed' : 'scheduled';
             if (homeScore !== null) existingMatch.homeScore = homeScore;
             if (awayScore !== null) existingMatch.awayScore = awayScore;
             if (result !== null) existingMatch.result = result;
           }
           // Always update logos to ensure correct rendering if logos list was updated
           existingMatch.homeLogo = teamLogos[m.home_team] || `https://placehold.co/52?text=${m.home_team.substring(0, 2).toUpperCase()}`;
           existingMatch.awayLogo = teamLogos[m.away_team] || `https://placehold.co/52?text=${m.away_team.substring(0, 2).toUpperCase()}`;
           databaseUpdated = true;
          break;
        }
      }

      // If the match does not exist, insert it permanently
      if (!matchFound) {
        const isDailySport = leagueId === "mlb" || leagueId === "nba" || leagueId === "nhl";
        let targetMd = db[leagueId].activeMatchday;
        if (isDailySport) {
          const matchDate = new Date(m.commence_time);
          const yyyy = matchDate.getFullYear();
          const mm = String(matchDate.getMonth() + 1).padStart(2, '0');
          const dd = String(matchDate.getDate()).padStart(2, '0');
          targetMd = `${yyyy}-${mm}-${dd}`;
        } else {
          targetMd = m.completed ? 1 : db[leagueId].activeMatchday;
        }

        if (!db[leagueId].matchdays[targetMd]) {
          db[leagueId].matchdays[targetMd] = [];
        }

        // If this is the first real match we are inserting for this matchday,
        // clear out any existing scheduled mock matches on this matchday to avoid mixing them.
        if (!clearedMatchdays[targetMd]) {
          db[leagueId].matchdays[targetMd] = db[leagueId].matchdays[targetMd].filter(existing => !existing.id.startsWith(`${leagueId}-m-`));
          clearedMatchdays[targetMd] = true;
        }

        const mapped = {
          id: m.id || `${leagueId}-real-${Date.now()}-${idx}`,
          homeTeam: m.home_team,
          homeLogo: teamLogos[m.home_team] || `https://placehold.co/52?text=${m.home_team.substring(0, 2).toUpperCase()}`,
          awayTeam: m.away_team,
          awayLogo: teamLogos[m.away_team] || `https://placehold.co/52?text=${m.away_team.substring(0, 2).toUpperCase()}`,
          startTime: new Date(m.commence_time).getTime(),
          status: m.completed ? 'completed' : 'scheduled',
          homeScore: homeScore,
          awayScore: awayScore,
          result: result
        };

        db[leagueId].matchdays[targetMd].push(mapped);
        databaseUpdated = true;
      }
    });

    if (databaseUpdated) {
      saveSportsDatabase(db);
    }
    console.log(`[API] Permanent merge completed. Synced ${apiMatches.length} matches for ${leagueId}.`);
    
    // Automatically trigger points calculations for any completed matches
    if (databaseUpdated) {
      for (let md = 1; md <= 5; md++) {
        const matchesInMd = db[leagueId].matchdays[md] || [];
        const isMdCompleted = matchesInMd.length > 0 && matchesInMd.every(m => m.status === 'completed');
        if (isMdCompleted) {
          recalculateAllPoolsScores(leagueId, md);
          
          // Automatically advance active matchday index 1 by 1
          if (md === db[leagueId].activeMatchday && db[leagueId].activeMatchday < 5) {
            db[leagueId].activeMatchday = md + 1;
            console.log(`[API] Matchday ${md} completed. Advancing active matchday to ${md + 1}.`);
            saveSportsDatabase(db);
          }
        }
      }

      // Supabase exclusive: Write the updated sports matches database back to Supabase
      if (isSupabaseConfigured) {
        const rows = [];
        const hasDraw = leagues[leagueId] ? leagues[leagueId].hasDraw : true;
        
        Object.entries(db[leagueId].matchdays).forEach(([mdKey, matches]) => {
          matches.forEach(m => {
            rows.push({
              sport_key: leagueId,
              matchday_key: mdKey.toString(),
              match_id: m.id,
              home_team: m.homeTeam,
              away_team: m.awayTeam,
              home_logo: m.homeLogo,
              away_logo: m.awayLogo,
              start_time: m.startTime,
              status: m.status,
              home_score: m.homeScore,
              away_score: m.awayScore,
              has_draw: hasDraw
            });
          });
        });
        
        if (rows.length > 0) {
          await supabase
            .from('cached_matches')
            .upsert(rows);
        }
      }
    }

    return true;
  } catch (error) {
    console.error(`[API] Failed to fetch real sports data for ${leagueId}:`, error);
    return false;
  }
}

export function isClockManipulated() {
  return false; // Disabled to prevent local development environments and VM time drifts from locking up features.
}

export async function verifySystemClock() {
  try {
    const start = Date.now();
    // Fetch a fast public API endpoint that supports HEAD and CORS
    const response = await fetch("https://httpbin.org/headers", { method: 'HEAD', cache: 'no-cache' });
    const serverDateStr = response.headers.get('Date');
    
    if (serverDateStr) {
      const serverTime = new Date(serverDateStr).getTime();
      const latency = (Date.now() - start) / 2;
      const adjustedServerTime = serverTime + latency;
      const localTime = Date.now();
      const diff = Math.abs(localTime - adjustedServerTime);
      
      if (diff > 5 * 60 * 1000) { // 5 minutes threshold
        clockManipulated = true;
        console.warn(`[SECURITY] Clock manipulation detected! Difference: ${diff}ms`);
        return false;
      }
    }
    
    // Check backwards time-travel as secondary fallback
    const lastSaved = parseInt(localStorage.getItem("tuquiniela_last_active_time") || "0", 10);
    if (Date.now() < lastSaved) {
      clockManipulated = true;
      console.warn("[SECURITY] Clock manipulation detected (local clock went backwards!)");
      return false;
    }
    
    clockManipulated = false;
    return true;
  } catch (err) {
    console.warn("[SECURITY] Could not verify clock with network time, using local offline checks:", err);
    // Offline check: check if time moved backwards
    const lastSaved = parseInt(localStorage.getItem("tuquiniela_last_active_time") || "0", 10);
    if (Date.now() < lastSaved) {
      clockManipulated = true;
      console.warn("[SECURITY] Clock manipulation detected (local clock went backwards!)");
      return false;
    }
    return true;
  }
}
