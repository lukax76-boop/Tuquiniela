// Admin Pool creation and management module
import { initSportsDatabase, getSimulatedTime, isClockManipulated } from './api.js?v=23.2';
import { CONFIG_FREE_ACCESS, isSupabaseConfigured } from './auth.js?v=23.2';
import { supabase } from './supabase.js?v=23.2';

export function initPools() {
  if (isSupabaseConfigured) {
    return [];
  }
  let pools = localStorage.getItem("tuquiniela_pools");
  if (!pools) {
    pools = [];
    localStorage.setItem("tuquiniela_pools", JSON.stringify(pools));
  } else {
    pools = JSON.parse(pools);
  }
  return pools;
}

export function generatePoolId() {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  let code = "TQ-";
  for (let i = 0; i < 4; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  
  // In Supabase mode, the database primary key constraint guarantees uniqueness,
  // but we can generate a random code and verify it. For mock mode, we use local check.
  if (isSupabaseConfigured) {
    return code;
  }
  
  const pools = initPools();
  if (pools.some(p => p.id === code)) {
    return generatePoolId();
  }
  return code;
}

export async function createPool(adminUser, name, sportId, type, matchdayIndex = null) {
  if (!adminUser || adminUser.role !== "admin") {
    throw new Error("Acceso denegado: Solo administradores / Access denied: Admins only");
  }

  if (!adminUser.membershipActive && !CONFIG_FREE_ACCESS) {
    throw new Error("Membresía inactiva / Inactive membership");
  }

  if (isClockManipulated()) {
    throw new Error("Manipulación de reloj detectada. Ajusta tu dispositivo a la hora automática de red para continuar / Clock manipulation detected. Set your device clock to automatic network time.");
  }

  const db = initSportsDatabase();
  const simTime = getSimulatedTime();
  const twoHoursMs = 2 * 60 * 60 * 1000;

  const isDaily = sportId === "mlb" || sportId === "nba" || sportId === "nhl";
  let startMatchday = 1;
  if (isDaily) {
    const today = new Date(getSimulatedTime());
    for (let i = 0; i < 5; i++) {
      const target = new Date(today.getFullYear(), today.getMonth(), today.getDate() + i);
      const yyyy = target.getFullYear();
      const mm = String(target.getMonth() + 1).padStart(2, '0');
      const dd = String(target.getDate()).padStart(2, '0');
      const dateKey = `${yyyy}-${mm}-${dd}`;
      
      const matches = db[sportId].matchdays[dateKey] || [];
      if (matches.length > 0) {
        const matchdayStart = Math.min(...matches.map(m => m.startTime));
        const deadline = matchdayStart - twoHoursMs;
        if (simTime < deadline) {
          startMatchday = dateKey;
          break;
        }
      }
    }
    if (startMatchday === 1) {
      const today = new Date(getSimulatedTime());
      const yyyy = today.getFullYear();
      const mm = String(today.getMonth() + 1).padStart(2, '0');
      const dd = String(today.getDate()).padStart(2, '0');
      startMatchday = `${yyyy}-${mm}-${dd}`;
    }
  } else {
    for (let m = 1; m <= 5; m++) {
      const matches = db[sportId].matchdays[m] || [];
      if (matches.length > 0) {
        const matchdayStart = Math.min(...matches.map(m => m.startTime));
        const deadline = matchdayStart - twoHoursMs;
        if (simTime < deadline) {
          startMatchday = m;
          break;
        }
      }
    }
  }

  // Rule: Quiniela por torneo o jornada debe crearse máximo 2 horas antes de iniciar el evento
  if (type === "tournament") {
    const tournamentStart = db[sportId].tournamentStartTime;
    if (tournamentStart) {
      const deadline = tournamentStart - twoHoursMs;
      if (simTime > deadline) {
        throw new Error("Límite de tiempo excedido: Las quinielas por torneo deben crearse al menos 2 horas antes del inicio del torneo / Time limit exceeded: Tournament pools must be created 2 hours before start");
      }
    } else {
      const matches = db[sportId].matchdays[startMatchday] || [];
      if (matches.length > 0) {
        const matchdayStart = Math.min(...matches.map(m => m.startTime));
        const deadline = matchdayStart - twoHoursMs;
        if (simTime > deadline) {
          throw new Error("No hay partidos futuros disponibles para iniciar el torneo / No future matches available to start the tournament");
        }
      }
    }
  } else if (type === "matchday") {
    if (!matchdayIndex) {
      throw new Error("Debe seleccionar una jornada válida / Must select a valid matchday");
    }
    const isDaily = sportId === "mlb" || sportId === "nba" || sportId === "nhl";
    const matches = db[sportId].matchdays[matchdayIndex] || [];
    if (matches.length > 0) {
      const matchdayStart = Math.min(...matches.map(m => m.startTime));
      const deadline = matchdayStart - twoHoursMs;
      if (simTime > deadline) {
        throw new Error("Límite de tiempo excedido: La jornada seleccionada ya ha comenzado o está a menos de 2 horas de iniciar. No se pueden crear quinielas para jornadas ya iniciadas. / Time limit exceeded: The selected matchday has already started or is less than 2 hours from starting. Cannot create pools for started matchdays.");
      }
    } else if (!isDaily) {
      throw new Error("Jornada no encontrada o sin partidos / Matchday not found or empty");
    }
  }

  const isDailySport = sportId === "mlb" || sportId === "nba" || sportId === "nhl";
  const poolId = generatePoolId();
  const targetMatchday = type === "matchday" ? (isDailySport ? matchdayIndex : parseInt(matchdayIndex, 10)) : startMatchday;

  const newPool = {
    id: poolId,
    name: name,
    sport: sportId,
    type: type,
    matchday: targetMatchday,
    adminEmail: adminUser.email,
    participants: [],
    predictions: {},
    leaderboard: {}
  };

  if (isSupabaseConfigured) {
    const { error } = await supabase
      .from('pools')
      .insert({
        id: poolId,
        name: name,
        sport: sportId,
        type: type,
        creator_email: adminUser.email,
        matchday_index: type === "matchday" ? (isDailySport ? parseInt(matchdayIndex.replace(/-/g, ''), 10) : parseInt(matchdayIndex, 10)) : null
      });
    if (error) {
      throw new Error(error.message);
    }
    
    // Automatically add admin as participant
    await supabase
      .from('pool_participants')
      .insert({
        pool_id: poolId,
        user_email: adminUser.email,
        alias: adminUser.alias,
        points: 0
      });
      
    return newPool;
  } else {
    const pools = initPools();
    pools.push(newPool);
    localStorage.setItem("tuquiniela_pools", JSON.stringify(pools));
    return newPool;
  }
}

export async function getAdminPools(adminEmail) {
  if (isSupabaseConfigured) {
    const { data, error } = await supabase
      .from('pools')
      .select('*')
      .eq('creator_email', adminEmail.toLowerCase());
      
    if (error) {
      return [];
    }
    
    return data.map(p => {
      return {
        id: p.id,
        name: p.name,
        sport: p.sport,
        type: p.type,
        matchday: p.type === 'matchday' ? p.matchday_index : 1,
        adminEmail: p.creator_email,
        participants: [],
        predictions: {},
        leaderboard: {}
      };
    });
  } else {
    const pools = initPools();
    return pools.filter(p => p.adminEmail === adminEmail);
  }
}

export function savePools(poolsList) {
  if (isSupabaseConfigured) {
    return; // Handled directly in database tables
  }
  localStorage.setItem("tuquiniela_pools", JSON.stringify(poolsList));
}

export async function deletePool(adminUser, poolId) {
  if (!adminUser || adminUser.role !== "admin") {
    throw new Error("Acceso denegado / Access denied");
  }
  
  if (isSupabaseConfigured) {
    const { error } = await supabase
      .from('pools')
      .delete()
      .eq('id', poolId);
    if (error) {
      throw new Error(error.message);
    }
    return true;
  } else {
    const pools = initPools();
    const filtered = pools.filter(p => p.id !== poolId);
    savePools(filtered);
    return true;
  }
}
