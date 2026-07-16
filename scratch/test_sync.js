const apiKey = "a069c873bd1ce9e57b8ff8839e66f2ca";
const url = `https://api.the-odds-api.com/v4/sports/baseball_mlb/scores?apiKey=${apiKey}&daysFrom=3`;

async function test() {
  const response = await fetch(url);
  const apiMatches = await response.json();
  
  const matchdays = {
    1: [],
    2: [],
    3: [],
    4: [],
    5: []
  };

  const today = new Date(); // local current time
  const todayZero = new Date(today.getFullYear(), today.getMonth(), today.getDate());

  apiMatches.forEach((m, idx) => {
    const matchDate = new Date(m.commence_time);
    const matchZero = new Date(matchDate.getFullYear(), matchDate.getMonth(), matchDate.getDate());
    const diffDays = Math.floor((matchZero - todayZero) / (1000 * 60 * 60 * 24));
    
    let targetMd = 1;
    if (diffDays <= 0) targetMd = 1;
    else if (diffDays === 1) targetMd = 2;
    else if (diffDays === 2) targetMd = 3;
    else if (diffDays === 3) targetMd = 4;
    else targetMd = 5;

    matchdays[targetMd].push({
      home: m.home_team,
      away: m.away_team,
      startTime: new Date(m.commence_time).getTime(),
      startTimeStr: m.commence_time,
      diffDays: diffDays
    });
  });

  const simTime = Date.now();
  const twoHoursMs = 2 * 60 * 60 * 1000;

  Object.entries(matchdays).forEach(([mIndexStr, matches]) => {
    const mIndex = parseInt(mIndexStr, 10);
    console.log(`\nMatchday ${mIndex} (Count: ${matches.length}):`);
    if (matches.length > 0) {
      const matchdayStart = Math.min(...matches.map(m => m.startTime));
      const matchdayStartStr = new Date(matchdayStart).toISOString();
      const cutoffStr = new Date(matchdayStart - twoHoursMs).toISOString();
      const simTimeStr = new Date(simTime).toISOString();
      const isFuture = simTime < (matchdayStart - twoHoursMs);
      console.log(`  Matchday Start: ${matchdayStartStr}`);
      console.log(`  Cutoff: ${cutoffStr}`);
      console.log(`  SimTime: ${simTimeStr}`);
      console.log(`  Is Future: ${isFuture}`);
      matches.slice(0, 3).forEach(m => {
        console.log(`    - ${m.home} vs ${m.away} at ${m.startTimeStr} (diffDays: ${m.diffDays})`);
      });
    }
  });
}

test();
