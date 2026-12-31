import React, { useCallback, useEffect, useRef, useState } from "react";

export type MotionFrequency = "frequent" | "occasional" | "rare";

export interface ConfirmPulseResult {
  pulsing: boolean;
  pulseProps: { "data-pulse": string; className: string };
  triggerPulse: () => void;
}

export function useConfirmPulse(): ConfirmPulseResult {
  const [pulsing, setPulsing] = useState<boolean>(false);
  const timerRef = useRef<number | null>(null);

  const triggerPulse = useCallback((): void => {
    setPulsing(true);
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      setPulsing(false);
    }, 280);
  }, []);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  return {
    pulsing,
    pulseProps: {
      "data-pulse": pulsing ? "confirmed" : "idle",
      className: "ui-pulse-confirm",
    },
    triggerPulse,
  };
}

export function ExpandMorph({
  open,
  children,
}: {
  open: boolean;
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <div className="ui-expand-morph" data-open={open ? "true" : "false"} aria-hidden={!open}>
      <div className="ui-expand-morph-inner">{children}</div>
    </div>
  );
}

export function IconCrossfade({
  active,
  whenActive,
  whenIdle,
  label,
}: {
  active: boolean;
  whenActive: React.ReactNode;
  whenIdle: React.ReactNode;
  label: string;
}): React.ReactElement {
  return (
    <span className="ui-icon-morph" aria-label={label}>
      <span className="ui-icon-morph-layer" data-active={active ? "true" : "false"} aria-hidden={!active}>
        {whenActive}
      </span>
      <span className="ui-icon-morph-layer" data-active={!active ? "true" : "false"} aria-hidden={active}>
        {whenIdle}
      </span>
    </span>
  );
}

export function RubberBandScroll({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}): React.ReactElement {
  const [stretchPx, setStretchPx] = useState<number>(0);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const touchStartYRef = useRef<number | null>(null);

  const handleWheel = (ev: React.WheelEvent<HTMLDivElement>): void => {
    const elem = containerRef.current;
    if (!elem) return;
    const atTop = elem.scrollTop <= 0 && ev.deltaY < 0;
    const atBottom = elem.scrollTop + elem.clientHeight >= elem.scrollHeight - 1 && ev.deltaY > 0;
    if (atTop || atBottom) {
      const resistance = Math.max(-14, Math.min(14, -ev.deltaY * 0.12));
      setStretchPx(resistance);
      window.setTimeout(() => setStretchPx(0), 140);
    }
  };

  const handleTouchStart = (ev: React.TouchEvent<HTMLDivElement>): void => {
    if (ev.touches.length > 0) {
      touchStartYRef.current = ev.touches[0].clientY;
    }
  };

  const handleTouchMove = (ev: React.TouchEvent<HTMLDivElement>): void => {
    const elem = containerRef.current;
    if (!elem || touchStartYRef.current === null || ev.touches.length === 0) return;
    const deltaY = ev.touches[0].clientY - touchStartYRef.current;
    const atTop = elem.scrollTop <= 0 && deltaY > 0;
    const atBottom = elem.scrollTop + elem.clientHeight >= elem.scrollHeight - 1 && deltaY < 0;
    if (atTop || atBottom) {
      setStretchPx(Math.max(-18, Math.min(18, deltaY * 0.25)));
    }
  };

  const handleTouchEnd = (): void => {
    touchStartYRef.current = null;
    setStretchPx(0);
  };

  return (
    <div
      ref={containerRef}
      onWheel={handleWheel}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      className={`ui-rubber-scroll ${className}`.trim()}
      data-overscroll="rubber-band"
      style={{ transform: stretchPx === 0 ? undefined : `translateY(${stretchPx}px)` }}
    >
      {children}
    </div>
  );
}
