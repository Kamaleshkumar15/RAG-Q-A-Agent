// Autonomous facial expression engine for the DocuMind AI robot.
// Pure JS controller (no React) driven by requestAnimationFrame from hooks.js.

export const BASE = Object.freeze({
  openL: 1, openR: 1, happyL: 0, happyR: 0,
  eyeW: 9, eyeH: 13, scaleL: 1, scaleR: 1, tiltL: 0, tiltR: 0, lookX: 0, lookY: 0,
  mouthW: 12, mouthCurve: 2.5, mouthOpen: 0, mouthRound: 0,
  headTilt: 0, headRX: 0, headRY: 0, glow: 0.55, antenna: 0.6,
  trackX: 0, trackY: 0
});

export const EXPRESSIONS = Object.freeze({
  neutral: {},
  happy: { happyL: 1, happyR: 1, mouthW: 15, mouthCurve: 5, mouthOpen: 3.2, glow: 0.85, antenna: 0.95 },
  friendly: { happyL: 0.45, happyR: 0.45, mouthW: 14, mouthCurve: 4.2, mouthOpen: 1.2, glow: 0.72, antenna: 0.8 },
  curious: { scaleL: 1.08, scaleR: 0.86, eyeW: 8.5, eyeH: 14, tiltL: -6, tiltR: 5, lookX: 2.2, headTilt: 5, mouthW: 7, mouthCurve: 0, mouthOpen: 1.6, mouthRound: 0.9, glow: 0.75, antenna: 0.9 },
  playful: { happyR: 1, scaleL: 1.05, tiltL: -5, tiltR: 4, mouthW: 13, mouthCurve: 5, mouthOpen: 1.2, headTilt: -5, glow: 0.8, antenna: 0.9 },
  surprised: { eyeW: 10.5, eyeH: 17, scaleL: 1.04, scaleR: 1.04, mouthW: 7.5, mouthOpen: 7.5, mouthRound: 1, mouthCurve: 0, glow: 0.95, antenna: 1 },
  relaxed: { eyeH: 12, openL: 0.62, openR: 0.62, mouthW: 11, mouthCurve: 3.2, glow: 0.45, antenna: 0.45, headTilt: -2 },
  looking: { lookX: 0, lookY: -1.5, mouthW: 11, mouthCurve: 2.5 },
  wink: { openR: 0.12, happyL: 0.85, mouthW: 13, mouthCurve: 4.5, mouthOpen: 1, tiltR: 4, glow: 0.8, antenna: 0.85 },
  sleeping: { openL: 0, openR: 0, mouthW: 9, mouthCurve: 1.4, mouthOpen: 0, glow: 0.14, antenna: 0.08, headTilt: 6 },
  waking: { eyeW: 10.5, eyeH: 15, mouthW: 8, mouthOpen: 3, mouthRound: 1, mouthCurve: 0, glow: 0.8, antenna: 0.9 },
  focused: { eyeH: 11.5, scaleL: 0.94, scaleR: 0.94, lookY: 1, mouthW: 8, mouthCurve: 1.2, glow: 0.6, antenna: 0.65 },
  scanning: { eyeW: 9.5, eyeH: 12, mouthW: 10, mouthCurve: 1.8, glow: 0.78, antenna: 0.95 },
  indexing: { eyeH: 10.5, scaleL: 0.92, scaleR: 0.92, mouthW: 9, mouthCurve: 1.4, glow: 0.82, antenna: 0.9 },
  thinking: { lookY: -2.4, lookX: 1.6, tiltL: -7, scaleL: 1.04, scaleR: 0.9, mouthW: 6.5, mouthCurve: -1.5, headTilt: 3, glow: 0.72, antenna: 0.8 },
  generating: { eyeH: 11.8, scaleL: 0.96, scaleR: 0.96, lookY: 0.6, mouthW: 10, mouthCurve: 2.2, mouthOpen: 1.6, glow: 0.9, antenna: 1 },
  listening: { eyeW: 10, eyeH: 15, mouthW: 8, mouthCurve: 1, mouthOpen: 2, mouthRound: 0.8, glow: 0.95, antenna: 1 },
  speaking: { eyeW: 10, eyeH: 14, happyL: 0.25, happyR: 0.25, mouthW: 12, mouthCurve: 3.4, mouthOpen: 2, glow: 0.9, antenna: 1 },
  concerned: { scaleL: 0.96, scaleR: 0.96, tiltL: 10, tiltR: -10, eyeH: 12, mouthW: 10, mouthCurve: -4, headTilt: -3, glow: 0.3, antenna: 0.25 },
  muted: { openL: 0.22, openR: 0.22, eyeH: 10, mouthW: 9, mouthCurve: 0, glow: 0.1, antenna: 0 }
});

// Autonomous idle pool only. Error, listening and processing never appear here.
export const IDLE_POOL = Object.freeze([
  ['neutral', 3], ['friendly', 2.2], ['happy', 1.6], ['curious', 1.8], ['playful', 1.1],
  ['relaxed', 1.4], ['looking', 1.8], ['surprised', 0.5], ['wink', 0.9]
]);

const EYE_KEYS = ['openL', 'openR', 'happyL', 'happyR', 'eyeW', 'eyeH', 'scaleL', 'scaleR', 'tiltL', 'tiltR', 'lookX', 'lookY'];
const MOUTH_KEYS = ['mouthW', 'mouthCurve', 'mouthOpen', 'mouthRound'];
const PARAM_KEYS = Object.keys(BASE);

const SPRINGS = {
  open: [200, 26],
  shape: [150, 20],
  mouth: [140, 18],
  head: [65, 13],
  glow: [38, 10],
  track: [120, 19]
};
function springFor(key) {
  if (key === 'trackX' || key === 'trackY') return SPRINGS.track;
  if (key === 'headTilt' || key === 'headRX' || key === 'headRY') return SPRINGS.head;
  if (key === 'glow' || key === 'antenna') return SPRINGS.glow;
  if (key === 'openL' || key === 'openR') return SPRINGS.open;
  if (MOUTH_KEYS.includes(key)) return SPRINGS.mouth;
  return SPRINGS.shape;
}

const clamp = (v, min = 0, max = 1) => Math.max(min, Math.min(max, v));
const rand = (min, max) => min + Math.random() * (max - min);
const easeOut = t => 1 - Math.pow(1 - t, 3);

function pickWeighted(pool) {
  const total = pool.reduce((sum, [, w]) => sum + w, 0);
  let r = Math.random() * total;
  for (const [name, w] of pool) { r -= w; if (r <= 0) return name; }
  return pool[pool.length - 1][0];
}

export function resolveIdleState(signals, ctx) {
  const s = signals;
  if (!s.online) return { state: 'offline', expr: 'muted' };
  if (s.error) return { state: 'error', expr: 'concerned' };
  if (s.uploading) return { state: 'scanning', expr: 'scanning' };
  if (s.preparing) return { state: 'indexing', expr: 'indexing' };
  if (s.busy) {
    if (s.streaming) return { state: 'generating', expr: 'generating' };
    const stage = String(s.stage || '').toLowerCase();
    if (/search|retriev|embed|rank|rerank|look|match/.test(stage)) return { state: 'thinking', expr: 'thinking' };
    if (/generat|stream|answer|writ|draft|compos|verif|repair/.test(stage)) return { state: 'generating', expr: 'generating' };
    return { state: 'thinking', expr: 'thinking' };
  }
  if (s.listening) return { state: 'listening', expr: 'listening' };
  if (s.speaking) return { state: 'speaking', expr: 'speaking' };
  if (ctx.typing) return { state: 'focused', expr: 'focused' };
  const reaction = ctx.reaction;
  const reactionActive = reaction && ctx.now < reaction.until;
  if (reactionActive && reaction.priority <= 4) return { state: 'reacting', expr: reaction.expr };
  if (s.pointerNear) return { state: 'curious', expr: 'curious' };
  if (reactionActive) return { state: 'reacting', expr: reaction.expr };
  if (ctx.waking && ctx.now < ctx.waking.until) return { state: 'waking', expr: 'waking' };
  if (ctx.sleeping) return { state: 'sleeping', expr: 'sleeping' };
  return { state: 'autonomous', expr: ctx.idleExpr };
}

export class RobotController {
  constructor(options = {}) {
    this.options = options;
    this.signals = { online: true, error: false, uploading: false, preparing: false, busy: false, stage: '', streaming: false, listening: false, speaking: false, pointerNear: false };
    this.reducedMotion = !!options.reduceMotion;
    this.inactivityMs = options.inactivityMs || 60000;
    this.params = {}; this.targets = {}; this.vel = {};
    for (const key of PARAM_KEYS) { this.params[key] = BASE[key]; this.targets[key] = BASE[key]; this.vel[key] = 0; }
    this.expression = 'neutral';
    this.idleExpr = 'neutral';
    this.state = 'autonomous';
    this.recent = [];
    this.sleeping = false;
    this.typing = false;
    this.typingUntil = 0;
    this.reaction = null;
    this.waking = null;
    this.blink = null;
    this.saccadeTarget = { x: 0, y: 0 };
    this.saccade = { x: 0, y: 0 };
    this.lT = { x: 0, y: 0 }; this.rT = { x: 0, y: 0 };
    this.lO = { x: 0, y: 0 }; this.rO = { x: 0, y: 0 };
    this.frame = {};
    this.timers = new Map();
    this.subscribers = new Set();
    this.paused = false;
    this.autoBlinkEnabled = false;
    this.autoExprEnabled = false;
    this.watching = false;
    this.lastActivity = 0;
    this._instant = this.reducedMotion;
    this._lastEmit = { state: '', expression: '' };
    this._resolve();
  }

  /* ---------- subscriptions ---------- */
  subscribe(fn) { this.subscribers.add(fn); fn({ state: this.state, expression: this.expression }); return () => this.subscribers.delete(fn); }
  _emit() {
    if (this.state === this._lastEmit.state && this.expression === this._lastEmit.expression) return;
    this._lastEmit = { state: this.state, expression: this.expression };
    const meta = { state: this.state, expression: this.expression };
    this.subscribers.forEach(fn => fn(meta));
  }

  /* ---------- timers ---------- */
  _schedule(name, fn, delay) {
    this._clear(name);
    const id = setTimeout(() => { this.timers.delete(name); fn(); }, delay);
    this.timers.set(name, id);
  }
  _clear(name) { const id = this.timers.get(name); if (id) { clearTimeout(id); this.timers.delete(name); } }

  /* ---------- expression morphing ---------- */
  morphEyes(target = {}) {
    for (const key of EYE_KEYS) if (key in target) this.targets[key] = target[key];
  }
  morphMouth(target = {}) {
    for (const key of MOUTH_KEYS) if (key in target) this.targets[key] = target[key];
  }
  setExpression(name) {
    const preset = EXPRESSIONS[name] ? EXPRESSIONS[name] : EXPRESSIONS.neutral;
    const full = { ...BASE, ...preset };
    this.expression = EXPRESSIONS[name] ? name : 'neutral';
    this.morphEyes(full);
    this.morphMouth(full);
    for (const key of ['headTilt', 'headRX', 'headRY', 'glow', 'antenna']) this.targets[key] = full[key];
    if (this._instant) { for (const key of PARAM_KEYS) { this.params[key] = this.targets[key]; this.vel[key] = 0; } }
  }
  transitionExpression(name) {
    if (name === this.expression) return;
    this.setExpression(name);
    this._emit();
  }

  /* ---------- state machine ---------- */
  _resolve() {
    const now = performance.now();
    if (this.typing && this.typingUntil && now >= this.typingUntil) this.typing = false;
    if (this.reaction && now >= this.reaction.until) this.reaction = null;
    if (this.waking && now >= this.waking.until) this.waking = null;
    const next = resolveIdleState(this.signals, {
      now, typing: this.typing, reaction: this.reaction, waking: this.waking,
      sleeping: this.sleeping, idleExpr: this.idleExpr
    });
    const exprChanged = next.expr !== this.expression;
    this.state = next.state;
    if (exprChanged) this.setExpression(next.expr);
    this._emit();
  }

  syncWithAIState(signals = {}) {
    const next = { ...this.signals, ...signals };
    const important = next.error || !next.online || next.uploading || next.preparing || next.busy || next.listening || next.speaking || next.streaming;
    if (important) { this.sleeping = false; this.waking = null; }
    this.signals = next;
    this._resolve();
  }
  _isInteractive() {
    const s = this.signals;
    return !!(s.error || !s.online || s.uploading || s.preparing || s.busy || s.listening || s.speaking || this.typing || s.pointerNear);
  }
  setTyping(v) {
    const value = !!v;
    this._clear('typingEnd');
    if (value) {
      this.typingUntil = performance.now() + 1400;
      if (this.sleeping) this._wakeInternal();
      this.typing = true;
      this._schedule('typingEnd', () => { this.typing = false; this.typingUntil = 0; this._resolve(); }, 1400);
      this._resolve();
    } else {
      this.typingUntil = 0;
      if (this.typing) { this.typing = false; this._resolve(); }
    }
  }
  setSpeaking(v) {
    const value = !!v;
    if (this.signals.speaking !== value) { this.signals.speaking = value; if (value) { this.sleeping = false; this.waking = null; } this._resolve(); }
  }
  setPointerNear(v) {
    const value = !!v;
    if (this.signals.pointerNear !== value) { this.signals.pointerNear = value; this._resolve(); }
  }
  reactToUser(kind) {
    const now = performance.now();
    if (kind === 'click') {
      if (this.state === 'offline' || this.state === 'error') return;
      this.reaction = { expr: 'happy', until: now + 2400, priority: 4 };
      this.doubleBlink();
      this.sleeping = false; this.waking = null;
      this._resolve();
      this._schedule('reactionEnd', () => this._resolve(), 2450);
    } else if (kind === 'success') {
      this.reaction = { expr: 'happy', until: now + 2800, priority: 5 };
      this.autoBlink();
      this._resolve();
      this._schedule('reactionEnd', () => this._resolve(), 2850);
    } else if (kind === 'wake') {
      this.wakeUp();
    }
  }

  /* ---------- eye behaviour ---------- */
  _canAnimate() { return !this.reducedMotion && !this.paused; }
  autoBlink() {
    if (!this._canAnimate() || this.state === 'sleeping' || this.state === 'offline') return;
    this.blink = { start: performance.now(), dur: 190, count: 1 };
  }
  doubleBlink() {
    if (!this._canAnimate() || this.state === 'sleeping' || this.state === 'offline') return;
    this.blink = { start: performance.now(), dur: 430, count: 2 };
  }
  randomEyeMovement() {
    if (!this._canAnimate() || this.state === 'sleeping') return;
    const ang = rand(0, Math.PI * 2);
    const r = rand(0.5, 1.7);
    this.saccadeTarget = { x: Math.cos(ang) * r, y: Math.sin(ang) * r * 0.85 };
    // Independent left/right micro movement
    this.lT = { x: rand(-1.1, 1.1), y: rand(-0.8, 0.8) };
    this.rT = { x: rand(-1.1, 1.1), y: rand(-0.8, 0.8) };
  }
  trackCursor(x, y) {
    this.targets.trackX = clamp(x, -1, 1);
    this.targets.trackY = clamp(y, -1, 1);
  }

  /* ---------- autonomous scheduling ---------- */
  startAutonomousBehavior() {
    this._startBlinkLoop();
    this._startIdleLoop();
    this._startMicroLoop();
  }
  stopAutonomousBehavior() {
    this._clear('blink'); this._clear('idle'); this._clear('micro');
  }
  _startBlinkLoop() {
    if (!this.autoBlinkEnabled || !this._canAnimate()) return;
    this._schedule('blink', () => {
      this._startBlinkLoop();
      if (Math.random() < 0.18) this.doubleBlink(); else this.autoBlink();
    }, rand(3000, 7000));
  }
  _startIdleLoop() {
    if (!this.autoExprEnabled || !this._canAnimate()) return;
    this._schedule('idle', () => {
      this._startIdleLoop();
      this.autoExpressionChange();
    }, rand(3000, 6000));
  }
  _startMicroLoop() {
    if (!this.autoExprEnabled || !this._canAnimate()) return;
    this._schedule('micro', () => {
      this._startMicroLoop();
      this.randomEyeMovement();
    }, rand(1100, 3300));
  }
  autoExpressionChange() {
    if (!this._canAnimate() || this.state !== 'autonomous') return;
    const pool = IDLE_POOL.filter(([name]) => !this.recent.includes(name));
    const pick = pickWeighted(pool.length ? pool : IDLE_POOL);
    this.recent = [...this.recent.slice(-1), pick];
    this.idleExpr = pick;
    this.randomEyeMovement();
    this._resolve();
  }
  setAutoBlink(v) {
    this.autoBlinkEnabled = !!v;
    if (this.autoBlinkEnabled) this._startBlinkLoop(); else { this._clear('blink'); this.blink = null; }
  }
  setAutoExpressions(v) {
    this.autoExprEnabled = !!v;
    if (this.autoExprEnabled) { this._startIdleLoop(); this._startMicroLoop(); }
    else { this._clear('idle'); this._clear('micro'); }
  }

  /* ---------- inactivity & sleep ---------- */
  startInactivityWatch() {
    if (this.watching) return;
    this.watching = true;
    this._onActivity = () => {
      const now = performance.now();
      if (now - this.lastActivity < 350) return;
      this.lastActivity = now;
      if (this.sleeping) this.wakeUp();
      this._resetInactivity();
    };
    ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart', 'scroll'].forEach(ev =>
      window.addEventListener(ev, this._onActivity, { passive: true })
    );
    this._resetInactivity();
  }
  stopInactivityWatch() {
    if (!this.watching) return;
    this.watching = false;
    if (this._onActivity) ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart', 'scroll'].forEach(ev => window.removeEventListener(ev, this._onActivity));
    this._clear('inactive');
  }
  _resetInactivity() {
    if (!this.watching || this.paused || this.reducedMotion) return;
    this._schedule('inactive', () => {
      if (this.paused || this.reducedMotion) return;
      this.detectInactivity();
    }, this.inactivityMs);
  }
  detectInactivity() {
    if (this._isInteractive() || this.state === 'offline' || this.state === 'error') { this._resetInactivity(); return; }
    this.enterSleepMode();
  }
  enterSleepMode() {
    if (this._isInteractive()) { this._resetInactivity(); return; }
    this.sleeping = true;
    this._resolve();
  }
  _wakeInternal() {
    this.sleeping = false;
    this.waking = { until: performance.now() + 1400 };
    this.idleExpr = 'friendly';
    this.autoBlink();
  }
  wakeUp() {
    if (!this.sleeping) return;
    this._wakeInternal();
    this._resolve();
    this._schedule('wakeEnd', () => this._resolve(), 1450);
  }

  /* ---------- reduced motion / pause ---------- */
  setReducedMotion(v) {
    const value = !!v;
    if (this.reducedMotion === value) return;
    this.reducedMotion = value;
    this._instant = value;
    if (value) {
      this.stopAutonomousBehavior();
      this._clear('inactive');
      this.blink = null;
      this.saccadeTarget = { x: 0, y: 0 }; this.saccade = { x: 0, y: 0 };
      this.lT = { x: 0, y: 0 }; this.rT = { x: 0, y: 0 };
      this.lO = { x: 0, y: 0 }; this.rO = { x: 0, y: 0 };
      this.targets.trackX = 0; this.targets.trackY = 0;
      this.params.trackX = 0; this.params.trackY = 0;
      this.setExpression(this.expression);
      this._resolve();
    } else {
      if (this.autoBlinkEnabled) this._startBlinkLoop();
      if (this.autoExprEnabled) { this._startIdleLoop(); this._startMicroLoop(); }
      if (this.watching) this._resetInactivity();
    }
  }
  setPaused(v) {
    const value = !!v;
    if (this.paused === value) return;
    this.paused = value;
    if (value) {
      this.stopAutonomousBehavior();
      this._clear('inactive');
    } else {
      this.blink = null;
      this.startAutonomousBehavior();
      if (this.watching && !this.reducedMotion) this._resetInactivity();
    }
  }

  /* ---------- per-frame simulation ---------- */
  step(dt, now) {
    if (this.paused) return;
    if (this.reaction && now >= this.reaction.until) { this.reaction = null; this._resolve(); }
    if (this.waking && now >= this.waking.until) { this.waking = null; this._resolve(); }
    const d = Math.min(0.033, Math.max(0, dt || 0));
    const p = this.params, t = this.targets, v = this.vel;
    for (const key of PARAM_KEYS) {
      if (this._instant) { p[key] = t[key]; v[key] = 0; continue; }
      const [k, damp] = springFor(key);
      let x = p[key], vel = v[key];
      const h = d / 4;
      for (let i = 0; i < 4; i++) {
        vel += ((t[key] - x) * k - vel * damp) * h;
        x += vel * h;
      }
      p[key] = x; v[key] = vel;
    }
    // saccades and independent eye offsets (smooth chase)
    const chase = Math.min(1, d * 10);
    this.saccade.x += (this.saccadeTarget.x - this.saccade.x) * chase;
    this.saccade.y += (this.saccadeTarget.y - this.saccade.y) * chase;
    this.lO.x += (this.lT.x - this.lO.x) * chase; this.lO.y += (this.lT.y - this.lO.y) * chase;
    this.rO.x += (this.rT.x - this.rO.x) * chase; this.rO.y += (this.rT.y - this.rO.y) * chase;

    // blink envelope
    let closure = 0;
    if (this.blink) {
      const b = this.blink;
      const prog = (now - b.start) / b.dur;
      if (prog >= 1) this.blink = null;
      else {
        const per = 1 / b.count;
        const lp = (prog % per) / per;
        closure = lp < 0.38 ? easeOut(lp / 0.38) : 1 - easeOut((lp - 0.38) / 0.62);
        closure = clamp(closure);
      }
    }
    const time = now / 1000;
    const state = this.state;
    const still = this._instant;

    // state-driven sweeps
    let sweepX = 0, sweepY = 0;
    if (state === 'scanning') sweepX = Math.sin(time * 2.6) * 2.6;
    else if (state === 'indexing') sweepX = Math.sin(time * 1.8) * 1.3;
    else if (state === 'thinking' && !still) sweepY = Math.sin(time * 1.3) * 0.6;

    // voice / mouth
    let mouthOpen = p.mouthOpen;
    if (!still && (state === 'speaking' || state === 'listening')) {
      const lvl = this.options.voiceRef?.current || 0;
      let osc;
      if (lvl > 0.02) osc = clamp(lvl, 0, 1);
      else {
        const speed = state === 'speaking' ? 11 : 6;
        const s = time * speed;
        osc = Math.max(0, Math.sin(s) * 0.55 + Math.sin(s * 2.17 + 1.3) * 0.3 + Math.sin(s * 4.3) * 0.15);
      }
      mouthOpen = Math.max(mouthOpen, state === 'speaking' ? 1.2 + osc * 5.6 : 0.8 + osc * 2.4);
    } else if (!still && state === 'generating') {
      mouthOpen = p.mouthOpen + (Math.sin(time * 10) * 0.5 + 0.5) * 1.8;
    }

    const wobbleAmp = still || state === 'offline' ? 0 : (state === 'scanning' ? 4.5 : 2.6);
    const wobble = Math.sin(time * (state === 'scanning' ? 5 : 2.1)) * wobbleAmp + (still ? 0 : Math.sin(time * 1.27) * 0.9);
    const pulse = 0.5 + 0.5 * Math.sin(time * (state === 'error' || state === 'offline' ? 1.3 : state === 'scanning' || state === 'indexing' ? 5 : 2.8));
    const floatAmp = still || state === 'offline' ? 0 : state === 'sleeping' ? 0.9 : 1;
    const floatY = floatAmp * ((Math.sin(time * 0.9) * 2.4 + Math.sin(time * 0.37) * 0.8) + (state === 'sleeping' ? 2 : 0));

    const f = this.frame;
    const trackX = p.trackX, trackY = p.trackY;
    f.openL = clamp(p.openL * (1 - closure * 0.96));
    f.openR = clamp(p.openR * (1 - closure * 0.96));
    f.happyL = clamp(p.happyL, 0, 1); f.happyR = clamp(p.happyR, 0, 1);
    f.eyeW = p.eyeW; f.eyeH = p.eyeH; f.scaleL = p.scaleL; f.scaleR = p.scaleR;
    f.tiltL = p.tiltL; f.tiltR = p.tiltR;
    f.lookX = p.lookX + trackX * 3.0 + sweepX + this.saccade.x + (still ? 0 : Math.sin(time * 0.7) * 0.3);
    f.lookY = p.lookY + trackY * 2.4 + sweepY + this.saccade.y + (still ? 0 : Math.sin(time * 0.53) * 0.26);
    f.offLX = this.lO.x; f.offLY = this.lO.y; f.offRX = this.rO.x; f.offRY = this.rO.y;
    f.mouthW = p.mouthW; f.mouthCurve = p.mouthCurve; f.mouthOpen = mouthOpen; f.mouthRound = clamp(p.mouthRound, 0, 1);
    f.headTilt = p.headTilt + (still ? 0 : trackX * 2.2);
    f.headRX = p.headRX - trackY * 6.5;
    f.headRY = p.headRY + trackX * 8.5;
    f.glow = clamp(p.glow, 0, 1);
    const antennaBase = clamp(p.antenna, 0, 1);
    f.antenna = antennaBase * (0.72 + 0.28 * pulse);
    f.antennaWobble = wobble;
    f.floatY = floatY;
  }
}
