require('dotenv').config();
const readline = require('readline');
const path = require('path');
const { chromium } = require('playwright');

const USERNAME = process.env.FEIDE_USERNAME || process.env.USERNAME;
const PASSWORD = process.env.FEIDE_PASSWORD || process.env.PASSWORD;

if (!USERNAME || !PASSWORD) {
  console.error('Error: USERNAME and PASSWORD not found in .env file!');
  process.exit(1);
}

// === BOT STATE ===
const botState = {
  running: true,
  speedMultiplier: 1.0,
  stopAnimation: false,
  highSpeedConfirmed: false,
  pendingConfirm: null // 'highSpeed' | 'stopAnimation' | null
};

let activePage = null;

// --- Toggle animation speedhack (hidden from Object.keys(window) & Function.toString) ---
async function applyAnimationState(page, enabled) {
  if (!page) return;
  try {
    await page.evaluate((isEnabled) => {
      if (!window.__skogenSaved) {
        const origToString = Function.prototype.toString;
        const spoofMap = new WeakMap();

        Function.prototype.toString = function() {
          if (spoofMap.has(this)) return spoofMap.get(this);
          return origToString.call(this);
        };
        spoofMap.set(Function.prototype.toString, 'function toString() { [native code] }');

        const nativeTimeout = window.setTimeout.bind(window);
        const nativeAnimate = Element.prototype.animate;

        window.__skogenToggle = (enable) => {
          const oldStyle = document.getElementById('skogen-anim-opt');
          if (enable) {
            if (!oldStyle) {
              const style = document.createElement('style');
              style.id = 'skogen-anim-opt';
              style.innerHTML = `
                *, *::before, *::after {
                  transition-duration: 0.001s !important;
                  transition-delay: 0s !important;
                  animation-duration: 0.001s !important;
                  animation-delay: 0s !important;
                }
              `;
              (document.head || document.documentElement).appendChild(style);
            }

            const fastTimeout = function(fn, delay, ...args) {
              return nativeTimeout(fn, delay ? delay / 20 : 0, ...args);
            };
            spoofMap.set(fastTimeout, 'function setTimeout() { [native code] }');
            window.setTimeout = fastTimeout;

            const fastAnimate = function(...args) {
              const anim = nativeAnimate.apply(this, args);
              try { anim.finish(); } catch { anim.playbackRate = 1000; }
              return anim;
            };
            spoofMap.set(fastAnimate, 'function animate() { [native code] }');
            Element.prototype.animate = fastAnimate;
          } else {
            oldStyle?.remove();
            window.setTimeout = nativeTimeout;
            Element.prototype.animate = nativeAnimate;
          }
        };

        Object.defineProperty(window, '__skogenSaved', { value: true, enumerable: false });
        Object.defineProperty(window, '__skogenToggle', { value: window.__skogenToggle, enumerable: false });
      }

      window.__skogenToggle(isEnabled);
    }, enabled);
  } catch {
    // Ignore if page is currently navigating
  }
}

// --- Terminal Hotkeys & Confirmation Prompts ---
readline.emitKeypressEvents(process.stdin);
if (process.stdin.isTTY) {
  process.stdin.setRawMode(true);
}

function printStatus() {
  console.log(
    `[Status: ${botState.running ? 'RUNNING' : 'PAUSED'}] | ` +
    `[Speed: ${botState.speedMultiplier.toFixed(1)}x] | ` +
    `[Stop Animation (A): ${botState.stopAnimation ? 'ON' : 'OFF'}]`
  );
}

process.stdin.on('keypress', async (str, key) => {
  if ((key.ctrl && key.name === 'c') || key.name === 'q') {
    console.log('\nShutting down...');
    process.exit(0);
  }

  // Handle pending Y/N confirmation prompt
  if (botState.pendingConfirm) {
    if (key.name === 'y') {
      const action = botState.pendingConfirm;
      botState.pendingConfirm = null;

      if (action === 'highSpeed') {
        botState.highSpeedConfirmed = true;
        botState.speedMultiplier = Math.min(10.0, Number((botState.speedMultiplier + 0.2).toFixed(1)));
        console.log('High speed confirmed.');
        printStatus();
      } else if (action === 'stopAnimation') {
        botState.stopAnimation = true;
        console.log('Stop Animation enabled.');
        printStatus();
        await applyAnimationState(activePage, true);
      }
    } else if (key.name === 'n' || key.name === 'escape') {
      botState.pendingConfirm = null;
      console.log('Action cancelled.');
      printStatus();
    }
    return;
  }

  if (key.name === 'space') {
    botState.running = !botState.running;
    printStatus();
  }

  if (key.name === 'up') {
    const nextSpeed = Math.min(10.0, Number((botState.speedMultiplier + 0.2).toFixed(1)));
    if (nextSpeed > 1.4 && !botState.highSpeedConfirmed) {
      botState.pendingConfirm = 'highSpeed';
      console.log('\n[WARNING] Setting speed above 1.4x increases the risk of server-side timing detection.');
      console.log('Do you want to proceed? Press [Y] for Yes or [N] for No:');
      return;
    }
    botState.speedMultiplier = nextSpeed;
    printStatus();
  }

  if (key.name === 'down') {
    botState.speedMultiplier = Math.max(0.2, Number((botState.speedMultiplier - 0.2).toFixed(1)));
    printStatus();
  }

  if (key.name === 'a') {
    if (!botState.stopAnimation) {
      botState.pendingConfirm = 'stopAnimation';
      console.log('\n[WARNING] "Stop Animation" injects CSS/JS overrides and triggers rapid level restarts.');
      console.log('This can be detected by anti-bot checks. Press [Y] to enable or [N] to cancel:');
      return;
    } else {
      botState.stopAnimation = false;
      printStatus();
      await applyAnimationState(activePage, false);
    }
  }
});

// --- Math Solver (+ and -) ---
const gcd = (a, b) => (b ? gcd(b, a % b) : Math.abs(a));
const reduce = (n, d) => {
  if (!d) return null;
  const g = gcd(n, d) || 1;
  return Array.of(n / g, d / g);
};

function readNumber(tokens) {
  if (tokens.length === 1 && tokens.at(0) === '?') return null;
  if (tokens.length === 1 && /^\d+$/.test(tokens.at(0))) return Array.of(Number(tokens.at(0)), 1);
  if (tokens.length === 2 && tokens.every((x) => /^\d+$/.test(x))) {
    return reduce(Number(tokens.at(0)), Number(tokens.at(1)));
  }
  return undefined;
}

const plus = (a, b) => reduce(a.at(0) * b.at(1) + b.at(0) * a.at(1), a.at(1) * b.at(1));
const minus = (a, b) => reduce(a.at(0) * b.at(1) - b.at(0) * a.at(1), a.at(1) * b.at(1));
const equal = (a, b) => a && b && a.at(0) * b.at(1) === b.at(0) * a.at(1);

function parseSide(tokens) {
  const groups = Array.of();
  const signs = Array.of(1);
  let group = Array.of();
  for (const t of tokens) {
    if (t === '+' || t === '-' || t === '−') {
      groups.push(readNumber(group));
      signs.push(t === '+' ? 1 : -1);
      group = Array.of();
    } else {
      group.push(t);
    }
  }
  groups.push(readNumber(group));
  return { groups, signs };
}

function signedSum(side) {
  let total = Array.of(0, 1);
  side.groups.forEach((g, i) => {
    if (g === null) return;
    total = side.signs.at(i) > 0 ? plus(total, g) : minus(total, g);
  });
  return total;
}

const splitOpsRegex = new RegExp('(\\+|-|−|=)', 'g');

function solve(text) {
  const tokens = text.replace(splitOpsRegex, ' $1 ').trim().split(/\s+/);
  const eq = tokens.indexOf('=');
  if (eq < 1) return null;

  let left = parseSide(tokens.slice(0, eq));
  let right = parseSide(tokens.slice(eq + 1));

  const all = left.groups.concat(right.groups);
  if (all.some((x) => x === undefined)) return null;
  if (all.filter((x) => x === null).length !== 1) return null;

  if (right.groups.includes(null)) {
    const tmp = left;
    left = right;
    right = tmp;
  }

  const idx = left.groups.indexOf(null);
  const sign = left.signs.at(idx);
  const diff = minus(signedSum(right), signedSum(left));
  return sign > 0 ? diff : minus(Array.of(0, 1), diff);
}

// --- Biometric Mouse Kinematics (Bezier Curves + Overshoot + Tremor) ---
const rand = (min, max) => Math.random() * (max - min) + min;
const randInt = (min, max) => Math.floor(rand(min, max + 1));
const sleep = (ms) => new Promise((r) => setTimeout(r, Math.max(20, Math.round(ms / botState.speedMultiplier))));

let cursor = { x: rand(200, 900), y: rand(150, 600) };

async function moveBezierSegment(page, fromX, fromY, toX, toY, steps) {
  const ctrlX = (fromX + toX) / 2 + rand(-110, 110);
  const ctrlY = (fromY + toY) / 2 + rand(-90, 90);

  for (let i = 1; i <= steps; i++) {
    if (!botState.running) return;
    const t = i / steps;
    const ease = t * (2 - t);

    const tremorX = i < steps ? rand(-0.9, 0.9) : 0;
    const tremorY = i < steps ? rand(-0.9, 0.9) : 0;

    const x = (1 - ease) * (1 - ease) * fromX + 2 * (1 - ease) * ease * ctrlX + ease * ease * toX + tremorX;
    const y = (1 - ease) * (1 - ease) * fromY + 2 * (1 - ease) * ease * ctrlY + ease * ease * toY + tremorY;

    await page.mouse.move(x, y);
    await sleep(randInt(4, 11));
  }
}

async function humanClick(page, locator) {
  if (!botState.running) return false;
  const box = await locator.boundingBox();
  if (!box || box.width === 0 || box.height === 0) return false;

  const offsetX = ((Math.random() + Math.random()) / 2 - 0.5) * (box.width * 0.55);
  const offsetY = ((Math.random() + Math.random()) / 2 - 0.5) * (box.height * 0.55);
  const targetX = box.x + box.width / 2 + offsetX;
  const targetY = box.y + box.height / 2 + offsetY;

  if (Math.random() < 0.35) {
    const overX = targetX + rand(-16, 16);
    const overY = targetY + rand(-12, 12);
    await moveBezierSegment(page, cursor.x, cursor.y, overX, overY, randInt(10, 15));
    await sleep(randInt(20, 55));
    await moveBezierSegment(page, overX, overY, targetX, targetY, randInt(3, 5));
  } else {
    await moveBezierSegment(page, cursor.x, cursor.y, targetX, targetY, randInt(12, 18));
  }
cursor = { x: targetX, y: targetY };
if (!botState.running) return false;
await sleep(randInt(40, 100));
await page.mouse.down();
await sleep(randInt(55, 130));
await page.mouse.up();
return true;
}
// --- Cognitive Load & Mistake Probability ---
function analyzeQuestion(questionText, solvedCount) {
let min = 750;
let max = 1250;
let mistakeProb = 0.02;
const tokens = questionText.replace(splitOpsRegex, ' $1 ').trim().split(/\s+/);
const eqIndex = tokens.indexOf('=');
if (tokens.indexOf('?') !== tokens.length - 1) {
min += 350; max += 700;
mistakeProb += 0.015;
}
if (tokens.includes('-') || tokens.includes('−')) {
min += 200; max += 400;
mistakeProb += 0.01;
}
const sides = Array.of(tokens.slice(0, eqIndex), tokens.slice(eqIndex + 1));
const denominators = Array.of();
let termCount = 0;
for (const side of sides) {
let currentNumTokens = Array.of();
for (const t of side) {
if (t === '+' || t === '-' || t === '−') {
termCount++;
if (currentNumTokens.length === 2) denominators.push(currentNumTokens.at(1));
if (currentNumTokens.some((n) => Number(n) >= 10)) { min += 220; max += 480; }
if (currentNumTokens.some((n) => Number(n) >= 50)) { min += 280; max += 550; }
currentNumTokens = Array.of();
} else if (/^\d+$/.test(t)) {
currentNumTokens.push(t);
}
}
termCount++;
if (currentNumTokens.length === 2) denominators.push(currentNumTokens.at(1));
if (currentNumTokens.some((n) => Number(n) >= 10)) { min += 220; max += 480; }
if (currentNumTokens.some((n) => Number(n) >= 50)) { min += 280; max += 550; }
}
if (termCount > 3) { min += (termCount - 3) * 280; max += (termCount - 3) * 550; }
if (denominators.length > 0) {
min += 550; max += 950;
mistakeProb += 0.02;
if (new Set(denominators).size > 1) {
min += 650; max += 1300;
mistakeProb += 0.02;
}
}
const fatigueBonus = Math.min(350, solvedCount * 7);
min += fatigueBonus;
max += fatigueBonus;
if (Math.random() < 0.07) {
min += 1500;
max += 3200;
}
return {
thinkMs: randInt(min, max),
mistakeProb: Math.min(0.08, mistakeProb)
};
}
// --- Automatic Feide Login ---
async function ensureLoggedIn(page, targetUrl) {
await page.goto(targetUrl, { waitUntil: 'domcontentloaded' });
await new Promise((r) => setTimeout(r, 2000));
if (page.url().includes('skolenmin.cdu.no') && !page.url().includes('feide')) {
console.log('Using saved login session.');
return;
}
console.log('Feide login required...');
await page.goto('https://skolenmin.cdu.no', { waitUntil: 'domcontentloaded' });
const orgInput = page.locator('#org_selector_filter');
await orgInput.waitFor({ state: 'visible', timeout: 15000 });
await orgInput.click();
await orgInput.pressSequentially('Eigersund ', { delay: 45 });
await new Promise((r) => setTimeout(r, 600));
for (let i = 0; i < 4; i++) {
await page.keyboard.press('Enter');
await new Promise((r) => setTimeout(r, 250));
}
const usernameInput = page.locator('article form input:not([type="hidden"])').nth(0);
const passwordInput = page.locator('input[type="password"]').first();
await usernameInput.waitFor({ state: 'visible', timeout: 15000 });
await usernameInput.pressSequentially(USERNAME, { delay: 40 });
await passwordInput.pressSequentially(PASSWORD, { delay: 40 });
await new Promise((r) => setTimeout(r, 300));
const submitBtn = page.locator('form button[type="submit"]').first();
if (await submitBtn.isVisible()) {
await submitBtn.click();
} else {
await passwordInput.press('Enter');
}
try {
const savedAccountBtn = page.locator('article section ul li a').first();
await savedAccountBtn.waitFor({ state: 'visible', timeout: 3000 });
await savedAccountBtn.click();
} catch {}
if (!page.url().includes('skolenmin.cdu.no')) {
await page.waitForURL(new RegExp('skolenmin\.cdu\.no'), {
waitUntil: 'domcontentloaded',
timeout: 20000
});
}
console.log('Login successful!');
await page.goto(targetUrl, { waitUntil: 'domcontentloaded' });
}
// --- Main Execution ---
(async () => {
const userDataDir = path.join(__dirname, 'chrome-profile');
const context = await chromium.launchPersistentContext(userDataDir, {
headless: false,
viewport: { width: 1366, height: 768 },
locale: 'nb-NO',
timezoneId: 'Europe/Oslo',
args: Array.of(
'--no-sandbox',
'--disable-blink-features=AutomationControlled',
'--window-size=1366,768'
)
});
const page = context.pages().at(0) || (await context.newPage());
activePage = page;
page.on('load', () => {
if (botState.stopAnimation) {
applyAnimationState(page, true);
}
});
// PASTE YOUR SKOGEN ADDISJON URL BELOW
const targetUrl = 'https://skolenmin.cdu.no/_/juleduell-6acce283ffd4932a7ed17212';
try {
await ensureLoggedIn(page, targetUrl);
console.log('\n=== TERMINAL CONTROLS ===');
console.log('[Space] — Pause / Resume | [Up/Down Arrows] — Speed | [A] — Stop Animation | [Q] — Quit');
printStatus();
let solvedCount = 0;
let nextBreakAt = randInt(25, 40);
while (true) {
if (!botState.running || botState.pendingConfirm) {
await new Promise((r) => setTimeout(r, 300));
continue;
}
if (solvedCount >= nextBreakAt) {
const breakSec = randInt(8, 20);
console.log(`Taking a natural student break for ${breakSec}s...`);
await new Promise((r) => setTimeout(r, breakSec * 1000));
nextBreakAt = solvedCount + randInt(25, 40);
}
try {
const heading = page.locator('main h1').first();
if (await heading.isVisible()) {
const question = (await heading.innerText()).trim();
// 1. Solve math equation
if (question.includes('=')) {
const answer = solve(question);
if (answer) {
const buttons = await page.locator('main button:not([disabled])').all();
const validChoices = Array.of();
let correctBtn = null;
for (const btn of buttons) {
const rawText = (await btn.innerText()).replace(/^Riktig svar.?\s*/i, '').trim();
const label = rawText.split(/\s+/);
const parsed = readNumber(label);
if (parsed !== undefined) {
validChoices.push(btn);
if (equal(parsed, answer)) {
correctBtn = btn;
}
}
}
if (correctBtn) {
const { thinkMs, mistakeProb } = analyzeQuestion(question, solvedCount);
let targetBtn = correctBtn;
if (validChoices.length > 1 && Math.random() < mistakeProb) {
const wrong = validChoices.filter((b) => b !== correctBtn);
targetBtn = wrong.at(randInt(0, wrong.length - 1));
}
await sleep(thinkMs);
if (!botState.running) continue;
await humanClick(page, targetBtn);
solvedCount++;
console.log(`${solvedCount}] Solved: ${question} (${thinkMs}ms`);
}
}
}
// 2. Reward selection (Sjanse)
const bonusesGrid = page.locator('main div[class*="bonuses"]').first();
if (/velg\s+en\s+gave/i.test(question) || (await bonusesGrid.isVisible())) {
const sjanseBtn = bonusesGrid.locator('> div', { hasText: /sjanse/i }).locator('button:not([disabled])').first();
const fallbackBtn = bonusesGrid.locator('> div').first().locator('button:not([disabled])').first();
const targetBtn = (await sjanseBtn.isVisible()) ? sjanseBtn : fallbackBtn;
if (await targetBtn.isVisible()) {
await sleep(randInt(250, 450));
if (!botState.running) continue;
await humanClick(page, targetBtn);
console.log('Selected reward (Sjanse)');
if (botState.stopAnimation && botState.running) {
await sleep(randInt(400, 700));
const backBtn = page.locator('button[class*="backButton"], header button, a[class*="back"]').first();
if (await backBtn.isVisible()) {
await humanClick(page, backBtn);
}
await sleep(randInt(500, 850));
const skogenLink = page.locator('a', { hasText: /Skogen\s*Addisjon/i }).first();
if (await skogenLink.isVisible()) {
await humanClick(page, skogenLink);
}
}
}
}
}
// 3. Action buttons
for (const name of Array.of('Kjemp', 'Fortsett', 'Avslutt')) {
const btn = page.locator('main button:not([disabled])', { hasText: new RegExp('^' + name + '$') }).first();
if (await btn.isVisible()) {
await sleep(randInt(350, 700));
if (!botState.running) continue;
await humanClick(page, btn);
break;
}
}
// 4. Enter Skogen Addisjon from menu
const skogenMenuLink = page.locator('a', { hasText: /Skogen\s*Addisjon/i }).first();
if (await skogenMenuLink.isVisible()) {
await sleep(randInt(500, 900));
if (!botState.running) continue;
await humanClick(page, skogenMenuLink);
}
} catch (e) {
// Ignore React re-render errors
}
await sleep(randInt(300, 550));
}
} catch (err) {
console.error('Error:', err);
await page.screenshot({ path: 'error.png' });
} finally {
await context.close();
}
})();