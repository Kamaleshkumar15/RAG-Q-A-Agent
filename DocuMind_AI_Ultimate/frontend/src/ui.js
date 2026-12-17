import { useEffect, useRef, useState } from 'react';

// Reactive media query, used for layout decisions that CSS alone cannot make.
export function useMediaQuery(query) {
  const get = () => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(query).matches : false);
  const [matches, setMatches] = useState(get);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const onChange = () => setMatches(mq.matches);
    onChange();
    if (mq.addEventListener) mq.addEventListener('change', onChange);
    else mq.addListener(onChange);
    return () => {
      if (mq.removeEventListener) mq.removeEventListener('change', onChange);
      else mq.removeListener(onChange);
    };
  }, [query]);
  return matches;
}

const FOCUSABLE = 'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';

// Moves focus into an open dialog, keeps Tab inside it and restores focus on close.
export function useFocusTrap(open, panelRef, onClose) {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement;
    const focusFirst = () => {
      const panel = panelRef.current;
      if (!panel) return;
      const preferred = panel.querySelector('[data-autofocus]');
      const items = Array.from(panel.querySelectorAll(FOCUSABLE)).filter(el => el.getClientRects().length > 0);
      const target = preferred || items[0] || panel;
      if (target === panel && !panel.hasAttribute('tabindex')) panel.setAttribute('tabindex', '-1');
      try { target.focus({ preventScroll: true }); } catch { target.focus(); }
    };
    const timer = setTimeout(focusFirst, 40);
    const onKey = e => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeRef.current?.(); return; }
      if (e.key !== 'Tab') return;
      const panel = panelRef.current;
      if (!panel) return;
      const items = Array.from(panel.querySelectorAll(FOCUSABLE)).filter(el => el.getClientRects().length > 0);
      if (!items.length) { e.preventDefault(); return; }
      const first = items[0], last = items[items.length - 1];
      const inside = panel.contains(document.activeElement);
      if (e.shiftKey && (!inside || document.activeElement === first)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (!inside || document.activeElement === last)) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKey, true);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('keydown', onKey, true);
      if (previous && typeof previous.focus === 'function' && document.contains(previous)) {
        setTimeout(() => { try { previous.focus({ preventScroll: true }); } catch { previous.focus(); } }, 0);
      }
    };
  }, [open, panelRef]);
}

// Swipe gesture to close a mobile drawer or sheet. By default it starts on a marked handle.
export function useSwipeClose(open, panelRef, onClose, options = {}) {
  const { axis = 'y', threshold = 80, handleOnly = true } = options;
  const startRef = useRef(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const panel = panelRef.current;
    if (!open || !panel) return;
    const onStart = e => {
      if (e.touches.length !== 1) { startRef.current = null; return; }
      if (handleOnly && !(e.target.closest && e.target.closest('[data-swipe-handle], .drawer-grab'))) { startRef.current = null; return; }
      const t = e.touches[0];
      startRef.current = { x: t.clientX, y: t.clientY, time: Date.now(), delta: 0, active: false };
    };
    const onMove = e => {
      const start = startRef.current;
      if (!start) return;
      const t = e.touches[0];
      const dx = t.clientX - start.x, dy = t.clientY - start.y;
      if (!start.active) {
        if (axis === 'y') {
          if (dy <= 0 || Math.abs(dx) > Math.abs(dy)) return;
          if (dy > 8) { start.active = true; panel.style.transition = 'none'; }
        } else {
          if (dx >= 0 || Math.abs(dy) > Math.abs(dx)) return;
          if (dx < -8) { start.active = true; panel.style.transition = 'none'; }
        }
      }
      if (!start.active) return;
      start.delta = axis === 'y' ? Math.max(0, dy) : Math.min(0, dx);
      panel.style.transform = axis === 'y' ? `translateY(${start.delta}px)` : `translateX(${start.delta}px)`;
    };
    const onEnd = () => {
      const start = startRef.current;
      startRef.current = null;
      panel.style.transition = '';
      panel.style.transform = '';
      if (!start?.active) return;
      const distance = axis === 'y' ? start.delta : -start.delta;
      const speed = distance / Math.max(1, Date.now() - start.time);
      if (distance > threshold || speed > 0.55) closeRef.current?.();
    };
    panel.addEventListener('touchstart', onStart, { passive: true });
    panel.addEventListener('touchmove', onMove, { passive: true });
    panel.addEventListener('touchend', onEnd, { passive: true });
    panel.addEventListener('touchcancel', onEnd, { passive: true });
    return () => {
      panel.removeEventListener('touchstart', onStart);
      panel.removeEventListener('touchmove', onMove);
      panel.removeEventListener('touchend', onEnd);
      panel.removeEventListener('touchcancel', onEnd);
      panel.style.transition = '';
      panel.style.transform = '';
    };
  }, [open, panelRef, axis, threshold, handleOnly]);
}
