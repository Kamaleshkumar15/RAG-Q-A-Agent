import React, { useCallback, useRef } from 'react';
import {
  useRobotStateMachine, useAutoBlink, useAutonomousExpression, useEyeTracking,
  useFacialMorphing, useIdleDetection, useAIStateReaction, useVoiceLevel
} from '../robot/hooks.js';

const EYE_Y = 71;
const MOUTH_Y = 88.5;
let uidCounter = 0;

function drawEye(refs, { cx, open, happy, w, h, scale, tilt, x, y, opacity }) {
  const rect = refs.rect.current, arc = refs.arc.current;
  if (!rect || !arc) return;
  const ww = Math.max(2.6, w * scale);
  const hh = Math.max(2.2, h * scale * Math.max(0.05, open));
  const ex = cx + x, ey = EYE_Y + y;
  const rot = `rotate(${tilt.toFixed(2)} ${ex.toFixed(2)} ${ey.toFixed(2)})`;
  rect.setAttribute('x', (ex - ww / 2).toFixed(2));
  rect.setAttribute('y', (ey - hh / 2).toFixed(2));
  rect.setAttribute('width', ww.toFixed(2));
  rect.setAttribute('height', hh.toFixed(2));
  rect.setAttribute('rx', (Math.min(ww, hh) / 2).toFixed(2));
  rect.setAttribute('transform', rot);
  rect.setAttribute('opacity', (opacity * (1 - happy)).toFixed(3));
  const aw = ww;
  arc.setAttribute('d', `M ${(ex - aw / 2).toFixed(2)} ${(ey + 2.2).toFixed(2)} Q ${ex.toFixed(2)} ${(ey - 8.2).toFixed(2)} ${(ex + aw / 2).toFixed(2)} ${(ey + 2.2).toFixed(2)}`);
  arc.setAttribute('transform', rot);
  arc.setAttribute('stroke-width', Math.max(2.6, 3.4 * scale).toFixed(2));
  arc.setAttribute('opacity', (opacity * happy).toFixed(3));
}

export default function RobotFace({
  online = true, error = false, uploading = false, preparing = false, busy = false,
  stage = '', streaming = false, listening = false, completedAt = 0, reduceMotion = false
}) {
  const uidRef = useRef(++uidCounter);
  const uid = 'rb' + uidRef.current;
  const rootRef = useRef(null), tiltRef = useRef(null), glowRef = useRef(null);
  const antennaRef = useRef(null), bulbRef = useRef(null), bulbHaloRef = useRef(null);
  const shadowRef = useRef(null);
  const eyeL = { rect: useRef(null), arc: useRef(null) };
  const eyeR = { rect: useRef(null), arc: useRef(null) };
  const mouthLineRef = useRef(null), mouthFillRef = useRef(null);

  const voiceRef = useVoiceLevel(listening);
  const { controller, meta } = useRobotStateMachine({ reduceMotion, voiceRef });

  const applyFrame = useCallback(f => {
    const root = rootRef.current; if (!root) return;
    root.style.transform = `translate3d(0, ${f.floatY.toFixed(2)}px, 0)`;
    if (tiltRef.current) {
      tiltRef.current.style.transform = `perspective(700px) rotateX(${f.headRX.toFixed(2)}deg) rotateY(${f.headRY.toFixed(2)}deg) rotateZ(${f.headTilt.toFixed(2)}deg)`;
    }
    const g = f.glow;
    if (glowRef.current) glowRef.current.style.opacity = (g < 0.18 ? g : 0.28 + g * 0.72).toFixed(3);
    if (antennaRef.current) antennaRef.current.setAttribute('transform', `rotate(${f.antennaWobble.toFixed(2)} 80 38)`);
    if (bulbRef.current) bulbRef.current.style.opacity = (0.12 + f.antenna * 0.88).toFixed(3);
    if (bulbHaloRef.current) bulbHaloRef.current.style.opacity = (f.antenna * 0.5).toFixed(3);
    if (shadowRef.current) {
      shadowRef.current.setAttribute('transform', `translate(80 136) scale(${(1.02 - f.floatY * 0.035).toFixed(3)} 1)`);
      shadowRef.current.style.opacity = (0.9 - f.floatY * 0.06).toFixed(3);
    }
    const eyeOpacity = 0.2 + g * 0.8;
    drawEye(eyeL, { cx: 64, open: f.openL, happy: f.happyL, w: f.eyeW, h: f.eyeH, scale: f.scaleL, tilt: f.tiltL, x: f.lookX + f.offLX, y: f.lookY + f.offLY, opacity: eyeOpacity });
    drawEye(eyeR, { cx: 96, open: f.openR, happy: f.happyR, w: f.eyeW, h: f.eyeH, scale: f.scaleR, tilt: f.tiltR, x: f.lookX + f.offRX, y: f.lookY + f.offRY, opacity: eyeOpacity });
    const mcx = 80 + f.lookX * 0.3, mcy = MOUTH_Y + f.lookY * 0.2;
    const mw = Math.max(2, f.mouthW);
    const line = mouthLineRef.current, fill = mouthFillRef.current;
    if (line) {
      line.setAttribute('d', `M ${(mcx - mw / 2).toFixed(2)} ${(mcy - f.mouthCurve * 0.15).toFixed(2)} Q ${mcx.toFixed(2)} ${(mcy + f.mouthCurve * 1.8).toFixed(2)} ${(mcx + mw / 2).toFixed(2)} ${(mcy - f.mouthCurve * 0.15).toFixed(2)}`);
      line.setAttribute('opacity', (eyeOpacity * Math.max(0, 1 - f.mouthOpen / 1.8)).toFixed(3));
    }
    if (fill) {
      fill.setAttribute('cx', mcx.toFixed(2));
      fill.setAttribute('cy', (mcy + f.mouthCurve * 0.35).toFixed(2));
      fill.setAttribute('rx', Math.max(0.5, (mw / 2) * (1 - f.mouthRound * 0.28)).toFixed(2));
      fill.setAttribute('ry', Math.max(0.5, f.mouthOpen / 2).toFixed(2));
      fill.setAttribute('opacity', (eyeOpacity * Math.min(1, f.mouthOpen / 1.5)).toFixed(3));
    }
  }, []);

  // Behaviour hooks: each one only configures its own concern on the shared controller.
  useAIStateReaction(controller, { online, error, uploading, preparing, busy, stage, streaming, listening, completedAt });
  useAutoBlink(controller, !reduceMotion);
  useAutonomousExpression(controller, !reduceMotion);
  useIdleDetection(controller, !reduceMotion);
  useEyeTracking(controller, rootRef, !reduceMotion);
  useFacialMorphing(controller, applyFrame, reduceMotion);

  return (
    <div className="robot" ref={rootRef} data-state={meta.state} data-expression={meta.expression} aria-hidden="true">
      <div className="robot-glow" ref={glowRef} />
      <div className="robot-tilt" ref={tiltRef}>
        <svg className="robot-svg" viewBox="20 6 120 136" focusable="false">
          <defs>
            <linearGradient id={`${uid}-shell`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="var(--r-shell-1, #ffffff)" />
              <stop offset="1" stopColor="var(--r-shell-2, #e8f0ff)" />
            </linearGradient>
            <linearGradient id={`${uid}-screen`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="var(--r-screen-1, #f5f9ff)" />
              <stop offset="1" stopColor="var(--r-screen-2, #e2ecff)" />
            </linearGradient>
          </defs>

          <ellipse ref={shadowRef} cx="0" cy="0" rx="42" ry="5.5" fill="var(--r-shadow, rgba(37,99,235,.2))" style={{ filter: 'blur(2px)' }} />

          <g ref={antennaRef}>
            <line x1="80" y1="41" x2="80" y2="22" stroke="var(--r-edge, #b9cdf5)" strokeWidth="3" strokeLinecap="round" />
            <circle ref={bulbHaloRef} cx="80" cy="18.5" r="10" fill="var(--r-accent, #14b8a6)" opacity="0" style={{ filter: 'blur(4px)' }} />
            <circle ref={bulbRef} cx="80" cy="18.5" r="4.6" fill="var(--r-accent, #14b8a6)" />
          </g>

          <rect x="25" y="63" width="11" height="27" rx="5.5" fill={`url(#${uid}-shell)`} stroke="var(--r-edge, #b9cdf5)" strokeWidth="1.2" />
          <rect x="124" y="63" width="11" height="27" rx="5.5" fill={`url(#${uid}-shell)`} stroke="var(--r-edge, #b9cdf5)" strokeWidth="1.2" />

          <rect x="34" y="38" width="92" height="78" rx="27" fill={`url(#${uid}-shell)`} stroke="var(--r-edge, #b9cdf5)" strokeWidth="1.5" />
          <path d="M 54 45 Q 80 39 106 45" fill="none" stroke="#ffffff" strokeOpacity=".55" strokeWidth="2.4" strokeLinecap="round" />
          <rect x="45" y="49" width="70" height="54" rx="19" fill={`url(#${uid}-screen)`} stroke="var(--r-edge, #b9cdf5)" strokeWidth="1" />
          <path d="M 53 58 Q 62 53 74 53.5" fill="none" stroke="#ffffff" strokeOpacity=".5" strokeWidth="2" strokeLinecap="round" />

          <g className="robot-eye">
            <rect ref={eyeL.rect} fill="var(--r-eye, #2563eb)" />
            <path ref={eyeL.arc} fill="none" stroke="var(--r-eye, #2563eb)" strokeLinecap="round" />
          </g>
          <g className="robot-eye">
            <rect ref={eyeR.rect} fill="var(--r-eye, #2563eb)" />
            <path ref={eyeR.arc} fill="none" stroke="var(--r-eye, #2563eb)" strokeLinecap="round" />
          </g>
          <g className="robot-mouth">
            <path ref={mouthLineRef} fill="none" stroke="var(--r-mouth, #14b8a6)" strokeWidth="3.2" strokeLinecap="round" />
            <ellipse ref={mouthFillRef} fill="var(--r-mouth, #14b8a6)" opacity="0" />
          </g>
        </svg>
      </div>
    </div>
  );
}
