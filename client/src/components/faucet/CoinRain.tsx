import { useEffect, useId, useMemo, useRef, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { useReducedMotion } from "framer-motion";
import { isLowEndDevice, scaledCount } from "../../lib/deviceTier";
import { lighten, useFramePressure } from "../../hooks/useFramePressure";

/**
 * A single drawn gold coin: a lit disc, a milled rim and an embossed star, standing on a visible edge so it has
 * thickness and reads as a solid coin rather than a sticker. Authored SVG, so it stays crisp from 18px in the rain
 * to 140px as the hero of the claim dialog.
 */
export function GoldCoin({ size = 32, className = "" }: { size?: number; className?: string }) {
  // Own gradient ids: when one coin unmounts, the others must not lose the fill it defined.
  const uid = useId().replace(/:/g, "");
  const face = `coin-face-${uid}`;
  const rim = `coin-rim-${uid}`;
  const edge = `coin-edge-${uid}`;
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-hidden="true">
      <defs>
        <radialGradient id={face} cx="35%" cy="30%" r="80%">
          <stop offset="0%" stopColor="#FFF1A8" />
          <stop offset="45%" stopColor="#F4B72E" />
          <stop offset="100%" stopColor="#B96F0B" />
        </radialGradient>
        <linearGradient id={rim} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FFE27A" />
          <stop offset="100%" stopColor="#9A5A06" />
        </linearGradient>
        <linearGradient id={edge} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#D9961A" />
          <stop offset="100%" stopColor="#6B3A03" />
        </linearGradient>
      </defs>
      {/* The coin's side: a darker disc a few units lower, the thickness you see under the face. */}
      <circle cx="32" cy="35" r="28.5" fill={`url(#${edge})`} stroke="#5E3303" strokeWidth="1" />
      {/* The face, drawn at the original proportions and lifted onto the edge. */}
      <g transform="translate(32 30.5) scale(0.95) translate(-32 -32)">
        <circle cx="32" cy="32" r="30" fill={`url(#${rim})`} />
        <circle cx="32" cy="32" r="25.5" fill={`url(#${face})`} stroke="#8A5206" strokeWidth="1.2" />
        <circle cx="32" cy="32" r="20.5" fill="none" stroke="#FFF1A8" strokeOpacity="0.55" strokeWidth="1" strokeDasharray="2 2.4" />
        <path
          d="M32 17.5l4.2 8.6 9.5 1.35-6.9 6.7 1.65 9.45L32 38.9l-8.45 4.7 1.65-9.45-6.9-6.7 9.5-1.35z"
          fill="#B96F0B"
          fillOpacity="0.85"
          stroke="#FFF1A8"
          strokeOpacity="0.7"
          strokeWidth="0.8"
          strokeLinejoin="round"
        />
      </g>
    </svg>
  );
}

/**
 * A coin turning in the air, with real thickness. The flat face squashes sideways as it turns, and a milled gold edge
 * grows out from behind it as the face narrows, so at the half-turn you see the coin's edge, a solid band, instead of
 * a hairline. Both are transform-only animations (the keyframes live in index.css), so it stays on the compositor.
 * The caller supplies the turn time and its start delay; where the effect is "lite" it should draw a plain `GoldCoin`.
 */
export function FlippingCoin({ size, duration, delay }: { size: number; duration: number; delay: number }) {
  const thickness = Math.max(3, Math.round(size * 0.2));
  const timing = `${duration}s ease-in-out ${delay}s infinite`;
  return (
    <span className="relative block" style={{ width: size, height: size }}>
      <span
        className="coin-edge absolute block will-change-transform"
        style={{
          left: "50%",
          top: "3%",
          width: thickness,
          height: "96%",
          marginLeft: -thickness / 2,
          borderRadius: thickness,
          animation: `coin-edge-flip ${timing}`,
        }}
      />
      <span className="absolute inset-0 block will-change-transform" style={{ animation: `coin-face-flip ${timing}` }}>
        <GoldCoin size={size} />
      </span>
    </span>
  );
}

/** How long the rain lasts before it removes itself. */
export const COIN_RAIN_MS = 4_200;

const COIN_COUNT = 34;

/** A stable 0..1 value per (index, salt), so the rain looks scattered but never changes between renders. */
export function spread(index: number, salt: number): number {
  const x = Math.sin(index * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

interface Drop {
  left: number;
  size: number;
  delay: number;
  fall: number;
  drift: number;
  flip: number;
  spin: number;
}

function makeDrops(): Drop[] {
  return Array.from({ length: scaledCount(COIN_COUNT) }, (_, i) => ({
    left: spread(i, 1) * 100,
    size: 26 + Math.round(spread(i, 2) * 26),
    delay: spread(i, 3) * 1.3,
    fall: 1.9 + spread(i, 4) * 1.5,
    drift: (spread(i, 5) - 0.5) * 90,
    flip: 0.55 + spread(i, 6) * 0.6,
    spin: (spread(i, 7) - 0.5) * 60,
  }));
}

/**
 * Coins pouring down the whole screen.
 *
 * Every coin is transform-only animations (a fall with a sideways drift, and a `FlippingCoin` turn that shows
 * the coin's thick edge at the half-turn like a spinning coin), so it stays on the compositor and is smooth on a
 * mid-range phone. It sits above every dialog, ignores pointer events so nothing underneath is
 * blocked, and removes itself after `COIN_RAIN_MS`. With reduced motion it renders nothing: the
 * dialog already says what happened in words.
 */
export function CoinRain({ onDone, zIndex = 80 }: { onDone?: () => void; /** Above the dialog it rains over; 80 clears the app's standard dialogs. */ zIndex?: number }) {
  const reduceMotion = useReducedMotion();
  const drops = useMemo(makeDrops, []);
  // A weak device skips the per-coin flip (the costliest effect) and keeps the fall.
  const pressured = useFramePressure();
  const lite = isLowEndDevice() || pressured;

  // The latest callback, without it being a dependency: the parent re-renders every second (the countdown),
  // and a timer that restarted on each render would never fire.
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;
  useEffect(() => {
    const id = window.setTimeout(() => onDoneRef.current?.(), COIN_RAIN_MS);
    return () => window.clearTimeout(id);
  }, []);

  if (reduceMotion) return null;

  return createPortal(
    <div aria-hidden="true" data-testid="coin-rain" className="pointer-events-none fixed inset-0 overflow-hidden" style={{ zIndex }}>
      <style>{`
        @keyframes coin-rain-fall {
          0% { transform: translate3d(0, -14vh, 0) rotate(0deg); opacity: 0; }
          8% { opacity: 1; }
          85% { opacity: 1; }
          100% { transform: translate3d(var(--coin-drift), 112vh, 0) rotate(var(--coin-spin)); opacity: 0; }
        }
      `}</style>
      {lighten(drops, pressured).map((drop, i) => (
        <span
          key={i}
          className="absolute top-0 block will-change-transform"
          style={
            {
              left: `${drop.left}%`,
              "--coin-drift": `${drop.drift}px`,
              "--coin-spin": `${drop.spin}deg`,
              animation: `coin-rain-fall ${drop.fall}s cubic-bezier(0.4, 0, 0.9, 0.6) ${drop.delay}s both`,
            } as CSSProperties
          }
        >
          {lite ? (
            <GoldCoin size={drop.size} />
          ) : (
            <FlippingCoin size={drop.size} duration={drop.flip} delay={drop.delay} />
          )}
        </span>
      ))}
    </div>,
    document.body,
  );
}

export default CoinRain;
