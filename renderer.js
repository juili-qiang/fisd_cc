// 默认分类
const DEFAULT_CATEGORIES = {
  expense: [
    { name: '餐饮', icon: '🍔' },
    { name: '交通', icon: '🚗' },
    { name: '购物', icon: '🛍️' },
    { name: '娱乐', icon: '🎮' },
    { name: '居住', icon: '🏠' },
    { name: '医疗', icon: '🏥' },
    { name: '教育', icon: '📚' },
    { name: '其他', icon: '📝' }
  ],
  income: [
    { name: '工资', icon: '💰' },
    { name: '奖金', icon: '🎁' },
    { name: '投资', icon: '📈' },
    { name: '兼职', icon: '💼' },
    { name: '其他', icon: '📝' }
  ]
};

const COLORS = ['#5470c6', '#91cc75', '#fac858', '#ee6666', '#73c0de', '#3ba272', '#fc8452', '#9a60b4', '#ea7ccc'];

let appData = { transactions: [], categories: JSON.parse(JSON.stringify(DEFAULT_CATEGORIES)) };
let currentType = 'expense';
let currentCategory = null;

// 初始化
async function init() {
  const saved = await window.electronAPI.getData();
  if (saved && saved.transactions) {
    appData = saved;
    if (!appData.categories) {
      appData.categories = JSON.parse(JSON.stringify(DEFAULT_CATEGORIES));
    }
  }
  setupNavigation();
  setupRecordPage();
  setupListPage();
  setupStatsPage();
  setupImportExport();
  renderCategories();
  document.getElementById('date').valueAsDate = new Date();
  updateList();
  updateStats();
}

// 导航
function setupNavigation() {
  document.querySelectorAll('.nav-item').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.nav-item').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById(`page-${btn.dataset.page}`).classList.add('active');
      if (btn.dataset.page === 'list') updateList();
      if (btn.dataset.page === 'stats') updateStats();
    });
  });
}

// 记一笔页面
function setupRecordPage() {
  document.querySelectorAll('.type-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.type-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      currentType = btn.dataset.type;
      currentCategory = null;
      renderCategories();
    });
  });

  document.getElementById('btn-save').addEventListener('click', saveTransaction);
}

function renderCategories() {
  const grid = document.getElementById('category-grid');
  const cats = appData.categories[currentType] || DEFAULT_CATEGORIES[currentType];
  grid.innerHTML = cats.map((cat, i) => `
    <button class="category-item ${currentCategory === cat.name ? 'selected' : ''}" data-name="${cat.name}">
      <span class="category-icon">${cat.icon}</span>
      <span>${cat.name}</span>
    </button>
  `).join('');

  grid.querySelectorAll('.category-item').forEach(btn => {
    btn.addEventListener('click', () => {
      grid.querySelectorAll('.category-item').forEach(b => b.classList.remove('selected'));
      btn.classList.add('selected');
      currentCategory = btn.dataset.name;
    });
  });

  // 默认选中第一个
  if (!currentCategory && cats.length > 0) {
    currentCategory = cats[0].name;
    if (grid.firstElementChild) grid.firstElementChild.classList.add('selected');
  }
}

async function saveTransaction() {
  const amount = parseFloat(document.getElementById('amount').value);
  const date = document.getElementById('date').value;
  const note = document.getElementById('note').value.trim();

  if (!amount || amount <= 0) {
    showToast('请输入有效金额', 'error');
    return;
  }
  if (!date) {
    showToast('请选择日期', 'error');
    return;
  }

  const transaction = {
    id: Date.now().toString(),
    type: currentType,
    amount,
    category: currentCategory || '其他',
    date,
    note,
    createdAt: new Date().toISOString()
  };

  appData.transactions.unshift(transaction);
  await window.electronAPI.saveData(appData);

  document.getElementById('amount').value = '';
  document.getElementById('note').value = '';
  document.getElementById('amount').focus();
  showToast('保存成功', 'success');
  updateList();
  updateStats();
}

// 列表页面
function setupListPage() {
  document.getElementById('filter-type').addEventListener('change', updateList);
  document.getElementById('filter-month').addEventListener('change', updateList);
  document.getElementById('filter-search').addEventListener('input', debounce(updateList, 200));

  // 生成年月下拉框
  const monthSelect = document.getElementById('filter-month');
  const months = [...new Set(appData.transactions.map(t => t.date.slice(0, 7)))].sort().reverse();
  months.forEach(m => {
    const opt = document.createElement('option');
    opt.value = m;
    opt.textContent = m;
    monthSelect.appendChild(opt);
  });
}

function updateList() {
  // 同步月份筛选选项
  const monthSelect = document.getElementById('filter-month');
  const currentMonth = monthSelect.value;
  const months = [...new Set(appData.transactions.map(t => t.date.slice(0, 7)))].sort().reverse();
  monthSelect.innerHTML = '<option value="all">全部月份</option>';
  months.forEach(m => {
    const opt = document.createElement('option');
    opt.value = m;
    opt.textContent = m;
    monthSelect.appendChild(opt);
  });
  if (months.includes(currentMonth)) monthSelect.value = currentMonth;

  const typeFilter = document.getElementById('filter-type').value;
  const monthFilter = document.getElementById('filter-month').value;
  const search = document.getElementById('filter-search').value.toLowerCase();

  let filtered = appData.transactions.filter(t => {
    if (typeFilter !== 'all' && t.type !== typeFilter) return false;
    if (monthFilter !== 'all' && !t.date.startsWith(monthFilter)) return false;
    if (search && !t.category.toLowerCase().includes(search) && !t.note.toLowerCase().includes(search)) return false;
    return true;
  });

  // 计算汇总
  const income = filtered.filter(t => t.type === 'income').reduce((s, t) => s + t.amount, 0);
  const expense = filtered.filter(t => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
  document.getElementById('total-income').textContent = `¥${income.toFixed(2)}`;
  document.getElementById('total-expense').textContent = `¥${expense.toFixed(2)}`;
  document.getElementById('total-balance').textContent = `¥${(income - expense).toFixed(2)}`;

  // 按日期分组
  const grouped = groupBy(filtered, 'date');
  const dates = Object.keys(grouped).sort().reverse();

  const list = document.getElementById('transaction-list');
  if (dates.length === 0) {
    list.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon">📭</div>
        <div class="empty-state-text">暂无记录</div>
      </div>
    `;
    return;
  }

  list.innerHTML = dates.map(date => {
    const items = grouped[date];
    const dayIncome = items.filter(t => t.type === 'income').reduce((s, t) => s + t.amount, 0);
    const dayExpense = items.filter(t => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
    return `
      <div class="transaction-group">
        <div class="transaction-group-header">
          <span>${date}</span>
          <span>
            ${dayIncome > 0 ? `<span style="color:#52c41a">+¥${dayIncome.toFixed(2)}</span>` : ''}
            ${dayExpense > 0 ? `<span style="color:#ff4d4f;margin-left:8px">-¥${dayExpense.toFixed(2)}</span>` : ''}
          </span>
        </div>
        ${items.map((t, i) => renderTransactionItem(t, i)).join('')}
      </div>
    `;
  }).join('');
}

function renderTransactionItem(t, index = 0) {
  const cat = findCategory(t.type, t.category);
  return `
    <div class="transaction-item" data-id="${t.id}" style="animation-delay: ${index * 0.04}s">
      <div class="transaction-icon" style="background:${t.type === 'income' ? '#f6ffed' : '#fff1f0'}">${cat ? cat.icon : '📝'}</div>
      <div class="transaction-info">
        <div class="transaction-category">${t.category}</div>
        ${t.note ? `<div class="transaction-note">${t.note}</div>` : ''}
      </div>
      <div class="transaction-amount ${t.type}">${t.type === 'income' ? '+' : '-'}¥${t.amount.toFixed(2)}</div>
      <div class="transaction-actions">
        <button class="btn-delete" onclick="deleteTransaction('${t.id}')">删除</button>
      </div>
    </div>
  `;
}

function findCategory(type, name) {
  const cats = appData.categories[type] || DEFAULT_CATEGORIES[type];
  return cats.find(c => c.name === name);
}

async function deleteTransaction(id) {
  appData.transactions = appData.transactions.filter(t => t.id !== id);
  await window.electronAPI.saveData(appData);
  updateList();
  updateStats();
  showToast('已删除', 'success');
}

// 统计页面
function setupStatsPage() {
  // 图表在 updateStats 中绘制
}

function updateStats() {
  drawTrendChart();
  drawPieChart();
}

function drawTrendChart() {
  const canvas = document.getElementById('trend-chart');
  const ctx = canvas.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  canvas.width = rect.width * dpr;
  canvas.height = rect.height * dpr;
  ctx.scale(dpr, dpr);

  const w = rect.width, h = rect.height;
  const pad = { top: 30, right: 20, bottom: 40, left: 50 };
  const cw = w - pad.left - pad.right;
  const ch = h - pad.top - pad.bottom;

  ctx.clearRect(0, 0, w, h);

  // 按月聚合
  const months = [...new Set(appData.transactions.map(t => t.date.slice(0, 7)))].sort().slice(-6);
  if (months.length === 0) {
    ctx.fillStyle = '#999';
    ctx.font = '14px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('暂无数据', w / 2, h / 2);
    return;
  }

  const data = months.map(m => {
    const items = appData.transactions.filter(t => t.date.startsWith(m));
    return {
      month: m,
      income: items.filter(t => t.type === 'income').reduce((s, t) => s + t.amount, 0),
      expense: items.filter(t => t.type === 'expense').reduce((s, t) => s + t.amount, 0)
    };
  });

  const maxVal = Math.max(...data.map(d => Math.max(d.income, d.expense)), 1);

  // 网格线
  ctx.strokeStyle = '#f0f0f0';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    const y = pad.top + ch * (i / 4);
    ctx.beginPath();
    ctx.moveTo(pad.left, y);
    ctx.lineTo(w - pad.right, y);
    ctx.stroke();
    ctx.fillStyle = '#999';
    ctx.font = '11px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`¥${(maxVal * (1 - i / 4)).toFixed(0)}`, pad.left - 8, y + 4);
  }

  const barW = cw / months.length / 3;
  const step = cw / months.length;

  data.forEach((d, i) => {
    const x = pad.left + step * i + step / 2;

    // 收入柱
    const ih = (d.income / maxVal) * ch;
    ctx.fillStyle = '#52c41a';
    ctx.fillRect(x - barW - 2, pad.top + ch - ih, barW, ih);

    // 支出柱
    const eh = (d.expense / maxVal) * ch;
    ctx.fillStyle = '#ff4d4f';
    ctx.fillRect(x + 2, pad.top + ch - eh, barW, eh);

    // 月份标签
    ctx.fillStyle = '#666';
    ctx.font = '11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(d.month.slice(5), x, h - 12);
  });

  // 图例
  ctx.fillStyle = '#52c41a';
  ctx.fillRect(w - 100, 8, 12, 12);
  ctx.fillStyle = '#333';
  ctx.font = '12px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('收入', w - 84, 18);

  ctx.fillStyle = '#ff4d4f';
  ctx.fillRect(w - 40, 8, 12, 12);
  ctx.fillStyle = '#333';
  ctx.fillText('支出', w - 24, 18);
}

function drawPieChart() {
  const canvas = document.getElementById('pie-chart');
  const ctx = canvas.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  canvas.width = rect.width * dpr;
  canvas.height = rect.height * dpr;
  ctx.scale(dpr, dpr);

  const w = rect.width, h = rect.height;
  const cx = w / 2, cy = h / 2 - 10;
  const r = Math.min(cx, cy) - 20;

  ctx.clearRect(0, 0, w, h);

  // 按分类聚合支出
  const expenses = appData.transactions.filter(t => t.type === 'expense');
  if (expenses.length === 0) {
    ctx.fillStyle = '#999';
    ctx.font = '14px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('暂无支出数据', cx, h / 2);
    return;
  }

  const grouped = {};
  expenses.forEach(t => {
    grouped[t.category] = (grouped[t.category] || 0) + t.amount;
  });

  const total = Object.values(grouped).reduce((a, b) => a + b, 0);
  const items = Object.entries(grouped).sort((a, b) => b[1] - a[1]);

  let startAngle = -Math.PI / 2;
  items.forEach(([cat, val], i) => {
    const angle = (val / total) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, r, startAngle, startAngle + angle);
    ctx.closePath();
    ctx.fillStyle = COLORS[i % COLORS.length];
    ctx.fill();
    startAngle += angle;
  });

  // 中间白圆
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.5, 0, Math.PI * 2);
  ctx.fillStyle = '#fff';
  ctx.fill();

  ctx.fillStyle = '#333';
  ctx.font = 'bold 14px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('总支出', cx, cy - 6);
  ctx.fillText(`¥${total.toFixed(0)}`, cx, cy + 14);

  // 图例
  document.getElementById('pie-legend').innerHTML = items.map(([cat, val], i) => {
    const pct = ((val / total) * 100).toFixed(1);
    return `
      <div class="legend-item">
        <div class="legend-color" style="background:${COLORS[i % COLORS.length]}"></div>
        <span>${cat} ${pct}%</span>
      </div>
    `;
  }).join('');
}

// 导入导出
function setupImportExport() {
  document.getElementById('btn-export').addEventListener('click', async () => {
    const ok = await window.electronAPI.exportData();
    if (ok) showToast('导出成功', 'success');
  });

  document.getElementById('btn-import').addEventListener('click', async () => {
    const data = await window.electronAPI.importData();
    if (data) {
      if (data.error) {
        showToast('导入失败: ' + data.error, 'error');
      } else {
        appData = data;
        showToast('导入成功', 'success');
        updateList();
        updateStats();
      }
    }
  });
}

// 工具函数
function groupBy(arr, key) {
  return arr.reduce((res, item) => {
    const k = item[key];
    (res[k] = res[k] || []).push(item);
    return res;
  }, {});
}

function debounce(fn, ms) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  };
}

function showToast(msg, type = 'success') {
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.textContent = msg;
  document.body.appendChild(toast);
  setTimeout(() => toast.remove(), 2500);
}

// 启动
init();
