import { t, setLang, toggleLang, translatePage, getLang } from './lang.js?v=23.2';
import { leagues, initSportsDatabase, getSimulatedTime, setSimulatedTime, simulateCompleteMatchday, fetchAndSyncRealSportsData, verifySystemClock } from './api.js?v=23.2';
import { initAuth, getCurrentUser, login, register, recoverPassword, logout, CONFIG_FREE_ACCESS, isSupabaseConfigured } from './auth.js?v=23.2';
import { processMembershipPayment, checkUserMembership } from './billing.js?v=23.2';
import { createPool, getAdminPools, initPools, deletePool } from './admin.js?v=23.2';
import { joinPool, getPlayerJoinedPools, isMatchdayLocked, savePlayerPredictions, getPoolLeaderboard, getLockoutTimeRemaining, leavePool, fetchPoolFullDetails } from './player.js?v=23.2';
import { supabase } from './supabase.js?v=23.2';

// Global state variables
let user = null;
let currentView = "landing";
let activeLeagueTab = "liga-mx";
let selectedBillingPlan = null;
let activeJoinedPool = null; // Currently inspected pool in player dashboard
let activePoolTab = "predict"; // 'predict', 'leaderboard', 'transparency'
let transparencySelectedMatchday = 1;
let activeAdminPool = null; // Currently inspected pool in admin dashboard
let activeAdminPoolTab = "leaderboard"; // 'leaderboard', 'transparency', 'participants'
let adminTransparencySelectedMatchday = 1;

const CURRENT_APP_VERSION = "2.03";

async function checkAppVersion() {
  const isWeb = !window.Capacitor || (window.Capacitor && typeof window.Capacitor.getPlatform === 'function' && window.Capacitor.getPlatform() === 'web');
  if (isWeb || window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1") {
    console.log("[WEB/DEV] Running on web or localhost. Bypassing version update check.");
    return;
  }
  if (!isSupabaseConfigured) return;
  try {
    const { data, error } = await supabase
      .from('app_config')
      .select('*');
    
    if (!error && data) {
      const minVersionRow = data.find(r => r.key === 'min_version');
      const downloadUrlRow = data.find(r => r.key === 'download_url');
      
      if (minVersionRow) {
        const minVer = minVersionRow.value;
        const downloadUrl = downloadUrlRow ? downloadUrlRow.value : "https://play.google.com";
        
        if (isVersionLower(CURRENT_APP_VERSION, minVer)) {
          const modal = document.getElementById("forced-update-modal");
          const btn = document.getElementById("btn-update-app");
          if (modal && btn) {
            btn.href = downloadUrl;
            modal.style.display = "flex";
          }
        }
      }
    }
  } catch (e) {
    console.error("Failed to check app version:", e);
  }
}

function isVersionLower(current, minRequired) {
  const parse = (v) => v.split('.').map(Number);
  const cParts = parse(current);
  const mParts = parse(minRequired);
  for (let i = 0; i < Math.max(cParts.length, mParts.length); i++) {
    const c = cParts[i] || 0;
    const m = mParts[i] || 0;
    if (c < m) return true;
    if (c > m) return false;
  }
  return false;
}

function getPoolLeaderboardHelper(pool) {
  if (!pool) return [];
  if (isSupabaseConfigured && pool.leaderboard) {
    return Object.entries(pool.leaderboard).map(([email, info]) => {
      return {
        email: email,
        alias: info.alias || email.split('@')[0],
        points: info.points || 0
      };
    });
  }
  return getPoolLeaderboard(pool.id);
}

function getTeamLogoHtml(teamName, logoUrl, size = 28) {
  const shortName = teamName ? teamName.substring(0, 2).toUpperCase() : "??";
  const initials = teamName ? teamName.split(' ').map(w => w[0]).join('').substring(0, 2).toUpperCase() : "??";
  const displayInitials = initials.length >= 2 ? initials : shortName;
  
  if (logoUrl && !logoUrl.includes("placeholder") && !logoUrl.includes("placehold.co")) {
    return `<div style="position: relative; width: ${size}px; height: ${size}px; display: inline-flex; align-items: center; justify-content: center;">
      <img src="${logoUrl}" alt="${teamName}" class="team-logo" style="width: ${size}px; height: ${size}px; object-fit: contain;" onerror="this.style.display='none'; this.nextElementSibling.style.display='flex';">
      <span class="team-logo-fallback" style="display: none; width: ${size}px; height: ${size}px; border-radius: 50%; background: var(--primary-color, #0084ff); color: white; align-items: center; justify-content: center; font-size: ${size * 0.4}px; font-weight: bold; text-shadow: 0 1px 2px rgba(0,0,0,0.2);">${displayInitials}</span>
    </div>`;
  }
  return `<span class="team-logo-fallback" style="display: inline-flex; width: ${size}px; height: ${size}px; border-radius: 50%; background: var(--primary-color, #0084ff); color: white; align-items: center; justify-content: center; font-size: ${size * 0.4}px; font-weight: bold; text-shadow: 0 1px 2px rgba(0,0,0,0.2);">${displayInitials}</span>`;
}

function getDateKeyFromIndex(mIndex) {
  const today = new Date(getSimulatedTime());
  const target = new Date(today.getFullYear(), today.getMonth(), today.getDate() + (mIndex - 1));
  const yyyy = target.getFullYear();
  const mm = String(target.getMonth() + 1).padStart(2, '0');
  const dd = String(target.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function getDailySportDateLabel(sportId, dateKeyOrIndex) {
  const isEs = getLang() === 'es';
  let dateKey = dateKeyOrIndex;
  
  if (typeof dateKeyOrIndex === 'number' || !dateKeyOrIndex.includes('-')) {
    const idx = parseInt(dateKeyOrIndex, 10);
    dateKey = getDateKeyFromIndex(idx);
  }
  
  const parts = dateKey.split('-');
  const targetDate = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
  
  const dateStr = targetDate.toLocaleDateString(isEs ? 'es-MX' : 'en-US', {
    weekday: 'short', month: 'short', day: 'numeric', year: 'numeric'
  });
  
  return isEs ? `Partidos del día ${dateStr}` : `Matches of the day ${dateStr}`;
}

// Document Ready
window.addEventListener("DOMContentLoaded", () => {
  // Init DBs
  initAuth();
  initSportsDatabase();
  initPools();
  
  // Over-the-air version verification via Supabase
  checkAppVersion();

  // Load Session
  user = getCurrentUser();

  // Setup Lang UI
  setupLanguageUI();

  // Bind Header / Nav
  setupNavigation();

  // Bind Form Submissions & Event Listeners
  setupFormHandlers();

  // Verify system clock on startup
  verifySystemClock().then(valid => {
    if (!valid) {
      showToast("¡Alerta de Seguridad! Manipulación de reloj detectada. / Security Alert! Clock manipulation detected.", "error");
      renderViewData();
    }
  });

  // Route initial URL
  route(window.location.hash || "#landing");
  window.addEventListener("hashchange", () => {
    route(window.location.hash);
  });









  // Start background tick to update clocks
  setInterval(tick, 1000);
});

// Toast notification helper
function showToast(message, type = "info") {
  const container = document.getElementById("toast-container");
  const toast = document.createElement("div");
  toast.className = `toast ${type}`;
  toast.innerHTML = `
    <span>${type === 'success' ? '✓' : type === 'error' ? '✕' : 'ℹ'}</span>
    <span>${message}</span>
  `;
  container.appendChild(toast);
  setTimeout(() => {
    toast.remove();
  }, 4000);
}

// Router
function route(hash) {
  const viewId = hash.replace("#", "") || "landing";
  
  // Clean active states
  document.querySelectorAll(".view-section").forEach(sec => sec.classList.remove("active"));
  
  let targetView = viewId;

  // View Access Restrictions
  if (viewId === "admin") {
    if (!user) {
      targetView = "auth";
      window.location.hash = "#auth";
    } else if (user.role !== "admin") {
      showToast(t("err-admin-role-only"), "error");
      targetView = "landing";
      window.location.hash = "#landing";
    } else if (!user.membershipActive && !CONFIG_FREE_ACCESS) {
      targetView = "billing";
      window.location.hash = "#billing";
      showToast(t("err-membership-required"), "info");
    }
  } else if (viewId === "player") {
    if (!user) {
      targetView = "auth";
      window.location.hash = "#auth";
    } else if (user.role !== "player" && user.role !== "admin") {
      showToast(t("err-player-role-only"), "error");
      targetView = "landing";
      window.location.hash = "#landing";
    } else if (!user.membershipActive && !CONFIG_FREE_ACCESS) {
      targetView = "billing";
      window.location.hash = "#billing";
      showToast(t("err-membership-required"), "info");
    }
  } else if (viewId === "owner") {
    if (!user) {
      targetView = "auth";
      window.location.hash = "#auth";
    } else if (user.role !== "owner") {
      showToast("Acceso restringido al Propietario / Restricted to Owner", "error");
      targetView = "landing";
      window.location.hash = "#landing";
    }
  } else if (viewId === "billing") {
    if (CONFIG_FREE_ACCESS) {
      targetView = user ? (user.role === "owner" ? "owner" : (user.role === "admin" ? "admin" : "player")) : "landing";
      window.location.hash = "#" + targetView;
    } else if (!user) {
      targetView = "auth";
      window.location.hash = "#auth";
    }
  }

  currentView = targetView;
  if (currentView === "player") {
    document.body.className = "theme-player";
  } else if (currentView === "admin") {
    document.body.className = "theme-admin";
  } else if (currentView === "owner") {
    document.body.className = "theme-owner";
  } else {
    document.body.className = "theme-general";
  }
  const section = document.getElementById(`view-${currentView}`);
  if (section) {
    section.classList.add("active");
  }

  // Refresh Views Data
  renderViewData();
}

function renderViewData() {
  updateUserHeader();

  if (currentView === "landing") {
    renderLandingView();
  } else if (currentView === "admin") {
    renderAdminDashboard();
  } else if (currentView === "player") {
    renderPlayerDashboard();
  } else if (currentView === "billing") {
    renderBillingView();
  } else if (currentView === "owner") {
    renderOwnerDashboard();
  }
}

// Update Header User Profile State
function updateUserHeader() {
  const authBtns = document.getElementById("nav-auth-buttons");
  const userProfile = document.getElementById("nav-user-profile");
  
  if (user) {
    authBtns.style.display = "none";
    userProfile.style.display = "flex";
    document.getElementById("nav-avatar").textContent = user.alias.charAt(0).toUpperCase();
    document.getElementById("nav-alias").textContent = user.alias;
    
    const roleElem = document.getElementById("nav-role");
    roleElem.textContent = t(user.role) || user.role;
    roleElem.className = `user-role ${user.role}`;

    // Render role-specific navigation links in header
    const roleLinksContainer = document.getElementById("nav-role-links");
    if (roleLinksContainer) {
      roleLinksContainer.innerHTML = "";
      if (user.role === "admin") {
        const btnPlayer = document.createElement("button");
        btnPlayer.className = "btn btn-primary";
        btnPlayer.style.padding = "6px 12px";
        btnPlayer.style.fontSize = "0.8rem";
        btnPlayer.textContent = getLang() === "es" ? "Vista Jugador" : "Player View";
        btnPlayer.addEventListener("click", () => {
          window.location.hash = "#player";
        });
        roleLinksContainer.appendChild(btnPlayer);

        const btnAdmin = document.createElement("button");
        btnAdmin.className = "btn btn-admin";
        btnAdmin.style.padding = "6px 12px";
        btnAdmin.style.fontSize = "0.8rem";
        btnAdmin.textContent = getLang() === "es" ? "Panel Admin" : "Admin Panel";
        btnAdmin.addEventListener("click", () => {
          window.location.hash = "#admin";
        });
        roleLinksContainer.appendChild(btnAdmin);
      } else if (user.role === "player") {
        const btnPlayer = document.createElement("button");
        btnPlayer.className = "btn btn-primary";
        btnPlayer.style.padding = "6px 12px";
        btnPlayer.style.fontSize = "0.8rem";
        btnPlayer.textContent = getLang() === "es" ? "Mis Quinielas" : "My Pools";
        btnPlayer.addEventListener("click", () => {
          window.location.hash = "#player";
        });
        roleLinksContainer.appendChild(btnPlayer);
      } else if (user.role === "owner") {
        const btnOwner = document.createElement("button");
        btnOwner.className = "btn btn-primary";
        btnOwner.style.padding = "6px 12px";
        btnOwner.style.fontSize = "0.8rem";
        btnOwner.style.background = "var(--neon-blue)";
        btnOwner.textContent = getLang() === "es" ? "Panel Propietario" : "Owner Panel";
        btnOwner.addEventListener("click", () => {
          window.location.hash = "#owner";
        });
        roleLinksContainer.appendChild(btnOwner);
      }
    }

    // If hero actions are visible in landing
    const heroActions = document.getElementById("landing-hero-actions");
    if (heroActions) {
      if (user.role === "owner") {
        heroActions.innerHTML = `<button class="btn btn-primary" style="background:var(--neon-blue);" onclick="window.location.hash='#owner'">Panel Propietario</button>`;
      } else if (user.role === "admin") {
        heroActions.innerHTML = `
          <button class="btn btn-admin" onclick="window.location.hash='#admin'">Panel Administrador</button>
          <button class="btn btn-primary" style="margin-left: 10px;" onclick="window.location.hash='#player'">Vista Jugador (Mis Quinielas)</button>
        `;
      } else {
        heroActions.innerHTML = `<button class="btn btn-primary" onclick="window.location.hash='#player'">Mis Quinielas</button>`;
      }
    }
  } else {
    authBtns.style.display = "block";
    userProfile.style.display = "none";
    
    const heroActions = document.getElementById("landing-hero-actions");
    if (heroActions) {
      heroActions.innerHTML = `<button class="btn btn-primary" id="btn-landing-join" data-i18n="get-started">${t("get-started")}</button>`;
      // Rebind click
      document.getElementById("btn-landing-join").addEventListener("click", () => {
        window.location.hash = "#auth";
      });
    }
  }
}

// LANDING VIEW
function renderLandingView() {
  const isMember = (user && user.membershipActive) || CONFIG_FREE_ACCESS;

  const leagueToSync = activeLeagueTab;
  fetchAndSyncRealSportsData(leagueToSync).then(synced => {
    if (synced && activeLeagueTab === leagueToSync) {
      renderLandingMatches();
    }
  });
  const lockoutBanner = document.getElementById("guest-lockout-banner");
  if (lockoutBanner) {
    lockoutBanner.style.display = isMember ? "none" : "block";
  }

  // Render Sports / League tabs if empty
  const leagueSelector = document.getElementById("league-selector");
  leagueSelector.innerHTML = "";
  
  Object.entries(leagues).forEach(([id, info]) => {
    const db = initSportsDatabase();
    const hasMatches = db && db[id] && Object.values(db[id].matchdays).some(matches => matches.length > 0);
    
    const isAllowed = info.active || hasMatches;
    
    if (!isAllowed) return;

    const tab = document.createElement("div");
    tab.className = `league-tab ${id === activeLeagueTab ? 'active' : ''}`;
    tab.innerHTML = `
      <span class="league-logo-placeholder">${info.flag}</span>
      <span>${info.name}</span>
    `;
    tab.addEventListener("click", () => {
      activeLeagueTab = id;
      document.querySelectorAll(".league-tab").forEach(t => t.classList.remove("active"));
      tab.classList.add("active");
      renderLandingMatches();
      fetchAndSyncRealSportsData(id).then(synced => {
        if (synced && activeLeagueTab === id) {
          renderLandingMatches();
        }
      });
    });
    leagueSelector.appendChild(tab);
  });

  renderLandingMatches();
}

function renderLandingMatches() {
  const db = initSportsDatabase();
  const leagueData = db[activeLeagueTab];
  if (!leagueData) return;

  const titleElem = document.getElementById("matchday-title");
  const mIndex = parseInt(titleElem.getAttribute("data-matchday"), 10);
  if (activeLeagueTab === "mlb" || activeLeagueTab === "nba" || activeLeagueTab === "nhl") {
    titleElem.textContent = getDailySportDateLabel(activeLeagueTab, mIndex);
  } else {
    titleElem.textContent = t("matchday-n", { n: mIndex });
  }

  const listContainer = document.getElementById("landing-matches-list");
  listContainer.innerHTML = "";

  const isDaily = activeLeagueTab === "mlb" || activeLeagueTab === "nba" || activeLeagueTab === "nhl";
  const targetKey = isDaily ? getDateKeyFromIndex(mIndex) : mIndex;
  const matches = leagueData.matchdays[targetKey] || [];
  if (matches.length === 0) {
    if (localStorage.getItem("tuquiniela_api_quota_exceeded") === "true") {
      listContainer.innerHTML = `<div style="text-align:center; padding: 20px; color:var(--neon-blue); font-weight: bold; background: rgba(0, 132, 255, 0.08); border: 1px solid rgba(0, 132, 255, 0.2); border-radius: 8px; margin: 10px;">
        ⚠️ Cupo de API excedido (OUT_OF_USAGE_CREDITS).<br>
        <span style="font-size: 0.85rem; font-weight: normal; color: var(--text-secondary);">
          Las 500 consultas de tu clave de The Odds API se han agotado. Genera una nueva clave con otro correo e insértala en <code>www/js/api.js</code>.
        </span>
      </div>`;
    } else {
      listContainer.innerHTML = `<div style="text-align:center; padding: 20px; color:var(--text-secondary);">No hay partidos programados.</div>`;
    }
    return;
  }

  matches.forEach(m => {
    const card = document.createElement("div");
    card.className = "match-card";

    let scoreHtml = `<div class="match-vs">VS</div>`;
    if (m.status === 'completed' || m.status === 'live') {
      scoreHtml = `<div class="match-score">${m.homeScore} - ${m.awayScore}</div>`;
    }

    const timeStr = new Date(m.startTime).toLocaleString(getLang() === 'es' ? 'es-MX' : 'en-US', {
      month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
    });

    let statusClass = m.status === 'live' ? 'status-live' : (m.status === 'completed' ? 'status-completed' : 'status-scheduled');
    let statusText = m.status === 'live' ? 'En Vivo' : (m.status === 'completed' ? 'Finalizado' : 'Pendiente');
    if (getLang() === 'en') {
      statusText = m.status === 'live' ? 'Live' : (m.status === 'completed' ? 'Finished' : 'Scheduled');
    }

    card.innerHTML = `
      <div class="team home" style="display: flex; align-items: center; gap: 8px;">
        <span class="team-name">${m.homeTeam}</span>
        ${getTeamLogoHtml(m.homeTeam, m.homeLogo, 28)}
      </div>
      <div class="match-center">
        ${scoreHtml}
        <span class="match-status ${statusClass}">${statusText}</span>
        <span class="match-time">${timeStr}</span>
      </div>
      <div class="team away" style="display: flex; align-items: center; gap: 8px;">
        ${getTeamLogoHtml(m.awayTeam, m.awayLogo, 28)}
        <span class="team-name">${m.awayTeam}</span>
      </div>
    `;
    listContainer.appendChild(card);
  });
}

// BILLING VIEW
function renderBillingView() {
  const plansContainer = document.getElementById("billing-plans-container");
  const checkoutContainer = document.getElementById("checkout-form-container");

  if (selectedBillingPlan) {
    plansContainer.style.display = "none";
    checkoutContainer.style.display = "block";

    document.getElementById("checkout-summary-name").textContent = selectedBillingPlan === 'admin' ? t("admin-plan") : t("player-plan");
    document.getElementById("checkout-summary-price").textContent = selectedBillingPlan === 'admin' ? "$100.00 MXN" : "$50.00 MXN";
  } else {
    plansContainer.style.display = "grid";
    checkoutContainer.style.display = "none";
  }
}

// ADMIN DASHBOARD
function renderAdminDashboard() {
  const selectSport = document.getElementById("pool-sport");
  if (selectSport && selectSport.children.length === 0) {
    Object.entries(leagues).forEach(([id, info]) => {
      // Only allow sports/leagues that are active/in-season in the current month
      if (!info.active) return;

      const opt = document.createElement("option");
      opt.value = id;
      opt.textContent = `${info.flag} ${info.name}`;
      selectSport.appendChild(opt);
    });
    updateCreatePoolMatchdays();
  }

  const listPanel = document.getElementById("admin-pool-selection");
  const detailsPanel = document.getElementById("admin-pool-details");
  const createFormCard = document.getElementById("form-create-pool").closest('.glass-card');

  if (activeAdminPool) {
    const sportToSync = activeAdminPool.sport;
    fetchAndSyncRealSportsData(sportToSync).then(synced => {
      if (synced && activeAdminPool && activeAdminPool.sport === sportToSync) {
        renderAdminPoolTabs();
      }
    });

    listPanel.style.display = "none";
    createFormCard.style.display = "none";
    detailsPanel.style.display = "block";

    // Fill detail header
    document.getElementById("admin-active-pool-name").textContent = activeAdminPool.name;
    const flag = leagues[activeAdminPool.sport] ? leagues[activeAdminPool.sport].flag : "🏆";
    const leagueName = leagues[activeAdminPool.sport] ? leagues[activeAdminPool.sport].name : activeAdminPool.sport;
    
    document.getElementById("admin-active-pool-type").textContent = t("type-" + activeAdminPool.type);
    document.getElementById("admin-active-pool-type").className = `badge-tag tag-${activeAdminPool.type}`;
    document.getElementById("admin-active-pool-sport").textContent = `${flag} ${leagueName}`;
    document.getElementById("admin-active-pool-code").textContent = activeAdminPool.id;
    // Bind Delete Pool
    const btnDelete = document.getElementById("btn-admin-delete-pool");
    if (btnDelete) {
      const newBtnDelete = btnDelete.cloneNode(true);
      btnDelete.parentNode.replaceChild(newBtnDelete, btnDelete);
      newBtnDelete.addEventListener("click", async () => {
        const confirmMsg = getLang() === "es" ? "¿Seguro que deseas eliminar esta quiniela? Se borrará todo el historial para ti y tus jugadores." : "Are you sure you want to delete this pool? All history will be erased for you and your players.";
        if (confirm(confirmMsg)) {
          try {
            await deletePool(user, activeAdminPool.id);
            showToast(getLang() === "es" ? "Quiniela eliminada con éxito." : "Pool deleted successfully.", "success");
            activeAdminPool = null;
            renderAdminDashboard();
          } catch (err) {
            showToast(err.message, "error");
          }
        }
      });
    }

    renderAdminPoolTabs();
  } else {
    listPanel.style.display = "block";
    createFormCard.style.display = "block";
    detailsPanel.style.display = "none";

    renderAdminPoolsList();
  }
}

async function renderAdminPoolsList() {
  const listContainer = document.getElementById("admin-pools-list");
  listContainer.innerHTML = "";

  const adminPools = await getAdminPools(user.email);
  document.getElementById("admin-pool-count").textContent = `${adminPools.length} ${t("my-pools")}`;

  if (adminPools.length === 0) {
    listContainer.innerHTML = `<div style="padding:20px; text-align:center; color:var(--text-secondary);">${t("no-pools")}</div>`;
    return;
  }

  adminPools.forEach(p => {
    const item = document.createElement("div");
    item.className = "pool-item";
    item.style.cursor = "pointer";
    const flag = leagues[p.sport] ? leagues[p.sport].flag : "🏆";
    const leagueName = leagues[p.sport] ? leagues[p.sport].name : p.sport;
    
    item.innerHTML = `
      <div class="pool-info">
        <span class="pool-name-txt">${p.name}</span>
        <div class="pool-meta">
          <span class="badge-tag tag-${p.type}">${t("type-" + p.type)}</span>
          <span>${flag} ${leagueName}</span>
          <span>👥 ${p.participants.length} ${p.participants.length === 1 ? 'jugador' : 'jugadores'}</span>
        </div>
      </div>
      <span class="pool-code" title="ID de Quiniela (Comparte con tus jugadores)">${p.id}</span>
    `;
    item.addEventListener("click", async () => {
      if (isSupabaseConfigured) {
        activeAdminPool = await fetchPoolFullDetails(p.id);
      } else {
        activeAdminPool = p;
      }
      activeAdminPoolTab = "leaderboard";
      
      // Select the active admin pool tab trigger UI
      document.querySelectorAll("#admin-pool-details .auth-tab").forEach(tab => {
        tab.classList.remove("active");
        if (tab.id === "tab-admin-pool-leaderboard") tab.classList.add("active");
      });

      renderAdminDashboard();
    });
    listContainer.appendChild(item);
  });
}

function renderAdminPoolTabs() {
  // Hide all sub-panels
  document.getElementById("panel-admin-pool-leaderboard").style.display = "none";
  document.getElementById("panel-admin-pool-transparency").style.display = "none";
  document.getElementById("panel-admin-pool-participants").style.display = "none";

  if (activeAdminPoolTab === "leaderboard") {
    document.getElementById("panel-admin-pool-leaderboard").style.display = "block";
    renderAdminLeaderboardTab();
  } else if (activeAdminPoolTab === "transparency") {
    document.getElementById("panel-admin-pool-transparency").style.display = "block";
    renderAdminTransparencyTab();
  } else if (activeAdminPoolTab === "participants") {
    document.getElementById("panel-admin-pool-participants").style.display = "block";
    renderAdminParticipantsTab();
  }
}

function renderAdminLeaderboardTab() {
  const tbody = document.getElementById("admin-leaderboard-tbody");
  tbody.innerHTML = "";

  const board = getPoolLeaderboardHelper(activeAdminPool);

  const downloadBtn = document.getElementById("btn-admin-download-scores");
  if (downloadBtn) {
    const newDownloadBtn = downloadBtn.cloneNode(true);
    downloadBtn.parentNode.replaceChild(newDownloadBtn, downloadBtn);
    newDownloadBtn.addEventListener("click", () => {
      downloadPoolScoresAsCSV(activeAdminPool);
    });
  }

  if (board.length === 0) {
    tbody.innerHTML = `<tr><td colspan="3" style="text-align:center; color:var(--text-secondary);">No hay participantes aún. / No participants yet.</td></tr>`;
    return;
  }

  board.forEach((row, index) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td class="rank-num">#${index + 1}</td>
      <td style="font-weight: 600;">${row.alias} (${row.email})</td>
      <td class="points-count" style="text-align: right;">${row.points} pts</td>
    `;
    tbody.appendChild(tr);
  });
}

function renderAdminTransparencyTab() {
  const db = initSportsDatabase();
  const leagueData = db[activeAdminPool.sport];

  const selectMd = document.getElementById("select-admin-transparency-matchday");
  if (activeAdminPool.type === "matchday") {
    selectMd.style.display = "none";
    adminTransparencySelectedMatchday = activeAdminPool.matchday;
  } else {
    selectMd.style.display = "inline-block";
    selectMd.innerHTML = "";
    for (let m = 1; m <= 5; m++) {
      const opt = document.createElement("option");
      opt.value = m;
      const isDaily = activeAdminPool.sport === "mlb" || activeAdminPool.sport === "nba" || activeAdminPool.sport === "nhl";
      opt.textContent = isDaily ? getDailySportDateLabel(activeAdminPool.sport, m) : t("matchday-n", { n: m });
      if (m === adminTransparencySelectedMatchday) {
        opt.selected = true;
      }
      selectMd.appendChild(opt);
    }
  }

  const thead = document.getElementById("admin-transparency-thead");
  const tbody = document.getElementById("admin-transparency-tbody");
  thead.innerHTML = "";
  tbody.innerHTML = "";

  const isDaily = activeAdminPool.sport === "mlb" || activeAdminPool.sport === "nba" || activeAdminPool.sport === "nhl";
  const targetKey = (isDaily && (typeof adminTransparencySelectedMatchday === 'number' || !adminTransparencySelectedMatchday.includes('-')))
    ? getDateKeyFromIndex(parseInt(adminTransparencySelectedMatchday, 10))
    : adminTransparencySelectedMatchday;

  const matches = leagueData.matchdays[targetKey] || [];
  if (matches.length === 0) return;

  // Header row: Player name, then column headers for each match
  const headerTr = document.createElement("tr");
  headerTr.innerHTML = `<th style="min-width: 140px;">${t("player")}</th>`;
  
  matches.forEach(m => {
    const th = document.createElement("th");
    th.style.textAlign = "center";
    th.innerHTML = `<div style="display: flex; align-items: center; justify-content: center; gap: 4px; font-size: 0.75rem;">
      ${getTeamLogoHtml(m.homeTeam, m.homeLogo, 18)}
      <span style="color:var(--text-muted); font-size: 0.65rem;">vs</span>
      ${getTeamLogoHtml(m.awayTeam, m.awayLogo, 18)}
    </div>`;
    th.title = `${m.homeTeam} vs ${m.awayTeam}`;
    headerTr.appendChild(th);
  });
  thead.appendChild(headerTr);

  // Check if this matchday is locked for other players (meaning, the matchday has kicked off with the first match)
  const isMdLocked = isMatchdayLocked(activeAdminPool.sport, targetKey);

  // Rows: One row per participant
  if (activeAdminPool.participants.length === 0) {
    tbody.innerHTML = `<tr><td colspan="${matches.length + 1}" style="text-align:center; color:var(--text-secondary);">No hay participantes aún. / No participants yet.</td></tr>`;
    return;
  }

  activeAdminPool.participants.forEach(pEmail => {
    // Find alias using the helper to ensure correct rendering in Supabase mode
    const board = getPoolLeaderboardHelper(activeAdminPool);
    const rowUser = board.find(u => u.email === pEmail);
    const alias = rowUser ? rowUser.alias : pEmail.split('@')[0];

    const tr = document.createElement("tr");
    let rowHtml = `<td style="font-weight:600;">${alias} ${pEmail === user.email ? ' (Tú)' : ''}</td>`;

    const userPreds = activeAdminPool.predictions && activeAdminPool.predictions[pEmail] && activeAdminPool.predictions[pEmail][targetKey]
      ? activeAdminPool.predictions[pEmail][targetKey]
      : {};

    matches.forEach(m => {
      const selection = userPreds[m.id] || null;
      let badgeHtml = "-";

      if (selection) {
        // Can we show it? Yes if it's the current player, or if the matchday has kicked off
        if (pEmail === user.email || isMdLocked) {
          const selectionText = selection === 'home' ? t("home-win") : (selection === 'away' ? t("away-win") : t("draw"));
          let correctClass = "pending";
          if (m.status === 'completed') {
            correctClass = selection === m.result ? 'correct' : 'incorrect';
          }
          badgeHtml = `<span class="choice-badge ${correctClass}" title="Pronóstico: ${selectionText}">${selectionText}</span>`;
        } else {
          // Hidden for other players before matchday starts
          badgeHtml = `<span class="choice-badge hidden-choice" title="Oculto hasta inicio de jornada">••••</span>`;
        }
      } else {
        badgeHtml = `<span style="color:var(--text-muted); font-size:0.8rem;">-</span>`;
      }

      rowHtml += `<td style="text-align: center;">${badgeHtml}</td>`;
    });

    tr.innerHTML = rowHtml;
    tbody.appendChild(tr);
  });
}

function renderAdminParticipantsTab() {
  const tbody = document.getElementById("admin-participants-tbody");
  tbody.innerHTML = "";

  if (activeAdminPool.participants.length === 0) {
    tbody.innerHTML = `<tr><td colspan="2" style="text-align:center; color:var(--text-secondary);">No hay participantes aún. / No participants yet.</td></tr>`;
    return;
  }

  activeAdminPool.participants.forEach(pEmail => {
    // Find alias using the helper to ensure correct rendering in Supabase mode
    const board = getPoolLeaderboardHelper(activeAdminPool);
    const rowUser = board.find(u => u.email === pEmail);
    const alias = rowUser ? rowUser.alias : pEmail.split('@')[0];

    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td style="font-weight:600;">${alias}</td>
      <td style="text-align: right;"><span class="choice-badge correct">${t("active")}</span></td>
    `;
    tbody.appendChild(tr);
  });
}

// PLAYER DASHBOARD
function renderPlayerDashboard() {
  const poolsListPanel = document.getElementById("player-pool-selection");
  const poolDetailsPanel = document.getElementById("player-pool-details");
  const sidebar = document.getElementById("player-join-sidebar");

  if (activeJoinedPool) {
    poolsListPanel.style.display = "none";
    sidebar.style.display = "none";
    poolDetailsPanel.style.display = "block";
    
    // Fill detail header
    document.getElementById("player-active-pool-name").textContent = activeJoinedPool.name;
    const flag = leagues[activeJoinedPool.sport] ? leagues[activeJoinedPool.sport].flag : "🏆";
    const leagueName = leagues[activeJoinedPool.sport] ? leagues[activeJoinedPool.sport].name : activeJoinedPool.sport;
    
    document.getElementById("player-active-pool-type").textContent = t("type-" + activeJoinedPool.type);
    document.getElementById("player-active-pool-type").className = `badge-tag tag-${activeJoinedPool.type}`;
    document.getElementById("player-active-pool-sport").textContent = `${flag} ${leagueName}`;
    document.getElementById("player-active-pool-code").textContent = activeJoinedPool.id;
    // Bind Leave Pool
    const btnLeave = document.getElementById("btn-player-leave-pool");
    if (btnLeave) {
      const newBtnLeave = btnLeave.cloneNode(true);
      btnLeave.parentNode.replaceChild(newBtnLeave, btnLeave);
      newBtnLeave.addEventListener("click", async () => {
        const confirmMsg = getLang() === "es" ? "¿Seguro que deseas eliminar esta quiniela de tu historial? Perderás todos tus puntos en este grupo." : "Are you sure you want to remove this pool from your history? You will lose all your points in this group.";
        if (confirm(confirmMsg)) {
          try {
            await leavePool(user.email, activeJoinedPool.id);
            showToast(getLang() === "es" ? "Eliminada de tu historial." : "Removed from your history.", "success");
            activeJoinedPool = null;
            renderPlayerDashboard();
          } catch (err) {
            showToast(err.message, "error");
          }
        }
      });
    }

    renderPlayerPoolTabs();
  } else {
    poolsListPanel.style.display = "block";
    sidebar.style.display = "block";
    poolDetailsPanel.style.display = "none";

    renderJoinedPoolsList();
  }
}

async function renderJoinedPoolsList() {
  const listContainer = document.getElementById("player-joined-pools-list");
  listContainer.innerHTML = "";

  const joinedPools = await getPlayerJoinedPools(user.email);
  document.getElementById("player-joined-count").textContent = `${joinedPools.length} ${t("my-joined-pools")}`;

  if (joinedPools.length === 0) {
    listContainer.innerHTML = `<div style="padding:20px; text-align:center; color:var(--text-secondary);">${t("no-joined-pools")}</div>`;
    return;
  }

  joinedPools.forEach(p => {
    const item = document.createElement("div");
    item.className = "pool-item";
    item.style.cursor = "pointer";
    const flag = leagues[p.sport] ? leagues[p.sport].flag : "🏆";
    const leagueName = leagues[p.sport] ? leagues[p.sport].name : p.sport;

    // Get player's ranking inside this pool
    const ranking = getPoolLeaderboardHelper(p);
    const myRankIndex = ranking.findIndex(r => r.email === user.email);
    const myRank = myRankIndex !== -1 ? myRankIndex + 1 : "-";
    const myPoints = myRankIndex !== -1 ? ranking[myRankIndex].points : 0;

    item.innerHTML = `
      <div class="pool-info">
        <span class="pool-name-txt">${p.name}</span>
        <div class="pool-meta">
          <span class="badge-tag tag-${p.type}">${t("type-" + p.type)}</span>
          <span>${flag} ${leagueName}</span>
          <span>🏆 Rank: #${myRank} (${myPoints} pts)</span>
        </div>
      </div>
      <span class="pool-code">${p.id}</span>
    `;
    item.addEventListener("click", async () => {
      if (isSupabaseConfigured) {
        activeJoinedPool = await fetchPoolFullDetails(p.id);
      } else {
        activeJoinedPool = p;
      }
      activePoolTab = "predict";
      
      // Select the active pool tab trigger UI
      document.querySelectorAll("#player-pool-details .auth-tab").forEach(tab => {
        tab.classList.remove("active");
        if (tab.id === "tab-pool-predict") tab.classList.add("active");
      });

      renderPlayerDashboard();
    });
    listContainer.appendChild(item);
  });
}

function renderPlayerPoolTabs() {
  // Hide all sub-panels
  document.getElementById("panel-pool-predict").style.display = "none";
  document.getElementById("panel-pool-leaderboard").style.display = "none";
  document.getElementById("panel-pool-transparency").style.display = "none";

  if (activePoolTab === "predict") {
    document.getElementById("panel-pool-predict").style.display = "block";
    renderPredictTab();
  } else if (activePoolTab === "leaderboard") {
    document.getElementById("panel-pool-leaderboard").style.display = "block";
    renderLeaderboardTab();
  } else if (activePoolTab === "transparency") {
    document.getElementById("panel-pool-transparency").style.display = "block";
    renderTransparencyTab();
  }
}

export function updateLockoutTimer() {
  const timerElem = document.getElementById("player-predict-lockout-timer");
  if (!timerElem || !activeJoinedPool) return;

  const db = initSportsDatabase();
  const leagueData = db[activeJoinedPool.sport];
  if (!leagueData) return;
  const titleElem = document.getElementById("player-predict-matchday-title");
  const activeMatchday = titleElem ? parseInt(titleElem.getAttribute("data-matchday") || "1", 10) : (activeJoinedPool.type === "matchday" ? activeJoinedPool.matchday : (activeJoinedPool.matchday || leagueData.activeMatchday));

  const isLocked = isMatchdayLocked(activeJoinedPool.sport, activeMatchday);
  const saveBtn = document.getElementById("btn-save-predictions");
  const dbVersion = localStorage.getItem("tuquiniela_db_version") || "1.0";

  if (isLocked) {
    timerElem.innerHTML = `${t("predictions-locked")} <span style="margin-left: 8px; opacity: 0.5; font-size: 0.75rem;">(v${dbVersion} - LOCKED)</span>`;
    timerElem.style.color = "var(--neon-red)";
    if (saveBtn) {
      saveBtn.setAttribute("disabled", "true");
      saveBtn.style.opacity = "0.5";
      saveBtn.style.cursor = "not-allowed";
    }
  } else {
    const timeRemaining = getLockoutTimeRemaining(activeJoinedPool.sport, activeMatchday);
    const hoursLeft = Math.max(0, Math.floor(timeRemaining / (1000 * 60 * 60)));
    const minsLeft = Math.max(0, Math.floor((timeRemaining % (1000 * 60 * 60)) / (1000 * 60)));
    timerElem.innerHTML = `${t("back").replace("Volver", "Cierra en")}: ${hoursLeft}h ${minsLeft}m <span style="margin-left: 8px; opacity: 0.5; font-size: 0.75rem;">(v${dbVersion})</span>`;
    timerElem.style.color = "var(--neon-yellow)";
    if (saveBtn) {
      saveBtn.removeAttribute("disabled");
      saveBtn.style.opacity = "1";
      saveBtn.style.cursor = "pointer";
    }
  }
}

function renderPredictTab() {
  if (!activeJoinedPool) return;
  const sportToSync = activeJoinedPool.sport;
  fetchAndSyncRealSportsData(sportToSync).then(synced => {
    if (synced && activeJoinedPool && activeJoinedPool.sport === sportToSync && activePoolTab === "predict") {
      renderPredictTab();
    }
  });

  const db = initSportsDatabase();
  const leagueData = db[activeJoinedPool.sport];
  const activeMatchday = activeJoinedPool.type === "tournament" ? leagueData.activeMatchday : (activeJoinedPool.matchday || leagueData.activeMatchday);

  const titleElem = document.getElementById("player-predict-matchday-title");
  if (titleElem) {
    titleElem.setAttribute("data-matchday", activeMatchday);
  }

  // Render title
  const isDaily = activeJoinedPool.sport === "mlb" || activeJoinedPool.sport === "nba" || activeJoinedPool.sport === "nhl";
  const baseLabel = isDaily ? getDailySportDateLabel(activeJoinedPool.sport, activeMatchday) : t("matchday-n", { n: activeMatchday });
  if (titleElem) {
    titleElem.textContent = baseLabel;
  }

  // Render lockout timer initially
  updateLockoutTimer();

  // Load matches
  const matchesList = document.getElementById("player-predictions-list");
  matchesList.innerHTML = "";

  const targetKey = (isDaily && typeof activeMatchday === 'number') ? getDateKeyFromIndex(activeMatchday) : activeMatchday;
  const matches = leagueData.matchdays[targetKey] || [];
  if (matches.length === 0) {
    if (localStorage.getItem("tuquiniela_api_quota_exceeded") === "true") {
      matchesList.innerHTML = `<div style="text-align:center; padding: 20px; color:var(--neon-blue); font-weight: bold; background: rgba(0, 132, 255, 0.08); border: 1px solid rgba(0, 132, 255, 0.2); border-radius: 8px; margin: 10px; width: 100%;">
        ⚠️ Cupo de API excedido (OUT_OF_USAGE_CREDITS).<br>
        <span style="font-size: 0.85rem; font-weight: normal; color: var(--text-secondary);">
          Las 500 consultas de tu clave de The Odds API se han agotado. Genera una nueva clave con otro correo e insértala en <code>www/js/api.js</code>.
        </span>
      </div>`;
    } else {
      matchesList.innerHTML = `<div style="text-align:center; padding: 20px; color:var(--text-secondary); width: 100%;">No hay partidos programados.</div>`;
    }
    return;
  }

  const hasDraw = leagues[activeJoinedPool.sport].hasDraw;

  // Load existing predictions of this player
  const playerPreds = activeJoinedPool.predictions && activeJoinedPool.predictions[user.email] && activeJoinedPool.predictions[user.email][targetKey]
    ? activeJoinedPool.predictions[user.email][targetKey]
    : {};

  matches.forEach(m => {
    const card = document.createElement("div");
    card.className = "predict-card";

    const timeStr = new Date(m.startTime).toLocaleString(getLang() === 'es' ? 'es-MX' : 'en-US', {
      month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
    });

    // Create Home/Away/Draw buttons HTML with inline style fallbacks to bypass any CSS caching
    let buttonsHtml = "";
    const activeVal = playerPreds[m.id] || "";

    const simTime = getSimulatedTime();
    const isMatchStarted = simTime >= m.startTime;

    const homeStyle = isMatchStarted 
      ? 'disabled style="opacity: 0.55; cursor: not-allowed; pointer-events: none; ' + (activeVal === 'home' ? 'border-color:var(--neon-green); color:var(--neon-green);' : '') + '"' 
      : (activeVal === 'home' ? 'style="border-color:var(--neon-green); color:var(--neon-green); box-shadow: 0 0 10px rgba(0, 230, 118, 0.15);"' : '');
    
    const drawStyle = isMatchStarted 
      ? 'disabled style="opacity: 0.55; cursor: not-allowed; pointer-events: none; ' + (activeVal === 'draw' ? 'border-color:var(--neon-yellow); color:var(--neon-yellow);' : '') + '"' 
      : (activeVal === 'draw' ? 'style="border-color:var(--neon-yellow); color:var(--neon-yellow); box-shadow: 0 0 10px rgba(255, 214, 0, 0.15);"' : '');

    const awayStyle = isMatchStarted 
      ? 'disabled style="opacity: 0.55; cursor: not-allowed; pointer-events: none; ' + (activeVal === 'away' ? 'border-color:var(--neon-blue); color:var(--neon-blue);' : '') + '"' 
      : (activeVal === 'away' ? 'style="border-color:var(--neon-blue); color:var(--neon-blue); box-shadow: 0 0 10px rgba(0, 229, 255, 0.15);"' : '');

    if (hasDraw) {
      buttonsHtml = `
        <div class="predict-options-row three-opts">
          <button type="button" class="opt-btn opt-home ${activeVal === 'home' ? 'active' : ''}" data-match-id="${m.id}" data-choice="home" ${homeStyle}>${t("home-win")}</button>
          <button type="button" class="opt-btn opt-draw ${activeVal === 'draw' ? 'active' : ''}" data-match-id="${m.id}" data-choice="draw" ${drawStyle}>${t("draw")}</button>
          <button type="button" class="opt-btn opt-away ${activeVal === 'away' ? 'active' : ''}" data-match-id="${m.id}" data-choice="away" ${awayStyle}>${t("away-win")}</button>
        </div>
      `;
    } else {
      buttonsHtml = `
        <div class="predict-options-row two-opts">
          <button type="button" class="opt-btn opt-home ${activeVal === 'home' ? 'active' : ''}" data-match-id="${m.id}" data-choice="home" ${homeStyle}>${t("home-win")}</button>
          <button type="button" class="opt-btn opt-away ${activeVal === 'away' ? 'active' : ''}" data-match-id="${m.id}" data-choice="away" ${awayStyle}>${t("away-win")}</button>
        </div>
      `;
    }

    let lockoutLabelHtml = `<span>⏱ ${timeStr}</span>`;
    if (isMatchStarted) {
      lockoutLabelHtml = `<span style="color: var(--neon-red); font-weight: bold;">🔒 ${timeStr} (${getLang() === 'es' ? 'Cerrado' : 'Locked'})</span>`;
    }

    card.innerHTML = `
      <div class="predict-info">
        ${lockoutLabelHtml}
        <span style="font-weight:700; color:var(--text-secondary); text-transform:uppercase;">${leagues[activeJoinedPool.sport].name}</span>
      </div>
      <div class="predict-teams" style="display: flex; align-items: center; justify-content: center; gap: 16px; margin: 16px 0;">
        <div class="team-meta home" style="display: flex; flex-direction: column; align-items: center; width: 42%; text-align: center;">
          ${getTeamLogoHtml(m.homeTeam, m.homeLogo, 52)}
          <span class="predict-team-title home" style="font-size: 0.95rem; font-weight: 700; color: var(--text-primary); margin-top: 8px;">${m.homeTeam}</span>
        </div>
        <span style="color:var(--text-muted); font-size:1rem; font-weight:800; opacity: 0.7; margin-bottom: 24px;">VS</span>
        <div class="team-meta away" style="display: flex; flex-direction: column; align-items: center; width: 42%; text-align: center;">
          ${getTeamLogoHtml(m.awayTeam, m.awayLogo, 52)}
          <span class="predict-team-title away" style="font-size: 0.95rem; font-weight: 700; color: var(--text-primary); margin-top: 8px;">${m.awayTeam}</span>
        </div>
      </div>
      ${buttonsHtml}
    `;

    // Bind click events on buttons
    card.querySelectorAll(".opt-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        // Remove active and custom styles from all siblings
        card.querySelectorAll(".opt-btn").forEach(b => {
          b.classList.remove("active");
          b.removeAttribute("style");
        });
        btn.classList.add("active");
        
        // Apply inline styles fallbacks directly to bypass potential stylesheet caching desyncs
        const choice = btn.getAttribute("data-choice");
        if (choice === 'home') {
          btn.style.borderColor = "var(--neon-green)";
          btn.style.color = "var(--neon-green)";
          btn.style.boxShadow = "0 0 10px rgba(0, 230, 118, 0.15)";
        } else if (choice === 'away') {
          btn.style.borderColor = "var(--neon-blue)";
          btn.style.color = "var(--neon-blue)";
          btn.style.boxShadow = "0 0 10px rgba(0, 229, 255, 0.15)";
        } else {
          btn.style.borderColor = "var(--neon-yellow)";
          btn.style.color = "var(--neon-yellow)";
          btn.style.boxShadow = "0 0 10px rgba(255, 214, 0, 0.15)";
        }
      });
    });

    matchesList.appendChild(card);
  });
}

function renderLeaderboardTab() {
  const tbody = document.getElementById("player-leaderboard-tbody");
  if (tbody) tbody.innerHTML = "";

  if (!activeJoinedPool) return;
  const board = getPoolLeaderboardHelper(activeJoinedPool);

  const downloadBtn = document.getElementById("btn-player-download-scores");
  if (downloadBtn) {
    const newDownloadBtn = downloadBtn.cloneNode(true);
    downloadBtn.parentNode.replaceChild(newDownloadBtn, downloadBtn);
    newDownloadBtn.addEventListener("click", () => {
      downloadPoolScoresAsCSV(activeJoinedPool);
    });
  }

  if (board.length === 0) {
    tbody.innerHTML = `<tr><td colspan="3" style="text-align:center; color:var(--text-secondary);">No hay participantes.</td></tr>`;
    return;
  }

  board.forEach((row, index) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td class="rank-num">#${index + 1}</td>
      <td style="font-weight: 600;">${row.alias} ${row.email === user.email ? ' (Tú)' : ''}</td>
      <td class="points-count" style="text-align: right;">${row.points} pts</td>
    `;
    tbody.appendChild(tr);
  });
}

function renderTransparencyTab() {
  if (!activeJoinedPool) return;
  const db = initSportsDatabase();
  const leagueData = db[activeJoinedPool.sport];

  const selectMd = document.getElementById("select-transparency-matchday");
  if (activeJoinedPool.type === "matchday") {
    selectMd.style.display = "none";
    transparencySelectedMatchday = activeJoinedPool.matchday;
  } else {
    selectMd.style.display = "inline-block";
    selectMd.innerHTML = "";
    for (let m = 1; m <= 5; m++) {
      const opt = document.createElement("option");
      opt.value = m;
      const isDaily = activeJoinedPool.sport === "mlb" || activeJoinedPool.sport === "nba" || activeJoinedPool.sport === "nhl";
      opt.textContent = isDaily ? getDailySportDateLabel(activeJoinedPool.sport, m) : t("matchday-n", { n: m });
      if (m === transparencySelectedMatchday) {
        opt.selected = true;
      }
      selectMd.appendChild(opt);
    }
  }

  const thead = document.getElementById("player-transparency-thead");
  const tbody = document.getElementById("player-transparency-tbody");
  thead.innerHTML = "";
  tbody.innerHTML = "";

  const isDaily = activeJoinedPool.sport === "mlb" || activeJoinedPool.sport === "nba" || activeJoinedPool.sport === "nhl";
  const targetKey = (isDaily && (typeof transparencySelectedMatchday === 'number' || !transparencySelectedMatchday.includes('-')))
    ? getDateKeyFromIndex(parseInt(transparencySelectedMatchday, 10))
    : transparencySelectedMatchday;

  const matches = leagueData.matchdays[targetKey] || [];
  if (matches.length === 0) return;

  // Header row: Player name, then column headers for each match
  const headerTr = document.createElement("tr");
  headerTr.innerHTML = `<th style="min-width: 140px;">${t("player")}</th>`;
  
  matches.forEach(m => {
    const th = document.createElement("th");
    th.style.textAlign = "center";
    th.innerHTML = `<div style="display: flex; align-items: center; justify-content: center; gap: 4px; font-size: 0.75rem;">
      ${getTeamLogoHtml(m.homeTeam, m.homeLogo, 18)}
      <span style="color:var(--text-muted); font-size: 0.65rem;">vs</span>
      ${getTeamLogoHtml(m.awayTeam, m.awayLogo, 18)}
    </div>`;
    th.title = `${m.homeTeam} vs ${m.awayTeam}`;
    headerTr.appendChild(th);
  });
  thead.appendChild(headerTr);

  // Check if this matchday is locked for other players (meaning, the matchday has kicked off)
  // Rule: "esa información estará visible solo de las jornadas ya jugadas (o en curso/iniciadas)"
  // So other players' answers are visible if the matchday kickoff has passed (meaning isMatchdayLocked is true)
  const isMdLocked = isMatchdayLocked(activeJoinedPool.sport, targetKey);

  // Rows: One row per participant
  activeJoinedPool.participants.forEach(pEmail => {
    // Find alias
    const board = getPoolLeaderboardHelper(activeJoinedPool);
    const rowUser = board.find(u => u.email === pEmail);
    const alias = rowUser ? rowUser.alias : pEmail.split('@')[0];

    const tr = document.createElement("tr");
    let rowHtml = `<td style="font-weight:600;">${alias} ${pEmail === user.email ? ' (Tú)' : ''}</td>`;

    const userPreds = activeJoinedPool.predictions && activeJoinedPool.predictions[pEmail] && activeJoinedPool.predictions[pEmail][targetKey]
      ? activeJoinedPool.predictions[pEmail][targetKey]
      : {};

    matches.forEach(m => {
      const selection = userPreds[m.id] || null;
      let badgeHtml = "-";

      if (selection) {
        // Can we show it? Yes if it's the current player, or if the matchday has kicked off
        if (pEmail === user.email || isMdLocked) {
          const selectionText = selection === 'home' ? t("home-win") : (selection === 'away' ? t("away-win") : t("draw"));
          
          let correctClass = "pending";
          if (m.status === 'completed') {
            correctClass = selection === m.result ? 'correct' : 'incorrect';
          }
          badgeHtml = `<span class="choice-badge ${correctClass}" title="Pronóstico: ${selectionText}">${selectionText}</span>`;
        } else {
          // Hidden for other players before matchday starts
          badgeHtml = `<span class="choice-badge hidden-choice" title="Oculto hasta inicio de jornada">••••</span>`;
        }
      } else {
        badgeHtml = `<span style="color:var(--text-muted); font-size:0.8rem;">-</span>`;
      }

      rowHtml += `<td style="text-align: center;">${badgeHtml}</td>`;
    });

    tr.innerHTML = rowHtml;
    tbody.appendChild(tr);
  });
}

// BIND FORMS & EVENT LISTENERS
function setupFormHandlers() {
  // Navigation Logo click
  document.getElementById("nav-logo").addEventListener("click", () => {
    window.location.hash = "#landing";
  });

  // Login Navigation button
  document.getElementById("btn-nav-login").addEventListener("click", () => {
    window.location.hash = "#auth";
  });  // Logout Navigation button
  document.getElementById("btn-nav-logout").addEventListener("click", () => {
    logout();
    user = null;
    activeJoinedPool = null;
    activeAdminPool = null;
    window.location.hash = "#landing";
    showToast("Sesión cerrada / Logged out", "info");
  });
  // Landing Start Button
  document.getElementById("btn-landing-join").addEventListener("click", () => {
    window.location.hash = "#auth";
  });

  // Lockout Banner Buy Button
  document.getElementById("btn-lockout-activate").addEventListener("click", () => {
    window.location.hash = "#billing";
  });

  // Matchday Navigation Arrows
  document.getElementById("btn-prev-matchday").addEventListener("click", () => {
    const titleElem = document.getElementById("matchday-title");
    let m = parseInt(titleElem.getAttribute("data-matchday"), 10);
    if (m > 1) {
      m -= 1;
      titleElem.setAttribute("data-matchday", m);
      renderLandingMatches();
    }
  });

  document.getElementById("btn-next-matchday").addEventListener("click", () => {
    const titleElem = document.getElementById("matchday-title");
    let m = parseInt(titleElem.getAttribute("data-matchday"), 10);
    if (m < 5) {
      m += 1;
      titleElem.setAttribute("data-matchday", m);
      renderLandingMatches();
    }
  });
  // Predict Matchday Navigation Arrows

  // Auth View tabs (Login / Register) toggle
  document.getElementById("tab-login").addEventListener("click", () => {
    document.getElementById("tab-login").classList.add("active");
    document.getElementById("tab-register").classList.remove("active");
    document.getElementById("form-login").style.display = "block";
    document.getElementById("form-register").style.display = "none";
    document.getElementById("form-recovery").style.display = "none";
  });

  document.getElementById("tab-register").addEventListener("click", () => {
    document.getElementById("tab-register").classList.add("active");
    document.getElementById("tab-login").classList.remove("active");
    document.getElementById("form-register").style.display = "block";
    document.getElementById("form-login").style.display = "none";
    document.getElementById("form-recovery").style.display = "none";
  });

  // Recovery link
  document.getElementById("link-forgot-pass").addEventListener("click", () => {
    document.getElementById("form-login").style.display = "none";
    document.getElementById("form-recovery").style.display = "block";
  });

  // Back to login link
  document.getElementById("link-back-login").addEventListener("click", () => {
    document.getElementById("form-login").style.display = "block";
    document.getElementById("form-recovery").style.display = "none";
  });

  // Forms Submissions
  // Login submission
  document.getElementById("form-login").addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = document.getElementById("login-email").value;
    const pass = document.getElementById("login-password").value;
    try {
      user = await login(email, pass);
      showToast(`¡Bienvenido / Welcome, ${user.alias}!`, "success");
      
      // Redirect based on role and membership
      if (!user.membershipActive && !CONFIG_FREE_ACCESS) {
        window.location.hash = "#billing";
      } else {
        window.location.hash = user.role === "owner" ? "#owner" : (user.role === "admin" ? "#admin" : "#player");
      }
      
      document.getElementById("form-login").reset();
    } catch (err) {
      showToast(err.message, "error");
    }
  });

  // Register submission
  document.getElementById("form-register").addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = document.getElementById("reg-email").value;
    const alias = document.getElementById("reg-alias").value;
    const pass = document.getElementById("reg-password").value;
    const role = document.querySelector('input[name="reg-role"]:checked').value;
    try {
      await register(email, alias, pass, role);
      // Auto login
      user = await login(email, pass);
      showToast("Registro exitoso / Registration successful", "success");
      window.location.hash = CONFIG_FREE_ACCESS ? (user.role === "admin" ? "#admin" : "#player") : "#billing";
      document.getElementById("form-register").reset();
    } catch (err) {
      showToast(err.message, "error");
    }
  });

  // Password Recovery submission
  document.getElementById("form-recovery").addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = document.getElementById("recover-email").value;
    try {
      await recoverPassword(email);
      showToast("Instrucciones enviadas al correo / Recovery instructions sent", "success");
      document.getElementById("form-recovery").reset();
      document.getElementById("form-login").style.display = "block";
      document.getElementById("form-recovery").style.display = "none";
    } catch (err) {
      showToast(err.message, "error");
    }
  });

  // Billing plans click handlers
  document.getElementById("btn-select-player-plan").addEventListener("click", () => {
    selectedBillingPlan = "player";
    renderBillingView();
  });

  document.getElementById("btn-select-admin-plan").addEventListener("click", () => {
    selectedBillingPlan = "admin";
    renderBillingView();
  });

  document.getElementById("btn-cancel-checkout").addEventListener("click", () => {
    selectedBillingPlan = null;
    renderBillingView();
  });

  // Checkout submission simulator
  document.getElementById("form-checkout").addEventListener("submit", (e) => {
    e.preventDefault();
    const cardData = {
      holder: document.getElementById("card-holder").value,
      number: document.getElementById("card-number").value,
      expiry: document.getElementById("card-expiry").value,
      cvc: document.getElementById("card-cvc").value
    };

    try {
      const res = processMembershipPayment(user.email, selectedBillingPlan, cardData);
      if (res.success) {
        user = res.user;
        showToast(t("success-payment"), "success");
        selectedBillingPlan = null;
        
        // Redirect to their active dashboards
        window.location.hash = user.role === "admin" ? "#admin" : "#player";
      }
    } catch (err) {
      showToast(err.message, "error");
    }
  });

  // Create Pool submission (Admin)
  document.getElementById("form-create-pool").addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = document.getElementById("pool-name").value;
    const sport = document.getElementById("pool-sport").value;
    const type = document.querySelector('input[name="pool-type"]:checked').value;
    const matchday = document.getElementById("pool-matchday").value;

    try {
      const pool = await createPool(user, name, sport, type, matchday);
      showToast(t("pool-created", { id: pool.id }), "success");
      document.getElementById("form-create-pool").reset();
      updateCreatePoolMatchdays();
      renderAdminDashboard();
    } catch (err) {
      showToast(err.message, "error");
    }
  });

  // Bind change listeners to dynamically update available matchdays
  document.getElementById("pool-sport").addEventListener("change", updateCreatePoolMatchdays);
  document.querySelectorAll('input[name="pool-type"]').forEach(radio => {
    radio.addEventListener("change", updateCreatePoolMatchdays);
  });

  // Join Pool submission (Player)
  document.getElementById("form-join-pool").addEventListener("submit", async (e) => {
    e.preventDefault();
    const code = document.getElementById("join-pool-code").value.trim().toUpperCase();

    try {
      await joinPool(user, code);
      showToast(t("pool-joined"), "success");
      document.getElementById("form-join-pool").reset();
      renderPlayerDashboard();
    } catch (err) {
      showToast(t(err.message), "error");
    }
  });

  // Back button in player active pool detail
  document.getElementById("btn-player-back-pools").addEventListener("click", () => {
    activeJoinedPool = null;
    renderPlayerDashboard();
  });

  // Bind player details sub-tabs (Predict, Leaderboard, Transparency)
  document.getElementById("tab-pool-predict").addEventListener("click", (e) => {
    activePoolTab = "predict";
    setSubTabUI(e.target);
    renderPlayerPoolTabs();
  });

  document.getElementById("tab-pool-leaderboard").addEventListener("click", (e) => {
    activePoolTab = "leaderboard";
    setSubTabUI(e.target);
    renderPlayerPoolTabs();
  });

  document.getElementById("tab-pool-transparency").addEventListener("click", (e) => {
    activePoolTab = "transparency";
    setSubTabUI(e.target);
    // Default transparency matchday to the current active matchday
    const db = initSportsDatabase();
    transparencySelectedMatchday = db[activeJoinedPool.sport].activeMatchday;
    renderPlayerPoolTabs();
  });

  // Transparency Matchday dropdown change
  document.getElementById("select-transparency-matchday").addEventListener("change", (e) => {
    transparencySelectedMatchday = parseInt(e.target.value, 10);
    renderPlayerPoolTabs();
  });

  // Save predictions button (Player)
  document.getElementById("btn-save-predictions").addEventListener("click", async () => {
    const list = document.getElementById("player-predictions-list");
    const predData = {};
    
    // Scan all active card predictions
    list.querySelectorAll(".opt-btn.active").forEach(btn => {
      const matchId = btn.getAttribute("data-match-id");
      const choice = btn.getAttribute("data-choice");
      predData[matchId] = choice;
    });

    const db = initSportsDatabase();
    const titleElem = document.getElementById("player-predict-matchday-title");
    const isDaily = activeJoinedPool.sport === "mlb" || activeJoinedPool.sport === "nba" || activeJoinedPool.sport === "nhl";
    const targetMatchday = titleElem 
      ? (isDaily ? titleElem.getAttribute("data-matchday") : parseInt(titleElem.getAttribute("data-matchday") || "1", 10))
      : (activeJoinedPool.type === "matchday" ? activeJoinedPool.matchday : (isDaily ? db[activeJoinedPool.sport].activeMatchday : parseInt(db[activeJoinedPool.sport].activeMatchday || "1", 10)));



    try {
      await savePlayerPredictions(user.email, activeJoinedPool.id, targetMatchday, predData);
      showToast(t("predictions-saved"), "success");
      
      // Update local state copy to render standing changes immediately
      if (isSupabaseConfigured) {
        activeJoinedPool = await fetchPoolFullDetails(activeJoinedPool.id);
      } else {
        const pools = initPools();
        activeJoinedPool = pools.find(p => p.id === activeJoinedPool.id);
      }
      
      renderPlayerPoolTabs();
    } catch (err) {
      showToast(t(err.message), "error");
    }
  });

  // Back button in admin active pool detail
  document.getElementById("btn-admin-back-pools").addEventListener("click", () => {
    activeAdminPool = null;
    renderAdminDashboard();
  });

  // Bind admin details sub-tabs (Leaderboard, Transparency, Participants)
  document.getElementById("tab-admin-pool-leaderboard").addEventListener("click", (e) => {
    activeAdminPoolTab = "leaderboard";
    setAdminSubTabUI(e.target);
    renderAdminPoolTabs();
  });

  document.getElementById("tab-admin-pool-transparency").addEventListener("click", (e) => {
    activeAdminPoolTab = "transparency";
    setAdminSubTabUI(e.target);
    const db = initSportsDatabase();
    adminTransparencySelectedMatchday = db[activeAdminPool.sport].activeMatchday;
    renderAdminPoolTabs();
  });

  document.getElementById("tab-admin-pool-participants").addEventListener("click", (e) => {
    activeAdminPoolTab = "participants";
    setAdminSubTabUI(e.target);
    renderAdminPoolTabs();
  });

  // Admin Transparency Matchday dropdown change
  document.getElementById("select-admin-transparency-matchday").addEventListener("change", (e) => {
    adminTransparencySelectedMatchday = parseInt(e.target.value, 10);
    renderAdminPoolTabs();
  });

  setupAppTour();
}

function setAdminSubTabUI(clickedTab) {
  document.querySelectorAll("#admin-pool-details .auth-tab").forEach(tab => {
    tab.classList.remove("active");
  });
  clickedTab.classList.add("active");
}

function setSubTabUI(clickedTab) {
  document.querySelectorAll("#player-pool-details .auth-tab").forEach(tab => {
    tab.classList.remove("active");
  });
  clickedTab.classList.add("active");
}

// MULTI-LANGUAGE
function setupLanguageUI() {
  const slider = document.getElementById("lang-slider");
  const esOpt = document.getElementById("lang-es");
  const enOpt = document.getElementById("lang-en");
  const toggleBtn = document.getElementById("lang-toggle-btn");

  const syncUI = (lang) => {
    if (lang === "es") {
      toggleBtn.classList.remove("en");
      esOpt.classList.add("active");
      enOpt.classList.remove("active");
    } else {
      toggleBtn.classList.add("en");
      enOpt.classList.add("active");
      esOpt.classList.remove("active");
    }
  };

  syncUI(getLang());
  translatePage();

  toggleBtn.addEventListener("click", () => {
    const nextLang = toggleLang();
    syncUI(nextLang);
    showToast(nextLang === "es" ? "Idioma: Español de México" : "Language: English", "info");
    
    // Refresh currently visible lists to translate dynamic labels
    renderViewData();
  });
}

// NAVIGATION VIEW CONTROLLERS
function setupNavigation() {
  // Empty, routing is managed by hashes
}

// OWNER ANALYTICS DASHBOARD
function renderOwnerDashboard() {
  const users = JSON.parse(localStorage.getItem("tuquiniela_users") || "[]");
  const pools = JSON.parse(localStorage.getItem("tuquiniela_pools") || "[]");

  const totalUsers = users.length;
  const playerUsers = users.filter(u => u.role === "player").length;
  const adminUsers = users.filter(u => u.role === "admin").length;
  const totalPools = pools.length;

  document.getElementById("owner-stat-users").textContent = (5340 + totalUsers).toLocaleString();
  document.getElementById("owner-stat-players-count").textContent = (4820 + playerUsers).toLocaleString();
  document.getElementById("owner-stat-admins-count").textContent = (520 + adminUsers).toLocaleString();
  document.getElementById("owner-stat-pools").textContent = (1420 + totalPools).toLocaleString();

  const randomFluctuation = Math.floor(Math.random() * 20) - 10;
  document.getElementById("owner-stat-active").textContent = (180 + randomFluctuation).toString();

  translatePage();
}

// DOWNLOAD POOL STANDINGS AS EXCEL/CSV
function downloadPoolScoresAsCSV(pool) {
  if (!pool) return;
  const board = getPoolLeaderboardHelper(pool);
  
  if (board.length === 0) {
    showToast(getLang() === 'es' ? "No hay datos para descargar. / No data to download." : "No data to download.", "info");
    return;
  }

  let csvContent = "\uFEFF"; // UTF-8 BOM
  csvContent += getLang() === "es" ? "Posición,Alias / Usuario,Correo Electrónico,Puntos\n" : "Rank,Alias / User,Email,Points\n";
  
  board.forEach((p, idx) => {
    csvContent += `${idx + 1},"${p.alias}","${p.email}",${p.points}\n`;
  });
  
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.setAttribute("href", url);
  link.setAttribute("download", `Quiniela_Posiciones_${pool.id}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  
  showToast(getLang() === 'es' ? "¡Descarga completada! Abre el archivo en Excel. / Download complete! Open the file in Excel." : "Download complete!", "success");
}



// Background tick to check timers and lockouts
let tickCount = 0;
function tick() {
  tickCount++;
  // Periodically verify clock (every 30 seconds)
  if (tickCount % 30 === 0) {
    verifySystemClock().then(valid => {
      if (!valid) {
        showToast("¡Alerta de Seguridad! Manipulación de reloj detectada. / Security Alert! Clock manipulation detected.", "error");
      }
    });
  }

  // If player dashboard is active and viewing predictions, update the timer text directly (no full render wipe)
  if (currentView === "player" && activeJoinedPool && activePoolTab === "predict") {
    updateLockoutTimer();
  }
}

// INTERACTIVE APP TOUR SIMULATOR
function setupAppTour() {
  const btnTour = document.getElementById("btn-app-tour");
  const overlay = document.getElementById("tour-overlay");
  const box = document.getElementById("tour-box");
  const title = document.getElementById("tour-title");
  const text = document.getElementById("tour-text");
  const indicator = document.getElementById("tour-step-indicator");
  const btnNext = document.getElementById("btn-tour-next");
  const btnClose = document.getElementById("btn-tour-close");
  const pointer = document.getElementById("tour-pointer");

  if (!btnTour || !overlay) return;

  let currentStepIndex = 0;
  
  const steps = [
    {
      title_es: "¡Bienvenido a TuQuiniela! 🏆",
      title_en: "Welcome to TuQuiniela! 🏆",
      text_es: "Esta es la forma más fácil y divertida de armar quinielas con tus amigos y competir en tiempo real. ¡Te guiaremos en un recorrido interactivo de 1 minuto!",
      text_en: "This is the easiest and most fun way to play pools with your friends and compete in real-time. Let's take a 1-minute interactive tour!",
      target: "#nav-logo",
      action: () => {
        window.location.hash = "#landing";
      }
    },
    {
      title_es: "Calendario y Deportes ⚽",
      title_en: "Schedules & Sports ⚽",
      text_es: "Explora partidos y resultados en vivo. Puedes alternar entre ligas en este selector horizontal para ver fútbol, béisbol, básquetbol y más.",
      text_en: "Explore matches and live scores. Toggle between different leagues in this horizontal bar to check soccer, baseball, basketball, and more.",
      target: "#league-selector",
      action: () => {
        const laLigaTab = document.querySelector(".league-tab:nth-child(2)");
        if (laLigaTab) laLigaTab.click();
      }
    },
    {
      title_es: "Ingreso Sencillo 🔑",
      title_en: "Simple Login 🔑",
      text_es: "Para empezar a participar, solo tienes que entrar a tu cuenta. Vamos a iniciar sesión con una cuenta de prueba.",
      text_en: "To start playing, simply log in to your account. Let's sign in using a test account.",
      target: "#btn-nav-login",
      action: () => {
        window.location.hash = "#auth";
      }
    },
    {
      title_es: "Panel de Quinielas (Jugador) 🔵",
      title_en: "Player Dashboard 🔵",
      text_es: "¡Listo! Ya ingresamos. La app adopta un alegre tema Azul Océano. Aquí ves tus quinielas activas. Seleccionemos una para ver los standings.",
      text_en: "Success! We are in. The app transforms into a bright Ocean Blue theme. Here you see your active pools. Let's open one to see the scores.",
      target: "#view-player",
      action: () => {
        const testUser = {
          email: "player1@tuquiniela.com",
          alias: "CristianoGoat",
          role: "player",
          membershipActive: true
        };
        localStorage.setItem("tuquiniela_current_user", JSON.stringify(testUser));
        user = testUser;
        updateUserHeader();

        // Ensure there is at least one test pool joined by this player to prevent null reference errors on fresh db resets
        const pools = JSON.parse(localStorage.getItem("tuquiniela_pools") || "[]");
        let testPool = pools.find(p => p.participants && p.participants.includes(testUser.email));
        if (!testPool) {
          testPool = {
            id: "TQ-TEST",
            name: "Quiniela de Prueba (Tour)",
            sport: "liga-mx",
            type: "tournament",
            creator: "admin@tuquiniela.com",
            participants: [testUser.email],
            predictions: {},
            leaderboard: {
              "player1@tuquiniela.com": { alias: "CristianoGoat", points: 15 },
              "player2@tuquiniela.com": { alias: "Messi10", points: 12 },
              "player3@tuquiniela.com": { alias: "NeymarJR", points: 8 }
            }
          };
          pools.push(testPool);
          localStorage.setItem("tuquiniela_pools", JSON.stringify(pools));
        }

        window.location.hash = "#player";
        setTimeout(() => {
          const poolItem = document.querySelector(".pool-item");
          if (poolItem) poolItem.click();
        }, 300);
      }
    },
    {
      title_es: "Posiciones y Resultados 📈",
      title_en: "Standings & Results 📈",
      text_es: "Revisa la tabla general de posiciones de tu grupo. Todos los resultados y puntos se calculan automáticamente en tiempo real.",
      text_en: "Check the overall group standings. All results and points are automatically calculated in real-time.",
      target: "#tab-pool-leaderboard",
      action: () => {
        if (!activeJoinedPool) {
          const pools = JSON.parse(localStorage.getItem("tuquiniela_pools") || "[]");
          const testPool = pools.find(p => p.id === "TQ-TEST");
          if (testPool) {
            activeJoinedPool = testPool;
            activePoolTab = "predict";
            renderPlayerDashboard();
          }
        }
        const tabLeaderboard = document.getElementById("tab-pool-leaderboard");
        if (tabLeaderboard) tabLeaderboard.click();
      }
    },
    {
      title_es: "Descarga de Resultados a Excel 📊",
      title_en: "Export Standings to Excel 📊",
      text_es: "¡La mejor parte! Con un solo clic descargas las posiciones en Excel para compartirlas por tu grupo de WhatsApp.",
      text_en: "The best part! With a single click, export the standings table to Excel to easily share it in your WhatsApp group chat.",
      target: "#btn-player-download-scores",
      action: () => {}
    },
    {
      title_es: "Panel del Administrador 🟢",
      title_en: "Administrator Dashboard 🟢",
      text_es: "Si eres creador de quinielas, el panel se tiñe de un verde esmeralda profesional. Aquí puedes crear nuevas quinielas y administrar los IDs.",
      text_en: "If you are a pool creator, the dashboard swaps to a professional emerald-green theme. Here you can generate new pools and manage codes.",
      target: "#view-admin",
      action: () => {
        user.role = "admin";
        updateUserHeader();
        window.location.hash = "#admin";
      }
    },
    {
      title_es: "¡Comienza Hoy Mismo! 🎉",
      title_en: "Get Started Today! 🎉",
      text_es: "Ya viste lo fácil y divertido que es. ¡Arma tu quiniela en Google Play Store e invita a todos tus amigos a competir!",
      text_en: "You've seen how simple and fun it is. Build your pool on the Play Store and invite your friends to compete!",
      target: "#nav-logo",
      action: () => {
        logout();
        user = null;
        updateUserHeader();
        window.location.hash = "#landing";
      }
    }
  ];

  const showStep = (index) => {
    if (index < 0 || index >= steps.length) {
      endTour();
      return;
    }
    currentStepIndex = index;
    const step = steps[index];
    const isEs = getLang() === "es";

    title.textContent = isEs ? step.title_es : step.title_en;
    text.textContent = isEs ? step.text_es : step.text_en;
    indicator.textContent = isEs ? `Paso ${index + 1} de ${steps.length}` : `Step ${index + 1} of ${steps.length}`;
    btnNext.textContent = index === steps.length - 1 ? (isEs ? "Finalizar" : "Finish") : (isEs ? "Siguiente ▶" : "Next ▶");

    if (step.action) step.action();

    setTimeout(() => {
      if (step.target) {
        const elem = document.querySelector(step.target);
        if (elem) {
          const rect = elem.getBoundingClientRect();
          pointer.style.display = "block";
          pointer.style.top = `${rect.top + rect.height / 2 + window.scrollY}px`;
          pointer.style.left = `${rect.left + rect.width / 2 + window.scrollX}px`;
          elem.scrollIntoView({ behavior: "smooth", block: "center" });
          return;
        }
      }
      pointer.style.display = "none";
    }, 400);
  };

  const startTour = () => {
    overlay.style.display = "flex";
    document.body.style.overflow = "hidden";
    showStep(0);
  };

  const endTour = () => {
    overlay.style.display = "none";
    document.body.style.overflow = "auto";
    pointer.style.display = "none";
    window.location.hash = "#landing";
    setTimeout(() => {
      window.location.reload();
    }, 200);
  };

  btnTour.addEventListener("click", startTour);
  btnNext.addEventListener("click", () => showStep(currentStepIndex + 1));
  btnClose.addEventListener("click", endTour);
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) endTour();
  });
}

function updateCreatePoolMatchdays() {
  const sportId = document.getElementById("pool-sport").value;
  const type = document.querySelector('input[name="pool-type"]:checked').value;
  const group = document.getElementById("group-pool-matchday");
  const selectMd = document.getElementById("pool-matchday");
  
  if (!group || !selectMd) return;
  
  if (type === "tournament") {
    group.style.display = "none";
    selectMd.removeAttribute("required");
  } else {
    group.style.display = "block";
    selectMd.setAttribute("required", "true");
    selectMd.innerHTML = "";
    
    // Clear and show loading state
    const optLoading = document.createElement("option");
    optLoading.value = "";
    optLoading.textContent = getLang() === "es" ? "Cargando jornadas reales..." : "Loading real matchdays...";
    selectMd.appendChild(optLoading);
    
    fetchAndSyncRealSportsData(sportId).then(() => {
      selectMd.innerHTML = "";
      const db = initSportsDatabase();
      const leagueData = db[sportId];
      if (leagueData && leagueData.matchdays) {
        const simTime = getSimulatedTime();
        const twoHoursMs = 2 * 60 * 60 * 1000;
        let addedCount = 0;
        
        const isDaily = sportId === "mlb" || sportId === "nba" || sportId === "nhl";
        if (isDaily) {
          // Get all date keys in the database that contain matches and are in the future
          const dateKeys = Object.keys(leagueData.matchdays).filter(key => {
            if (!key.includes('-')) return false;
            
            const matches = leagueData.matchdays[key] || [];
            if (matches.length === 0) return false;
            
            const matchdayStart = Math.min(...matches.map(m => m.startTime));
            const deadline = matchdayStart - twoHoursMs;
            return simTime < deadline;
          });
          
          // Sort dates chronologically
          dateKeys.sort();
          
          // Take the next 5 dates with scheduled matches
          const next5Dates = dateKeys.slice(0, 5);
          
          next5Dates.forEach(dateKey => {
            const opt = document.createElement("option");
            opt.value = dateKey;
            opt.textContent = getDailySportDateLabel(sportId, dateKey);
            selectMd.appendChild(opt);
            addedCount++;
          });
        } else {
          // Weekly / Tournament sports: Only allow the next active/current matchday index, 1 by 1
          const activeMd = leagueData.activeMatchday;
          const matches = leagueData.matchdays[activeMd] || [];
          if (matches.length > 0) {
            const matchdayStart = Math.min(...matches.map(m => m.startTime));
            const isFuture = simTime < (matchdayStart - twoHoursMs);
            if (isFuture) {
              const opt = document.createElement("option");
              opt.value = activeMd;
              opt.textContent = getLang() === "es" ? `Jornada ${activeMd}` : `Matchday ${activeMd}`;
              selectMd.appendChild(opt);
              addedCount++;
            }
          }
        }
        
        if (addedCount === 0) {
          const opt = document.createElement("option");
          opt.value = "";
          opt.textContent = getLang() === "es" ? "No hay jornadas futuras disponibles" : "No future matchdays available";
          selectMd.appendChild(opt);
          selectMd.removeAttribute("required");
        }
      }
    });
  }
}
