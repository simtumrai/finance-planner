/**
 * Personal Finance & Sinking Fund Planner - Frontend SPA + PWA
 */

const STORAGE_KEYS = {
  API_URL: 'finplan_gas_api_url',
  CACHE_DATA: 'finplan_cached_data',
  THEME: 'finplan_theme',
  VIEW_MODE: 'finplan_view_mode',
  ONESIGNAL_APP_ID: 'finplan_onesignal_app_id'
};

const TYPE_LABELS = {
  UNIT: 'เป้าหมายตามหน่วย',
  DUE_DATE: 'มีวันครบกำหนด',
  MONTHLY: 'รายจ่ายประจำเดือน'
};

const DEMO_DATA = {
  categories: [
    { id: 'cat_edu', name: 'การศึกษา', color_hex: '#6366f1', icon: '🎓' },
    { id: 'cat_bill', name: 'บิลและสาธารณูปโภค', color_hex: '#0ea5e9', icon: '⚡' },
    { id: 'cat_personal', name: 'ของใช้ส่วนตัว', color_hex: '#ec4899', icon: '🧴' },
    { id: 'cat_invest', name: 'การลงทุน/ออม', color_hex: '#10b981', icon: '📈' }
  ],
  plans: [
    {
      id: 'demo_1',
      name: 'ค่าเทอม ป.โท (4 วิชา/ปี)',
      type: 'UNIT',
      category_id: 'cat_edu',
      unit_price: 4500,
      quantity: 4,
      target_amount: 18000,
      saved_amount: 3000,
      due_date: '',
      cycle_months: 12,
      status: 'ACTIVE',
      created_at: new Date().toISOString()
    },
    {
      id: 'demo_2',
      name: 'ค่าอินเทอร์เน็ตรายปี',
      type: 'DUE_DATE',
      category_id: 'cat_bill',
      unit_price: 0,
      quantity: 1,
      target_amount: 2800,
      saved_amount: 1400,
      due_date: getNextFeb3Iso(),
      cycle_months: 12,
      status: 'ACTIVE',
      created_at: new Date().toISOString()
    },
    {
      id: 'demo_3',
      name: 'ค่าสบู่ / ของใช้ส่วนตัว',
      type: 'MONTHLY',
      category_id: 'cat_personal',
      unit_price: 0,
      quantity: 1,
      target_amount: 200,
      saved_amount: 0,
      due_date: '',
      cycle_months: 1,
      status: 'ACTIVE',
      created_at: new Date().toISOString()
    }
  ],
  transactions: [],
  incomes: [
    {
      id: 'demo_inc_1',
      month_key: getCurrentMonthKey(),
      source_name: 'เงินเดือนประจำ (ตัวอย่าง)',
      amount: 30000,
      timestamp: new Date().toISOString()
    }
  ],
  settings: {
    line_enabled: 'false',
    line_channel_token: '',
    line_user_id: '',
    email_enabled: 'false',
    email_address: '',
    calendar_enabled: 'false',
    calendar_id: 'primary',
    onesignal_enabled: 'false',
    onesignal_app_id: '',
    onesignal_rest_key: '',
    monthly_notify_day: '1',
    advance_notify_days: '7,3,0'
  }
};

const state = {
  apiUrl: localStorage.getItem(STORAGE_KEYS.API_URL) || '',
  currentMonth: getCurrentMonthKey(),
  activeTab: 'dashboard',
  viewMode: localStorage.getItem(STORAGE_KEYS.VIEW_MODE) || 'card',
  data: loadCachedData(),
  charts: { category: null, type: null },
  oneSignalInitialized: false
};

// ============================================================
// INITIALIZATION
// ============================================================

document.addEventListener('DOMContentLoaded', () => {
  initTheme();
  initServiceWorker();
  bindEvents();

  const monthPicker = document.getElementById('monthPicker');
  monthPicker.value = state.currentMonth;
  document.getElementById('inputApiUrl').value = state.apiUrl;

  updateViewToggleUI();
  renderAll();

  if (state.apiUrl) {
    document.getElementById('setupBanner').classList.add('hidden');
    syncFromServer(false);
  } else {
    document.getElementById('setupBanner').classList.remove('hidden');
    document.getElementById('syncStatusText').textContent = 'โหมดตัวอย่าง (ยังไม่เชื่อม API)';
  }

  const cachedOsAppId = localStorage.getItem(STORAGE_KEYS.ONESIGNAL_APP_ID) || state.data.settings?.onesignal_app_id;
  if (cachedOsAppId) {
    initOneSignal(cachedOsAppId);
  }
});

function loadCachedData() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.CACHE_DATA);
    if (raw) return JSON.parse(raw);
  } catch (e) {
    console.warn('Cache parse error:', e);
  }
  return structuredClone(DEMO_DATA);
}

function saveCacheData() {
  try {
    localStorage.setItem(STORAGE_KEYS.CACHE_DATA, JSON.stringify(state.data));
  } catch (e) {
    console.warn('Cache save error:', e);
  }
}

function getCurrentMonthKey() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

function getNextFeb3Iso() {
  const now = new Date();
  const year = (now.getMonth() > 1 || (now.getMonth() === 1 && now.getDate() > 3))
    ? now.getFullYear() + 1
    : now.getFullYear();
  return `${year}-02-03`;
}

// ============================================================
// PWA SERVICE WORKER & ONESIGNAL
// ============================================================

function initServiceWorker() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch((err) => {
      console.warn('SW registration failed:', err);
    });
  }
}

function initOneSignal(appId) {
  if (!appId || state.oneSignalInitialized) return;
  window.OneSignalDeferred = window.OneSignalDeferred || [];
  window.OneSignalDeferred.push(async function (OneSignal) {
    try {
      await OneSignal.init({
        appId: appId,
        serviceWorkerPath: 'sw.js',
        serviceWorkerParam: { scope: './' },
        allowLocalhostAsSecureOrigin: true
      });
      state.oneSignalInitialized = true;
    } catch (err) {
      console.warn('OneSignal init warning:', err);
    }
  });
}

async function subscribeWebPush() {
  const appId = document.getElementById('setOsAppId').value.trim();
  if (!appId) {
    showToast('กรุณากรอก OneSignal App ID ก่อนเปิดรับแจ้งเตือน', 'error');
    return;
  }
  localStorage.setItem(STORAGE_KEYS.ONESIGNAL_APP_ID, appId);
  initOneSignal(appId);

  window.OneSignalDeferred = window.OneSignalDeferred || [];
  window.OneSignalDeferred.push(async function (OneSignal) {
    try {
      await OneSignal.Notifications.requestPermission();
      if (OneSignal.User && OneSignal.User.PushSubscription) {
        await OneSignal.User.PushSubscription.optIn();
      }
      showToast('เปิดรับ Web Push บนอุปกรณ์นี้เรียบร้อยแล้ว', 'success');
    } catch (err) {
      showToast('ไม่สามารถเปิดรับแจ้งเตือนได้: ' + err.message, 'error');
    }
  });
}

// ============================================================
// THEME (AUTO + MANUAL TOGGLE)
// ============================================================

function initTheme() {
  const saved = localStorage.getItem(STORAGE_KEYS.THEME);
  if (saved === 'dark' || saved === 'light') {
    document.documentElement.setAttribute('data-theme', saved);
  }
  updateThemeIcon();

  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if (!localStorage.getItem(STORAGE_KEYS.THEME)) {
      updateThemeIcon();
      renderCharts();
    }
  });
}

function isDarkMode() {
  const attr = document.documentElement.getAttribute('data-theme');
  if (attr === 'dark') return true;
  if (attr === 'light') return false;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function toggleTheme() {
  const next = isDarkMode() ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', next);
  localStorage.setItem(STORAGE_KEYS.THEME, next);
  updateThemeIcon();
  renderCharts();
}

function updateThemeIcon() {
  document.getElementById('themeIcon').textContent = isDarkMode() ? '☀️' : '🌙';
}

// ============================================================
// CORS-SAFE GAS API CLIENT
// ============================================================

async function apiPost(action, payload = {}, showLoader = true) {
  if (!state.apiUrl) {
    return handleLocalFallback(action, payload);
  }

  if (showLoader) setLoading(true);
  try {
    const res = await fetch(state.apiUrl, {
      method: 'POST',
      redirect: 'follow',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action, payload })
    });

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }

    const json = await res.json();
    if (!json.ok) {
      throw new Error(json.error || 'เกิดข้อผิดพลาดจาก Apps Script');
    }

    if (json.data && json.data.plans) {
      state.data = json.data;
      saveCacheData();
    }
    document.getElementById('syncStatusText').textContent =
      'ซิงค์ล่าสุด ' + new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' });
    return json.data;
  } catch (err) {
    showToast('เชื่อมต่อ API ไม่สำเร็จ: ' + err.message, 'error');
    throw err;
  } finally {
    if (showLoader) setLoading(false);
  }
}

async function syncFromServer(showLoader = true) {
  if (!state.apiUrl) {
    showToast('กรุณาใส่ Web App URL ในหน้าตั้งค่าก่อนซิงค์', 'info');
    return;
  }
  try {
    await apiPost('getAll', {}, showLoader);
    renderAll();
    const osAppId = state.data.settings?.onesignal_app_id;
    if (osAppId) {
      localStorage.setItem(STORAGE_KEYS.ONESIGNAL_APP_ID, osAppId);
      initOneSignal(osAppId);
    }
    if (showLoader) showToast('ซิงค์ข้อมูลจาก Google Sheets สำเร็จ', 'success');
  } catch (e) {
    // แสดง toast ไปแล้วใน apiPost
  }
}

// Fallback สำหรับทดลองใช้งานในเครื่องก่อนตั้งค่า GAS URL
function handleLocalFallback(action, payload) {
  const genId = (p) => `${p}_${Date.now().toString(36)}`;
  if (action === 'savePlan') {
    const target = payload.type === 'UNIT'
      ? Number(payload.unit_price || 0) * Number(payload.quantity || 1)
      : Number(payload.target_amount || 0);
    const obj = {
      ...payload,
      id: payload.id || genId('plan'),
      target_amount: target,
      saved_amount: Number(payload.saved_amount || 0),
      status: 'ACTIVE',
      created_at: payload.created_at || new Date().toISOString()
    };
    const idx = state.data.plans.findIndex((x) => x.id === obj.id);
    if (idx >= 0) state.data.plans[idx] = obj;
    else state.data.plans.push(obj);
  } else if (action === 'deletePlan') {
    state.data.plans = state.data.plans.filter((x) => x.id !== payload.id);
  } else if (action === 'recordSave') {
    const plan = state.data.plans.find((x) => x.id === payload.plan_id);
    if (plan) {
      state.data.transactions.push({
        id: genId('tx'),
        plan_id: plan.id,
        month_key: payload.month_key,
        amount: Number(payload.amount),
        action_type: 'SAVE',
        note: payload.note || '',
        timestamp: new Date().toISOString()
      });
      if (plan.type === 'UNIT' || plan.type === 'DUE_DATE') {
        plan.saved_amount = Number(plan.saved_amount || 0) + Number(payload.amount);
      }
    }
  } else if (action === 'payCycle') {
    const plan = state.data.plans.find((x) => x.id === payload.plan_id);
    if (plan) {
      state.data.transactions.push({
        id: genId('tx'),
        plan_id: plan.id,
        month_key: payload.month_key,
        amount: Number(payload.amount || plan.target_amount),
        action_type: 'PAY_CYCLE',
        note: payload.note || 'ชำระแล้ว / ปิดรอบ',
        timestamp: new Date().toISOString()
      });
      if (plan.due_date) {
        const addM = plan.type === 'DUE_DATE' ? 12 : (Number(plan.cycle_months) || 12);
        plan.due_date = addMonthsIso(plan.due_date, addM);
      }
      plan.saved_amount = 0;
      if (plan.type === 'DUE_DATE') plan.cycle_months = 12;
    }
  } else if (action === 'deleteTransaction') {
    const tx = state.data.transactions.find((t) => t.id === payload.id);
    state.data.transactions = state.data.transactions.filter((t) => t.id !== payload.id);
    if (tx && tx.action_type === 'SAVE') {
      const plan = state.data.plans.find((p) => p.id === tx.plan_id);
      if (plan && (plan.type === 'UNIT' || plan.type === 'DUE_DATE')) {
        plan.saved_amount = Math.max(0, Number(plan.saved_amount || 0) - Number(tx.amount || 0));
      }
    }
  } else if (action === 'saveIncome') {
    const obj = { ...payload, id: payload.id || genId('inc'), timestamp: new Date().toISOString() };
    const idx = state.data.incomes.findIndex((i) => i.id === obj.id);
    if (idx >= 0) state.data.incomes[idx] = obj;
    else state.data.incomes.push(obj);
  } else if (action === 'deleteIncome') {
    state.data.incomes = state.data.incomes.filter((i) => i.id !== payload.id);
  } else if (action === 'saveCategory') {
    const obj = { ...payload, id: payload.id || genId('cat') };
    const idx = state.data.categories.findIndex((c) => c.id === obj.id);
    if (idx >= 0) state.data.categories[idx] = obj;
    else state.data.categories.push(obj);
  } else if (action === 'deleteCategory') {
    state.data.categories = state.data.categories.filter((c) => c.id !== payload.id);
  } else if (action === 'saveSettings') {
    state.data.settings = { ...state.data.settings, ...payload };
  } else if (action === 'testNotification' || action === 'syncCalendar') {
    showToast('ต้องเชื่อมต่อ Google Apps Script Web App URL ก่อนใช้งานฟีเจอร์นี้', 'error');
    return Promise.reject(new Error('No API URL'));
  }
  saveCacheData();
  return Promise.resolve(state.data);
}

// ============================================================
// CORE FINANCIAL CALCULATIONS (3 PLAN TYPES)
// ============================================================

function addMonthsIso(isoDate, monthsToAdd) {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, (m - 1) + monthsToAdd, d);
  if (dt.getDate() !== d) dt.setDate(0);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

function getRemainingMonths(monthKey, dueDateStr) {
  if (!dueDateStr) return 12;
  const [my, mm] = monthKey.split('-').map(Number);
  const [dy, dm] = dueDateStr.split('-').map(Number);
  const diff = (dy - my) * 12 + (dm - mm);
  return Math.max(1, diff);
}

function getDaysUntilDue(dueDateStr) {
  if (!dueDateStr) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const [y, m, d] = dueDateStr.split('-').map(Number);
  const due = new Date(y, m - 1, d);
  return Math.round((due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

function computePlanMetrics(plan, monthKey = state.currentMonth) {
  const unitPrice = Number(plan.unit_price || 0);
  const quantity = Number(plan.quantity || 1);
  const target = plan.type === 'UNIT'
    ? (unitPrice * quantity)
    : Number(plan.target_amount || 0);

  const savedThisMonth = state.data.transactions
    .filter((t) => String(t.plan_id) === String(plan.id) && t.month_key === monthKey && t.action_type === 'SAVE')
    .reduce((sum, t) => sum + Number(t.amount || 0), 0);

  const cycleMonths = Number(plan.cycle_months) > 0 ? Number(plan.cycle_months) : 12;
  let monthlyRequired = 0;
  let annualTotal = 0;
  let remainingMonths = null;
  let progressPct = 0;
  let cycleSaved = Number(plan.saved_amount || 0);

  if (plan.type === 'UNIT') {
    if (plan.due_date) {
      remainingMonths = getRemainingMonths(monthKey, plan.due_date);
      const savedBeforeMonth = Math.max(0, cycleSaved - savedThisMonth);
      monthlyRequired = Math.max(0, target - savedBeforeMonth) / remainingMonths;
    } else {
      monthlyRequired = target / cycleMonths;
    }
    annualTotal = (target / cycleMonths) * 12;
    progressPct = target > 0 ? Math.min(100, (cycleSaved / target) * 100) : 0;
  } else if (plan.type === 'DUE_DATE') {
    remainingMonths = getRemainingMonths(monthKey, plan.due_date);
    const savedBeforeMonth = Math.max(0, cycleSaved - savedThisMonth);
    monthlyRequired = Math.max(0, target - savedBeforeMonth) / remainingMonths;
    annualTotal = (target / cycleMonths) * 12;
    progressPct = target > 0 ? Math.min(100, (cycleSaved / target) * 100) : 0;
  } else {
    // MONTHLY
    monthlyRequired = target;
    annualTotal = target * 12;
    cycleSaved = savedThisMonth;
    progressPct = target > 0 ? Math.min(100, (savedThisMonth / target) * 100) : 0;
  }

  const remainingForThisMonth = Math.max(0, monthlyRequired - savedThisMonth);
  const daysLeft = getDaysUntilDue(plan.due_date);

  return {
    target,
    cycleSaved,
    savedThisMonth,
    monthlyRequired,
    annualTotal,
    remainingMonths,
    remainingForThisMonth,
    progressPct,
    daysLeft
  };
}

function getCategoryById(id) {
  return state.data.categories.find((c) => String(c.id) === String(id)) || {
    id: '',
    name: 'ไม่ระบุหมวดหมู่',
    color_hex: '#64748b',
    icon: '📁'
  };
}

function fmtMoney(val) {
  const num = Number(val || 0);
  const sign = num < 0 ? '-' : '';
  return sign + '฿' + Math.abs(num).toLocaleString('th-TH', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2
  });
}

function fmtThaiDate(isoStr) {
  if (!isoStr) return '-';
  const [y, m, d] = isoStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: '2-digit' });
}

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// ============================================================
// RENDERING
// ============================================================

function renderAll() {
  populateCategorySelects();
  renderDashboard();
  renderPlans();
  renderCashflow();
  renderCategories();
  renderSettingsForm();
}

function populateCategorySelects() {
  const cats = state.data.categories || [];
  const filterSel = document.getElementById('filterCategory');
  const prevFilter = filterSel.value || 'ALL';
  filterSel.innerHTML = '<option value="ALL">ทุกหมวดหมู่</option>' +
    cats.map((c) => `<option value="${esc(c.id)}">${esc(c.icon)} ${esc(c.name)}</option>`).join('');
  filterSel.value = cats.some((c) => c.id === prevFilter) ? prevFilter : 'ALL';

  const planSel = document.getElementById('planCategory');
  const prevPlan = planSel.value;
  planSel.innerHTML = cats.map((c) => `<option value="${esc(c.id)}">${esc(c.icon)} ${esc(c.name)}</option>`).join('');
  if (cats.some((c) => c.id === prevPlan)) planSel.value = prevPlan;
}

function renderDashboard() {
  const activePlans = (state.data.plans || []).filter((p) => p.status !== 'ARCHIVED');
  const monthIncomes = (state.data.incomes || []).filter((i) => i.month_key === state.currentMonth);
  const totalIncome = monthIncomes.reduce((s, i) => s + Number(i.amount || 0), 0);

  let totalMonthlyReq = 0;
  let totalAnnual = 0;
  let totalSavedThisMonth = 0;

  const enriched = activePlans.map((p) => {
    const m = computePlanMetrics(p);
    totalMonthlyReq += m.monthlyRequired;
    totalAnnual += m.annualTotal;
    totalSavedThisMonth += m.savedThisMonth;
    return { plan: p, metrics: m };
  });

  const gap = totalSavedThisMonth - totalMonthlyReq;
  const netRemaining = totalIncome - totalMonthlyReq;
  const burdenPct = totalIncome > 0 ? (totalMonthlyReq / totalIncome) * 100 : 0;
  const overallPct = totalMonthlyReq > 0 ? Math.min(100, (totalSavedThisMonth / totalMonthlyReq) * 100) : 0;

  document.getElementById('kpiIncome').textContent = fmtMoney(totalIncome);
  document.getElementById('kpiIncomeSub').textContent = `${monthIncomes.length} แหล่งรายรับ`;

  document.getElementById('kpiRequired').textContent = fmtMoney(totalMonthlyReq);
  document.getElementById('kpiBurden').textContent = totalIncome > 0
    ? `ภาระ ${burdenPct.toFixed(1)}% ของรายรับ`
    : 'ยังไม่ได้ระบุรายรับเดือนนี้';

  document.getElementById('kpiSaved').textContent = fmtMoney(totalSavedThisMonth);
  const savedSubEl = document.getElementById('kpiSavedSub');
  if (gap >= -0.01) {
    savedSubEl.textContent = gap > 0.01 ? `เกินเป้า +${fmtMoney(gap)}` : 'ครบตามเป้าเดือนนี้แล้ว';
    savedSubEl.className = 'kpi-sub text-success';
  } else {
    savedSubEl.textContent = `ขาดอีก ${fmtMoney(Math.abs(gap))}`;
    savedSubEl.className = 'kpi-sub text-warning';
  }

  const netEl = document.getElementById('kpiNet');
  netEl.textContent = fmtMoney(netRemaining);
  netEl.className = 'kpi-value ' + (netRemaining >= 0 ? 'text-success' : 'text-danger');

  document.getElementById('sumMonthly').textContent = fmtMoney(totalMonthlyReq);
  document.getElementById('sumAnnual').textContent = fmtMoney(totalAnnual);
  document.getElementById('overallProgressText').textContent = `${overallPct.toFixed(0)}%`;
  const bar = document.getElementById('overallProgressBar');
  bar.style.width = `${overallPct}%`;
  bar.classList.toggle('done', overallPct >= 100);

  // รายการใกล้ครบกำหนด
  const upcoming = enriched
    .filter((x) => x.plan.due_date)
    .sort((a, b) => a.plan.due_date.localeCompare(b.plan.due_date))
    .slice(0, 5);

  document.getElementById('upcomingCount').textContent = `${upcoming.length} รายการ`;
  const upEl = document.getElementById('upcomingList');
  if (upcoming.length === 0) {
    upEl.innerHTML = '<div class="empty-state">ยังไม่มีรายการที่ระบุวันครบกำหนด</div>';
  } else {
    upEl.innerHTML = upcoming.map(({ plan, metrics }) => {
      const cat = getCategoryById(plan.category_id);
      const dayText = metrics.daysLeft < 0
        ? `เลยกำหนด ${Math.abs(metrics.daysLeft)} วัน`
        : metrics.daysLeft === 0 ? 'ครบกำหนดวันนี้!' : `อีก ${metrics.daysLeft} วัน`;
      const badgeCls = metrics.daysLeft <= 7 ? 'badge-overdue' : 'badge-due';
      return `
        <div class="list-row">
          <div class="list-row-main">
            <div class="list-row-title">${esc(cat.icon)} ${esc(plan.name)}</div>
            <div class="list-row-sub">ครบกำหนด ${fmtThaiDate(plan.due_date)} • เก็บแล้ว ${fmtMoney(metrics.cycleSaved)} / ${fmtMoney(metrics.target)}</div>
          </div>
          <div class="list-row-right">
            <span class="badge ${badgeCls}">${dayText}</span>
          </div>
        </div>
      `;
    }).join('');
  }

  renderCharts();
}

function renderCharts() {
  if (typeof Chart === 'undefined') return;
  const activePlans = (state.data.plans || []).filter((p) => p.status !== 'ARCHIVED');
  const textColor = isDarkMode() ? '#e2e8f0' : '#334155';

  // 1) By Category
  const catMap = {};
  activePlans.forEach((p) => {
    const m = computePlanMetrics(p);
    const cat = getCategoryById(p.category_id);
    if (!catMap[cat.id]) {
      catMap[cat.id] = { label: `${cat.icon} ${cat.name}`, color: cat.color_hex, value: 0 };
    }
    catMap[cat.id].value += m.monthlyRequired;
  });
  const catEntries = Object.values(catMap).filter((x) => x.value > 0);

  if (state.charts.category) state.charts.category.destroy();
  state.charts.category = new Chart(document.getElementById('chartCategory'), {
    type: 'doughnut',
    data: {
      labels: catEntries.length ? catEntries.map((x) => x.label) : ['ยังไม่มีข้อมูล'],
      datasets: [{
        data: catEntries.length ? catEntries.map((x) => Number(x.value.toFixed(2))) : [1],
        backgroundColor: catEntries.length ? catEntries.map((x) => x.color) : ['#94a3b8'],
        borderWidth: 0
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: 'bottom', labels: { color: textColor, font: { family: 'Noto Sans Thai' } } },
        tooltip: {
          callbacks: {
            label: (ctx) => catEntries.length ? ` ${ctx.label}: ${fmtMoney(ctx.parsed)}/เดือน` : 'ยังไม่มีแผน'
          }
        }
      }
    }
  });

  // 2) By Type (3 ประเภท)
  const typeTotals = { UNIT: 0, DUE_DATE: 0, MONTHLY: 0 };
  activePlans.forEach((p) => {
    const m = computePlanMetrics(p);
    if (typeTotals[p.type] !== undefined) typeTotals[p.type] += m.monthlyRequired;
  });

  if (state.charts.type) state.charts.type.destroy();
  state.charts.type = new Chart(document.getElementById('chartType'), {
    type: 'bar',
    data: {
      labels: [TYPE_LABELS.UNIT, TYPE_LABELS.DUE_DATE, TYPE_LABELS.MONTHLY],
      datasets: [{
        label: 'ยอดต้องกัน/เดือน (บาท)',
        data: [
          Number(typeTotals.UNIT.toFixed(2)),
          Number(typeTotals.DUE_DATE.toFixed(2)),
          Number(typeTotals.MONTHLY.toFixed(2))
        ],
        backgroundColor: ['#6366f1', '#f59e0b', '#0ea5e9'],
        borderRadius: 8
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: (ctx) => ` ${fmtMoney(ctx.parsed.y)} / เดือน`
          }
        }
      },
      scales: {
        x: { ticks: { color: textColor, font: { family: 'Noto Sans Thai', size: 11 } }, grid: { display: false } },
        y: { ticks: { color: textColor }, grid: { color: isDarkMode() ? '#334155' : '#e2e8f0' } }
      }
    }
  });
}

function renderPlans() {
  const search = document.getElementById('planSearch').value.trim().toLowerCase();
  const catFilter = document.getElementById('filterCategory').value;
  const typeFilter = document.getElementById('filterType').value;

  const filtered = (state.data.plans || [])
    .filter((p) => p.status !== 'ARCHIVED')
    .filter((p) => !search || p.name.toLowerCase().includes(search))
    .filter((p) => catFilter === 'ALL' || String(p.category_id) === catFilter)
    .filter((p) => typeFilter === 'ALL' || p.type === typeFilter);

  const container = document.getElementById('plansContainer');
  if (filtered.length === 0) {
    container.innerHTML = '<div class="card empty-state">ไม่พบแผนการเงินที่ตรงกับเงื่อนไข กดปุ่ม "+ เพิ่มแผน" เพื่อเริ่มต้น</div>';
    return;
  }

  if (state.viewMode === 'table') {
    renderPlansTable(container, filtered);
  } else {
    renderPlansCards(container, filtered);
  }
}

function renderPlansCards(container, plans) {
  const html = plans.map((plan) => {
    const m = computePlanMetrics(plan);
    const cat = getCategoryById(plan.category_id);
    const typeCls = plan.type === 'UNIT' ? 'badge-unit' : plan.type === 'DUE_DATE' ? 'badge-due' : 'badge-monthly';
    const isMonthDone = m.remainingForThisMonth <= 0.01 && m.monthlyRequired > 0;

    let extraDetail = '';
    if (plan.type === 'UNIT') {
      extraDetail = `${fmtMoney(plan.unit_price)} × ${plan.quantity} หน่วย`;
    } else if (plan.type === 'DUE_DATE') {
      extraDetail = plan.due_date ? `ครบกำหนด ${fmtThaiDate(plan.due_date)} (เหลือ ${m.remainingMonths} เดือน)` : 'ยังไม่ระบุวัน';
    } else {
      extraDetail = `รวมทั้งปี ${fmtMoney(m.annualTotal)}`;
    }

    return `
      <article class="plan-card">
        <div class="plan-card-head">
          <div>
            <h3 class="plan-title">${esc(plan.name)}</h3>
            <div class="badge-row">
              <span class="badge" style="background:${esc(cat.color_hex)}22;color:${esc(cat.color_hex)};border:1px solid ${esc(cat.color_hex)}55">
                ${esc(cat.icon)} ${esc(cat.name)}
              </span>
              <span class="badge ${typeCls}">${TYPE_LABELS[plan.type]}</span>
              ${isMonthDone ? '<span class="badge badge-done">✓ เก็บครบเดือนนี้</span>' : ''}
            </div>
          </div>
          <div class="btn-row">
            <button type="button" class="btn btn-outline btn-xs" onclick="openPlanModal('${esc(plan.id)}')">แก้ไข</button>
            <button type="button" class="btn btn-danger-outline btn-xs" onclick="confirmDeletePlan('${esc(plan.id)}')">ลบ</button>
          </div>
        </div>

        <div class="muted-label">${extraDetail}</div>

        <div class="plan-metrics">
          <div class="metric-item">
            <span>ต้องกันเดือนนี้</span>
            <strong class="text-primary">${fmtMoney(m.monthlyRequired)}</strong>
          </div>
          <div class="metric-item">
            <span>เก็บแล้วเดือนนี้</span>
            <strong class="text-info">${fmtMoney(m.savedThisMonth)}</strong>
          </div>
          <div class="metric-item">
            <span>${plan.type === 'MONTHLY' ? 'รวมทั้งปี' : 'สะสม/เป้า'}</span>
            <strong>${plan.type === 'MONTHLY' ? fmtMoney(m.annualTotal) : `${fmtMoney(m.cycleSaved)} / ${fmtMoney(m.target)}`}</strong>
          </div>
        </div>

        <div>
          <div class="progress-header">
            <span>${plan.type === 'MONTHLY' ? 'ความคืบหน้าเดือนนี้' : 'ความคืบหน้าเป้าหมายรอบนี้'}</span>
            <strong>${m.progressPct.toFixed(0)}%</strong>
          </div>
          <div class="progress-track">
            <div class="progress-fill ${m.progressPct >= 100 ? 'done' : ''}" style="width:${m.progressPct}%"></div>
          </div>
        </div>

        <div class="plan-actions">
          ${!isMonthDone && m.remainingForThisMonth > 0
            ? `<button type="button" class="btn btn-success btn-sm" onclick="quickSavePlan('${esc(plan.id)}', ${m.remainingForThisMonth.toFixed(2)})">✓ เก็บครบเป้าเดือนนี้ (${fmtMoney(m.remainingForThisMonth)})</button>`
            : ''}
          <button type="button" class="btn btn-secondary btn-sm" onclick="openSaveModal('${esc(plan.id)}')">+ บันทึกยอด</button>
          ${plan.type !== 'MONTHLY'
            ? `<button type="button" class="btn btn-warning btn-sm" onclick="confirmPayCycle('${esc(plan.id)}')">ชำระแล้ว / ปิดรอบ</button>`
            : ''}
        </div>
      </article>
    `;
  }).join('');

  container.innerHTML = `<div class="plans-grid">${html}</div>`;
}

function renderPlansTable(container, plans) {
  const rows = plans.map((plan) => {
    const m = computePlanMetrics(plan);
    const cat = getCategoryById(plan.category_id);
    const isMonthDone = m.remainingForThisMonth <= 0.01 && m.monthlyRequired > 0;

    return `
      <tr>
        <td><strong>${esc(plan.name)}</strong></td>
        <td><span class="badge badge-neutral">${TYPE_LABELS[plan.type]}</span></td>
        <td>${esc(cat.icon)} ${esc(cat.name)}</td>
        <td class="num-col">${fmtMoney(m.target)}</td>
        <td class="num-col">${fmtMoney(m.cycleSaved)} (${m.progressPct.toFixed(0)}%)</td>
        <td class="num-col text-primary"><strong>${fmtMoney(m.monthlyRequired)}</strong></td>
        <td class="num-col ${isMonthDone ? 'text-success' : 'text-info'}">${fmtMoney(m.savedThisMonth)}</td>
        <td class="num-col">${fmtMoney(m.annualTotal)}</td>
        <td>${plan.due_date ? fmtThaiDate(plan.due_date) : '-'}</td>
        <td>
          <div class="btn-row">
            ${!isMonthDone && m.remainingForThisMonth > 0
              ? `<button type="button" class="btn btn-success btn-xs" onclick="quickSavePlan('${esc(plan.id)}', ${m.remainingForThisMonth.toFixed(2)})">ครบเป้า</button>`
              : ''}
            <button type="button" class="btn btn-secondary btn-xs" onclick="openSaveModal('${esc(plan.id)}')">เก็บ</button>
            ${plan.type !== 'MONTHLY'
              ? `<button type="button" class="btn btn-warning btn-xs" onclick="confirmPayCycle('${esc(plan.id)}')">ปิดรอบ</button>`
              : ''}
            <button type="button" class="btn btn-outline btn-xs" onclick="openPlanModal('${esc(plan.id)}')">แก้</button>
            <button type="button" class="btn btn-danger-outline btn-xs" onclick="confirmDeletePlan('${esc(plan.id)}')">ลบ</button>
          </div>
        </td>
      </tr>
    `;
  }).join('');

  container.innerHTML = `
    <div class="table-wrap">
      <table class="plan-table">
        <thead>
          <tr>
            <th>ชื่อรายการ</th>
            <th>ประเภท</th>
            <th>หมวดหมู่</th>
            <th class="num-col">เป้าหมาย</th>
            <th class="num-col">สะสมแล้ว</th>
            <th class="num-col">ต้องกัน/เดือน</th>
            <th class="num-col">เก็บเดือนนี้</th>
            <th class="num-col">รวมทั้งปี</th>
            <th>ครบกำหนด</th>
            <th>จัดการ</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
  `;
}

function renderCashflow() {
  document.getElementById('incomeMonthLabel').textContent = `(${state.currentMonth})`;
  const monthIncomes = (state.data.incomes || []).filter((i) => i.month_key === state.currentMonth);
  const totalInc = monthIncomes.reduce((s, i) => s + Number(i.amount || 0), 0);
  document.getElementById('incomeTotalBadge').textContent = fmtMoney(totalInc);

  const incEl = document.getElementById('incomesList');
  if (monthIncomes.length === 0) {
    incEl.innerHTML = '<div class="empty-state">ยังไม่มีรายรับในเดือนนี้ กด "+ เพิ่มรายรับ" เพื่อเริ่มคำนวณเงินคงเหลือสุทธิ</div>';
  } else {
    incEl.innerHTML = monthIncomes.map((inc) => `
      <div class="list-row">
        <div class="list-row-main">
          <div class="list-row-title">${esc(inc.source_name)}</div>
          <div class="list-row-sub">เดือน ${esc(inc.month_key)}</div>
        </div>
        <div class="list-row-right">
          <strong class="text-success">${fmtMoney(inc.amount)}</strong>
          <button type="button" class="btn btn-outline btn-xs" onclick="openIncomeModal('${esc(inc.id)}')">แก้</button>
          <button type="button" class="btn btn-danger-outline btn-xs" onclick="confirmDeleteIncome('${esc(inc.id)}')">ลบ</button>
        </div>
      </div>
    `).join('');
  }

  // ประวัติธุรกรรม
  const scope = document.getElementById('txFilterScope').value;
  const txs = (state.data.transactions || [])
    .filter((t) => scope === 'ALL' || t.month_key === state.currentMonth)
    .slice()
    .sort((a, b) => String(b.timestamp || '').localeCompare(String(a.timestamp || '')));

  const txEl = document.getElementById('transactionsList');
  if (txs.length === 0) {
    txEl.innerHTML = '<div class="empty-state">ยังไม่มีประวัติการบันทึกยอดเก็บหรือปิดรอบในช่วงเวลานี้</div>';
  } else {
    txEl.innerHTML = txs.map((tx) => {
      const plan = (state.data.plans || []).find((p) => String(p.id) === String(tx.plan_id));
      const planName = plan ? plan.name : '(แผนที่ถูกลบ)';
      const isPay = tx.action_type === 'PAY_CYCLE';
      const timeStr = tx.timestamp ? new Date(tx.timestamp).toLocaleString('th-TH', { dateStyle: 'short', timeStyle: 'short' }) : '';
      return `
        <div class="list-row">
          <div class="list-row-main">
            <div class="list-row-title">
              <span class="badge ${isPay ? 'badge-due' : 'badge-done'}">${isPay ? 'ปิดรอบ/ชำระแล้ว' : 'บันทึกเก็บเงิน'}</span>
              ${esc(planName)}
            </div>
            <div class="list-row-sub">${esc(tx.month_key)} • ${timeStr}${tx.note ? ' • ' + esc(tx.note) : ''}</div>
          </div>
          <div class="list-row-right">
            <strong class="${isPay ? 'text-warning' : 'text-info'}">${fmtMoney(tx.amount)}</strong>
            <button type="button" class="btn btn-danger-outline btn-xs" onclick="confirmDeleteTransaction('${esc(tx.id)}')">ลบ</button>
          </div>
        </div>
      `;
    }).join('');
  }
}

function renderCategories() {
  const cats = state.data.categories || [];
  const plans = state.data.plans || [];
  const container = document.getElementById('categoriesList');

  if (cats.length === 0) {
    container.innerHTML = '<div class="card empty-state">ยังไม่มีหมวดหมู่</div>';
    return;
  }

  container.innerHTML = cats.map((cat) => {
    const count = plans.filter((p) => String(p.category_id) === String(cat.id)).length;
    return `
      <div class="cat-card">
        <div class="cat-info">
          <div class="cat-avatar" style="background:${esc(cat.color_hex)}">${esc(cat.icon)}</div>
          <div>
            <div class="list-row-title">${esc(cat.name)}</div>
            <div class="list-row-sub">${count} แผนการเงิน</div>
          </div>
        </div>
        <div class="btn-row">
          <button type="button" class="btn btn-outline btn-xs" onclick="openCategoryModal('${esc(cat.id)}')">แก้</button>
          <button type="button" class="btn btn-danger-outline btn-xs" onclick="confirmDeleteCategory('${esc(cat.id)}')">ลบ</button>
        </div>
      </div>
    `;
  }).join('');
}

function renderSettingsForm() {
  const s = state.data.settings || {};
  document.getElementById('setMonthlyDay').value = s.monthly_notify_day || '1';
  document.getElementById('setAdvanceDays').value = s.advance_notify_days || '7,3,0';

  document.getElementById('setLineEnabled').checked = s.line_enabled === 'true';
  document.getElementById('setLineToken').value = s.line_channel_token || '';
  document.getElementById('setLineUserId').value = s.line_user_id || '';

  document.getElementById('setEmailEnabled').checked = s.email_enabled === 'true';
  document.getElementById('setEmailAddress').value = s.email_address || '';

  document.getElementById('setCalEnabled').checked = s.calendar_enabled === 'true';
  document.getElementById('setCalId').value = s.calendar_id || 'primary';

  document.getElementById('setOsEnabled').checked = s.onesignal_enabled === 'true';
  document.getElementById('setOsAppId').value = s.onesignal_app_id || '';
  document.getElementById('setOsRestKey').value = s.onesignal_rest_key || '';
}

// ============================================================
// EVENT BINDINGS & MODAL WORKFLOWS
// ============================================================

function bindEvents() {
  // Bottom Nav
  document.querySelectorAll('.nav-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  document.getElementById('btnGoSettings').addEventListener('click', () => switchTab('settings'));
  document.getElementById('btnTheme').addEventListener('click', toggleTheme);
  document.getElementById('btnSync').addEventListener('click', () => syncFromServer(true));

  document.getElementById('monthPicker').addEventListener('change', (e) => {
    if (e.target.value) {
      state.currentMonth = e.target.value;
      renderAll();
    }
  });

  // Plans Filters & View Toggle
  document.getElementById('planSearch').addEventListener('input', renderPlans);
  document.getElementById('filterCategory').addEventListener('change', renderPlans);
  document.getElementById('filterType').addEventListener('change', renderPlans);
  document.getElementById('btnViewCard').addEventListener('click', () => setViewMode('card'));
  document.getElementById('btnViewTable').addEventListener('click', () => setViewMode('table'));
  document.getElementById('btnAddPlan').addEventListener('click', () => openPlanModal());

  // Cashflow
  document.getElementById('btnAddIncome').addEventListener('click', () => openIncomeModal());
  document.getElementById('txFilterScope').addEventListener('change', renderCashflow);

  // Categories
  document.getElementById('btnAddCategory').addEventListener('click', () => openCategoryModal());
  document.querySelectorAll('#emojiPicks .emoji-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.getElementById('catIcon').value = btn.textContent;
    });
  });

  // Modal close buttons
  document.querySelectorAll('[data-close]').forEach((el) => {
    el.addEventListener('click', () => closeModal(el.dataset.close));
  });

  // Plan form dynamic fields & live preview
  ['planType', 'planUnitPrice', 'planQuantity', 'planTargetAmount', 'planDueDate', 'planCycleMonths', 'planSavedAmount']
    .forEach((id) => {
      document.getElementById(id).addEventListener('input', updatePlanFormFields);
      document.getElementById(id).addEventListener('change', updatePlanFormFields);
    });

  // Form Submits
  document.getElementById('formPlan').addEventListener('submit', onSubmitPlan);
  document.getElementById('formSave').addEventListener('submit', onSubmitSave);
  document.getElementById('formIncome').addEventListener('submit', onSubmitIncome);
  document.getElementById('formCategory').addEventListener('submit', onSubmitCategory);

  // Settings actions
  document.getElementById('btnTestApi').addEventListener('click', onSaveAndTestApiUrl);
  document.getElementById('btnSaveSettings').addEventListener('click', onSaveSettings);
  document.getElementById('btnTestLine').addEventListener('click', () => runTestNotification('line'));
  document.getElementById('btnTestEmail').addEventListener('click', () => runTestNotification('email'));
  document.getElementById('btnTestPush').addEventListener('click', () => runTestNotification('onesignal'));
  document.getElementById('btnSubscribePush').addEventListener('click', subscribeWebPush);
  document.getElementById('btnSyncCalendar').addEventListener('click', async () => {
    try {
      const res = await apiPost('syncCalendar', {});
      showToast(`ซิงค์นัดหมายลง Google Calendar แล้ว ${res.synced || 0} รายการ`, 'success');
    } catch (e) { /* handled */ }
  });
}

function switchTab(tabName) {
  state.activeTab = tabName;
  document.querySelectorAll('.tab-view').forEach((sec) => {
    sec.classList.toggle('active', sec.id === `view-${tabName}`);
  });
  document.querySelectorAll('.nav-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === tabName);
  });
  if (tabName === 'dashboard') renderCharts();
}

function setViewMode(mode) {
  state.viewMode = mode;
  localStorage.setItem(STORAGE_KEYS.VIEW_MODE, mode);
  updateViewToggleUI();
  renderPlans();
}

function updateViewToggleUI() {
  document.getElementById('btnViewCard').classList.toggle('active', state.viewMode === 'card');
  document.getElementById('btnViewTable').classList.toggle('active', state.viewMode === 'table');
}

function openModal(id) {
  document.getElementById(id).classList.remove('hidden');
}

function closeModal(id) {
  document.getElementById(id).classList.add('hidden');
}

// -------------------- PLAN CRUD --------------------

window.openPlanModal = function (planId = null) {
  const form = document.getElementById('formPlan');
  form.reset();
  document.getElementById('planId').value = '';

  if (planId) {
    const p = state.data.plans.find((x) => String(x.id) === String(planId));
    if (!p) return;
    document.getElementById('modalPlanTitle').textContent = 'แก้ไขแผนการเงิน';
    document.getElementById('planId').value = p.id;
    document.getElementById('planName').value = p.name;
    document.getElementById('planType').value = p.type;
    document.getElementById('planCategory').value = p.category_id;
    document.getElementById('planUnitPrice').value = p.unit_price || '';
    document.getElementById('planQuantity').value = p.quantity || 1;
    document.getElementById('planTargetAmount').value = p.target_amount || '';
    document.getElementById('planDueDate').value = p.due_date || '';
    document.getElementById('planCycleMonths').value = p.cycle_months || 12;
    document.getElementById('planSavedAmount').value = p.saved_amount || 0;
  } else {
    document.getElementById('modalPlanTitle').textContent = 'เพิ่มแผนการเงินใหม่';
    document.getElementById('planType').value = 'UNIT';
    document.getElementById('planQuantity').value = 1;
    document.getElementById('planCycleMonths').value = 12;
    document.getElementById('planSavedAmount').value = 0;
  }

  updatePlanFormFields();
  openModal('modalPlan');
};

function updatePlanFormFields() {
  const type = document.getElementById('planType').value;
  const unitFields = document.getElementById('planUnitFields');
  const targetField = document.getElementById('planTargetField');
  const targetLabel = document.getElementById('planTargetLabel');
  const dueField = document.getElementById('planDueDateField');
  const cycleField = document.getElementById('planCycleField');
  const savedField = document.getElementById('planSavedField');

  unitFields.classList.toggle('hidden', type !== 'UNIT');
  targetField.classList.toggle('hidden', type === 'UNIT');
  dueField.classList.toggle('hidden', type === 'MONTHLY');
  cycleField.classList.toggle('hidden', type !== 'UNIT');
  savedField.classList.toggle('hidden', type === 'MONTHLY');

  document.getElementById('planDueDate').required = (type === 'DUE_DATE');
  document.getElementById('planTargetAmount').required = (type !== 'UNIT');
  document.getElementById('planUnitPrice').required = (type === 'UNIT');

  targetLabel.textContent = type === 'MONTHLY' ? 'ค่าใช้จ่ายต่อเดือน (บาท) *' : 'ยอดเป้าหมายต่อรอบ (บาท) *';

  // Live Preview Calculation
  const mockPlan = {
    id: '__preview__',
    type,
    unit_price: Number(document.getElementById('planUnitPrice').value || 0),
    quantity: Number(document.getElementById('planQuantity').value || 1),
    target_amount: Number(document.getElementById('planTargetAmount').value || 0),
    due_date: document.getElementById('planDueDate').value,
    cycle_months: Number(document.getElementById('planCycleMonths').value || 12),
    saved_amount: Number(document.getElementById('planSavedAmount').value || 0)
  };
  const m = computePlanMetrics(mockPlan);
  const previewEl = document.getElementById('planPreviewCalc');

  if (type === 'UNIT') {
    previewEl.innerHTML = `ยอดรวมต่อรอบ: <strong>${fmtMoney(m.target)}</strong> → ต้องกันเฉลี่ย <strong>${fmtMoney(m.monthlyRequired)}/เดือน</strong>`;
  } else if (type === 'DUE_DATE') {
    previewEl.innerHTML = mockPlan.due_date
      ? `เหลือเวลา <strong>${m.remainingMonths} เดือน</strong> → ต้องกัน <strong>${fmtMoney(m.monthlyRequired)}/เดือน</strong> (หลังปิดรอบจะวนรอบอัตโนมัติ +1 ปี หาร 12 เดือน)`
      : 'กรุณาระบุวันครบกำหนดชำระเพื่อคำนวณจำนวนเดือนที่เหลือ';
  } else {
    previewEl.innerHTML = `ต้องจ่าย <strong>${fmtMoney(m.monthlyRequired)}/เดือน</strong> → ยอดรวมทั้งปี <strong>${fmtMoney(m.annualTotal)}/ปี</strong>`;
  }
}

async function onSubmitPlan(e) {
  e.preventDefault();
  const type = document.getElementById('planType').value;
  const payload = {
    id: document.getElementById('planId').value || undefined,
    name: document.getElementById('planName').value.trim(),
    type,
    category_id: document.getElementById('planCategory').value,
    unit_price: type === 'UNIT' ? Number(document.getElementById('planUnitPrice').value || 0) : 0,
    quantity: type === 'UNIT' ? Number(document.getElementById('planQuantity').value || 1) : 1,
    target_amount: type === 'UNIT'
      ? Number(document.getElementById('planUnitPrice').value || 0) * Number(document.getElementById('planQuantity').value || 1)
      : Number(document.getElementById('planTargetAmount').value || 0),
    due_date: type === 'MONTHLY' ? '' : document.getElementById('planDueDate').value,
    cycle_months: type === 'MONTHLY' ? 1 : Number(document.getElementById('planCycleMonths').value || 12),
    saved_amount: type === 'MONTHLY' ? 0 : Number(document.getElementById('planSavedAmount').value || 0)
  };

  try {
    await apiPost('savePlan', payload);
    closeModal('modalPlan');
    renderAll();
    showToast('บันทึกแผนการเงินเรียบร้อย', 'success');
  } catch (err) { /* handled */ }
}

window.confirmDeletePlan = async function (planId) {
  if (!confirm('ยืนยันการลบแผนการเงินนี้?')) return;
  try {
    await apiPost('deletePlan', { id: planId });
    renderAll();
    showToast('ลบแผนการเงินแล้ว', 'info');
  } catch (err) { /* handled */ }
};

// -------------------- SAVE & ROLLOVER --------------------

window.quickSavePlan = async function (planId, amount) {
  try {
    await apiPost('recordSave', {
      plan_id: planId,
      month_key: state.currentMonth,
      amount: Number(amount),
      note: 'เก็บครบตามเป้าเดือนนี้'
    });
    renderAll();
    showToast(`บันทึกยอดเก็บ ${fmtMoney(amount)} สำเร็จ`, 'success');
  } catch (err) { /* handled */ }
};

window.openSaveModal = function (planId) {
  const plan = state.data.plans.find((p) => String(p.id) === String(planId));
  if (!plan) return;
  const m = computePlanMetrics(plan);
  document.getElementById('savePlanId').value = plan.id;
  document.getElementById('savePlanName').textContent = plan.name;
  document.getElementById('saveSuggestedText').textContent =
    `ยอดต้องกันเดือนนี้ ${fmtMoney(m.monthlyRequired)} | เก็บไปแล้ว ${fmtMoney(m.savedThisMonth)}`;
  document.getElementById('saveAmount').value = m.remainingForThisMonth > 0
    ? m.remainingForThisMonth.toFixed(2)
    : m.monthlyRequired.toFixed(2);
  document.getElementById('saveNote').value = '';
  openModal('modalSave');
};

async function onSubmitSave(e) {
  e.preventDefault();
  const payload = {
    plan_id: document.getElementById('savePlanId').value,
    month_key: state.currentMonth,
    amount: Number(document.getElementById('saveAmount').value),
    note: document.getElementById('saveNote').value.trim()
  };
  try {
    await apiPost('recordSave', payload);
    closeModal('modalSave');
    renderAll();
    showToast('บันทึกยอดเก็บเงินสำเร็จ', 'success');
  } catch (err) { /* handled */ }
}

window.confirmPayCycle = async function (planId) {
  const plan = state.data.plans.find((p) => String(p.id) === String(planId));
  if (!plan) return;
  const m = computePlanMetrics(plan);
  const msg = `ยืนยัน "ชำระแล้ว / ปิดรอบ" สำหรับ "${plan.name}" (${fmtMoney(m.target)})?\n\n` +
    `ระบบจะบันทึกประวัติการชำระ รีเซ็ตยอดสะสมรอบใหม่เป็น 0` +
    (plan.due_date ? ` และเลื่อนวันครบกำหนดไปรอบถัดไป (+1 ปี) อัตโนมัติ` : '');
  if (!confirm(msg)) return;

  try {
    await apiPost('payCycle', {
      plan_id: plan.id,
      month_key: state.currentMonth,
      amount: m.target,
      note: `ชำระแล้ว / ปิดรอบ ${plan.due_date || state.currentMonth}`
    });
    renderAll();
    showToast('ปิดรอบและวนรอบปีถัดไปเรียบร้อยแล้ว', 'success');
  } catch (err) { /* handled */ }
};

window.confirmDeleteTransaction = async function (txId) {
  if (!confirm('ลบรายการประวัตินี้? (หากเป็นรายการเก็บเงิน ระบบจะปรับยอดสะสมกลับให้อัตโนมัติ)')) return;
  try {
    await apiPost('deleteTransaction', { id: txId });
    renderAll();
    showToast('ลบประวัติเรียบร้อย', 'info');
  } catch (err) { /* handled */ }
};

// -------------------- INCOME CRUD --------------------

window.openIncomeModal = function (incomeId = null) {
  const form = document.getElementById('formIncome');
  form.reset();
  document.getElementById('incomeId').value = '';
  document.getElementById('incomeMonth').value = state.currentMonth;

  if (incomeId) {
    const inc = state.data.incomes.find((i) => String(i.id) === String(incomeId));
    if (!inc) return;
    document.getElementById('modalIncomeTitle').textContent = 'แก้ไขรายรับ';
    document.getElementById('incomeId').value = inc.id;
    document.getElementById('incomeMonth').value = inc.month_key;
    document.getElementById('incomeSource').value = inc.source_name;
    document.getElementById('incomeAmount').value = inc.amount;
  } else {
    document.getElementById('modalIncomeTitle').textContent = 'เพิ่มรายรับประจำเดือน';
  }
  openModal('modalIncome');
};

async function onSubmitIncome(e) {
  e.preventDefault();
  const payload = {
    id: document.getElementById('incomeId').value || undefined,
    month_key: document.getElementById('incomeMonth').value,
    source_name: document.getElementById('incomeSource').value.trim(),
    amount: Number(document.getElementById('incomeAmount').value)
  };
  try {
    await apiPost('saveIncome', payload);
    closeModal('modalIncome');
    renderAll();
    showToast('บันทึกรายรับเรียบร้อย', 'success');
  } catch (err) { /* handled */ }
}

window.confirmDeleteIncome = async function (incomeId) {
  if (!confirm('ยืนยันการลบรายการรายรับนี้?')) return;
  try {
    await apiPost('deleteIncome', { id: incomeId });
    renderAll();
    showToast('ลบรายรับแล้ว', 'info');
  } catch (err) { /* handled */ }
};

// -------------------- CATEGORY CRUD --------------------

window.openCategoryModal = function (catId = null) {
  const form = document.getElementById('formCategory');
  form.reset();
  document.getElementById('catId').value = '';
  document.getElementById('catIcon').value = '💰';
  document.getElementById('catColor').value = '#6366f1';

  if (catId) {
    const cat = state.data.categories.find((c) => String(c.id) === String(catId));
    if (!cat) return;
    document.getElementById('modalCategoryTitle').textContent = 'แก้ไขหมวดหมู่';
    document.getElementById('catId').value = cat.id;
    document.getElementById('catName').value = cat.name;
    document.getElementById('catIcon').value = cat.icon;
    document.getElementById('catColor').value = cat.color_hex;
  } else {
    document.getElementById('modalCategoryTitle').textContent = 'เพิ่มหมวดหมู่ใหม่';
  }
  openModal('modalCategory');
};

async function onSubmitCategory(e) {
  e.preventDefault();
  const payload = {
    id: document.getElementById('catId').value || undefined,
    name: document.getElementById('catName').value.trim(),
    icon: document.getElementById('catIcon').value.trim() || '💰',
    color_hex: document.getElementById('catColor').value
  };
  try {
    await apiPost('saveCategory', payload);
    closeModal('modalCategory');
    renderAll();
    showToast('บันทึกหมวดหมู่เรียบร้อย', 'success');
  } catch (err) { /* handled */ }
}

window.confirmDeleteCategory = async function (catId) {
  if (!confirm('ยืนยันการลบหมวดหมู่นี้?')) return;
  try {
    await apiPost('deleteCategory', { id: catId });
    renderAll();
    showToast('ลบหมวดหมู่แล้ว', 'info');
  } catch (err) { /* handled */ }
};

// -------------------- SETTINGS --------------------

async function onSaveAndTestApiUrl() {
  const url = document.getElementById('inputApiUrl').value.trim();
  const statusEl = document.getElementById('apiStatusText');
  if (!url || !url.startsWith('https://script.google.com/')) {
    showToast('กรุณาใส่ Google Apps Script Web App URL ที่ขึ้นต้นด้วย https://script.google.com/', 'error');
    return;
  }
  state.apiUrl = url;
  localStorage.setItem(STORAGE_KEYS.API_URL, url);
  statusEl.textContent = 'กำลังทดสอบเชื่อมต่อ...';

  try {
    await apiPost('getAll', {}, true);
    document.getElementById('setupBanner').classList.add('hidden');
    statusEl.textContent = '✅ เชื่อมต่อสำเร็จ';
    renderAll();
    showToast('เชื่อมต่อ Google Sheets สำเร็จแล้ว', 'success');
  } catch (err) {
    statusEl.textContent = '❌ เชื่อมต่อไม่สำเร็จ';
  }
}

async function onSaveSettings() {
  const payload = {
    monthly_notify_day: document.getElementById('setMonthlyDay').value || '1',
    advance_notify_days: document.getElementById('setAdvanceDays').value.trim() || '7,3,0',
    line_enabled: String(document.getElementById('setLineEnabled').checked),
    line_channel_token: document.getElementById('setLineToken').value.trim(),
    line_user_id: document.getElementById('setLineUserId').value.trim(),
    email_enabled: String(document.getElementById('setEmailEnabled').checked),
    email_address: document.getElementById('setEmailAddress').value.trim(),
    calendar_enabled: String(document.getElementById('setCalEnabled').checked),
    calendar_id: document.getElementById('setCalId').value.trim() || 'primary',
    onesignal_enabled: String(document.getElementById('setOsEnabled').checked),
    onesignal_app_id: document.getElementById('setOsAppId').value.trim(),
    onesignal_rest_key: document.getElementById('setOsRestKey').value.trim()
  };

  if (payload.onesignal_app_id) {
    localStorage.setItem(STORAGE_KEYS.ONESIGNAL_APP_ID, payload.onesignal_app_id);
    initOneSignal(payload.onesignal_app_id);
  }

  try {
    await apiPost('saveSettings', payload);
    renderSettingsForm();
    showToast('บันทึกการตั้งค่าแจ้งเตือนลง Google Sheets แล้ว', 'success');
  } catch (err) { /* handled */ }
}

async function runTestNotification(channel) {
  try {
    await apiPost('testNotification', { channel });
    showToast(`ส่งข้อความทดสอบ (${channel.toUpperCase()}) สำเร็จ`, 'success');
  } catch (err) { /* handled */ }
}

// ============================================================
// UI HELPERS
// ============================================================

function setLoading(flag) {
  document.getElementById('loadingOverlay').classList.toggle('hidden', !flag);
}

function showToast(message, type = 'info') {
  const container = document.getElementById('toastContainer');
  const div = document.createElement('div');
  div.className = `toast toast-${type}`;
  div.textContent = message;
  container.appendChild(div);
  setTimeout(() => div.remove(), 3500);
}
