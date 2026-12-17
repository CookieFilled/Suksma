/**
 * Central motion tuning parameters for सूक्ष्म · Sūkṣma.
 * Adjust damping, easing, and parallax intensities here without touching component code.
 */

export const LENIS_CONFIG = {
  /** Inertial smoothing factor per frame (lower = softer glide, higher = snappier). */
  lerp: 0.08,
  /** Enable inertial smoothing on mouse wheel input. */
  smoothWheel: true,
  /** Multiplier for wheel scroll delta. */
  wheelMultiplier: 0.95,
  /** Keep touch scrolling responsive on trackpads and mobile devices. */
  touchMultiplier: 1.5,
} as const;

export const REVEAL_CONFIG = {
  /** Starting downward translation as a percentage of the masked word height. */
  yPercent: 110,
  /** Subtle skew and rotation that relax cleanly into baseline alignment. */
  skewY: 2.6,
  rotate: 0.9,
  /** Individual word settle duration in seconds. */
  duration: 0.85,
  /** Delay between consecutive words in seconds. */
  stagger: 0.04,
  /** Deceleration curve for crisp editorial settle. */
  ease: 'power4.out',
  /** ScrollTrigger viewport entry threshold for below-the-fold titles. */
  triggerStart: 'top 90%',
} as const;

export const PARALLAX_CONFIG = {
  /** Scrub lag in seconds tying ScrollTrigger progress smoothly to Lenis scroll. */
  scrub: 1.2,
  /** Subtle GPU-composited displacement ranges (yPercent / scale) to preserve legibility. */
  heroLeadY: -10,
  moleculeStageY: -4.5,
  moleculeStageScaleFrom: 0.985,
  moleculeStageScaleTo: 1.015,
  benchmarksY: -2.2,
  protocolY: -2.2,
} as const;

export const MAGNETIC_CONFIG = {
  /** Frame-rate independent lerp decay constant (higher = tighter spring feel). */
  damping: 11.5,
  /** Default fraction of pointer offset transferred to the control. */
  defaultStrength: 0.22,
  /** Default maximum translation in CSS pixels along each axis. */
  maxOffset: 7,
  /** Distance threshold in pixels below which idle updates pause completely. */
  settleThreshold: 0.05,
} as const;

export const POINTER_CONFIG = {
  /** Frame-rate independent smoothing constant for global u_mouse tracking. */
  mouseDamping: 8.5,
  /** Smoothing constant for Lenis scroll velocity fed to the ambient field. */
  velocityDamping: 7.0,
} as const;

export const AMBIENT_FIELD_CONFIG = {
  /** Base horizontal/vertical lattice spacing in CSS pixels. */
  gridSpacing: 72,
  /** Cap device pixel ratio to keep full-viewport canvas lightweight at 60fps. */
  maxDpr: 1.5,
  /** Influence radius in CSS pixels around the smoothed cursor dipole. */
  mouseRadius: 240,
  /** Maximum angular/positional field deflection near the pointer. */
  mouseDisplacement: 14,
  /** Maximum short tick length representing local potential gradient vector. */
  vectorLength: 10,
  /** Vertical drift responsiveness to smoothed scroll velocity. */
  scrollVelocityScale: 0.42,
  /** Soft drifting harmonic nodes rendered over the lattice. */
  nodeCount: 18,
} as const;

export const PIPELINE_CONFIG = {
  /** Extra scroll distance in pixels while the 4-stage pipeline stays pinned on desktop. */
  pinDistance: 1500,
  /** Scrub smoothness for the pinned progress bar and stage tracking. */
  scrub: 0.6,
} as const;

export const CURSOR_TRAIL_CONFIG = {
  /** Number of spline nodes along the tapering cursor filament. */
  pointCount: 28,
  /** Tightness of the anchor node tracking the cursor's rear tail stem (1/s). */
  headDamping: 32,
  /** Rate at which each node tracks its predecessor. */
  tailFollowRate: 21.5,
  /** Offset from pointer hotspot (0, 0 arrow tip) to the arrow's rear tail stem in CSS pixels. */
  tailOffsetX: 11,
  tailOffsetY: 17,
  /** Razor-sharp inner hairline thickness in CSS pixels near the pointer tail join. */
  coreWidth: 1.3,
  /** Soft tight halo thickness wrapping the core filament. */
  midGlowWidth: 3.8,
  /** Wide whisper-light ambient glow ribbon around the trail. */
  outerGlowWidth: 8.5,
  /** Cap device pixel ratio for effortless 60fps drawing. */
  maxDpr: 1.5,
  /** Pixel radius within which the tail is considered fully collapsed (idle sleep). */
  idleCollapsePx: 0.14,
} as const;
