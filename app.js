const STORE_KEY = 'verdant_v1';
const GLOBAL_AVG_DAILY = 14.2;

let state = {
  user: { name: '', goal: 10, focusSources: [] },
  log: [],
};

let selectedCategory = 'transport';
let selectedActivity = null;
let trendChart = null;
let progressChart = null;
let pieChart = null;
let mobileMenuOpen = false;

/* ── Persistence ── */
function save() {
  localStorage.setItem(STORE_KEY, JSON.stringify(state));
}

function load() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) state = JSON.parse(raw);
  } catch (_) {}
}

/* ── Routing ── */
const App = {

  goTo(pageId) {
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    document.getElementById('page-' + pageId).classList.add('active');
    window.scrollTo(0, 0);
  },

  demoMode() {
    state.user = { name: 'Demo', goal: 10, focusSources: ['transport', 'food'] };
    const today = todayStr();
    const seed = buildDemoLog(today);
    state.log = seed;
    save();
    App.goTo('app');
    App.showView('dashboard');
    App.refreshDashboard();
  },

  showView(viewId) {
    document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
    document.querySelectorAll('.nav-item').forEach(n => {
      n.classList.remove('active');
      n.removeAttribute('aria-current');
    });
    const el = document.getElementById('view-' + viewId);
    if (el) el.classList.add('active');
    document.querySelectorAll(`[data-view="${viewId}"]`).forEach(n => {
      n.classList.add('active');
      n.setAttribute('aria-current', 'page');
    });

    if (viewId === 'dashboard') App.refreshDashboard();
    if (viewId === 'log') App.refreshLogView();
    if (viewId === 'history') App.renderHistory();
    if (viewId === 'insights') App.renderInsights();
    if (viewId === 'progress') App.renderProgress();
    if (viewId === 'settings') App.loadSettings();
    window.scrollTo(0, 0);
  },

  toggleMobileMenu() {
    mobileMenuOpen = !mobileMenuOpen;
    document.getElementById('mobile-nav').classList.toggle('open', mobileMenuOpen);
    document.getElementById('hamburger').setAttribute('aria-expanded', mobileMenuOpen);
  },

  /* ── Onboarding ── */
  onboardNext(step) {
    if (step === 0) {
      const name = document.getElementById('ob-name').value.trim();
      if (!name) { showToast('Please enter your name.'); return; }
      state.user.name = name;
    }
    if (step === 1) {
      const sel = document.querySelector('input[name="goal"]:checked');
      if (sel.value === 'custom') {
        const v = parseFloat(document.getElementById('ob-custom-goal').value);
        if (!v || v < 1) { showToast('Enter a valid goal.'); return; }
        state.user.goal = v;
      } else {
        state.user.goal = parseFloat(sel.value);
      }
    }
    document.getElementById('onboard-' + step).classList.remove('active');
    document.getElementById('dot-' + step).classList.remove('active');
    const next = step + 1;
    document.getElementById('onboard-' + next).classList.add('active');
    document.getElementById('dot-' + next).classList.add('active');
  },

  onboardFinish() {
    const checked = document.querySelectorAll('input[name="source"]:checked');
    state.user.focusSources = Array.from(checked).map(c => c.value);
    save();
    App.goTo('app');
    App.showView('dashboard');
    App.refreshDashboard();
    updateSidebarUser();
  },

  /* ── Dashboard ── */
  refreshDashboard() {
    updateSidebarUser();
    const now = new Date();
    const hour = now.getHours();
    const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
    document.getElementById('dash-greeting').textContent = `${greeting}, ${state.user.name || 'there'}`;
    document.getElementById('dash-date').textContent = now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

    const today = todayStr();
    const todayLog = state.log.filter(e => e.date === today);
    const todayCO2 = sumCO2(todayLog);

    const yesterday = offsetDate(-1);
    const yesterdayLog = state.log.filter(e => e.date === yesterday);
    const yesterdayCO2 = sumCO2(yesterdayLog);

    const weekLog = state.log.filter(e => e.date >= offsetDate(-6));
    const weekCO2 = sumCO2(weekLog);

    const prevWeekLog = state.log.filter(e => e.date >= offsetDate(-13) && e.date <= offsetDate(-7));
    const prevWeekCO2 = sumCO2(prevWeekLog);

    const monthLog = state.log.filter(e => e.date >= offsetDate(-29));
    const monthDays = 30;
    const globalTotal = GLOBAL_AVG_DAILY * monthDays;
    const actualTotal = sumCO2(monthLog);
    const saved = Math.max(0, globalTotal - actualTotal);

    setText('m-today', fmt1(todayCO2) + ' kg');
    setClass('m-today', todayCO2 > state.user.goal ? 'metric-value danger-val' : 'metric-value success-val');
    setText('m-today-delta', yesterdayCO2 > 0 ? delta(todayCO2, yesterdayCO2) + ' vs yesterday' : 'No yesterday data');
    setText('m-goal', state.user.goal + ' kg');
    setText('m-goal-pct', todayCO2 > 0 ? (Math.round((todayCO2 / state.user.goal) * 100)) + '% used' : 'Not started');
    setText('m-week', fmt1(weekCO2) + ' kg');
    setText('m-week-delta', prevWeekCO2 > 0 ? delta(weekCO2, prevWeekCO2) + ' vs last week' : '7-day total');
    setText('m-saved', fmt1(saved) + ' kg');

    const cats = catBreakdown(todayLog);
    const maxCat = Math.max(todayCO2, 0.01);
    ['transport', 'food', 'energy', 'shopping'].forEach(c => {
      const val = cats[c] || 0;
      const pct = Math.min((val / maxCat) * 100, 100);
      setStyle('bar-' + c, 'width', pct + '%');
      setText('val-' + c, fmt1(val));
    });

    const goalPct = Math.min((todayCO2 / state.user.goal) * 100, 100);
    const fill = document.getElementById('goal-bar-fill');
    fill.style.width = goalPct + '%';
    fill.className = 'goal-bar-fill' + (todayCO2 > state.user.goal ? ' over' : '');
    setText('goal-bar-total', fmt1(todayCO2) + ' kg');
    setText('goal-bar-target', 'Goal: ' + state.user.goal + ' kg');
    setText('dash-today-label', new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }));

    renderRecentList(todayLog.slice().reverse().slice(0, 5));

    renderTrendChart();

    const streak = calcStreak();
    setText('streak-num', streak);
    renderStreakDots();

    renderTopInsight(todayLog, cats);
  },

  /* ── Log view ── */
  refreshLogView() {
    App.selectCategory(selectedCategory, document.querySelector(`.cat-tab.active`));
    const today = todayStr();
    const todayLog = state.log.filter(e => e.date === today);
    const total = sumCO2(todayLog);
    document.getElementById('log-today-total').innerHTML = fmt1(total) + ' <span>kg CO₂e</span>';
    renderActivityList('log-today-list', todayLog.slice().reverse());
    document.getElementById('log-date').value = today;
  },

  selectCategory(cat, btn) {
    selectedCategory = cat;
    selectedActivity = null;
    document.querySelectorAll('.cat-tab').forEach(b => b.classList.remove('active'));
    if (btn) btn.classList.add('active');
    renderActivityGrid(cat);
    document.getElementById('log-form').style.display = 'none';
  },

  selectActivity(activity) {
    selectedActivity = activity;
    document.querySelectorAll('.activity-choice').forEach(c => c.classList.remove('selected'));
    document.getElementById('ac-' + activity.id).classList.add('selected');
    document.getElementById('selected-activity-display').textContent = activity.icon + '  ' + activity.name;
    document.getElementById('log-unit').textContent = activity.unit;
    document.getElementById('log-qty-label').textContent = activity.unitLabel || 'Quantity';
    document.getElementById('log-qty').value = '';
    document.getElementById('log-note').value = '';
    document.getElementById('co2-val').textContent = '—';
    document.getElementById('co2-eq').textContent = activity.desc;
    document.getElementById('log-form').style.display = 'flex';
    document.getElementById('log-qty').focus();
  },

  updateCO2Preview() {
    if (!selectedActivity) return;
    const qty = parseFloat(document.getElementById('log-qty').value) || 0;
    const co2 = +(selectedActivity.factor * qty).toFixed(3);
    document.getElementById('co2-val').textContent = fmt2(co2) + ' kg CO₂e';
    document.getElementById('co2-eq').textContent = co2 > 0 ? getEquivalent(co2) : selectedActivity.desc;
  },

  submitLog() {
    if (!selectedActivity) { showToast('Select an activity first.'); return; }
    const qty = parseFloat(document.getElementById('log-qty').value);
    if (!qty || qty <= 0) { showToast('Enter a valid quantity greater than 0.'); return; }
    if (qty > 100000) { showToast('Quantity seems too large. Please check and try again.'); return; }
    const dateVal = document.getElementById('log-date').value || todayStr();
    const date = dateVal > todayStr() ? todayStr() : dateVal;
    const rawNote = document.getElementById('log-note').value.trim();
    const note = rawNote.slice(0, 100);
    const co2 = +(selectedActivity.factor * qty).toFixed(3);

    const entry = {
      id: Date.now() + Math.random(),
      date,
      category: selectedCategory,
      activityId: selectedActivity.id,
      activityName: selectedActivity.name,
      icon: selectedActivity.icon,
      quantity: qty,
      unit: selectedActivity.unit,
      co2e: co2,
      note,
    };
    state.log.push(entry);
    save();

    showToast(selectedActivity.icon + ' Logged ' + fmt2(co2) + ' kg CO₂e');
    App.refreshLogView();
  },

  quickLog(category, activityId, qty) {
    const activity = getActivity(category, activityId);
    if (!activity) return;
    const co2 = +(activity.factor * qty).toFixed(3);
    state.log.push({
      id: Date.now() + Math.random(),
      date: todayStr(),
      category,
      activityId,
      activityName: activity.name,
      icon: activity.icon,
      quantity: qty,
      unit: activity.unit,
      co2e: co2,
      note: 'Quick log',
    });
    save();
    showToast(activity.icon + ' Logged ' + fmt2(co2) + ' kg CO₂e');
    App.refreshLogView();
  },

  clearLogForm() {
    selectedActivity = null;
    document.querySelectorAll('.activity-choice').forEach(c => c.classList.remove('selected'));
    document.getElementById('log-form').style.display = 'none';
    document.getElementById('log-qty').value = '';
    document.getElementById('log-note').value = '';
  },

  deleteEntry(id) {
    state.log = state.log.filter(e => e.id !== id);
    save();
    App.refreshDashboard();
    renderRecentList(state.log.filter(e => e.date === todayStr()).slice().reverse().slice(0, 5));
    App.refreshLogView();
  },

  /* ── History ── */
  renderHistory() {
    const catFilter = document.getElementById('filter-cat').value;
    const period = document.getElementById('filter-period').value;
    let entries = [...state.log].reverse();
    if (catFilter !== 'all') entries = entries.filter(e => e.category === catFilter);
    if (period !== 'all') {
      const cutoff = offsetDate(-parseInt(period));
      entries = entries.filter(e => e.date >= cutoff);
    }

    const byDay = groupByDay(entries);
    const container = document.getElementById('history-list');
    if (Object.keys(byDay).length === 0) {
      container.innerHTML = '<p class="empty-state">No activities found for this filter.</p>';
      return;
    }

    container.innerHTML = Object.entries(byDay).sort((a, b) => b[0].localeCompare(a[0])).map(([date, items]) => {
      const dayTotal = sumCO2(items);
      const label = formatDateLabel(date);
      return `<div class="history-day">
        <div class="history-day-header">
          <span class="history-day-label">${label}</span>
          <span class="history-day-total">${fmt2(dayTotal)} kg CO₂e</span>
        </div>
        ${items.map(e => historyItemHTML(e)).join('')}
      </div>`;
    }).join('');
  },

  /* ── Insights ── */
  renderInsights() {
    const container = document.getElementById('insights-content');
    const allLog = state.log;
    if (allLog.length === 0) {
      container.innerHTML = '<p class="empty-state" style="padding:40px 0;">Log some activities and we\'ll generate personalised insights here.</p>';
      return;
    }

    const last30 = allLog.filter(e => e.date >= offsetDate(-29));
    const cats = catBreakdown(last30);
    const total30 = sumCO2(last30);
    const days = uniqueDays(last30).length || 1;
    const avgDaily = total30 / days;

    const topCat = Object.entries(cats).sort((a, b) => b[1] - a[1])[0];
    const topCatPct = total30 > 0 ? Math.round((topCat[1] / total30) * 100) : 0;

    const vegMeals = last30.filter(e => ['vegan-meal', 'vegetarian-meal'].includes(e.activityId)).length;
    const meatMeals = last30.filter(e => ['beef-meal', 'lamb-meal', 'pork-meal', 'chicken-meal'].includes(e.activityId)).length;

    const greenTrips = last30.filter(e => ['bike', 'walk', 'train', 'metro'].includes(e.activityId)).length;
    const carTrips = last30.filter(e => ['car-petrol', 'car-diesel'].includes(e.activityId)).length;

    const weekLog = allLog.filter(e => e.date >= offsetDate(-6));
    const weekTotal = sumCO2(weekLog);
    const prevWeekLog = allLog.filter(e => e.date >= offsetDate(-13) && e.date <= offsetDate(-7));
    const prevWeekTotal = sumCO2(prevWeekLog);

    const saved = Math.max(0, (GLOBAL_AVG_DAILY * days) - total30);

    const insights = [];

    insights.push({
      featured: true,
      dot: 'green',
      title: 'Daily average vs goal',
      stat: fmt2(avgDaily) + ' kg',
      body: `Your average is <strong>${fmt2(avgDaily)} kg/day</strong> over the last 30 days. Your goal is ${state.user.goal} kg.
        ${avgDaily <= state.user.goal
          ? '🎉 You\'re hitting your target — keep it up!'
          : `That's ${fmt2(avgDaily - state.user.goal)} kg above your goal. Focus on <strong>${topCat[0]}</strong> for the quickest win.`}`,
      tag: null,
    });

    insights.push({
      dot: 'amber',
      title: 'Biggest category',
      stat: topCatPct + '%',
      body: `<strong>${capitalize(topCat[0])}</strong> makes up ${topCatPct}% of your tracked emissions (${fmt2(topCat[1])} kg in 30 days).
        ${topCatPct > 50
          ? 'This single category dominates your footprint — small changes here have outsized impact.'
          : 'You\'re relatively balanced across categories.'}`,
      tag: topCat[0],
    });

    if (meatMeals + vegMeals > 0) {
      const vegPct = Math.round((vegMeals / (meatMeals + vegMeals)) * 100);
      const potentialSave = meatMeals * (6.6 - 0.5);
      insights.push({
        dot: 'green',
        title: 'Food choices',
        stat: vegPct + '% plant-based',
        body: `${vegMeals} of your ${meatMeals + vegMeals} tracked meals were plant-based.
          ${meatMeals > 0
            ? `Replacing all meat meals with vegan equivalents could save up to <strong>${fmt1(potentialSave)} kg CO₂e</strong>.`
            : '🥗 Excellent — your diet is impressively plant-forward.'}`,
        tag: 'food',
      });
    }

    if (carTrips + greenTrips > 0) {
      const greenPct = Math.round((greenTrips / (carTrips + greenTrips)) * 100);
      insights.push({
        dot: 'blue',
        title: 'Transport habits',
        stat: greenPct + '% low-carbon trips',
        body: `${greenTrips} of your ${carTrips + greenTrips} tracked trips used low-carbon transport (cycling, walking, or rail).
          ${carTrips > greenTrips
            ? 'Shifting just one car trip per week to cycling or transit would meaningfully reduce your footprint.'
            : '🚴 Great — you use low-carbon transport most of the time.'}`,
        tag: 'transport',
      });
    }

    if (prevWeekTotal > 0) {
      const diff = weekTotal - prevWeekTotal;
      insights.push({
        dot: diff < 0 ? 'green' : 'amber',
        title: 'Week-on-week trend',
        stat: (diff < 0 ? '−' : '+') + fmt1(Math.abs(diff)) + ' kg',
        body: diff < 0
          ? `Your emissions this week are <strong>${fmt1(Math.abs(diff))} kg lower</strong> than last week. Strong progress — whatever you changed is working.`
          : `Your emissions this week are <strong>${fmt1(diff)} kg higher</strong> than last week. Check your activity log to see what changed.`,
        tag: null,
      });
    }

    if (saved > 0) {
      insights.push({
        dot: 'green',
        title: 'You\'re beating the global average',
        stat: fmt1(saved) + ' kg saved',
        body: `Over 30 days you've tracked ${fmt1(total30)} kg CO₂e against a global average of ${fmt1(GLOBAL_AVG_DAILY * days)} kg.
          That's a saving equivalent to <strong>${Math.round(saved / 10)} hours</strong> of saved petrol-car driving.`,
        tag: null,
      });
    }

    const nextAction = getNextAction(cats, meatMeals, carTrips, vegMeals, greenTrips);
    if (nextAction) {
      insights.push({
        dot: 'pink',
        title: 'Your next best action',
        stat: '→',
        body: nextAction,
        tag: null,
      });
    }

    container.innerHTML = insights.map(ins => `
      <div class="insight-block ${ins.featured ? 'featured' : ''}">
        <div class="insight-header">
          <div class="insight-dot ${ins.dot}"></div>
          <span class="insight-title">${ins.title}</span>
          ${ins.tag ? `<span class="insight-tag tag-${ins.tag}">${ins.tag}</span>` : ''}
        </div>
        <div class="insight-stat">${ins.stat}</div>
        <div class="insight-body">${ins.body}</div>
      </div>
    `).join('');
  },

  /* ── Progress ── */
  renderProgress() {
    const days = parseInt(document.getElementById('progress-range').value);
    const cutoff = offsetDate(-days + 1);
    const entries = state.log.filter(e => e.date >= cutoff);

    const dateRange = [];
    for (let i = days - 1; i >= 0; i--) dateRange.push(offsetDate(-i));

    const byDay = groupByDay(entries);
    const dailyTotals = dateRange.map(d => ({ date: d, total: sumCO2(byDay[d] || []) }));

    const logsOnly = dailyTotals.filter(d => byDay[d.date]);
    const avg = logsOnly.length ? sumCO2(entries) / logsOnly.length : 0;
    const best = logsOnly.reduce((m, d) => d.total < m || m === null ? d.total : m, null);
    const belowGoal = logsOnly.filter(d => d.total <= state.user.goal).length;
    const totalLogged = sumCO2(entries);
    const globalEquiv = GLOBAL_AVG_DAILY * logsOnly.length;
    const saved = Math.max(0, globalEquiv - totalLogged);

    setText('p-avg', fmt1(avg) + ' kg/day');
    setText('p-best', best !== null ? fmt1(best) + ' kg' : '—');
    setText('p-below', belowGoal + ' / ' + logsOnly.length + ' days');
    setText('p-saved', fmt1(saved) + ' kg');

    renderProgressChart(dailyTotals);
    renderPieChart(catBreakdown(entries));
    renderMilestones(totalLogged, entries);
  },

  /* ── Settings ── */
  loadSettings() {
    document.getElementById('s-name').value = state.user.name || '';
    document.getElementById('s-goal').value = state.user.goal || 10;
  },

  saveSettings() {
    const name = document.getElementById('s-name').value.trim();
    const goal = parseFloat(document.getElementById('s-goal').value);
    if (name) state.user.name = name;
    if (goal && goal > 0) state.user.goal = goal;
    save();
    updateSidebarUser();
    showToast('Settings saved.');
  },

  exportData() {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'verdant-export.json'; a.click();
    URL.revokeObjectURL(url);
  },

  clearData() {
    if (!confirm('Clear all your data? This cannot be undone.')) return;
    state = { user: { name: '', goal: 10, focusSources: [] }, log: [] };
    save();
    App.goTo('landing');
    showToast('All data cleared.');
  },
};

/* ── Render helpers ── */

function renderActivityGrid(cat) {
  const activities = EMISSIONS[cat] || [];
  const grid = document.getElementById('activity-grid');
  grid.innerHTML = activities.map(a => `
    <button class="activity-choice" id="ac-${a.id}" onclick="App.selectActivity(${JSON.stringify(a).replace(/"/g, '&quot;')})">
      <span class="ac-icon">${a.icon}</span>
      <span>${a.name}</span>
      <span class="ac-co2">${a.factor === 0 ? 'zero emission' : a.factor + ' kg/' + a.unit}</span>
    </button>
  `).join('');
}

function renderRecentList(items) {
  const el = document.getElementById('recent-list');
  if (items.length === 0) {
    el.innerHTML = '<p class="empty-state">No activities logged yet.<br>Tap <strong>+ Log activity</strong> to start.</p>';
    return;
  }
  el.innerHTML = items.map(e => activityItemHTML(e, true)).join('');
}

function renderActivityList(containerId, items) {
  const el = document.getElementById(containerId);
  if (!el) return;
  if (items.length === 0) {
    el.innerHTML = '<p class="empty-state" style="padding:16px 0;">Nothing logged today.</p>';
    return;
  }
  el.innerHTML = items.map(e => activityItemHTML(e, true)).join('');
}

function activityItemHTML(e, showDelete) {
  const catColors = { transport: '#E6F1FB', food: '#EAF3DE', energy: '#FAEEDA', shopping: '#FBEAF0' };
  const safeCat = ['transport','food','energy','shopping'].includes(e.category) ? e.category : 'transport';
  return `<div class="activity-item">
    <div class="activity-icon" style="background:${catColors[safeCat]}" aria-hidden="true">${sanitize(e.icon)}</div>
    <div class="activity-info">
      <div class="activity-name">${sanitize(e.activityName)}</div>
      <div class="activity-meta">${fmt1(e.quantity)} ${sanitize(e.unit)}${e.note ? ' · ' + sanitize(e.note) : ''}</div>
    </div>
    <span class="activity-co2" aria-label="${fmt2(Math.abs(e.co2e))} kg CO2 equivalent">${e.co2e >= 0 ? '+' : ''}${fmt2(e.co2e)} kg</span>
    ${showDelete ? `<button class="delete-btn" onclick="App.deleteEntry(${e.id})" aria-label="Delete ${sanitize(e.activityName)} entry" title="Delete">×</button>` : ''}
  </div>`;
}

function historyItemHTML(e) {
  const catColors = { transport: '#E6F1FB', food: '#EAF3DE', energy: '#FAEEDA', shopping: '#FBEAF0' };
  const safeCat = ['transport','food','energy','shopping'].includes(e.category) ? e.category : 'transport';
  return `<div class="history-item">
    <div class="activity-icon" style="background:${catColors[safeCat]}" aria-hidden="true">${sanitize(e.icon)}</div>
    <div class="activity-info">
      <div class="activity-name">${sanitize(e.activityName)}</div>
      <div class="activity-meta">${fmt1(e.quantity)} ${sanitize(e.unit)}${e.note ? ' · ' + sanitize(e.note) : ''}</div>
    </div>
    <span class="activity-co2" aria-label="${fmt2(Math.abs(e.co2e))} kg CO2 equivalent">${e.co2e >= 0 ? '+' : ''}${fmt2(e.co2e)} kg</span>
    <button class="delete-btn" onclick="App.deleteEntry(${e.id});App.renderHistory();" aria-label="Delete ${sanitize(e.activityName)} entry" title="Delete">×</button>
  </div>`;
}

function renderTrendChart() {
  const dates = [];
  const totals = [];
  for (let i = 6; i >= 0; i--) {
    const d = offsetDate(-i);
    dates.push(formatShortDate(d));
    const dayLog = state.log.filter(e => e.date === d);
    totals.push(+(sumCO2(dayLog).toFixed(2)));
  }

  const ctx = document.getElementById('trendChart').getContext('2d');
  if (trendChart) trendChart.destroy();
  trendChart = new Chart(ctx, {
    type: 'line',
    data: {
      labels: dates,
      datasets: [{
        label: 'CO₂e (kg)',
        data: totals,
        borderColor: '#1D9E75',
        backgroundColor: 'rgba(29,158,117,0.1)',
        fill: true,
        tension: 0.35,
        pointBackgroundColor: '#1D9E75',
        pointRadius: 4,
        pointHoverRadius: 6,
        borderWidth: 2,
      }, {
        label: 'Goal',
        data: Array(7).fill(state.user.goal),
        borderColor: '#BA7517',
        borderDash: [5, 4],
        borderWidth: 1.5,
        pointRadius: 0,
        fill: false,
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: ctx => ctx.dataset.label + ': ' + ctx.parsed.y.toFixed(1) + ' kg',
          },
        },
      },
      scales: {
        x: { grid: { display: false }, ticks: { font: { size: 11 } } },
        y: { grid: { color: 'rgba(128,128,128,0.1)' }, ticks: { font: { size: 11 }, callback: v => v + ' kg' } },
      },
    },
  });
}

function renderProgressChart(dailyTotals) {
  const ctx = document.getElementById('progressChart').getContext('2d');
  if (progressChart) progressChart.destroy();

  const labels = dailyTotals.map(d => formatShortDate(d.date));
  const data = dailyTotals.map(d => +(d.total.toFixed(2)));
  const colors = data.map(v => v === 0 ? 'rgba(128,128,128,0.15)' : v <= state.user.goal ? '#1D9E75' : '#D85A30');

  progressChart = new Chart(ctx, {
    type: 'bar',
    data: {
      labels,
      datasets: [{
        label: 'CO₂e (kg)',
        data,
        backgroundColor: colors,
        borderRadius: 4,
        borderSkipped: false,
      }, {
        type: 'line',
        label: 'Goal',
        data: Array(data.length).fill(state.user.goal),
        borderColor: '#BA7517',
        borderDash: [5, 4],
        borderWidth: 1.5,
        pointRadius: 0,
        fill: false,
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: { callbacks: { label: ctx => ctx.parsed.y.toFixed(1) + ' kg CO₂e' } },
      },
      scales: {
        x: { grid: { display: false }, ticks: { font: { size: 10 }, maxRotation: 45 } },
        y: { grid: { color: 'rgba(128,128,128,0.1)' }, ticks: { font: { size: 11 }, callback: v => v + ' kg' } },
      },
    },
  });
}

function renderPieChart(cats) {
  const ctx = document.getElementById('pieChart').getContext('2d');
  if (pieChart) pieChart.destroy();

  const labels = ['Transport', 'Food', 'Energy', 'Shopping'];
  const data = [cats.transport || 0, cats.food || 0, cats.energy || 0, cats.shopping || 0];
  const colors = ['#185FA5', '#1D9E75', '#BA7517', '#993556'];

  pieChart = new Chart(ctx, {
    type: 'doughnut',
    data: { labels, datasets: [{ data, backgroundColor: colors, borderWidth: 0, hoverOffset: 4 }] },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: '60%',
      plugins: {
        legend: { display: false },
        tooltip: { callbacks: { label: ctx => ctx.label + ': ' + ctx.parsed.toFixed(1) + ' kg' } },
      },
    },
  });

  const legend = document.getElementById('pie-legend');
  const total = data.reduce((a, b) => a + b, 0);
  legend.innerHTML = labels.map((l, i) => `
    <div class="pie-legend-item">
      <div class="pie-swatch" style="background:${colors[i]}"></div>
      ${l} ${total > 0 ? Math.round((data[i] / total) * 100) + '%' : '0%'}
    </div>
  `).join('');
}

function renderMilestones(totalLogged, entries) {
  const days = uniqueDays(entries).length;
  const streak = calcStreak();
  const vegMeals = entries.filter(e => ['vegan-meal', 'vegetarian-meal'].includes(e.activityId)).length;
  const bikeTrips = entries.filter(e => e.activityId === 'bike').length;

  const milestones = [
    { icon: '🌱', name: 'First log', desc: 'Log your first activity', earned: state.log.length >= 1 },
    { icon: '📅', name: '7-day tracker', desc: 'Log on 7 different days', earned: days >= 7 },
    { icon: '🔥', name: '3-day streak', desc: 'Log 3 consecutive days', earned: streak >= 3 },
    { icon: '🥗', name: 'Plant pioneer', desc: 'Log 5 plant-based meals', earned: vegMeals >= 5 },
    { icon: '🚴', name: 'Pedal power', desc: 'Log 5 cycling trips', earned: bikeTrips >= 5 },
    { icon: '🏆', name: '30-day veteran', desc: 'Log on 30 different days', earned: days >= 30 },
    { icon: '🌍', name: 'Carbon reducer', desc: 'Log 100+ kg CO₂e saved vs average', earned: Math.max(0, GLOBAL_AVG_DAILY * days - totalLogged) >= 100 },
    { icon: '⚡', name: 'Consistent', desc: 'Keep a 7-day streak', earned: streak >= 7 },
  ];

  document.getElementById('milestones-list').innerHTML = milestones.map(m => `
    <div class="milestone ${m.earned ? 'earned' : 'locked'}">
      <div class="milestone-icon">${m.earned ? m.icon : '🔒'}</div>
      <div class="milestone-info">
        <div class="milestone-name">${m.name}</div>
        <div class="milestone-desc">${m.desc}</div>
      </div>
    </div>
  `).join('');
}

function renderStreakDots() {
  const dots = document.getElementById('streak-dots');
  const days = [];
  for (let i = 6; i >= 0; i--) days.push(offsetDate(-i));
  dots.innerHTML = days.map(d => {
    const has = state.log.some(e => e.date === d);
    return `<div class="streak-day ${has ? 'done' : 'empty'}" title="${d}"></div>`;
  }).join('');
}

function renderTopInsight(todayLog, cats) {
  const el = document.getElementById('top-insight');
  if (state.log.length < 3) {
    el.innerHTML = '<div class="insight-icon">💡</div><p>Log a few activities and we\'ll surface your biggest opportunity here.</p>';
    return;
  }
  const topCat = Object.entries(cats).sort((a, b) => b[1] - a[1])[0];
  const tips = {
    transport: '🚴 Swapping one car trip for cycling or transit saves ~2 kg CO₂e.',
    food: '🥗 Replacing one meat meal with a plant-based option saves 1–6 kg CO₂e.',
    energy: '💡 Lowering your thermostat by 1°C saves ~300 kg CO₂e per year.',
    shopping: '📦 Grouping deliveries into one order reduces packaging and transport emissions.',
  };
  const tip = tips[topCat[0]] || '🌱 Every logged action gets you closer to your goal.';
  el.innerHTML = `<div class="insight-icon" style="font-size:24px">${topCat[0] === 'transport' ? '🚴' : topCat[0] === 'food' ? '🥗' : topCat[0] === 'energy' ? '💡' : '📦'}</div><p>${tip}</p>`;
}

/* ── Security: sanitize user input before DOM insertion ── */
function sanitize(str) {
  if (str === null || str === undefined) return '';
  const div = document.createElement('div');
  div.textContent = String(str);
  return div.innerHTML;
}

/* ── Utility ── */
function todayStr() {
  return new Date().toISOString().split('T')[0];
}

function offsetDate(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().split('T')[0];
}

function sumCO2(entries) {
  return entries.reduce((sum, e) => sum + (e.co2e || 0), 0);
}

function catBreakdown(entries) {
  const cats = { transport: 0, food: 0, energy: 0, shopping: 0 };
  entries.forEach(e => { if (cats[e.category] !== undefined) cats[e.category] += e.co2e; });
  return cats;
}

function groupByDay(entries) {
  const g = {};
  entries.forEach(e => { if (!g[e.date]) g[e.date] = []; g[e.date].push(e); });
  return g;
}

function uniqueDays(entries) {
  return [...new Set(entries.map(e => e.date))];
}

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

function delta(current, previous) {
  const diff = current - previous;
  const sign = diff > 0 ? '+' : '';
  return sign + fmt1(diff) + ' kg';
}

function fmt1(n) { return (Math.round(n * 10) / 10).toFixed(1); }
function fmt2(n) { return (Math.round(n * 100) / 100).toFixed(2); }
function capitalize(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

function formatDateLabel(dateStr) {
  const d = new Date(dateStr + 'T00:00:00');
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const yesterday = new Date(today); yesterday.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return 'Today';
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
}

function formatShortDate(dateStr) {
  const d = new Date(dateStr + 'T00:00:00');
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

function setText(id, val) {
  const el = document.getElementById(id);
  if (el) el.textContent = val;
}

function setClass(id, cls) {
  const el = document.getElementById(id);
  if (el) el.className = cls;
}

function setStyle(id, prop, val) {
  const el = document.getElementById(id);
  if (el) el.style[prop] = val;
}

function updateSidebarUser() {
  const name = state.user.name || 'You';
  setText('sidebar-name', name);
  const av = document.getElementById('sidebar-avatar');
  if (av) av.textContent = name.charAt(0).toUpperCase();
}

function showToast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 2800);
}

function getNextAction(cats, meatMeals, carTrips, vegMeals, greenTrips) {
  const topCat = Object.entries(cats).sort((a, b) => b[1] - a[1])[0][0];
  if (topCat === 'transport' && carTrips > greenTrips) return 'Try swapping one car journey this week for public transport or cycling — it could save you 2–4 kg CO₂e per trip.';
  if (topCat === 'food' && meatMeals > vegMeals) return 'Swap one beef meal for a plant-based option. Beef produces up to 13× more CO₂e than a vegan equivalent per serving.';
  if (topCat === 'energy') return 'Check if your energy provider offers a renewable tariff — switching can cut your electricity emissions by up to 70%.';
  if (topCat === 'shopping') return 'Before your next purchase, ask: could this be borrowed, rented, or bought second-hand? Manufacturing accounts for the majority of product emissions.';
  return 'Keep logging daily — consistency is the foundation of a lower-carbon lifestyle.';
}

function buildDemoLog(today) {
  const entries = [];
  const addEntry = (daysAgo, cat, actId, qty, note) => {
    const activity = getActivity(cat, actId);
    if (!activity) return;
    const d = new Date(today);
    d.setDate(d.getDate() - daysAgo);
    const dateStr = d.toISOString().split('T')[0];
    entries.push({
      id: Date.now() + Math.random(),
      date: dateStr,
      category: cat,
      activityId: actId,
      activityName: activity.name,
      icon: activity.icon,
      quantity: qty,
      unit: activity.unit,
      co2e: +(activity.factor * qty).toFixed(3),
      note: note || '',
    });
  };

  addEntry(0, 'transport', 'car-petrol', 12, 'commute');
  addEntry(0, 'food', 'chicken-meal', 1, 'lunch');
  addEntry(0, 'food', 'vegan-meal', 1, 'dinner');
  addEntry(0, 'energy', 'electricity', 8, 'home');
  addEntry(1, 'transport', 'bus', 8, 'commute');
  addEntry(1, 'food', 'beef-meal', 1, 'lunch');
  addEntry(1, 'food', 'vegetarian-meal', 1, 'dinner');
  addEntry(1, 'energy', 'gas-heating', 12, 'heating');
  addEntry(2, 'transport', 'bike', 1, 'weekend ride');
  addEntry(2, 'food', 'vegan-meal', 2, 'meals');
  addEntry(2, 'energy', 'electricity', 6, '');
  addEntry(3, 'transport', 'car-petrol', 25, 'day trip');
  addEntry(3, 'food', 'chicken-meal', 1, '');
  addEntry(3, 'food', 'fish-meal', 1, 'dinner');
  addEntry(3, 'shopping', 'online-delivery', 2, 'groceries');
  addEntry(4, 'transport', 'train', 45, 'city trip');
  addEntry(4, 'food', 'beef-meal', 1, 'restaurant');
  addEntry(4, 'food', 'vegan-meal', 1, 'breakfast');
  addEntry(4, 'energy', 'electricity', 10, '');
  addEntry(5, 'transport', 'car-petrol', 12, 'commute');
  addEntry(5, 'food', 'vegetarian-meal', 2, 'meals');
  addEntry(5, 'energy', 'gas-heating', 10, '');
  addEntry(5, 'shopping', 'clothing-item', 1, 't-shirt');
  addEntry(6, 'transport', 'bike', 1, 'errand');
  addEntry(6, 'food', 'chicken-meal', 1, 'lunch');
  addEntry(6, 'food', 'vegan-meal', 1, 'dinner');
  addEntry(6, 'energy', 'electricity', 7, '');
  addEntry(10, 'transport', 'car-petrol', 30, 'weekend');
  addEntry(10, 'food', 'lamb-meal', 1, 'Sunday roast');
  addEntry(11, 'transport', 'bus', 12, 'commute');
  addEntry(12, 'shopping', 'smartphone', 1, 'upgrade');
  addEntry(14, 'transport', 'flight-short', 800, 'city break');
  addEntry(20, 'food', 'beef-meal', 1, 'barbecue');
  addEntry(21, 'food', 'vegan-meal', 3, 'meal prep');
  addEntry(25, 'energy', 'tumble-dryer', 3, 'laundry');
  addEntry(28, 'transport', 'car-petrol', 15, 'errand');

  return entries;
}

/* ── Onboarding custom goal toggle ── */
document.querySelectorAll('input[name="goal"]').forEach(radio => {
  radio.addEventListener('change', () => {
    const customInput = document.getElementById('ob-custom-goal');
    customInput.style.display = radio.value === 'custom' ? 'block' : 'none';
  });
});

/* ── Qty input live preview ── */
document.getElementById('log-qty') && document.getElementById('log-qty').addEventListener('input', () => App.updateCO2Preview());

/* ── Init ── */
load();
if (state.user.name) {
  App.goTo('app');
  App.showView('dashboard');
} else {
  App.goTo('landing');
}
