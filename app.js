// ============================================================
//  Калькулятор (модель из моей Лаб.1 — память, клавиатура,
//  обработка ошибок, повтор «=») + регистрация Service Worker
//  и кнопка установки PWA.
// ============================================================

// ---------- МОДЕЛЬ ----------
const Calc = {
  current: '0', previous: null, operator: null,
  replaceOnNext: false, memory: 0, memoryActive: false, expression: '',
  lastOp: null, lastOperand: null, errored: false,

  inputDigit(d) {
    if (this.errored) this.clearError();
    if (this.replaceOnNext) { this.current = '0'; this.replaceOnNext = false; if (this.operator === null) this.expression = ''; }
    if (this.current === '0') this.current = '';
    if (this.current.replace(/[-,]/g, '').length >= 16) return;
    this.current += String(d);
  },
  inputComma() {
    if (this.errored) this.clearError();
    if (this.replaceOnNext) { this.current = '0'; this.replaceOnNext = false; if (this.operator === null) this.expression = ''; }
    if (this.current === '') this.current = '0';
    if (!this.current.includes(',')) this.current += ',';
  },
  clearAll() { this.current = '0'; this.previous = null; this.operator = null; this.expression = ''; this.replaceOnNext = false; this.lastOp = null; this.lastOperand = null; this.errored = false; },
  clearEntry() { this.current = '0'; this.replaceOnNext = false; this.errored = false; },
  clearError() { this.clearAll(); },
  backspace() {
    if (this.errored) { this.clearError(); return; }
    if (this.replaceOnNext) return;
    if (this.current.length <= 1 || (this.current.length === 2 && this.current.startsWith('-'))) this.current = '0';
    else this.current = this.current.slice(0, -1);
  },
  negate() {
    if (this.errored) this.clearError();
    if (this.current === '0' || this.current === '') return;
    this.current = this.current.startsWith('-') ? this.current.slice(1) : '-' + this.current;
  },
  setOperator(op) {
    if (this.errored) this.clearError();
    const x = this.parse(this.current);
    if (this.previous !== null && this.operator !== null && !this.replaceOnNext) {
      const r = this.applyOp(this.previous, x, this.operator);
      if (r === null) return;
      this.previous = r; this.current = this.format(r);
    } else if (this.replaceOnNext && this.operator !== null) {
      this.operator = op; this.expression = `${this.format(this.previous)} ${this.opSymbol(op)}`; return;
    } else { this.previous = x; }
    this.operator = op;
    this.expression = `${this.format(this.previous)} ${this.opSymbol(op)}`;
    this.replaceOnNext = true;
  },
  equals() {
    if (this.errored) { this.clearError(); return; }
    if (this.operator !== null && this.previous !== null) {
      const x = this.parse(this.current);
      const r = this.applyOp(this.previous, x, this.operator);
      if (r === null) return;
      this.expression = `${this.format(this.previous)} ${this.opSymbol(this.operator)} ${this.format(x)} =`;
      this.lastOp = this.operator; this.lastOperand = x;
      this.current = this.format(r); this.previous = null; this.operator = null; this.replaceOnNext = true;
    } else if (this.lastOp !== null) {
      const a = this.parse(this.current);
      const r = this.applyOp(a, this.lastOperand, this.lastOp);
      if (r === null) return;
      this.expression = `${this.format(a)} ${this.opSymbol(this.lastOp)} ${this.format(this.lastOperand)} =`;
      this.current = this.format(r); this.replaceOnNext = true;
    }
  },
  applyOp(a, b, op) {
    let r;
    if (op === '+') r = a + b;
    else if (op === '-') r = a - b;
    else if (op === '*') r = a * b;
    else if (op === '/') { if (b === 0) { this.setError('Деление на ноль'); return null; } r = a / b; }
    if (!isFinite(r)) { this.setError('Переполнение'); return null; }
    return r;
  },
  memClear() { this.memory = 0; this.memoryActive = false; },
  memRecall() { if (!this.memoryActive) return; this.current = this.format(this.memory); this.replaceOnNext = true; this.errored = false; },
  memAdd() { if (this.errored) this.clearError(); this.memory += this.parse(this.current); this.memoryActive = true; this.replaceOnNext = true; },
  memSub() { if (this.errored) this.clearError(); this.memory -= this.parse(this.current); this.memoryActive = true; this.replaceOnNext = true; },
  parse(s) { return typeof s === 'string' ? Number(s.replace(',', '.')) : Number(s); },
  format(n) { if (!isFinite(n)) return 'Ошибка'; return parseFloat(n.toPrecision(14)).toString().replace('.', ','); },
  opSymbol(op) { return { '+': '+', '-': '−', '*': '×', '/': '÷' }[op] || op; },
  setError(msg) { this.current = msg; this.previous = null; this.operator = null; this.replaceOnNext = true; this.errored = true; },
};

// ---------- ВЬЮ ----------
const $display = document.getElementById('display');
const $expr = document.getElementById('expr');

function render() {
  $display.textContent = Calc.current === '' ? '0' : Calc.current;
  $expr.textContent = Calc.expression;
  document.querySelectorAll('[data-mem="MC"],[data-mem="MR"]').forEach(el =>
    el.classList.toggle('disabled', !Calc.memoryActive));
}

function handleAction(a) {
  if (a === 'equals') Calc.equals();
  else if (a === 'clear') Calc.clearAll();
  else if (a === 'clearEntry') Calc.clearEntry();
  else if (a === 'backspace') Calc.backspace();
  else if (a === 'negate') Calc.negate();
  else if (a === 'comma') Calc.inputComma();
}
function handleMem(m) {
  if (m === 'MC') Calc.memClear();
  else if (m === 'MR') Calc.memRecall();
  else if (m === 'M+') Calc.memAdd();
  else if (m === 'M-') Calc.memSub();
}

document.querySelector('.calc').addEventListener('click', (e) => {
  const t = e.target.closest('[data-digit],[data-op],[data-action],[data-mem]');
  if (!t) return;
  if (t.dataset.digit !== undefined) Calc.inputDigit(t.dataset.digit);
  else if (t.dataset.op) Calc.setOperator(t.dataset.op);
  else if (t.dataset.action) handleAction(t.dataset.action);
  else if (t.dataset.mem) handleMem(t.dataset.mem);
  render();
});

document.addEventListener('keydown', (e) => {
  const k = e.key;
  if (/^[0-9]$/.test(k)) Calc.inputDigit(k);
  else if (k === '.' || k === ',') Calc.inputComma();
  else if (k === '+' || k === '-' || k === '*' || k === '/') Calc.setOperator(k);
  else if (k === 'Enter' || k === '=') { e.preventDefault(); Calc.equals(); }
  else if (k === 'Backspace') Calc.backspace();
  else if (k === 'Escape') Calc.clearAll();
  else if (k === 'Delete') Calc.clearEntry();
  else return;
  render();
});

render();

// ---------- ИНДИКАТОР СЕТИ ----------
const $badge = document.getElementById('net-badge');
function updateNet() {
  const online = navigator.onLine;
  $badge.style.color = online ? '#2ecc71' : '#e53935';
  $badge.title = online ? 'Онлайн' : 'Офлайн (работает из кэша)';
}
window.addEventListener('online', updateNet);
window.addEventListener('offline', updateNet);
updateNet();

// ---------- РЕГИСТРАЦИЯ SERVICE WORKER ----------
// PWA-ядро: SW кэширует файлы и отдаёт их офлайн.
// Регистрируем по относительному пути, чтобы работало и на
// GitHub Pages (/<repo>/), и локально (/).
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('serviceworker.js')
      .then(reg => console.log('Service Worker зарегистрирован, scope:', reg.scope))
      .catch(err => console.log('Ошибка регистрации Service Worker:', err));
  });
}

// ---------- КНОПКА УСТАНОВКИ (beforeinstallprompt) ----------
let installPrompt = null;
const installButton = document.getElementById('install');

window.addEventListener('beforeinstallprompt', (event) => {
  // Браузер готов предложить установку — перехватываем, показываем свою кнопку.
  event.preventDefault();
  installPrompt = event;
  installButton.hidden = false;
});

installButton.addEventListener('click', async () => {
  if (!installPrompt) return;
  const result = await installPrompt.prompt();
  console.log('Результат установки:', result.outcome);
  installPrompt = null;
  installButton.hidden = true;
});

window.addEventListener('appinstalled', () => {
  installPrompt = null;
  installButton.hidden = true;
  console.log('Приложение установлено');
});

// Экспорт модели для unit-тестов на Node (в браузере не мешает).
if (typeof module !== 'undefined') module.exports = Calc;
