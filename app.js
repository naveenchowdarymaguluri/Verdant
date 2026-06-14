/**
 * app.js — Verdant: Personal Carbon Footprint Tracker
 *
 * Helps individuals UNDERSTAND their emissions through real CO₂e data,
 * TRACK daily habits across four categories, and REDUCE their footprint
 * through simple one-tap logging and personalised insights.
 *
 * Architecture (top → bottom):
 *   Constants → State → Storage → Validation → Security →
 *   Date utils → Number utils → Data transforms → DOM helpers →
 *   HTML builders → App (routing + views) → Chart renderers →
 *   Insight builders → Milestone renderer → Demo seed → Init
 *
 * Security: all user-supplied strings pass through sanitize() before
 * any innerHTML assignment. No external network calls are made after
 * initial page load.
 */

/* ═══════════════════════════════════════════
   1. CONSTANTS
═══════════════════════════════════════════ */

/** localStorage key for persisting state. */
const STORE_KEY = 'verdant_v1';

/**
 * Global average daily carbon footprint (kg CO₂e).
 * Source: Our World in Data, 2023.
 */
const GLOBAL_AVG_DAILY_KG = 14.2;

/** Ordered list of valid activity categories. */
const CATEGORIES = Object.freeze(['transport', 'food', 'energy', 'shopping']);

/**
 * Background fill colours for each category's icon chip.
 * Matches the CSS palette defined in style.css.
 */
const CAT_COLORS = Object.freeze({
  transport: '#E6F1FB',
  food:      '#EAF3DE',
  energy:    '#FAEEDA',
  shopping:  '#FBEAF0',
});

/**
 * Accent colours used by Chart.js datasets.
 * Defined here so chart configs stay readable without hex literals.
 */
const CHART_COLORS = Object.freeze({
  green:    '#1D9E75',
  blue:     '#185FA5',
  amber:    '#BA7517',
  pink:     '#993556',
  danger:   '#D85A30',
  gridLine: 'rgba(128,128,128,0.10)',
  empty:    'rgba(128,128,128,0.15)',
});

/* ═══════════════════════════════════════════
   2. STATE
═══════════════════════════════════════════ */

/**
 * @typedef {Object} UserProfile
 * @property {string}   name         - Display name entered at onboarding.
 * @property {number}   goal         - Daily CO₂e target in kg.
 * @property {string[]} focusSources - Categories the user identified as priorities.
 */

/**
 * @typedef {Object} LogEntry
 * @property {number} id           - Unique float (Date.now() + Math.random()).
 * @property {string} date         - ISO date YYYY-MM-DD (local timezone).
 * @property {string} category     - One of CATEGORIES.
 * @property {string} activityId   - ID key from the EMISSIONS database.
 * @property {string} activityName - Human-readable activity label.
 * @property {string} icon         - Emoji icon for the activity.
 * @property {number} quantity     - Amount logged in the activity's native unit.
 * @property {string} unit         - Unit label (km, meal, kWh, …).
 * @property {number} co2e         - Calculated CO₂ equivalent in kg.
 * @property {string} note         - Optional user note (sanitised on render).
 */

/**
 * Application state.
 * Persisted to localStorage on every mutation via save().
 * @type {{ user: UserProfile, log: LogEntry[] }}
 */
let state = {
  user: { name: '', goal: 10, focusSources: [] },
  log:  [],
};

/* Non-persisted UI state */
let selectedCategory = 'transport';
let selectedActivity = null;
let mobileMenuOpen   = false;

/* Chart.js instances — destroyed before each re-render to avoid canvas leaks. */
let trendChart    = null;
let progressChart = null;
let pieChart      = null;

/* ═══════════════════════════════════════════
   3. STORAGE
═══════════════════════════════════════════ */

/**
 * Serialises the current state to localStorage.
 * Wrapped in try/catch because storage can be unavailable in private browsing.
 */
function save() {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(state));
  } catch (err) {
    console.warn('[Verdant] Could not persist state:', err);
  }
}

/**
 * Deserialises state from localStorage.
 * Falls back to the default state object on any parse error so the app
 * always starts in a valid condition.
 */
function load() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) state = JSON.parse(raw);
  } catch (err) {
    console.warn('[Verdant] Could not restore state, starting fresh:', err);
  }
}

/* ═══════════════════════════════════════════
   4. VALIDATION
═══════════════════════════════════════════ */

/**
 * Centralised validation helpers.
 * Each method returns { ok: boolean, error?: string } so callers can
 * surface user-friendly messages without duplicating guard logic.
 */
const Validator = Object.freeze({

  /**
   * Validates a numeric activity quantity.
   * @param   {*} val - Raw input (string or number).
   * @returns {{ ok: boolean, error?: string }}
   */
  quantity(val) {
    const n = parseFloat(val);
    if (isNaN(n) || n <= 0) return { ok: false, error: 'Please enter a quantity greater than 0.' };
    if (n > 100_000)        return { ok: false, error: 'Quantity seems too large — please double-check.' };
    return { ok: true };
  },

  /**
   * Validates a daily CO₂ goal (kg).
   * @param   {*} val
   * @returns {{ ok: boolean, error?: string }}
   */
  goal(val) {
    const n = parseFloat(val);
    if (isNaN(n) || n < 1) return { ok: false, error: 'Goal must be at least 1 kg per day.' };
    if (n > 50)             return { ok: false, error: 'Goal cannot exceed 50 kg per day.' };
    return { ok: true };
  },

  /**
   * Validates a user display name.
   * @param   {string} val
   * @returns {{ ok: boolean, error?: string }}
   */
  name(val) {
    if (!val || !val.trim()) return { ok: false, error: 'Please enter your name.' };
    return { ok: true };
  },

  /**
   * Returns true if the given string is a recognised category.
   * @param   {string} cat
   * @returns {boolean}
   */
  category(cat) {
    return CATEGORIES.includes(cat);
  },
});

/* ═══════════════════════════════════════════
   5. SECURITY
═══════════════════════════════════════════ */

/**
 * Sanitises a user-supplied value before insertion into innerHTML.
 *
 * Strategy: assign to a temporary element's textContent (plain-text, never
 * parsed as HTML), then read innerHTML to obtain the browser's own
 * entity-escaped representation. This handles all HTML special characters
 * (<, >, ", ', &) without a hand-rolled allow-list.
 *
 * @param   {*} str - Any value; coerced to string before sanitisation.
 * @returns {string} HTML-entity-encoded string safe for innerHTML use.
 */
function sanitize(str) {
  if (str === null || str === undefined) return '';
  const el = document.createElement('div');
  el.textContent = String(str);
  return el.innerHTML;
}

/* ═══════════════════════════════════════════
   6. DATE UTILITIES
═══════════════════════════════════════════ */

/**
 * Returns today's date as an ISO string (YYYY-MM-DD) in the user's
 * local timezone. Used as the canonical "today" key throughout the app.
 * @returns {string}
 */
function todayStr() {
  return new Date().toISOString().split('T')[0];
}

/**
 * Returns the date that is `days` days from today as YYYY-MM-DD.
 * Pass a negative value for past dates.
 * @param   {number} days
 * @returns {string}
 */
function offsetDate(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().split('T')[0];
}

/**
 * Formats a YYYY-MM-DD string as a human-readable relative label.
 * Returns "Today", "Yesterday", or a short locale-formatted date.
 * @param   {string} dateStr
 * @returns {string}
 */
function formatDateLabel(dateStr) {
  const d         = new Date(dateStr + 'T00:00:00');
  const today     = new Date(); today.setHours(0, 0, 0, 0);
  const yesterday = new Date(today); yesterday.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString())     return 'Today';
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
}

/**
 * Formats a YYYY-MM-DD string as a compact axis label (e.g. "14 Jun").
 * @param   {string} dateStr
 * @returns {string}
 */
function formatShortDate(dateStr) {
  return new Date(dateStr + 'T00:00:00')
    .toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

/* ═══════════════════════════════════════════
   7. NUMBER & FORMAT UTILITIES
═══════════════════════════════════════════ */

/** Rounds n to 1 decimal place and formats as a fixed string. @param {number} n @returns {string} */
const fmt1 = n => (Math.round(n * 10)   / 10 ).toFixed(1);

/** Rounds n to 2 decimal places and formats as a fixed string. @param {number} n @returns {string} */
const fmt2 = n => (Math.round(n * 100)  / 100).toFixed(2);

/** Capitalises the first character of a string. @param {string} s @returns {string} */
const capitalize = s => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * Returns a signed delta string comparing two CO₂ values.
 * Example: delta(12, 10) → "+2.0 kg"
 * @param   {number} current
 * @param   {number} previous
 * @returns {string}
 */
function delta(current, previous) {
  const diff = current - previous;
  return (diff > 0 ? '+' : '') + fmt1(diff) + ' kg';
}

/* ═══════════════════════════════════════════
   8. DATA TRANSFORMS  (pure — no side effects)
═══════════════════════════════════════════ */

/**
 * Sums the co2e field across a collection of log entries.
 * Missing co2e values are treated as 0.
 * @param   {LogEntry[]} entries
 * @returns {number} Total CO₂e in kg.
 */
const sumCO2 = entries => entries.reduce((sum, e) => sum + (e.co2e || 0), 0);

/**
 * Aggregates CO₂e totals by category.
 * Unknown categories are silently ignored.
 * @param   {LogEntry[]} entries
 * @returns {{ transport: number, food: number, energy: number, shopping: number }}
 */
function catBreakdown(entries) {
  const totals = { transport: 0, food: 0, energy: 0, shopping: 0 };
  entries.forEach(e => {
    if (Object.prototype.hasOwnProperty.call(totals, e.category)) {
      totals[e.category] += e.co2e || 0;
    }
  });
  return totals;
}

/**
 * Groups log entries into an object keyed by YYYY-MM-DD date string.
 * @param   {LogEntry[]} entries
 * @returns {Object.<string, LogEntry[]>}
 */
function groupByDay(entries) {
  return entries.reduce((groups, e) => {
    (groups[e.date] ??= []).push(e);
    return groups;
  }, {});
}

/**
 * Extracts the unique set of date strings from a log.
 * @param   {LogEntry[]} entries
 * @returns {string[]}
 */
const uniqueDays = entries => [...new Set(entries.map(e => e.date))];

/**
 * Calculates the current consecutive-day logging streak ending today.
 * Walks backwards from today until a day with no entries is found.
 * @returns {number} Number of consecutive logged days.
 */
function calcStreak() {
  let streak = 0;
  let d = todayStr();
  while (state.log.some(e => e.date === d)) {
    streak++;
    const prev = new Date(d);
    prev.setDate(prev.getDate() - 1);
    d = prev.toISOString().split('T')[0];
  }
  return streak;
}

/* ═══════════════════════════════════════════
   9. DOM HELPERS
═══════════════════════════════════════════ */

/**
 * Sets the textContent of an element by ID.
 * Silently no-ops when the element is not found.
 * @param {string} id
 * @param {string} val
 */
const setText  = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };

/**
 * Sets the className of an element by ID.
 * @param {string} id
 * @param {string} cls
 */
const setClass = (id, cls) => { const el = document.getElementById(id); if (el) el.className = cls; };

/**
 * Sets a single style property on an element by ID.
 * @param {string} id
 * @param {string} prop  - camelCase CSS property name.
 * @param {string} val
 */
const setStyle = (id, prop, val) => { const el = document.getElementById(id); if (el) el.style[prop] = val; };

/** Refreshes the sidebar avatar letter and display name from state.user. */
function updateSidebarUser() {
  const name = state.user.name || 'You';
  setText('sidebar-name', name);
  const av = document.getElementById('sidebar-avatar');
  if (av) av.textContent = name.charAt(0).toUpperCase();
}

/**
 * Displays a brief toast notification to the user.
 * Automatically hides after 2.8 s.
 * @param {string} msg - Plain-text message (not rendered as HTML).
 */
function showToast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  setTimeout(() => el.classList.remove('show'), 2800);
}

/* ═══════════════════════════════════════════
   10. HTML BUILDERS
═══════════════════════════════════════════ */

/**
 * Returns the HTML markup for a single activity list row.
 * All user-controlled fields (note, activityName) are sanitised.
 *
 * @param   {LogEntry} e
 * @param   {boolean}  showDelete - Whether to render a delete button.
 * @returns {string}   Safe HTML string.
 */
function activityItemHTML(e, showDelete) {
  const safeCat = Validator.category(e.category) ? e.category : CATEGORIES[0];
  const co2Sign = e.co2e >= 0 ? '+' : '';
  return `
    <div class="activity-item">
      <div class="activity-icon" style="background:${CAT_COLORS[safeCat]}" aria-hidden="true">
        ${sanitize(e.icon)}
      </div>
      <div class="activity-info">
        <div class="activity-name">${sanitize(e.activityName)}</div>
        <div class="activity-meta">
          ${fmt1(e.quantity)} ${sanitize(e.unit)}${e.note ? ' · ' + sanitize(e.note) : ''}
        </div>
      </div>
      <span class="activity-co2" aria-label="${fmt2(Math.abs(e.co2e))} kilograms CO2 equivalent">
        ${co2Sign}${fmt2(e.co2e)} kg
      </span>
      ${showDelete
        ? `<button class="delete-btn"
              onclick="App.deleteEntry(${e.id})"
              aria-label="Delete ${sanitize(e.activityName)}"
              title="Delete">×</button>`
        : ''}
    </div>`.trim();
}

/**
 * Returns the HTML markup for a history list row.
 * Includes a delete button that also triggers a history re-render.
 *
 * @param   {LogEntry} e
 * @returns {string}   Safe HTML string.
 */
function historyItemHTML(e) {
  const safeCat = Validator.category(e.category) ? e.category : CATEGORIES[0];
  const co2Sign = e.co2e >= 0 ? '+' : '';
  return `
    <div class="history-item">
      <div class="activity-icon" style="background:${CAT_COLORS[safeCat]}" aria-hidden="true">
        ${sanitize(e.icon)}
      </div>
      <div class="activity-info">
        <div class="activity-name">${sanitize(e.activityName)}</div>
        <div class="activity-meta">
          ${fmt1(e.quantity)} ${sanitize(e.unit)}${e.note ? ' · ' + sanitize(e.note) : ''}
        </div>
      </div>
      <span class="activity-co2" aria-label="${fmt2(Math.abs(e.co2e))} kilograms CO2 equivalent">
        ${co2Sign}${fmt2(e.co2e)} kg
      </span>
      <button class="delete-btn"
          onclick="App.deleteEntry(${e.id}); App.renderHistory();"
          aria-label="Delete ${sanitize(e.activityName)}"
          title="Delete">×</button>
    </div>`.trim();
}

/**
 * Builds the activity selection grid for the given category.
 * Renders one button per activity with name, icon, and emission factor preview.
 * @param {string} cat - A key from CATEGORIES.
 */
function renderActivityGrid(cat) {
  const activities = EMISSIONS[cat] || [];
  const grid = document.getElementById('activity-grid');
  if (!grid) return;
  grid.innerHTML = activities.map(a => `
    <button class="activity-choice" id="ac-${a.id}"
        onclick="App.selectActivity(${JSON.stringify(a).replace(/"/g, '&quot;')})">
      <span class="ac-icon">${a.icon}</span>
      <span>${a.name}</span>
      <span class="ac-co2">${a.factor === 0 ? 'zero emission' : a.factor + ' kg/' + a.unit}</span>
    </button>`).join('');
}

/* ═══════════════════════════════════════════
   11. APP  (routing + view controllers)
═══════════════════════════════════════════ */

const App = {

  /* ── Page routing ── */

  /**
   * Switches the visible top-level page (landing | onboard | app).
   * @param {string} pageId
   */
  goTo(pageId) {
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    document.getElementById('page-' + pageId)?.classList.add('active');
    window.scrollTo(0, 0);
  },

  /**
   * Populates 30 days of realistic demo data and enters the app.
   * Allows the user to explore all features without onboarding.
   */
  demoMode() {
    state.user = { name: 'Demo', goal: 10, focusSources: ['transport', 'food'] };
    state.log  = buildDemoLog(todayStr());
    save();
    App.goTo('app');
    App.showView('dashboard');
  },

  /**
   * Switches the active view within the app shell.
   * Updates nav aria-current states and triggers the correct render fn.
   * @param {string} viewId
   */
  showView(viewId) {
    document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
    document.querySelectorAll('.nav-item').forEach(n => {
      n.classList.remove('active');
      n.removeAttribute('aria-current');
    });

    document.getElementById('view-' + viewId)?.classList.add('active');
    document.querySelectorAll(`[data-view="${viewId}"]`).forEach(n => {
      n.classList.add('active');
      n.setAttribute('aria-current', 'page');
    });

    /* Dispatch to the appropriate renderer */
    const renderers = {
      dashboard: () => App.refreshDashboard(),
      log:       () => App.refreshLogView(),
      history:   () => App.renderHistory(),
      insights:  () => App.renderInsights(),
      progress:  () => App.renderProgress(),
      settings:  () => App.loadSettings(),
    };
    renderers[viewId]?.();
    window.scrollTo(0, 0);
  },

  /** Toggles the mobile slide-down navigation menu. */
  toggleMobileMenu() {
    mobileMenuOpen = !mobileMenuOpen;
    document.getElementById('mobile-nav')?.classList.toggle('open', mobileMenuOpen);
    document.getElementById('hamburger')?.setAttribute('aria-expanded', String(mobileMenuOpen));
  },

  /* ── Onboarding ── */

  /**
   * Advances the onboarding stepper after validating the current step's input.
   * @param {number} step - Zero-indexed step number.
   */
  onboardNext(step) {
    if (step === 0) {
      const name = document.getElementById('ob-name')?.value.trim();
      const v = Validator.name(name);
      if (!v.ok) { showToast(v.error); return; }
      state.user.name = name;
    }

    if (step === 1) {
      const sel = document.querySelector('input[name="goal"]:checked');
      if (sel?.value === 'custom') {
        const raw = document.getElementById('ob-custom-goal')?.value;
        const v = Validator.goal(raw);
        if (!v.ok) { showToast(v.error); return; }
        state.user.goal = parseFloat(raw);
      } else {
        state.user.goal = parseFloat(sel?.value ?? '10');
      }
    }

    document.getElementById(`onboard-${step}`)?.classList.remove('active');
    document.getElementById(`dot-${step}`)?.classList.remove('active');
    document.getElementById(`onboard-${step + 1}`)?.classList.add('active');
    document.getElementById(`dot-${step + 1}`)?.classList.add('active');
  },

  /** Saves focus sources from the final onboarding step and enters the app. */
  onboardFinish() {
    const checked = document.querySelectorAll('input[name="source"]:checked');
    state.user.focusSources = Array.from(checked).map(c => c.value);
    save();
    App.goTo('app');
    App.showView('dashboard');
    updateSidebarUser();
  },

  /* ── Dashboard view ── */

  /** Re-renders every widget on the dashboard from the current state. */
  refreshDashboard() {
    updateSidebarUser();

    const now     = new Date();
    const hour    = now.getHours();
    const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
    setText('dash-greeting', `${greeting}, ${state.user.name || 'there'}`);
    setText('dash-date', now.toLocaleDateString('en-GB', {
      weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
    }));
    setText('dash-today-label', now.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }));

    const today        = todayStr();
    const todayLog     = state.log.filter(e => e.date === today);
    const todayCO2     = sumCO2(todayLog);
    const yesterdayCO2 = sumCO2(state.log.filter(e => e.date === offsetDate(-1)));
    const weekCO2      = sumCO2(state.log.filter(e => e.date >= offsetDate(-6)));
    const prevWeekCO2  = sumCO2(state.log.filter(e => e.date >= offsetDate(-13) && e.date <= offsetDate(-7)));
    const monthCO2     = sumCO2(state.log.filter(e => e.date >= offsetDate(-29)));
    const monthSaved   = Math.max(0, GLOBAL_AVG_DAILY_KG * 30 - monthCO2);

    /* Metric cards */
    setText ('m-today',      fmt1(todayCO2) + ' kg');
    setClass('m-today',      'metric-value ' + (todayCO2 > state.user.goal ? 'danger-val' : 'success-val'));
    setText ('m-today-delta', yesterdayCO2 > 0 ? delta(todayCO2, yesterdayCO2) + ' vs yesterday' : '—');
    setText ('m-goal',       state.user.goal + ' kg');
    setText ('m-goal-pct',   todayCO2 > 0 ? Math.round((todayCO2 / state.user.goal) * 100) + '% used' : 'Not started');
    setText ('m-week',       fmt1(weekCO2) + ' kg');
    setText ('m-week-delta', prevWeekCO2 > 0 ? delta(weekCO2, prevWeekCO2) + ' vs last week' : '7-day total');
    setText ('m-saved',      fmt1(monthSaved) + ' kg');

    renderCategoryBars(todayLog, todayCO2);
    renderGoalBar(todayCO2);
    renderRecentList(todayLog.slice().reverse().slice(0, 5));
    renderTrendChart();
    renderStreakWidget();
    renderTopInsightCard(todayLog);
  },

  /* ── Log activity view ── */

  /** Refreshes the log view: rebuilds the activity grid and today's sidebar list. */
  refreshLogView() {
    App.selectCategory(selectedCategory, document.querySelector('.cat-tab.active'));
    const todayLog = state.log.filter(e => e.date === todayStr());
    document.getElementById('log-today-total').innerHTML =
      `${fmt1(sumCO2(todayLog))} <span>kg CO₂e</span>`;
    renderActivityList('log-today-list', todayLog.slice().reverse());
    const dateInput = document.getElementById('log-date');
    if (dateInput) dateInput.value = todayStr();
  },

  /**
   * Sets the active category tab and re-renders the activity grid.
   * @param {string}       cat - Category key.
   * @param {Element|null} btn - The tab button element to mark active.
   */
  selectCategory(cat, btn) {
    selectedCategory = cat;
    selectedActivity = null;
    document.querySelectorAll('.cat-tab').forEach(b => b.classList.remove('active'));
    btn?.classList.add('active');
    renderActivityGrid(cat);
    const logForm = document.getElementById('log-form');
    if (logForm) logForm.style.display = 'none';
  },

  /**
   * Selects an activity card and populates the quantity input form.
   * @param {Object} activity - Activity object from the EMISSIONS database.
   */
  selectActivity(activity) {
    selectedActivity = activity;
    document.querySelectorAll('.activity-choice').forEach(c => c.classList.remove('selected'));
    document.getElementById('ac-' + activity.id)?.classList.add('selected');

    setText('selected-activity-display', activity.icon + '  ' + activity.name);
    const unitEl    = document.getElementById('log-unit');
    const labelEl   = document.getElementById('log-qty-label');
    const qtyInput  = document.getElementById('log-qty');
    const noteInput = document.getElementById('log-note');
    const co2Val    = document.getElementById('co2-val');
    const co2Eq     = document.getElementById('co2-eq');
    const logForm   = document.getElementById('log-form');

    if (unitEl)    unitEl.textContent    = activity.unit;
    if (labelEl)   labelEl.textContent   = activity.unitLabel || 'Quantity';
    if (qtyInput)  qtyInput.value        = '';
    if (noteInput) noteInput.value       = '';
    if (co2Val)    co2Val.textContent    = '—';
    if (co2Eq)     co2Eq.textContent     = activity.desc;
    if (logForm)   logForm.style.display = 'flex';
    qtyInput?.focus();
  },

  /**
   * Recalculates and displays the live CO₂e preview as the user types.
   * Called on every input event on the quantity field.
   */
  updateCO2Preview() {
    if (!selectedActivity) return;
    const qty  = parseFloat(document.getElementById('log-qty')?.value) || 0;
    const co2  = +(selectedActivity.factor * qty).toFixed(3);
    setText('co2-val', fmt2(co2) + ' kg CO₂e');
    setText('co2-eq',  co2 > 0 ? getEquivalent(co2) : selectedActivity.desc);
  },

  /**
   * Validates the log form and saves a new LogEntry to state.
   * Guards against invalid quantities, future dates, and oversized notes.
   */
  submitLog() {
    if (!selectedActivity) { showToast('Select an activity first.'); return; }

    const qtyCheck = Validator.quantity(document.getElementById('log-qty')?.value);
    if (!qtyCheck.ok) { showToast(qtyCheck.error); return; }

    const qty   = parseFloat(document.getElementById('log-qty').value);
    const raw   = document.getElementById('log-date')?.value || todayStr();
    const date  = raw > todayStr() ? todayStr() : raw;          // clamp future dates
    const note  = (document.getElementById('log-note')?.value.trim() ?? '').slice(0, 100);
    const co2e  = +(selectedActivity.factor * qty).toFixed(3);

    /** @type {LogEntry} */
    const entry = {
      id:           Date.now() + Math.random(),
      date,
      category:     selectedCategory,
      activityId:   selectedActivity.id,
      activityName: selectedActivity.name,
      icon:         selectedActivity.icon,
      quantity:     qty,
      unit:         selectedActivity.unit,
      co2e,
      note,
    };

    state.log.push(entry);
    save();
    showToast(`${selectedActivity.icon} Logged ${fmt2(co2e)} kg CO₂e`);
    App.refreshLogView();
  },

  /**
   * Logs a preset activity with a fixed quantity — no form required.
   * Used by the "Quick log" shortcut buttons in the log sidebar.
   * @param {string} category
   * @param {string} activityId
   * @param {number} qty
   */
  quickLog(category, activityId, qty) {
    const activity = getActivity(category, activityId);
    if (!activity) return;
    const co2e = +(activity.factor * qty).toFixed(3);
    state.log.push({
      id: Date.now() + Math.random(),
      date: todayStr(), category, activityId,
      activityName: activity.name, icon: activity.icon,
      quantity: qty, unit: activity.unit, co2e, note: 'Quick log',
    });
    save();
    showToast(`${activity.icon} Logged ${fmt2(co2e)} kg CO₂e`);
    App.refreshLogView();
  },

  /** Resets the log form back to the activity selection grid. */
  clearLogForm() {
    selectedActivity = null;
    document.querySelectorAll('.activity-choice').forEach(c => c.classList.remove('selected'));
    const logForm = document.getElementById('log-form');
    if (logForm) logForm.style.display = 'none';
    const qtyInput  = document.getElementById('log-qty');
    const noteInput = document.getElementById('log-note');
    if (qtyInput)  qtyInput.value  = '';
    if (noteInput) noteInput.value = '';
  },

  /**
   * Removes a log entry by its numeric ID and refreshes affected views.
   * @param {number} id - The entry's float ID.
   */
  deleteEntry(id) {
    state.log = state.log.filter(e => e.id !== id);
    save();
    App.refreshDashboard();
  },

  /* ── History view ── */

  /**
   * Renders the activity history list grouped by day.
   * Applies the category and time-period filters selected by the user.
   */
  renderHistory() {
    const catFilter = document.getElementById('filter-cat')?.value ?? 'all';
    const period    = document.getElementById('filter-period')?.value ?? '7';
    const container = document.getElementById('history-list');
    if (!container) return;

    let entries = [...state.log].reverse();
    if (catFilter !== 'all') entries = entries.filter(e => e.category === catFilter);
    if (period    !== 'all') {
      const cutoff = offsetDate(-parseInt(period, 10));
      entries = entries.filter(e => e.date >= cutoff);
    }

    if (entries.length === 0) {
      container.innerHTML = '<p class="empty-state">No activities found for this filter.</p>';
      return;
    }

    container.innerHTML = Object.entries(groupByDay(entries))
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([date, items]) => `
        <div class="history-day">
          <div class="history-day-header">
            <span class="history-day-label">${formatDateLabel(date)}</span>
            <span class="history-day-total">${fmt2(sumCO2(items))} kg CO₂e</span>
          </div>
          ${items.map(historyItemHTML).join('')}
        </div>`).join('');
  },

  /* ── Insights view ── */

  /**
   * Generates and renders personalised insight cards derived from the
   * last 30 days of logged data, fulfilling the "personalized insights"
   * requirement of the problem statement.
   */
  renderInsights() {
    const container = document.getElementById('insights-content');
    if (!container) return;

    if (state.log.length === 0) {
      container.innerHTML = `<p class="empty-state" style="padding:40px 0;">
        Log some activities and we'll generate personalised insights here.</p>`;
      return;
    }

    const last30     = state.log.filter(e => e.date >= offsetDate(-29));
    const cats       = catBreakdown(last30);
    const totalCO2   = sumCO2(last30);
    const loggedDays = uniqueDays(last30).length || 1;
    const avgDaily   = totalCO2 / loggedDays;
    const topCat     = Object.entries(cats).sort((a, b) => b[1] - a[1])[0];
    const topPct     = totalCO2 > 0 ? Math.round((topCat[1] / totalCO2) * 100) : 0;

    const vegMeals   = last30.filter(e => ['vegan-meal','vegetarian-meal'].includes(e.activityId)).length;
    const meatMeals  = last30.filter(e => ['beef-meal','lamb-meal','pork-meal','chicken-meal'].includes(e.activityId)).length;
    const greenTrips = last30.filter(e => ['bike','walk','train','metro'].includes(e.activityId)).length;
    const carTrips   = last30.filter(e => ['car-petrol','car-diesel'].includes(e.activityId)).length;
    const weekCO2    = sumCO2(state.log.filter(e => e.date >= offsetDate(-6)));
    const prevWeekCO2= sumCO2(state.log.filter(e => e.date >= offsetDate(-13) && e.date <= offsetDate(-7)));
    const globalSaved= Math.max(0, GLOBAL_AVG_DAILY_KG * loggedDays - totalCO2);

    const cards = [
      buildGoalInsight(avgDaily, topCat, topPct),
      buildCategoryInsight(topCat, topPct),
      ...buildFoodInsight(vegMeals, meatMeals),
      ...buildTransportInsight(greenTrips, carTrips),
      ...buildWeeklyTrendInsight(weekCO2, prevWeekCO2),
      ...buildGlobalSavingInsight(globalSaved, totalCO2, loggedDays),
      buildNextActionInsight(cats, meatMeals, carTrips, vegMeals, greenTrips),
    ].filter(Boolean);

    container.innerHTML = cards.map(insightCardHTML).join('');
  },

  /* ── Progress view ── */

  /**
   * Renders the progress charts and milestone badges for the selected period.
   * Helps users UNDERSTAND their footprint trends over time.
   */
  renderProgress() {
    const days    = parseInt(document.getElementById('progress-range')?.value ?? '30', 10);
    const entries = state.log.filter(e => e.date >= offsetDate(-days + 1));
    const byDay   = groupByDay(entries);
    const dateRange = Array.from({ length: days }, (_, i) => offsetDate(-days + 1 + i));
    const dailyData = dateRange.map(d => ({ date: d, total: sumCO2(byDay[d] || []) }));

    const loggedOnly  = dailyData.filter(d => byDay[d.date]);
    const totalLogged = sumCO2(entries);
    const avg         = loggedOnly.length ? totalLogged / loggedOnly.length : 0;
    const best        = loggedOnly.reduce((m, d) => (m === null || d.total < m) ? d.total : m, null);
    const belowGoal   = loggedOnly.filter(d => d.total <= state.user.goal).length;
    const saved       = Math.max(0, GLOBAL_AVG_DAILY_KG * loggedOnly.length - totalLogged);

    setText('p-avg',   fmt1(avg) + ' kg/day');
    setText('p-best',  best !== null ? fmt1(best) + ' kg' : '—');
    setText('p-below', `${belowGoal} / ${loggedOnly.length} days`);
    setText('p-saved', fmt1(saved) + ' kg');

    renderProgressChart(dailyData);
    renderPieChart(catBreakdown(entries));
    renderMilestones(totalLogged, entries);
  },

  /* ── Settings view ── */

  /** Populates settings form inputs from the current user profile. */
  loadSettings() {
    const nameEl = document.getElementById('s-name');
    const goalEl = document.getElementById('s-goal');
    if (nameEl) nameEl.value = state.user.name || '';
    if (goalEl) goalEl.value = String(state.user.goal ?? 10);
  },

  /** Validates and persists changes from the settings form. */
  saveSettings() {
    const nameVal = document.getElementById('s-name')?.value.trim() ?? '';
    const goalVal = document.getElementById('s-goal')?.value ?? '';

    const nameCheck = Validator.name(nameVal);
    const goalCheck = Validator.goal(goalVal);
    if (!nameCheck.ok) { showToast(nameCheck.error); return; }
    if (!goalCheck.ok) { showToast(goalCheck.error); return; }

    state.user.name = nameVal;
    state.user.goal = parseFloat(goalVal);
    save();
    updateSidebarUser();
    showToast('Settings saved.');
  },

  /** Exports the full state object as a downloadable JSON file. */
  exportData() {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href = url; a.download = 'verdant-export.json'; a.click();
    URL.revokeObjectURL(url);
  },

  /** Clears all persisted data after user confirmation, then resets to landing. */
  clearData() {
    if (!confirm('Clear all your data? This cannot be undone.')) return;
    state = { user: { name: '', goal: 10, focusSources: [] }, log: [] };
    save();
    App.goTo('landing');
    showToast('All data cleared.');
  },
};

/* ═══════════════════════════════════════════
   12. DASHBOARD SUB-RENDERERS
═══════════════════════════════════════════ */

/**
 * Renders the horizontal category bar chart showing today's CO₂ split.
 * @param {LogEntry[]} todayLog
 * @param {number}     todayCO2 - Total for today (used to compute percentages).
 */
function renderCategoryBars(todayLog, todayCO2) {
  const cats  = catBreakdown(todayLog);
  const scale = Math.max(todayCO2, 0.01);
  CATEGORIES.forEach(cat => {
    const pct = Math.min(((cats[cat] || 0) / scale) * 100, 100);
    setStyle('bar-' + cat, 'width', pct + '%');
    setText ('val-' + cat, fmt1(cats[cat] || 0));
  });
}

/**
 * Renders the goal progress bar and its text labels.
 * The bar turns red when today's total exceeds the daily goal.
 * @param {number} todayCO2
 */
function renderGoalBar(todayCO2) {
  const pct  = Math.min((todayCO2 / state.user.goal) * 100, 100);
  const fill = document.getElementById('goal-bar-fill');
  if (!fill) return;
  fill.style.width = pct + '%';
  fill.className   = 'goal-bar-fill' + (todayCO2 > state.user.goal ? ' over' : '');
  setText('goal-bar-total',  fmt1(todayCO2) + ' kg');
  setText('goal-bar-target', 'Goal: ' + state.user.goal + ' kg');
}

/**
 * Renders the most recent activity list on the dashboard.
 * Shows an empty-state prompt when no activities have been logged today.
 * @param {LogEntry[]} items
 */
function renderRecentList(items) {
  const el = document.getElementById('recent-list');
  if (!el) return;
  el.innerHTML = items.length === 0
    ? '<p class="empty-state">No activities logged yet.<br>Tap <strong>+ Log activity</strong> to start.</p>'
    : items.map(e => activityItemHTML(e, true)).join('');
}

/**
 * Renders the activity list inside the log view sidebar (today's log).
 * @param {string}     containerId - ID of the container element.
 * @param {LogEntry[]} items
 */
function renderActivityList(containerId, items) {
  const el = document.getElementById(containerId);
  if (!el) return;
  el.innerHTML = items.length === 0
    ? '<p class="empty-state" style="padding:16px 0;">Nothing logged today.</p>'
    : items.map(e => activityItemHTML(e, true)).join('');
}

/**
 * Renders the streak number badge and the 7-day dot-grid indicator.
 * Each dot is filled green for days that have at least one log entry.
 */
function renderStreakWidget() {
  setText('streak-num', String(calcStreak()));
  const dots = document.getElementById('streak-dots');
  if (!dots) return;
  dots.innerHTML = Array.from({ length: 7 }, (_, i) => {
    const d   = offsetDate(-(6 - i));
    const has = state.log.some(e => e.date === d);
    return `<div class="streak-day ${has ? 'done' : 'empty'}" title="${d}"></div>`;
  }).join('');
}

/**
 * Renders the single top-insight card on the dashboard.
 * Shows a category-specific reduction tip based on the user's highest
 * emission category today — the "simple action" part of the problem statement.
 * @param {LogEntry[]} todayLog
 */
function renderTopInsightCard(todayLog) {
  const el = document.getElementById('top-insight');
  if (!el) return;

  if (state.log.length < 3) {
    el.innerHTML = '<div class="insight-icon">💡</div><p>Log a few activities and we\'ll surface your biggest opportunity here.</p>';
    return;
  }

  const topCat = Object.entries(catBreakdown(todayLog))
    .sort((a, b) => b[1] - a[1])[0][0];

  const tips = {
    transport: '🚴 Swapping one car trip for cycling or public transit saves ~2 kg CO₂e.',
    food:      '🥗 Replacing one meat meal with a plant-based option saves 1–6 kg CO₂e.',
    energy:    '💡 Lowering your thermostat by 1°C saves ~300 kg CO₂e per year.',
    shopping:  '📦 Grouping deliveries into one order cuts last-mile transport emissions.',
  };

  const icons = { transport: '🚴', food: '🥗', energy: '💡', shopping: '📦' };
  el.innerHTML = `
    <div class="insight-icon" style="font-size:24px">${icons[topCat] || '🌱'}</div>
    <p>${tips[topCat] || '🌱 Every logged action gets you closer to your goal.'}</p>`;
}

/* ═══════════════════════════════════════════
   13. INSIGHT CARD BUILDERS  (pure functions)
═══════════════════════════════════════════ */

/**
 * @typedef {Object} InsightCard
 * @property {boolean}     [featured] - Highlights the card with a stronger border.
 * @property {string}       dot       - Colour class: green | amber | blue | pink.
 * @property {string}       title     - Card heading.
 * @property {string}       stat      - Large display figure or symbol.
 * @property {string}       body      - HTML body (may contain <strong> tags).
 * @property {string|null} [tag]      - Optional category pill label.
 */

/**
 * Renders an InsightCard object as an HTML string.
 * @param   {InsightCard} ins
 * @returns {string}
 */
function insightCardHTML(ins) {
  return `
    <div class="insight-block ${ins.featured ? 'featured' : ''}">
      <div class="insight-header">
        <div class="insight-dot ${ins.dot}"></div>
        <span class="insight-title">${ins.title}</span>
        ${ins.tag ? `<span class="insight-tag tag-${ins.tag}">${ins.tag}</span>` : ''}
      </div>
      <div class="insight-stat">${ins.stat}</div>
      <div class="insight-body">${ins.body}</div>
    </div>`.trim();
}

/**
 * Builds the featured "daily average vs goal" insight card.
 * @param   {number}  avgDaily  - Mean daily CO₂e over last 30 days.
 * @param   {Array}   topCat    - [category, total] pair.
 * @param   {number}  topPct    - Percentage share of the top category.
 * @returns {InsightCard}
 */
function buildGoalInsight(avgDaily, topCat, topPct) {
  const onTarget = avgDaily <= state.user.goal;
  return {
    featured: true,
    dot:   onTarget ? 'green' : 'amber',
    title: 'Daily average vs goal',
    stat:  fmt2(avgDaily) + ' kg',
    body:  onTarget
      ? `Your ${fmt2(avgDaily)} kg/day average is within your ${state.user.goal} kg goal. 🎉`
      : `Your average of <strong>${fmt2(avgDaily)} kg/day</strong> is ${fmt2(avgDaily - state.user.goal)} kg above your goal.
         Focus on <strong>${capitalize(topCat[0])}</strong> for the quickest win.`,
  };
}

/**
 * Builds the "biggest category" insight card.
 * @param   {Array}  topCat  - [category, total] pair.
 * @param   {number} topPct  - Percentage of total CO₂e.
 * @returns {InsightCard}
 */
function buildCategoryInsight(topCat, topPct) {
  return {
    dot:   'amber',
    title: 'Biggest category',
    stat:  topPct + '%',
    tag:   topCat[0],
    body:  `<strong>${capitalize(topCat[0])}</strong> makes up ${topPct}% of your tracked emissions.
      ${topPct > 50 ? 'This category dominates — small changes here have the biggest impact.' : 'You\'re balanced across categories.'}`,
  };
}

/**
 * Builds the food-habits insight card if any food activities are logged.
 * @param   {number} vegMeals
 * @param   {number} meatMeals
 * @returns {InsightCard[]}
 */
function buildFoodInsight(vegMeals, meatMeals) {
  if (vegMeals + meatMeals === 0) return [];
  const vegPct  = Math.round((vegMeals / (vegMeals + meatMeals)) * 100);
  const maxSave = fmt1(meatMeals * (6.6 - 0.5));
  return [{
    dot:   'green',
    title: 'Food choices',
    stat:  vegPct + '% plant-based',
    tag:   'food',
    body:  `${vegMeals} of your ${vegMeals + meatMeals} meals were plant-based.
      ${meatMeals > 0
        ? `Replacing all meat with vegan options could save up to <strong>${maxSave} kg CO₂e</strong>.`
        : '🥗 Excellent — your diet is impressively plant-forward.'}`,
  }];
}

/**
 * Builds the transport-habits insight card if any transport is logged.
 * @param   {number} greenTrips
 * @param   {number} carTrips
 * @returns {InsightCard[]}
 */
function buildTransportInsight(greenTrips, carTrips) {
  if (greenTrips + carTrips === 0) return [];
  const greenPct = Math.round((greenTrips / (greenTrips + carTrips)) * 100);
  return [{
    dot:   'blue',
    title: 'Transport habits',
    stat:  greenPct + '% low-carbon trips',
    tag:   'transport',
    body:  `${greenTrips} of ${greenTrips + carTrips} trips used low-carbon transport.
      ${carTrips > greenTrips
        ? 'One car trip swapped for cycling or transit each week makes a measurable difference.'
        : '🚴 Great — you predominantly use low-carbon transport.'}`,
  }];
}

/**
 * Builds the week-on-week trend card when prior week data exists.
 * @param   {number} weekCO2
 * @param   {number} prevWeekCO2
 * @returns {InsightCard[]}
 */
function buildWeeklyTrendInsight(weekCO2, prevWeekCO2) {
  if (prevWeekCO2 === 0) return [];
  const diff = weekCO2 - prevWeekCO2;
  return [{
    dot:   diff < 0 ? 'green' : 'amber',
    title: 'Week-on-week trend',
    stat:  (diff < 0 ? '−' : '+') + fmt1(Math.abs(diff)) + ' kg',
    body:  diff < 0
      ? `Emissions this week are <strong>${fmt1(Math.abs(diff))} kg lower</strong> than last week. Keep it up!`
      : `Emissions this week are <strong>${fmt1(diff)} kg higher</strong> than last week. Check your log to see what changed.`,
  }];
}

/**
 * Builds the "beating the global average" card when the user is ahead.
 * @param   {number} globalSaved
 * @param   {number} totalCO2
 * @param   {number} loggedDays
 * @returns {InsightCard[]}
 */
function buildGlobalSavingInsight(globalSaved, totalCO2, loggedDays) {
  if (globalSaved <= 0) return [];
  return [{
    dot:   'green',
    title: 'Beating the global average',
    stat:  fmt1(globalSaved) + ' kg saved',
    body:  `Over ${loggedDays} logged days you emitted ${fmt1(totalCO2)} kg vs a global average of
      ${fmt1(GLOBAL_AVG_DAILY_KG * loggedDays)} kg — saving the equivalent of
      <strong>${Math.round(globalSaved / 10)} hours</strong> of petrol-car driving.`,
  }];
}

/**
 * Builds the "next best action" card — the primary REDUCE mechanism.
 * Returns a single, concrete, actionable suggestion tailored to the
 * user's highest-emission category and logged habits.
 * @param   {{ transport:number, food:number, energy:number, shopping:number }} cats
 * @param   {number} meatMeals
 * @param   {number} carTrips
 * @param   {number} vegMeals
 * @param   {number} greenTrips
 * @returns {InsightCard}
 */
function buildNextActionInsight(cats, meatMeals, carTrips, vegMeals, greenTrips) {
  const topCat = Object.entries(cats).sort((a, b) => b[1] - a[1])[0][0];

  const actions = {
    transport: carTrips > greenTrips
      ? 'Swap one car journey this week for public transport or cycling — saves 2–4 kg CO₂e per trip.'
      : 'Your transport is already low-carbon. Consider carbon-neutral delivery options for online orders.',
    food: meatMeals > vegMeals
      ? 'Replace one beef meal with a plant-based option. Beef produces up to 13× more CO₂e than a vegan equivalent.'
      : 'Your diet is largely plant-based. Next: check whether your dairy comes from regenerative farms.',
    energy:
      'Check if your energy provider offers a 100% renewable tariff — switching cuts electricity emissions by up to 70%.',
    shopping:
      'Before your next purchase ask: can this be borrowed, rented, or bought second-hand? Manufacturing accounts for most product emissions.',
  };

  return {
    dot:   'pink',
    title: 'Your next best action',
    stat:  '→',
    body:  actions[topCat] || 'Keep logging daily — consistency is the foundation of a lower-carbon lifestyle.',
  };
}

/* ═══════════════════════════════════════════
   14. CHART RENDERERS
═══════════════════════════════════════════ */

/**
 * Renders the 7-day trend line chart on the dashboard.
 * Shows daily totals against the user's goal as a dashed reference line.
 */
function renderTrendChart() {
  const dates  = Array.from({ length: 7 }, (_, i) => offsetDate(-(6 - i)));
  const labels = dates.map(formatShortDate);
  const totals = dates.map(d => +(sumCO2(state.log.filter(e => e.date === d)).toFixed(2)));

  const ctx = document.getElementById('trendChart')?.getContext('2d');
  if (!ctx) return;
  trendChart?.destroy();

  trendChart = new Chart(ctx, {
    type: 'line',
    data: {
      labels,
      datasets: [
        {
          label:                'CO₂e (kg)',
          data:                 totals,
          borderColor:          CHART_COLORS.green,
          backgroundColor:      'rgba(29,158,117,0.10)',
          fill:                 true,
          tension:              0.35,
          pointBackgroundColor: CHART_COLORS.green,
          pointRadius:          4,
          borderWidth:          2,
        },
        {
          label:       'Goal',
          data:        Array(7).fill(state.user.goal),
          borderColor: CHART_COLORS.amber,
          borderDash:  [5, 4],
          borderWidth: 1.5,
          pointRadius: 0,
          fill:        false,
        },
      ],
    },
    options: {
      responsive:          true,
      maintainAspectRatio: false,
      plugins: {
        legend:  { display: false },
        tooltip: { callbacks: { label: c => `${c.dataset.label}: ${c.parsed.y.toFixed(1)} kg` } },
      },
      scales: {
        x: { grid: { display: false }, ticks: { font: { size: 11 } } },
        y: { grid: { color: CHART_COLORS.gridLine }, ticks: { font: { size: 11 }, callback: v => v + ' kg' } },
      },
    },
  });
}

/**
 * Renders the daily bar chart on the progress page.
 * Bars are green when under goal, red when over; empty days are grey.
 * @param {{ date: string, total: number }[]} dailyData
 */
function renderProgressChart(dailyData) {
  const ctx = document.getElementById('progressChart')?.getContext('2d');
  if (!ctx) return;
  progressChart?.destroy();

  const labels = dailyData.map(d => formatShortDate(d.date));
  const data   = dailyData.map(d => +(d.total.toFixed(2)));
  const colors = data.map(v =>
    v === 0 ? CHART_COLORS.empty : v <= state.user.goal ? CHART_COLORS.green : CHART_COLORS.danger);

  progressChart = new Chart(ctx, {
    type: 'bar',
    data: {
      labels,
      datasets: [
        { label: 'CO₂e (kg)', data, backgroundColor: colors, borderRadius: 4, borderSkipped: false },
        {
          type: 'line', label: 'Goal',
          data: Array(data.length).fill(state.user.goal),
          borderColor: CHART_COLORS.amber, borderDash: [5, 4],
          borderWidth: 1.5, pointRadius: 0, fill: false,
        },
      ],
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => c.parsed.y.toFixed(1) + ' kg CO₂e' } } },
      scales: {
        x: { grid: { display: false }, ticks: { font: { size: 10 }, maxRotation: 45 } },
        y: { grid: { color: CHART_COLORS.gridLine }, ticks: { font: { size: 11 }, callback: v => v + ' kg' } },
      },
    },
  });
}

/**
 * Renders the category doughnut chart and its custom HTML legend.
 * @param {{ transport: number, food: number, energy: number, shopping: number }} cats
 */
function renderPieChart(cats) {
  const ctx = document.getElementById('pieChart')?.getContext('2d');
  if (!ctx) return;
  pieChart?.destroy();

  const labels = ['Transport', 'Food', 'Energy', 'Shopping'];
  const data   = [cats.transport, cats.food, cats.energy, cats.shopping];
  const colors = [CHART_COLORS.blue, CHART_COLORS.green, CHART_COLORS.amber, CHART_COLORS.pink];
  const total  = data.reduce((a, b) => a + b, 0);

  pieChart = new Chart(ctx, {
    type: 'doughnut',
    data: { labels, datasets: [{ data, backgroundColor: colors, borderWidth: 0, hoverOffset: 4 }] },
    options: {
      responsive: true, maintainAspectRatio: false, cutout: '60%',
      plugins: {
        legend:  { display: false },
        tooltip: { callbacks: { label: c => `${c.label}: ${c.parsed.toFixed(1)} kg` } },
      },
    },
  });

  const legend = document.getElementById('pie-legend');
  if (legend) {
    legend.innerHTML = labels.map((l, i) => `
      <div class="pie-legend-item">
        <div class="pie-swatch" style="background:${colors[i]}"></div>
        ${l} ${total > 0 ? Math.round((data[i] / total) * 100) + '%' : '0%'}
      </div>`).join('');
  }
}

/* ═══════════════════════════════════════════
   15. MILESTONES
═══════════════════════════════════════════ */

/**
 * Renders the milestone badge list, reflecting actual earned status.
 * Milestones reward consistent logging, plant-based eating, active
 * transport, and cumulative carbon savings.
 *
 * @param {number}     totalLogged - Total CO₂e tracked in the selected period.
 * @param {LogEntry[]} entries     - Log entries for the selected period.
 */
function renderMilestones(totalLogged, entries) {
  const loggedDays = uniqueDays(entries).length;
  const streak     = calcStreak();
  const vegMeals   = entries.filter(e => ['vegan-meal','vegetarian-meal'].includes(e.activityId)).length;
  const bikeTrips  = entries.filter(e => e.activityId === 'bike').length;
  const saved      = Math.max(0, GLOBAL_AVG_DAILY_KG * loggedDays - totalLogged);

  const milestones = [
    { icon: '🌱', name: 'First log',       desc: 'Log your first activity',          earned: state.log.length >= 1 },
    { icon: '📅', name: '7-day tracker',   desc: 'Log on 7 different days',          earned: loggedDays >= 7 },
    { icon: '🔥', name: '3-day streak',    desc: 'Log 3 days in a row',              earned: streak >= 3 },
    { icon: '🥗', name: 'Plant pioneer',   desc: 'Log 5 plant-based meals',          earned: vegMeals >= 5 },
    { icon: '🚴', name: 'Pedal power',     desc: 'Log 5 cycling trips',              earned: bikeTrips >= 5 },
    { icon: '🏆', name: '30-day veteran',  desc: 'Log on 30 different days',         earned: loggedDays >= 30 },
    { icon: '🌍', name: 'Carbon reducer',  desc: 'Save 100+ kg vs global average',   earned: saved >= 100 },
    { icon: '⚡', name: 'Consistent',      desc: 'Maintain a 7-day logging streak',  earned: streak >= 7 },
  ];

  const el = document.getElementById('milestones-list');
  if (!el) return;
  el.innerHTML = milestones.map(m => `
    <div class="milestone ${m.earned ? 'earned' : 'locked'}">
      <div class="milestone-icon">${m.earned ? m.icon : '🔒'}</div>
      <div class="milestone-info">
        <div class="milestone-name">${m.name}</div>
        <div class="milestone-desc">${m.desc}</div>
      </div>
    </div>`).join('');
}

/* ═══════════════════════════════════════════
   16. DEMO DATA SEED
═══════════════════════════════════════════ */

/**
 * Builds 30 days of realistic demo log entries anchored to today.
 * Covers all four categories so every app feature is populated when
 * the user clicks "See a demo" on the landing page.
 *
 * @param   {string}     today - YYYY-MM-DD anchor date.
 * @returns {LogEntry[]}
 */
function buildDemoLog(today) {
  const entries = [];

  /**
   * Creates and appends a single LogEntry.
   * @param {number} daysAgo
   * @param {string} cat
   * @param {string} actId
   * @param {number} qty
   * @param {string} [note]
   */
  const add = (daysAgo, cat, actId, qty, note = '') => {
    const activity = getActivity(cat, actId);
    if (!activity) return;
    const d = new Date(today);
    d.setDate(d.getDate() - daysAgo);
    entries.push({
      id:           Date.now() + Math.random(),
      date:         d.toISOString().split('T')[0],
      category:     cat,
      activityId:   actId,
      activityName: activity.name,
      icon:         activity.icon,
      quantity:     qty,
      unit:         activity.unit,
      co2e:         +(activity.factor * qty).toFixed(3),
      note,
    });
  };

  /* Recent days — varied habits to showcase all insight types */
  add(0, 'transport', 'car-petrol',    12, 'commute');
  add(0, 'food',      'chicken-meal',   1, 'lunch');
  add(0, 'food',      'vegan-meal',     1, 'dinner');
  add(0, 'energy',    'electricity',    8, 'home');
  add(1, 'transport', 'bus',            8, 'commute');
  add(1, 'food',      'beef-meal',      1, 'lunch');
  add(1, 'food',      'vegetarian-meal',1, 'dinner');
  add(1, 'energy',    'gas-heating',   12, 'heating');
  add(2, 'transport', 'bike',           1, 'weekend ride');
  add(2, 'food',      'vegan-meal',     2, 'meals');
  add(2, 'energy',    'electricity',    6);
  add(3, 'transport', 'car-petrol',    25, 'day trip');
  add(3, 'food',      'chicken-meal',   1);
  add(3, 'food',      'fish-meal',      1, 'dinner');
  add(3, 'shopping',  'online-delivery',2, 'groceries');
  add(4, 'transport', 'train',         45, 'city trip');
  add(4, 'food',      'beef-meal',      1, 'restaurant');
  add(4, 'food',      'vegan-meal',     1, 'breakfast');
  add(4, 'energy',    'electricity',   10);
  add(5, 'transport', 'car-petrol',    12, 'commute');
  add(5, 'food',      'vegetarian-meal',2, 'meals');
  add(5, 'energy',    'gas-heating',   10);
  add(5, 'shopping',  'clothing-item',  1, 't-shirt');
  add(6, 'transport', 'bike',           1, 'errand');
  add(6, 'food',      'chicken-meal',   1, 'lunch');
  add(6, 'food',      'vegan-meal',     1, 'dinner');
  add(6, 'energy',    'electricity',    7);

  /* Older entries to populate trends and milestones */
  add(10, 'transport', 'car-petrol',   30, 'weekend');
  add(10, 'food',      'lamb-meal',     1, 'Sunday roast');
  add(11, 'transport', 'bus',          12, 'commute');
  add(12, 'shopping',  'smartphone',    1, 'upgrade');
  add(14, 'transport', 'flight-short', 800, 'city break');
  add(20, 'food',      'beef-meal',     1, 'barbecue');
  add(21, 'food',      'vegan-meal',    3, 'meal prep');
  add(25, 'energy',    'tumble-dryer',  3, 'laundry');
  add(28, 'transport', 'car-petrol',   15, 'errand');

  return entries;
}

/* ═══════════════════════════════════════════
   17. INIT
═══════════════════════════════════════════ */

/* Show/hide the custom goal input in onboarding step 2 */
document.querySelectorAll('input[name="goal"]').forEach(radio => {
  radio.addEventListener('change', () => {
    const customInput = document.getElementById('ob-custom-goal');
    if (customInput) customInput.style.display = radio.value === 'custom' ? 'block' : 'none';
  });
});

/* Live CO₂e preview on quantity input */
document.getElementById('log-qty')?.addEventListener('input', () => App.updateCO2Preview());

/* Restore state and route to the correct starting page */
load();
if (state.user.name) {
  App.goTo('app');
  App.showView('dashboard');
} else {
  App.goTo('landing');
}
