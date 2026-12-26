// ==========================================================================
// Agenda de viajes NyC — UI Shell Controller (ExLibris + Planificador Docente)
// Gestiona: Tema Día/Noche, Sidebar móvil, Badges en vivo, Progreso anual y PWA
// ==========================================================================

(function () {
  const THEME_STORAGE_KEY = 'agenda_viajes_nyc_theme';
  let deferredInstallPrompt = null;

  // ------------------------------------------------------------------------
  // 1. TEMA PAPEL MARFIL (DÍA) / LECTURA NOCTURNA (NOCHE)
  // ------------------------------------------------------------------------
  function applyTheme(theme) {
    const mode = theme === 'night' ? 'night' : 'day';
    document.documentElement.setAttribute('data-theme', mode);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, mode);
    } catch (e) {}

    const themeIcon = document.getElementById('themeIcon');
    const themeLabel = document.getElementById('themeLabel');
    const mobileThemeBtn = document.getElementById('mobileThemeBtn');
    const metaTheme = document.querySelector('meta[name="theme-color"]');

    if (mode === 'night') {
      if (themeIcon) themeIcon.textContent = '☀️';
      if (themeLabel) themeLabel.textContent = 'Papel Marfil';
      if (mobileThemeBtn) mobileThemeBtn.textContent = '☀️';
      if (metaTheme) metaTheme.setAttribute('content', '#151210');
    } else {
      if (themeIcon) themeIcon.textContent = '🌙';
      if (themeLabel) themeLabel.textContent = 'Lectura Nocturna';
      if (mobileThemeBtn) mobileThemeBtn.textContent = '🌙';
      if (metaTheme) metaTheme.setAttribute('content', '#1E2E40');
    }
  }

  function toggleTheme() {
    const current = document.documentElement.getAttribute('data-theme') || 'day';
    applyTheme(current === 'night' ? 'day' : 'night');
  }

  // ------------------------------------------------------------------------
  // 2. SIDEBAR MÓVIL
  // ------------------------------------------------------------------------
  window.openMobileSidebar = function () {
    const sidebar = document.getElementById('appSidebar');
    const overlay = document.getElementById('sidebarOverlay');
    if (sidebar) sidebar.classList.add('open');
    if (overlay) overlay.classList.add('open');
  };

  window.closeMobileSidebar = function () {
    const sidebar = document.getElementById('appSidebar');
    const overlay = document.getElementById('sidebarOverlay');
    if (sidebar) sidebar.classList.remove('open');
    if (overlay) overlay.classList.remove('open');
  };

  // ------------------------------------------------------------------------
  // 3. BADGES DEL SIDEBAR Y TARJETA DE PROGRESO DE ALOJAMIENTOS
  // ------------------------------------------------------------------------
  function formatEurExact(val) {
    if (typeof formatCurrency === 'function') {
      return formatCurrency(val);
    }
    const num = Number(val) || 0;
    return num.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
  }

  window.updateSidebarMeta = function () {
    try {
      const appDb = typeof window.getAppDb === 'function' ? window.getAppDb() : window.db;
      if (!appDb || !appDb.years) return;

      const yearKey = typeof currentYear !== 'undefined' ? currentYear : (appDb.activeYear || 2027);
      const yearData = appDb.years[yearKey];
      const trips = (yearData && Array.isArray(yearData.trips)) ? yearData.trips : [];

      // Badge Viajes
      const badgeTrips = document.getElementById('badgeTripsCount');
      if (badgeTrips) badgeTrips.textContent = trips.length;

      // Calcular noches, entradas, coste total, abonado y pendiente usando exactamente la misma lógica que renderStats()
      let totalNights = 0;
      let totalTickets = 0;
      let totalAccommCost = 0;
      let totalPaid = 0;
      let totalPendingCost = 0;

      trips.forEach((trip) => {
        let tripCost = 0;
        if (Array.isArray(trip.stages) && trip.stages.length > 0) {
          trip.stages.forEach((st) => {
            totalNights += Number(st.nights || (st.accommodation && st.accommodation.nights) || 0);
            tripCost += Number(st.cost || (st.accommodation && st.accommodation.totalCost) || 0);
          });
        } else if (trip.accommodation) {
          totalNights += Number(trip.accommodation.nights) || 0;
          tripCost = Number(trip.accommodation.totalCost) || 0;
        }
        totalAccommCost += tripCost;

        const paidAmt = typeof getTripTotalPaid === 'function'
          ? Number(getTripTotalPaid(trip)) || 0
          : Math.max(0, tripCost - (Number(trip.accommodation && trip.accommodation.pendingCost) || 0));

        totalPaid += paidAmt;
        totalPendingCost += Math.max(0, tripCost - paidAmt);

        if (Array.isArray(trip.tickets)) {
          totalTickets += trip.tickets.length;
        }
      });

      const badgeDays = document.getElementById('badgeDaysCount');
      if (badgeDays) badgeDays.textContent = totalNights + 'n';

      // Badge Entradas
      const badgeTickets = document.getElementById('badgeTicketsCount');
      if (badgeTickets) badgeTickets.textContent = totalTickets;

      // Badge Banco de Comidas
      const badgeMeals = document.getElementById('badgeMealsCount');
      if (badgeMeals) {
        const mealBank = (appDb.mealResources && Array.isArray(appDb.mealResources))
          ? appDb.mealResources
          : (typeof DEFAULT_MEAL_RESOURCES !== 'undefined'
              ? DEFAULT_MEAL_RESOURCES
              : document.querySelectorAll('#mealResourceCardsContainer .meal-resource-card'));
        badgeMeals.textContent = mealBank.length;
      }

      // Tarjeta de progreso de Alojamientos (Pagado vs Total exacto)
      const pct = totalAccommCost > 0 ? Math.min(100, Math.round((totalPaid / totalAccommCost) * 100)) : 0;

      const elYear = document.getElementById('sidebarGoalYear');
      const elPct = document.getElementById('sidebarGoalPct');
      const elBar = document.getElementById('sidebarGoalBar');
      const elPace = document.getElementById('sidebarGoalPace');

      if (elYear) elYear.textContent = yearKey;
      if (elPct) elPct.textContent = pct + '%';
      if (elBar) elBar.style.width = pct + '%';
      if (elPace) {
        elPace.textContent = `Abonado: ${formatEurExact(totalPaid)} · Pend.: ${formatEurExact(totalPendingCost)}`;
      }

      // Sincronizar estado de la nube en el sidebar
      const topSyncText = document.getElementById('cloudSyncStatusText');
      const sidebarSyncBadge = document.getElementById('sidebarSyncBadge');
      if (topSyncText && sidebarSyncBadge) {
        const txt = (topSyncText.textContent || '').trim();
        sidebarSyncBadge.textContent = txt.toLowerCase().includes('sincronizado') || txt.toLowerCase().includes('conectado')
          ? 'Activo'
          : (txt === 'Sincronizar' ? 'Local' : txt.slice(0, 10));
      }
    } catch (e) {
      // Silencioso para no interferir con la app principal
    }
  };

  // ------------------------------------------------------------------------
  // 4. PWA & SERVICE WORKER
  // ------------------------------------------------------------------------
  function setupPwa() {
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }

    const installBtn = document.getElementById('installPwaBtn');
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredInstallPrompt = e;
      if (installBtn) installBtn.classList.remove('hidden');
    });

    if (installBtn) {
      installBtn.addEventListener('click', async () => {
        if (!deferredInstallPrompt) return;
        deferredInstallPrompt.prompt();
        await deferredInstallPrompt.userChoice;
        deferredInstallPrompt = null;
        installBtn.classList.add('hidden');
      });
    }
  }

  // ------------------------------------------------------------------------
  // 5. INICIALIZACIÓN Y HOOKS
  // ------------------------------------------------------------------------
  function initUiShell() {
    // Restaurar tema guardado
    let savedTheme = 'day';
    try {
      savedTheme = localStorage.getItem(THEME_STORAGE_KEY) || 'day';
    } catch (e) {}
    applyTheme(savedTheme);

    // Listeners de cambio de tema
    const themeBtn = document.getElementById('themeToggleBtn');
    const mobileThemeBtn = document.getElementById('mobileThemeBtn');
    if (themeBtn) themeBtn.addEventListener('click', toggleTheme);
    if (mobileThemeBtn) mobileThemeBtn.addEventListener('click', toggleTheme);

    // Cerrar sidebar móvil al pulsar cualquier pestaña del sidebar
    document.querySelectorAll('#appSidebar .nav-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        window.closeMobileSidebar();
      });
    });

    // Auto-ajustar altura de los textarea de actividad en Itinerarios
    function autoSizePlanInputs() {
      document.querySelectorAll('.inline-plan-input').forEach((ta) => {
        ta.style.height = 'auto';
        if (ta.scrollHeight > 0) {
          ta.style.height = ta.scrollHeight + 'px';
        }
      });
    }

    document.addEventListener('input', (e) => {
      if (e.target && e.target.classList && e.target.classList.contains('inline-plan-input')) {
        e.target.style.height = 'auto';
        e.target.style.height = e.target.scrollHeight + 'px';
      }
    });

    // Envolver renderStats y renderMealsTab para actualizar badges en vivo
    ['renderStats', 'renderMealsTab', 'renderTicketsTab', 'renderOverviewTab', 'renderYearButtons', 'renderItineraryTab'].forEach((fnName) => {
      if (typeof window[fnName] === 'function') {
        const orig = window[fnName];
        window[fnName] = function (...args) {
          const res = orig.apply(this, args);
          window.updateSidebarMeta();
          if (fnName === 'renderItineraryTab') {
            requestAnimationFrame(autoSizePlanInputs);
          }
          return res;
        };
      }
    });

    // Actualización inicial + pequeño refresco tras carga completa
    window.updateSidebarMeta();
    requestAnimationFrame(autoSizePlanInputs);
    setTimeout(() => {
      window.updateSidebarMeta();
      autoSizePlanInputs();
    }, 400);

    setupPwa();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initUiShell);
  } else {
    initUiShell();
  }
})();
