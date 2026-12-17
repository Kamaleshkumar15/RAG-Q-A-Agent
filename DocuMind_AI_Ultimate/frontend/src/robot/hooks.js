import { useEffect, useRef, useState } from 'react';
import { RobotController } from './engine.js';

// Owns the finite-state controller and applies the reduced-motion setting.
export function useRobotStateMachine(options = {}) {
  const ref = useRef(null);
  if (!ref.current) ref.current = new RobotController(options);
  const controller = ref.current;
  const { reduceMotion } = options;
  useEffect(() => { controller.setReducedMotion(!!reduceMotion); }, [controller, reduceMotion]);
  const [meta, setMeta] = useState({ state: controller.state, expression: controller.expression });
  useEffect(() => controller.subscribe(setMeta), [controller]);
  return { controller, meta };
}

// Random blinking every 3-7 s (double blinks are handled by the controller loop).
export function useAutoBlink(controller, enabled) {
  useEffect(() => {
    controller.setAutoBlink(!!enabled);
    return () => controller.setAutoBlink(false);
  }, [controller, enabled]);
}

// Autonomous idle expression + random eye movement loops.
export function useAutonomousExpression(controller, enabled) {
  useEffect(() => {
    controller.setAutoExpressions(!!enabled);
    return () => controller.setAutoExpressions(false);
  }, [controller, enabled]);
}

// Smooth cursor-following eyes, near detection and click reaction.
export function useEyeTracking(controller, rootRef, enabled) {
  useEffect(() => {
    if (!enabled) { controller.setPointerNear(false); controller.trackCursor(0, 0); return; }
    let raf = 0, nx = 0, ny = 0, pending = false, near = false;
    const flush = () => {
      raf = 0;
      if (pending) { pending = false; controller.trackCursor(nx, ny); }
    };
    const onMove = e => {
      const el = rootRef.current; if (!el) return;
      const r = el.getBoundingClientRect(); if (!r.width) return;
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const dx = e.clientX - cx, dy = e.clientY - cy;
      nx = Math.max(-1, Math.min(1, dx / 280));
      ny = Math.max(-1, Math.min(1, dy / 220));
      pending = true;
      if (!raf) raf = requestAnimationFrame(flush);
      const isNear = Math.hypot(dx, dy) < Math.max(r.width, r.height) * 1.45;
      if (isNear !== near) { near = isNear; controller.setPointerNear(near); }
    };
    const onDown = e => {
      const el = rootRef.current;
      if (el && e.target instanceof Node && el.contains(e.target)) controller.reactToUser('click');
    };
    const onLeave = () => { if (near) { near = false; controller.setPointerNear(false); } };
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerdown', onDown, { passive: true });
    window.addEventListener('blur', onLeave);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('blur', onLeave);
      if (raf) cancelAnimationFrame(raf);
      controller.setPointerNear(false);
      controller.trackCursor(0, 0);
    };
  }, [controller, rootRef, enabled]);
}

// requestAnimationFrame loop that steps the controller and writes the SVG, plus tab-visibility pause.
export function useFacialMorphing(controller, apply, reducedMotion) {
  useEffect(() => {
    if (reducedMotion) {
      const draw = () => { controller.step(0, performance.now()); apply(controller.frame, performance.now()); };
      const unsub = controller.subscribe(draw);
      draw();
      return unsub;
    }
    let raf = 0, last = 0, hidden = false;
    const loop = now => {
      raf = 0;
      if (hidden) return;
      const dt = last ? (now - last) / 1000 : 0.016;
      last = now;
      controller.step(dt, now);
      apply(controller.frame, now);
      raf = requestAnimationFrame(loop);
    };
    const onVisibility = () => {
      hidden = document.hidden;
      controller.setPaused(hidden);
      if (hidden) { cancelAnimationFrame(raf); raf = 0; last = 0; }
      else if (!raf) { last = 0; raf = requestAnimationFrame(loop); }
    };
    document.addEventListener('visibilitychange', onVisibility);
    onVisibility();
    if (!hidden && !raf) raf = requestAnimationFrame(loop);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      cancelAnimationFrame(raf);
    };
  }, [controller, apply, reducedMotion]);
}

// 60 s inactivity sleep, wake-up on any activity.
export function useIdleDetection(controller, enabled) {
  useEffect(() => {
    if (!enabled) return;
    controller.startInactivityWatch();
    return () => controller.stopInactivityWatch();
  }, [controller, enabled]);
}

// Connects real application signals to the robot state machine.
export function useAIStateReaction(controller, signals) {
  const { online, error, uploading, preparing, busy, stage, streaming, completedAt } = signals;

  useEffect(() => {
    controller.syncWithAIState({
      online: online !== false,
      error: !!error,
      uploading: !!uploading,
      preparing: !!preparing,
      busy: !!busy,
      stage: stage || '',
      streaming: !!streaming
    });
  }, [controller, online, error, uploading, preparing, busy, stage, streaming]);

  useEffect(() => {
    controller.syncWithAIState({ listening: !!signals.listening });
  }, [controller, signals.listening]);

  // User typing detection (real keyboard input in any field).
  useEffect(() => {
    const onKey = e => {
      const t = e.target;
      if (!t || !t.tagName) return;
      const typing = t.tagName === 'TEXTAREA' || (t.tagName === 'INPUT' && !['checkbox', 'radio', 'file', 'range'].includes((t.type || '').toLowerCase())) || t.isContentEditable === true;
      if (typing) controller.setTyping(true);
    };
    window.addEventListener('keydown', onKey, true);
    return () => { window.removeEventListener('keydown', onKey, true); controller.setTyping(false); };
  }, [controller]);

  // Answer completed reaction.
  const prevComplete = useRef(completedAt);
  useEffect(() => {
    if (completedAt && completedAt !== prevComplete.current) controller.reactToUser('success');
    prevComplete.current = completedAt;
  }, [controller, completedAt]);

  // Text-to-speech playback detection.
  useEffect(() => {
    const synth = typeof window !== 'undefined' ? window.speechSynthesis : null;
    if (!synth) return;
    const id = setInterval(() => controller.setSpeaking(!!synth.speaking && !synth.paused), 220);
    return () => { clearInterval(id); controller.setSpeaking(false); };
  }, [controller]);
}

// Real microphone level through the Web Audio API while listening. Falls back to 0.
export function useVoiceLevel(active) {
  const levelRef = useRef(0);
  useEffect(() => {
    if (!active || typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) { levelRef.current = 0; return; }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) { levelRef.current = 0; return; }
    let cancelled = false, ctx = null, stream = null, raf = 0, analyser = null, data = null;
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (cancelled) { stream.getTracks().forEach(t => t.stop()); return; }
        ctx = new Ctx();
        const src = ctx.createMediaStreamSource(stream);
        analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        src.connect(analyser);
        data = new Uint8Array(analyser.fftSize);
        const tick = () => {
          if (cancelled) return;
          analyser.getByteTimeDomainData(data);
          let sum = 0;
          for (let i = 0; i < data.length; i++) { const v = (data[i] - 128) / 128; sum += v * v; }
          levelRef.current = Math.min(1, Math.sqrt(sum / data.length) * 3.4);
          raf = requestAnimationFrame(tick);
        };
        tick();
      } catch { levelRef.current = 0; }
    })();
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      levelRef.current = 0;
      if (stream) stream.getTracks().forEach(t => t.stop());
      try { ctx?.close(); } catch { /* ignore */ }
    };
  }, [active]);
  return levelRef;
}
