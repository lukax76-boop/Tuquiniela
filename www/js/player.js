// Player functions, predictions filling, leaderboard, and transparency module
import { initPools, savePools } from './admin.js?v=23.2';
import { initSportsDatabase, getSimulatedTime, isClockManipulated } from './api.js?v=23.2';
import { CONFIG_FREE_ACCESS, isSupabaseConfigured } from './auth.js?v=23.2';
import { supabase } from './supabase.js?v=23.2';

export async function joinPool(playerUser, poolId) {
  if (!playerUser || (playerUser.role !== "player" && playerUser.role !== "admin")) {
    throw new Error("err-player-role-only");
  }

  if (!playerUser.membershipActive && !CONFIG_FREE_ACCESS) {
    throw new Error("err-membership-required");
  }

  if (isClockManipulated()) {
    throw new Error("Manipulación de reloj detectada. Ajusta tu dispositivo a la hora automática de red para continuar / Clock manipulation detected. Set your device clock to automatic network time.");
  }

  const cleanedPoolId = poolId.trim().toUpperCase();

  if (isSupabaseConfigured) {
    // 1. Fetch pool row from Supabase
    const { data: pool, error: fetchError } = await supabase
      .from('pools')
      .select('*')
      .eq('id', cleanedPoolId)
      .single();

    if (fetchError || !pool) {
      throw new Error("pool-not-found");
    }

    // 2. Check if already joined
    const { data: exists, error: checkError } = await supabase
      .from('pool_participants')
      .select('*')
      .eq('pool_id', cleanedPoolId)
      .eq('user_email', playerUser.email.toLowerCase())
      .maybeSingle();

    if (exists) {
      throw new Error("already-joined");
    }

    // 3. Join the pool
    const { error: joinError } = await supabase
      .from('pool_participants')
      .insert({
        pool_id: cleanedPoolId,
        user_email: playerUser.email.toLowerCase(),
        alias: playerUser.alias,
        points: 0
      });

    if (joinError) {
      throw new Error(joinError.message);
    }

    // Reconstruct a base pool object to return
    return {
      id: pool.id,
      name: pool.name,
      sport: pool.sport,
      type: pool.type,
      matchday: pool.type === 'matchday' ? pool.matchday_index : 1,
      adminEmail: pool.creator_email,
      participants: [playerUser.email.toLowerCase()],
      predictions: {},
      leaderboard: {
        [playerUser.email.toLowerCase()]: { alias: playerUser.alias, points: 0 }
      }
    };
  } else {
    const pools = initPools();
    const pool = pools.find(p => p.id.toUpperCase() === cleanedPoolId);

    if (!pool) {
      throw new Error("pool-not-found");
    }

    if (pool.participants.includes(playerUser.email)) {
      throw new Error("already-joined");
    }

    pool.participants.push(playerUser.email);
    if (!pool.leaderboard) {
      pool.leaderboard = {};
    }
    pool.leaderboard[playerUser.email] = {
      alias: playerUser.alias,
      points: 0
    };

    savePools(pools);
    return pool;
  }
}

export async function getPlayerJoinedPools(playerEmail) {
  if (isSupabaseConfigured) {
    const { data: partData, error: partErr } = await supabase
      .from('pool_participants')
      .select('pool_id, pools(*)')
      .eq('user_email', playerEmail.toLowerCase());
      
    if (partErr) {
      return [];
    }
    
    const poolsList = [];
    for (const row of partData) {
      const p = row.pools;
      if (!p) continue;
      
      const { data: allParts, error: allPartsErr } = await supabase
        .from('pool_participants')
        .select('user_email, alias, points')
        .eq('pool_id', p.id);
        
      const leaderboard = {};
      const participants = [];
      if (!allPartsErr && allParts) {
        allParts.forEach(r => {
          participants.push(r.user_email);
          leaderboard[r.user_email] = {
            alias: r.alias,
            points: r.points || 0
          };
        });
      }
      
      poolsList.push({
        id: p.id,
        name: p.name,
        sport: p.sport,
        type: p.type,
        matchday: p.type === 'matchday' ? p.matchday_index : 1,
        adminEmail: p.creator_email,
        participants: participants,
        predictions: {},
        leaderboard: leaderboard
      });
    }
    return poolsList;
  } else {
    const pools = initPools();
    return pools.filter(p => p.participants.includes(playerEmail));
  }
}

// Check if a matchday is locked for predictions
export function isMatchdayLocked(leagueId, matchdayIndex) {
  const db = initSportsDatabase();
  const simTime = getSimulatedTime();
  const matches = db[leagueId] && db[leagueId].matchdays[matchdayIndex] || [];
  if (matches.length === 0) return false;

  const matchdayStart = Math.min(...matches.map(m => m.startTime));
  return simTime >= matchdayStart;
}

// Get remaining time until lockout
export function getLockoutTimeRemaining(leagueId, matchdayIndex) {
  const db = initSportsDatabase();
  const simTime = getSimulatedTime();
  const matches = db[leagueId].matchdays[matchdayIndex] || [];
  
  if (matches.length === 0) return 0;

  const matchdayStart = Math.min(...matches.map(m => m.startTime));
  const twoHoursMs = 2 * 60 * 60 * 1000;
  
  return (matchdayStart - twoHoursMs) - simTime;
}

export async function savePlayerPredictions(playerEmail, poolId, matchdayIndex, predictionsData) {
  let targetKey = matchdayIndex;
  
  if (isSupabaseConfigured) {
    const { data: pool } = await supabase
      .from('pools')
      .select('sport')
      .eq('id', poolId)
      .single();

    if (pool && isMatchdayLocked(pool.sport, targetKey)) {
      throw new Error("predictions-locked");
    }

    const rows = Object.entries(predictionsData).map(([matchId, choice]) => {
      return {
        pool_id: poolId,
        user_email: playerEmail.toLowerCase(),
        matchday_key: targetKey.toString(),
        match_id: matchId,
        choice: choice
      };
    });
    
    if (rows.length > 0) {
      const { error } = await supabase
        .from('predictions')
        .upsert(rows);
      if (error) {
        throw new Error(error.message);
      }
    }
    return true;
  } else {
    const pools = initPools();
    const poolIndex = pools.findIndex(p => p.id === poolId);
    if (poolIndex === -1) {
      throw new Error("pool-not-found");
    }

    const pool = pools[poolIndex];
    const isDaily = pool.sport === "mlb" || pool.sport === "nba" || pool.sport === "nhl";
    
    if (isDaily && (typeof matchdayIndex === 'number' || !matchdayIndex.toString().includes('-'))) {
      const today = new Date(getSimulatedTime());
      const target = new Date(today.getFullYear(), today.getMonth(), today.getDate() + (parseInt(matchdayIndex, 10) - 1));
      const yyyy = target.getFullYear();
      const mm = String(target.getMonth() + 1).padStart(2, '0');
      const dd = String(target.getDate()).padStart(2, '0');
      targetKey = `${yyyy}-${mm}-${dd}`;
    }

    if (isMatchdayLocked(pool.sport, targetKey)) {
      throw new Error("predictions-locked");
    }

    if (!pool.predictions) {
      pool.predictions = {};
    }
    if (!pool.predictions[playerEmail]) {
      pool.predictions[playerEmail] = {};
    }
    if (!pool.predictions[playerEmail][targetKey]) {
      pool.predictions[playerEmail][targetKey] = {};
    }

    const db = initSportsDatabase();
    const matches = db[pool.sport] && db[pool.sport].matchdays[targetKey] || [];
    const simTime = getSimulatedTime();
    const existingPreds = pool.predictions[playerEmail][targetKey];

    Object.entries(predictionsData).forEach(([matchId, choice]) => {
      const match = matches.find(m => m.id === matchId);
      if (match) {
        if (simTime < match.startTime) {
          existingPreds[matchId] = choice;
        }
      } else {
        existingPreds[matchId] = choice;
      }
    });

    savePools(pools);
    return true;
  }
}

// Compute player points and sort leaderboard
export function getPoolLeaderboard(poolId) {
  // If in Supabase mode, the leaderboard is pre-loaded on the activeJoinedPool object inside app.js
  const pools = initPools();
  const pool = pools.find(p => p.id === poolId);
  
  // Return from local storage or mock structure
  const board = Object.entries((pool && pool.leaderboard) || {}).map(([email, info]) => {
    return {
      email,
      alias: info.alias,
      points: info.points || 0
    };
  });

  board.sort((a, b) => b.points - a.points);
  return board;
}

export async function leavePool(playerEmail, poolId) {
  if (isSupabaseConfigured) {
    const { error } = await supabase
      .from('pool_participants')
      .delete()
      .eq('pool_id', poolId)
      .eq('user_email', playerEmail.toLowerCase());
      
    if (error) {
      throw new Error(error.message);
    }
    return true;
  } else {
    const pools = initPools();
    const pool = pools.find(p => p.id === poolId);
    if (!pool) {
      throw new Error("pool-not-found");
    }

    pool.participants = pool.participants.filter(email => email !== playerEmail);
    if (pool.predictions && pool.predictions[playerEmail]) {
      delete pool.predictions[playerEmail];
    }
    if (pool.leaderboard && pool.leaderboard[playerEmail]) {
      delete pool.leaderboard[playerEmail];
    }

    savePools(pools);
    return true;
  }
}

// Supabase exclusive: fetch full pool object with participants, leaderboard and predictions
export async function fetchPoolFullDetails(poolId) {
  if (!isSupabaseConfigured) {
    return null;
  }
  
  const { data: poolRow, error: poolErr } = await supabase
    .from('pools')
    .select('*')
    .eq('id', poolId)
    .single();
    
  if (poolErr) {
    return null;
  }

  const { data: partRows, error: partErr } = await supabase
    .from('pool_participants')
    .select('user_email, alias, points')
    .eq('pool_id', poolId);
    
  if (partErr) {
    return null;
  }

  const { data: predRows, error: predErr } = await supabase
    .from('predictions')
    .select('user_email, matchday_key, match_id, choice')
    .eq('pool_id', poolId);
    
  if (predErr) {
    return null;
  }

  const participants = partRows.map(r => r.user_email);
  
  const leaderboard = {};
  partRows.forEach(r => {
    leaderboard[r.user_email] = {
      alias: r.alias,
      points: r.points || 0
    };
  });

  const predictions = {};
  predRows.forEach(r => {
    if (!predictions[r.user_email]) {
      predictions[r.user_email] = {};
    }
    if (!predictions[r.user_email][r.matchday_key]) {
      predictions[r.user_email][r.matchday_key] = {};
    }
    predictions[r.user_email][r.matchday_key][r.match_id] = r.choice;
  });

  return {
    id: poolRow.id,
    name: poolRow.name,
    sport: poolRow.sport,
    type: poolRow.type,
    matchday: poolRow.type === 'matchday' ? poolRow.matchday_index : 1,
    adminEmail: poolRow.creator_email,
    participants: participants,
    leaderboard: leaderboard,
    predictions: predictions
  };
}
