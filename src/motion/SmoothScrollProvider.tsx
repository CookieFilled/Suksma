import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import Lenis from 'lenis';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { LENIS_CONFIG, POINTER_CONFIG } from './config';
import { dampedLerpAlpha, lerp } from './physics';

gsap.registerPlugin(ScrollTrigger);

export interface MotionFrameState {
  /** Elapsed time in seconds supplied by gsap.ticker. */
  time: number;
  /** Clamped delta time since previous tick in seconds. */
  dt: number;
  /** Raw client pointer coordinates (or viewport center prior to pointer motion). */
  mouseX: number;
  mouseY: number;
  /** Smoothly damped pointer coordinates for shader/canvas field reactions. */
  smoothMouseX: number;
  smoothMouseY: number;
  /** True once a pointer has entered the document viewport. */
  pointerActive: boolean;
  /** Current document vertical scroll offset in CSS pixels. */
  scrollY: number;
  /** Smoothed scroll velocity (px/frame equivalent from Lenis or scroll delta). */
  scrollVelocity: number;
}

export type TickListener = (state: MotionFrameState) => void;

export interface MotionEngineContextValue {
  reducedMotion: boolean;
  finePointer: boolean;
  scrollTo: (target: string | number | HTMLElement, options?: { offset?: number; immediate?: boolean }) => void;
  setScrollLocked: (locked: boolean) => void;
  refreshScroll: () => void;
  subscribeTick: (listener: TickListener) => () => void;
  getFrameState: () => Readonly<MotionFrameState>;
}

const MotionEngineContext = createContext<MotionEngineContextValue | null>(null);

const SCROLL_STOP_SELECTOR =
  '[data-lenis-prevent], .ide-scroll-pane, .ns-msgs, .ns-chat, #agent-app, aside, main, pre, textarea, select, [role="dialog"]';

function getInitialMediaMatch(query: string): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia(query).matches;
}

export function SmoothScrollProvider({ children }: { children: React.ReactNode }) {
  const [reducedMotion, setReducedMotion] = useState<boolean>(() =>
    getInitialMediaMatch('(prefers-reduced-motion: reduce)')
  );
  const [finePointer, setFinePointer] = useState<boolean>(() =>
    getInitialMediaMatch('(pointer: fine)')
  );

  const lenisRef = useRef<Lenis | null>(null);
  const listenersRef = useRef<Set<TickListener>>(new Set());
  const rawVelocityRef = useRef(0);
  const lastScrollYRef = useRef(0);

  const frameStateRef = useRef<MotionFrameState>({
    time: 0,
    dt: 1 / 60,
    mouseX: typeof window !== 'undefined' ? window.innerWidth * 0.5 : 720,
    mouseY: typeof window !== 'undefined' ? window.innerHeight * 0.38 : 340,
    smoothMouseX: typeof window !== 'undefined' ? window.innerWidth * 0.5 : 720,
    smoothMouseY: typeof window !== 'undefined' ? window.innerHeight * 0.38 : 340,
    pointerActive: false,
    scrollY: 0,
    scrollVelocity: 0,
  });

  // React to system accessibility / pointer capability changes live.
  useEffect(() => {
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const pointerQuery = window.matchMedia('(pointer: fine)');

    const onMotionChange = (event: MediaQueryListEvent) => setReducedMotion(event.matches);
    const onPointerChange = (event: MediaQueryListEvent) => setFinePointer(event.matches);

    motionQuery.addEventListener('change', onMotionChange);
    pointerQuery.addEventListener('change', onPointerChange);
    return () => {
      motionQuery.removeEventListener('change', onMotionChange);
      pointerQuery.removeEventListener('change', onPointerChange);
    };
  }, []);

  // Single unified animation loop via gsap.ticker driving Lenis, ScrollTrigger, pointer smoothing, and subscribers.
  useEffect(() => {
    const state = frameStateRef.current;
    state.scrollY = window.scrollY;
    lastScrollYRef.current = window.scrollY;

    let lenis: Lenis | null = null;
    if (!reducedMotion) {
      lenis = new Lenis({
        lerp: LENIS_CONFIG.lerp,
        smoothWheel: LENIS_CONFIG.smoothWheel,
        wheelMultiplier: LENIS_CONFIG.wheelMultiplier,
        touchMultiplier: LENIS_CONFIG.touchMultiplier,
        autoRaf: false,
        prevent: (node: HTMLElement) => {
          if (!(node instanceof Element)) return false;
          if (document.documentElement.scrollHeight <= document.documentElement.clientHeight + 4) {
            return true;
          }
          const stopper = node.closest(SCROLL_STOP_SELECTOR);
          if (stopper) {
            if (stopper.matches('[data-lenis-prevent], .ide-scroll-pane, #agent-app, [role="dialog"], textarea, select')) {
              return true;
            }
            if (stopper.scrollHeight > stopper.clientHeight + 1) return true;
          }
          let cur: Element | null = node;
          while (cur && cur !== document.body) {
            const ov = window.getComputedStyle(cur).overflowY;
            if ((ov === 'auto' || ov === 'scroll') && cur.scrollHeight > cur.clientHeight + 1) {
              return true;
            }
            cur = cur.parentElement;
          }
          return false;
        },
      });

      lenis.on('scroll', (instance: Lenis) => {
        state.scrollY = instance.scroll;
        rawVelocityRef.current = instance.velocity;
        ScrollTrigger.update();
      });

      lenisRef.current = lenis;
    } else {
      lenisRef.current = null;
    }

    const onNativeScroll = () => {
      if (lenisRef.current) return;
      const currentY = window.scrollY;
      rawVelocityRef.current = currentY - lastScrollYRef.current;
      lastScrollYRef.current = currentY;
      state.scrollY = currentY;
      ScrollTrigger.update();
    };

    const onPointerMove = (event: PointerEvent) => {
      state.mouseX = event.clientX;
      state.mouseY = event.clientY;
      state.pointerActive = true;
    };

    const onPointerLeave = () => {
      state.pointerActive = false;
    };

    const onTick = (time: number, deltaRatioMs: number) => {
      const dt = Math.min(Math.max(deltaRatioMs / 1000, 0.001), 0.1);
      state.time = time;
      state.dt = dt;

      if (lenis) {
        lenis.raf(time * 1000);
      } else {
        rawVelocityRef.current *= 0.85;
      }

      const mouseAlpha = dampedLerpAlpha(POINTER_CONFIG.mouseDamping, dt);
      const velocityAlpha = dampedLerpAlpha(POINTER_CONFIG.velocityDamping, dt);
      state.smoothMouseX = lerp(state.smoothMouseX, state.mouseX, mouseAlpha);
      state.smoothMouseY = lerp(state.smoothMouseY, state.mouseY, mouseAlpha);
      state.scrollVelocity = lerp(state.scrollVelocity, rawVelocityRef.current, velocityAlpha);

      if (Math.abs(state.scrollVelocity) < 0.01 && Math.abs(rawVelocityRef.current) < 0.01) {
        state.scrollVelocity = 0;
      }

      if (!document.hidden && listenersRef.current.size > 0) {
        listenersRef.current.forEach((listener) => listener(state));
      }
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    document.addEventListener('pointerleave', onPointerLeave, { passive: true });
    window.addEventListener('scroll', onNativeScroll, { passive: true });

    gsap.ticker.add(onTick);
    gsap.ticker.lagSmoothing(0);

    const refreshRaf = window.requestAnimationFrame(() => {
      ScrollTrigger.refresh();
    });

    return () => {
      window.cancelAnimationFrame(refreshRaf);
      gsap.ticker.remove(onTick);
      window.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('pointerleave', onPointerLeave);
      window.removeEventListener('scroll', onNativeScroll);
      if (lenis) {
        lenis.destroy();
        lenisRef.current = null;
      }
    };
  }, [reducedMotion]);

  const scrollTo = useCallback(
    (target: string | number | HTMLElement, options?: { offset?: number; immediate?: boolean }) => {
      const offset = options?.offset ?? -64;
      const immediate = options?.immediate ?? reducedMotion;
      if (lenisRef.current) {
        lenisRef.current.scrollTo(target, { offset, immediate });
        return;
      }
      if (typeof target === 'number') {
        window.scrollTo({ top: target + offset, behavior: 'auto' });
        return;
      }
      const element =
        typeof target === 'string' ? document.querySelector<HTMLElement>(target) : target;
      if (element) {
        const top = element.getBoundingClientRect().top + window.scrollY + offset;
        window.scrollTo({ top: Math.max(0, top), behavior: 'auto' });
      }
    },
    [reducedMotion]
  );

  const setScrollLocked = useCallback((locked: boolean) => {
    if (locked) {
      lenisRef.current?.stop();
    } else {
      lenisRef.current?.start();
    }
  }, []);

  const refreshScroll = useCallback(() => {
    ScrollTrigger.refresh();
  }, []);

  const subscribeTick = useCallback((listener: TickListener) => {
    listenersRef.current.add(listener);
    return () => {
      listenersRef.current.delete(listener);
    };
  }, []);

  const getFrameState = useCallback(() => frameStateRef.current, []);

  const value = useMemo<MotionEngineContextValue>(
    () => ({
      reducedMotion,
      finePointer,
      scrollTo,
      setScrollLocked,
      refreshScroll,
      subscribeTick,
      getFrameState,
    }),
    [reducedMotion, finePointer, scrollTo, setScrollLocked, refreshScroll, subscribeTick, getFrameState]
  );

  return <MotionEngineContext.Provider value={value}>{children}</MotionEngineContext.Provider>;
}

export function useMotionEngine(): MotionEngineContextValue {
  const ctx = useContext(MotionEngineContext);
  if (!ctx) {
    throw new Error('useMotionEngine must be used inside SmoothScrollProvider.');
  }
  return ctx;
}
