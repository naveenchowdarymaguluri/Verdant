/* ── Verdant Test Suite ── */

const T = {
  passed: 0, failed: 0, tests: [], currentSection: '',
  section(name) { this.currentSection = name; },
  run(name, fn) {
    try {
      fn();
      this.passed++;
      this.tests.push({ name, ok: true, section: this.currentSection });
    } catch(e) {
      this.failed++;
      this.tests.push({ name, ok: false, err: e.message, section: this.currentSection });
    }
  },
  eq(a, b, msg)       { if (a !== b) throw new Error(msg || `Expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`); },
  approx(a, b, tol, msg) { if (Math.abs(a - b) > (tol || 0.001)) throw new Error(msg || `Expected ~${b}, got ${a}`); },
  ok(cond, msg)       { if (!cond) throw new Error(msg || 'Assertion failed'); },
  notOk(cond, msg)    { if (cond)  throw new Error(msg || 'Expected falsy'); },
  gt(a, b, msg)       { if (a <= b) throw new Error(msg || `Expected ${a} > ${b}`); },
  lt(a, b, msg)       { if (a >= b) throw new Error(msg || `Expected ${a} < ${b}`); },
};

/* ── Pure utility functions (mirrored from app.js for isolated testing) ── */

const fmt1 = n => (Math.round(n * 10) / 10).toFixed(1);
const fmt2 = n => (Math.round(n * 100) / 100).toFixed(2);
const sumCO2 = entries => entries.reduce((s, e) => s + (e.co2e || 0), 0);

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

function sanitize(str) {
  if (str === null || str === undefined) return '';
  const div = document.createElement('div');
  div.textContent = String(str);
  return div.innerHTML;
}

function calcCO2(category, activityId, quantity) {
  const activity = getActivity(category, activityId);
  if (!activity) throw new Error(`Activity not found: ${category}/${activityId}`);
  return +(activity.factor * quantity).toFixed(3);
}

function validateQuantity(val) {
  const n = parseFloat(val);
  return !isNaN(n) && n > 0 && n < 100000;
}

function validateGoal(val) {
  const n = parseFloat(val);
  return !isNaN(n) && n >= 1 && n <= 50;
}

/* ════════════════════════════════════════
   SECTION 1: Transport emission factors
════════════════════════════════════════ */
T.section('Transport emission factors');

T.run('Petrol car: 10 km = 2.1 kg CO₂e', () =>
  T.approx(calcCO2('transport', 'car-petrol', 10), 2.1, 0.01));

T.run('Petrol car: 0 km = 0 kg', () =>
  T.approx(calcCO2('transport', 'car-petrol', 0), 0));

T.run('Diesel car emits less than petrol per km', () =>
  T.lt(calcCO2('transport', 'car-diesel', 1), calcCO2('transport', 'car-petrol', 1)));

T.run('Electric car emits less than diesel per km', () =>
  T.lt(calcCO2('transport', 'car-ev', 1), calcCO2('transport', 'car-diesel', 1)));

T.run('Cycling: 0 kg (zero emission)', () =>
  T.eq(calcCO2('transport', 'bike', 1), 0));

T.run('Walking: 0 kg (zero emission)', () =>
  T.eq(calcCO2('transport', 'walk', 1), 0));

T.run('Train emits less than bus per km', () =>
  T.lt(calcCO2('transport', 'train', 1), calcCO2('transport', 'bus', 1)));

T.run('Metro emits less than train per km', () =>
  T.lt(calcCO2('transport', 'metro', 1), calcCO2('transport', 'train', 1)));

T.run('Distance scales linearly: 100 km = 10× 10 km', () =>
  T.approx(calcCO2('transport', 'car-petrol', 100), calcCO2('transport', 'car-petrol', 10) * 10, 0.01));

T.run('Long-haul flight emits less per km than short-haul', () =>
  T.lt(calcCO2('transport', 'flight-long', 1), calcCO2('transport', 'flight-short', 1)));

/* ════════════════════════════════════════
   SECTION 2: Food emission factors
════════════════════════════════════════ */
T.section('Food emission factors');

T.run('Beef meal: 6.6 kg CO₂e', () =>
  T.approx(calcCO2('food', 'beef-meal', 1), 6.6, 0.01));

T.run('Vegan meal: 0.5 kg CO₂e', () =>
  T.approx(calcCO2('food', 'vegan-meal', 1), 0.5, 0.01));

T.run('Beef > lamb > pork > chicken > fish > vegetarian > vegan', () => {
  const order = ['beef-meal','lamb-meal','pork-meal','chicken-meal','fish-meal','vegetarian-meal','vegan-meal'];
  for (let i = 0; i < order.length - 1; i++) {
    T.gt(calcCO2('food', order[i], 1), calcCO2('food', order[i+1], 1),
      `${order[i]} should emit more than ${order[i+1]}`);
  }
});

T.run('2 beef meals = 2× single meal', () =>
  T.approx(calcCO2('food', 'beef-meal', 2), calcCO2('food', 'beef-meal', 1) * 2, 0.01));

T.run('0.5 meal = half single meal', () =>
  T.approx(calcCO2('food', 'chicken-meal', 0.5), calcCO2('food', 'chicken-meal', 1) / 2, 0.01));

T.run('Coffee has non-zero emissions', () =>
  T.gt(calcCO2('food', 'coffee', 1), 0));

/* ════════════════════════════════════════
   SECTION 3: Energy emission factors
════════════════════════════════════════ */
T.section('Energy emission factors');

T.run('Electricity 10 kWh ≈ 2.33 kg CO₂e', () =>
  T.approx(calcCO2('energy', 'electricity', 10), 2.33, 0.01));

T.run('Solar generation returns negative value (offset)', () =>
  T.lt(calcCO2('energy', 'solar', 10), 0));

T.run('Gas heating has positive emissions', () =>
  T.gt(calcCO2('energy', 'gas-heating', 1), 0));

T.run('Tumble dryer emits more than dishwasher per cycle', () =>
  T.gt(calcCO2('energy', 'tumble-dryer', 1), calcCO2('energy', 'dishwasher', 1)));

T.run('AC cooling per hour is positive', () =>
  T.gt(calcCO2('energy', 'ac-cooling', 1), 0));

/* ════════════════════════════════════════
   SECTION 4: Shopping emission factors
════════════════════════════════════════ */
T.section('Shopping emission factors');

T.run('Smartphone: 70 kg CO₂e', () =>
  T.approx(calcCO2('shopping', 'smartphone', 1), 70, 0.01));

T.run('Laptop emits more than smartphone', () =>
  T.gt(calcCO2('shopping', 'laptop', 1), calcCO2('shopping', 'smartphone', 1)));

T.run('TV emits more than laptop', () =>
  T.gt(calcCO2('shopping', 'tv', 1), calcCO2('shopping', 'laptop', 1)));

T.run('Online delivery: 0.5 kg per package', () =>
  T.approx(calcCO2('shopping', 'online-delivery', 1), 0.5, 0.01));

T.run('Shoes emit more than a book', () =>
  T.gt(calcCO2('shopping', 'shoes', 1), calcCO2('shopping', 'book', 1)));

/* ════════════════════════════════════════
   SECTION 5: sumCO2 utility
════════════════════════════════════════ */
T.section('sumCO2 utility');

T.run('Empty array returns 0', () =>
  T.eq(sumCO2([]), 0));

T.run('Sums co2e values correctly', () =>
  T.approx(sumCO2([{ co2e: 1.5 }, { co2e: 2.5 }]), 4.0));

T.run('Handles missing co2e field (treats as 0)', () =>
  T.approx(sumCO2([{ co2e: 1.0 }, {}]), 1.0));

T.run('Handles negative values (solar offset)', () =>
  T.approx(sumCO2([{ co2e: 5.0 }, { co2e: -1.8 }]), 3.2, 0.01));

T.run('Single entry returns that entry value', () =>
  T.approx(sumCO2([{ co2e: 3.14 }]), 3.14, 0.001));

T.run('Large log sums correctly', () => {
  const entries = Array.from({ length: 100 }, (_, i) => ({ co2e: 1.0 }));
  T.eq(sumCO2(entries), 100);
});

/* ════════════════════════════════════════
   SECTION 6: fmt1 / fmt2 formatting
════════════════════════════════════════ */
T.section('Formatting utilities');

T.run('fmt1: 3.14159 → "3.1"', () => T.eq(fmt1(3.14159), '3.1'));
T.run('fmt1: 0 → "0.0"', ()      => T.eq(fmt1(0), '0.0'));
T.run('fmt1: 5 → "5.0"', ()      => T.eq(fmt1(5), '5.0'));
T.run('fmt1: 9.95 rounds up to "10.0"', () => T.eq(fmt1(9.95), '10.0'));
T.run('fmt1: negative value', ()  => T.eq(fmt1(-1.5), '-1.5'));

T.run('fmt2: 3.14159 → "3.14"',  () => T.eq(fmt2(3.14159), '3.14'));
T.run('fmt2: 0 → "0.00"',        () => T.eq(fmt2(0), '0.00'));
T.run('fmt2: 1.1 → "1.10"',      () => T.eq(fmt2(1.1), '1.10'));
T.run('fmt2: 0.005 rounds up',   () => T.eq(fmt2(0.005), '0.01'));

/* ════════════════════════════════════════
   SECTION 7: catBreakdown utility
════════════════════════════════════════ */
T.section('Category breakdown utility');

T.run('Groups entries by category', () => {
  const entries = [
    { category: 'transport', co2e: 2.1 },
    { category: 'food',      co2e: 1.8 },
    { category: 'transport', co2e: 0.5 },
  ];
  const b = catBreakdown(entries);
  T.approx(b.transport, 2.6, 0.01);
  T.approx(b.food, 1.8, 0.01);
  T.eq(b.energy, 0);
  T.eq(b.shopping, 0);
});

T.run('Empty log returns zeroes for all categories', () => {
  const b = catBreakdown([]);
  T.eq(b.transport + b.food + b.energy + b.shopping, 0);
});

T.run('Unknown category is ignored', () => {
  const b = catBreakdown([{ category: 'unknown', co2e: 999 }]);
  T.eq(b.transport + b.food + b.energy + b.shopping, 0);
});

T.run('All 4 categories tracked', () => {
  const entries = ['transport','food','energy','shopping'].map(cat => ({ category: cat, co2e: 1 }));
  const b = catBreakdown(entries);
  T.eq(b.transport, 1); T.eq(b.food, 1); T.eq(b.energy, 1); T.eq(b.shopping, 1);
});

/* ════════════════════════════════════════
   SECTION 8: groupByDay utility
════════════════════════════════════════ */
T.section('Group-by-day utility');

T.run('Groups entries by date', () => {
  const entries = [
    { date: '2024-01-01', co2e: 1 },
    { date: '2024-01-01', co2e: 2 },
    { date: '2024-01-02', co2e: 3 },
  ];
  const g = groupByDay(entries);
  T.eq(g['2024-01-01'].length, 2);
  T.eq(g['2024-01-02'].length, 1);
});

T.run('Empty array returns empty object', () =>
  T.eq(Object.keys(groupByDay([])).length, 0));

T.run('Single entry creates one group', () => {
  const g = groupByDay([{ date: '2024-06-01', co2e: 5 }]);
  T.eq(Object.keys(g).length, 1);
  T.eq(g['2024-06-01'].length, 1);
});

/* ════════════════════════════════════════
   SECTION 9: uniqueDays utility
════════════════════════════════════════ */
T.section('Unique days utility');

T.run('Returns unique dates only', () => {
  const entries = [
    { date: '2024-01-01' }, { date: '2024-01-01' }, { date: '2024-01-02' }
  ];
  T.eq(uniqueDays(entries).length, 2);
});

T.run('Empty array returns empty list', () =>
  T.eq(uniqueDays([]).length, 0));

T.run('All same date = 1 unique day', () => {
  const entries = Array(10).fill({ date: '2024-01-01' });
  T.eq(uniqueDays(entries).length, 1);
});

/* ════════════════════════════════════════
   SECTION 10: EMISSIONS data integrity
════════════════════════════════════════ */
T.section('EMISSIONS data integrity');

T.run('All 4 categories exist', () => {
  T.ok(EMISSIONS.transport, 'transport missing');
  T.ok(EMISSIONS.food,      'food missing');
  T.ok(EMISSIONS.energy,    'energy missing');
  T.ok(EMISSIONS.shopping,  'shopping missing');
});

T.run('Each category has at least 5 activities', () => {
  Object.entries(EMISSIONS).forEach(([cat, acts]) =>
    T.ok(acts.length >= 5, `${cat} has only ${acts.length} activities`));
});

T.run('All activities have required fields (id, name, icon, factor, unit)', () => {
  Object.entries(EMISSIONS).forEach(([cat, acts]) => {
    acts.forEach(a => {
      T.ok(a.id,                      `${cat}: activity missing id`);
      T.ok(a.name,                    `${a.id}: missing name`);
      T.ok(a.icon,                    `${a.id}: missing icon`);
      T.ok(typeof a.factor === 'number', `${a.id}: factor not a number`);
      T.ok(a.unit,                    `${a.id}: missing unit`);
    });
  });
});

T.run('All activity ids are unique within their category', () => {
  Object.entries(EMISSIONS).forEach(([cat, acts]) => {
    const ids = acts.map(a => a.id);
    const unique = new Set(ids);
    T.eq(ids.length, unique.size, `${cat} has duplicate activity ids`);
  });
});

T.run('No activity factor is NaN', () => {
  Object.values(EMISSIONS).flat().forEach(a =>
    T.ok(!isNaN(a.factor), `${a.id} has NaN factor`));
});

T.run('Transport has car-petrol, bike, and train', () => {
  const ids = EMISSIONS.transport.map(a => a.id);
  T.ok(ids.includes('car-petrol'), 'car-petrol missing');
  T.ok(ids.includes('bike'),       'bike missing');
  T.ok(ids.includes('train'),      'train missing');
});

T.run('Food has beef-meal and vegan-meal', () => {
  const ids = EMISSIONS.food.map(a => a.id);
  T.ok(ids.includes('beef-meal'),  'beef-meal missing');
  T.ok(ids.includes('vegan-meal'), 'vegan-meal missing');
});

/* ════════════════════════════════════════
   SECTION 11: getActivity lookup
════════════════════════════════════════ */
T.section('getActivity lookup');

T.run('Returns correct activity object', () => {
  const a = getActivity('transport', 'car-petrol');
  T.ok(a !== undefined,      'activity not found');
  T.eq(a.name, 'Petrol car');
  T.approx(a.factor, 0.21, 0.001);
});

T.run('Returns undefined for invalid activity id', () =>
  T.eq(getActivity('transport', 'nonexistent'), undefined));

T.run('Returns undefined for invalid category', () =>
  T.eq(getActivity('invalid', 'car-petrol'), undefined));

T.run('Returns undefined for both invalid', () =>
  T.eq(getActivity('x', 'y'), undefined));

T.run('Can retrieve activity from every category', () => {
  T.ok(getActivity('transport', 'bus'));
  T.ok(getActivity('food', 'vegan-meal'));
  T.ok(getActivity('energy', 'electricity'));
  T.ok(getActivity('shopping', 'smartphone'));
});

/* ════════════════════════════════════════
   SECTION 12: getEquivalent descriptions
════════════════════════════════════════ */
T.section('Emission equivalents');

T.run('Returns a non-empty string for any positive value', () => {
  [0.1, 1, 5, 15, 60, 300].forEach(kg => {
    const eq = getEquivalent(kg);
    T.ok(typeof eq === 'string' && eq.length > 0, `No equivalent for ${kg} kg`);
  });
});

T.run('Very small value returns laptop/streaming description', () =>
  T.ok(getEquivalent(0.3).length > 0));

T.run('Large value returns a valid string', () =>
  T.ok(getEquivalent(1000).length > 0));

/* ════════════════════════════════════════
   SECTION 13: XSS sanitization
════════════════════════════════════════ */
T.section('XSS sanitization');

T.run('Strips <script> tags', () => {
  const result = sanitize('<script>alert("xss")</script>');
  T.ok(!result.includes('<script'), 'script tag not sanitized');
});

T.run('Encodes < and > as HTML entities', () => {
  const result = sanitize('<b>bold</b>');
  T.ok(result.includes('&lt;'), '< not encoded');
  T.ok(result.includes('&gt;'), '> not encoded');
});

T.run('Encodes & as &amp;', () => {
  T.ok(sanitize('A & B').includes('&amp;'));
});

T.run('Strips onclick injection attempt', () => {
  const result = sanitize('<img src=x onerror=alert(1)>');
  T.ok(!result.includes('onerror'), 'onerror not stripped');
});

T.run('Empty string returns empty string', () => T.eq(sanitize(''), ''));
T.run('null returns empty string',      () => T.eq(sanitize(null), ''));
T.run('undefined returns empty string', () => T.eq(sanitize(undefined), ''));
T.run('Normal text passes through unchanged', () => T.eq(sanitize('Hello world'), 'Hello world'));
T.run('Numbers converted to string safely', () => T.eq(sanitize(42), '42'));

/* ════════════════════════════════════════
   SECTION 14: Input validation
════════════════════════════════════════ */
T.section('Input validation');

T.run('Valid quantity: 1 passes',        () => T.ok(validateQuantity(1)));
T.run('Valid quantity: 0.5 passes',      () => T.ok(validateQuantity(0.5)));
T.run('Valid quantity: 999 passes',      () => T.ok(validateQuantity(999)));
T.run('Invalid quantity: 0 fails',       () => T.notOk(validateQuantity(0)));
T.run('Invalid quantity: -1 fails',      () => T.notOk(validateQuantity(-1)));
T.run('Invalid quantity: empty fails',   () => T.notOk(validateQuantity('')));
T.run('Invalid quantity: text fails',    () => T.notOk(validateQuantity('abc')));
T.run('Invalid quantity: 100001 fails',  () => T.notOk(validateQuantity(100001)));

T.run('Valid goal: 8 passes',    () => T.ok(validateGoal(8)));
T.run('Valid goal: 10 passes',   () => T.ok(validateGoal(10)));
T.run('Invalid goal: 0 fails',   () => T.notOk(validateGoal(0)));
T.run('Invalid goal: 51 fails',  () => T.notOk(validateGoal(51)));
T.run('Invalid goal: -5 fails',  () => T.notOk(validateGoal(-5)));

/* ════════════════════════════════════════
   SECTION 15: Edge cases
════════════════════════════════════════ */
T.section('Edge cases');

T.run('Very large distance: 10,000 km still scales linearly', () =>
  T.approx(calcCO2('transport', 'car-petrol', 10000), 2100, 0.1));

T.run('EV always beats petrol at any distance', () => {
  [1, 10, 100, 1000].forEach(km =>
    T.lt(calcCO2('transport', 'car-ev', km), calcCO2('transport', 'car-petrol', km),
      `EV not less than petrol at ${km} km`));
});

T.run('catBreakdown with 1000 entries is correct', () => {
  const entries = Array.from({ length: 1000 }, (_, i) => ({
    category: ['transport','food','energy','shopping'][i % 4],
    co2e: 1
  }));
  const b = catBreakdown(entries);
  T.eq(b.transport + b.food + b.energy + b.shopping, 1000);
});

T.run('sumCO2 matches manual sum for known set', () => {
  const entries = [
    { co2e: calcCO2('transport', 'car-petrol', 10) },
    { co2e: calcCO2('food', 'beef-meal', 1) },
    { co2e: calcCO2('energy', 'electricity', 5) },
  ];
  T.approx(sumCO2(entries), 2.1 + 6.6 + (0.233 * 5), 0.05);
});

T.run('Switching from beef to vegan saves > 6 kg per meal', () => {
  const saved = calcCO2('food', 'beef-meal', 1) - calcCO2('food', 'vegan-meal', 1);
  T.gt(saved, 6);
});

/* ════════════════════════════════════════
   Render results to DOM
════════════════════════════════════════ */
window.addEventListener('load', () => {
  const pct = Math.round((T.passed / (T.passed + T.failed)) * 100);
  const allPass = T.failed === 0;

  document.getElementById('test-summary').innerHTML = `
    <div class="summary ${allPass ? 'all-pass' : 'has-fail'}">
      <div>
        <div class="summary-big">${T.passed} / ${T.passed + T.failed}</div>
        <div class="summary-sub">tests passed (${pct}%)</div>
        <div class="summary-detail">${T.failed} failed · ${T.passed} passed</div>
      </div>
    </div>`;

  const sections = [...new Set(T.tests.map(t => t.section))];
  document.getElementById('test-results').innerHTML = sections.map(sec => {
    const secTests = T.tests.filter(t => t.section === sec);
    const secPassed = secTests.filter(t => t.ok).length;
    return `
      <div class="section-title">${sec} — ${secPassed}/${secTests.length}</div>
      ${secTests.map((t, i) => `
        <div class="test-row ${t.ok ? 'pass' : 'fail'}">
          <span class="test-icon">${t.ok ? '✓' : '✗'}</span>
          <span class="test-name">${t.name}
            ${!t.ok ? `<span class="test-err">${t.err}</span>` : ''}
          </span>
        </div>`).join('')}`;
  }).join('');
});
