import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Sparkles, X } from 'lucide-react';
import { VenomButton } from '@/components/VenomButton';

interface HeroPreloaderProps {
  isReady: boolean;
  loadingProgress: number;
  onComplete: () => void;
}

interface Point {
  x: number;
  y: number;
  alpha: number;
}

interface Stroke {
  points: Point[];
}

export const HeroPreloader: React.FC<HeroPreloaderProps> = ({
  isReady,
  loadingProgress,
  onComplete,
}) => {
  const [isExiting, setIsExiting] = useState(false);
  const [drawProgress, setDrawProgress] = useState(0); // 0 to 100 based on interaction heuristic
  const [userInteracted, setUserInteracted] = useState(false);
  const [tracingFinished, setTracingFinished] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef(false);
  const strokesRef = useRef<Stroke[]>([]);
  const currentStrokeRef = useRef<Point[]>([]);
  const drawnLettersRef = useRef<{ S: boolean; P: boolean; Y: boolean }>({
    S: false,
    P: false,
    Y: false,
  });

  // Letter bounding boxes (percentages of canvas width/height)
  const letterZones = useRef({
    S: { minX: 0.15, maxX: 0.38, minY: 0.3, maxY: 0.7 },
    P: { minX: 0.39, maxX: 0.61, minY: 0.3, maxY: 0.7 },
    Y: { minX: 0.62, maxX: 0.85, minY: 0.3, maxY: 0.7 },
  });

  const handleStartExit = useCallback(() => {
    if (isExiting) return;
    setIsExiting(true);
    setTimeout(() => {
      onComplete();
    }, 700);
  }, [isExiting, onComplete]);

  // If ready and user has not interacted for 3.5 seconds, or tracing finished
  useEffect(() => {
    if (tracingFinished && isReady) {
      const timer = setTimeout(() => {
        handleStartExit();
      }, 450);
      return () => clearTimeout(timer);
    }
  }, [tracingFinished, isReady, handleStartExit]);

  // Setup drawing canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      canvas.width = rect.width * dpr;
      canvas.height = rect.height * dpr;
      redrawAll();
    };

    resize();
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, []);

  const redrawAll = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    ctx.lineWidth = 4 * dpr;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    strokesRef.current.forEach((stroke) => {
      if (stroke.points.length < 2) return;
      ctx.beginPath();
      ctx.strokeStyle = '#c0a77e';
      ctx.shadowColor = 'rgba(201, 167, 122, 0.6)';
      ctx.shadowBlur = 10 * dpr;

      ctx.moveTo(stroke.points[0].x, stroke.points[0].y);
      for (let i = 1; i < stroke.points.length; i++) {
        const pt = stroke.points[i];
        ctx.lineTo(pt.x, pt.y);
      }
      ctx.stroke();
    });

    if (currentStrokeRef.current.length > 1) {
      ctx.beginPath();
      ctx.strokeStyle = '#e8d8b9';
      ctx.shadowColor = 'rgba(232, 216, 185, 0.8)';
      ctx.shadowBlur = 14 * dpr;

      ctx.moveTo(currentStrokeRef.current[0].x, currentStrokeRef.current[0].y);
      for (let i = 1; i < currentStrokeRef.current.length; i++) {
        const pt = currentStrokeRef.current[i];
        ctx.lineTo(pt.x, pt.y);
      }
      ctx.stroke();
    }
  };

  const checkLetterHit = (normX: number, normY: number) => {
    const zones = letterZones.current;
    let updated = false;

    if (!drawnLettersRef.current.S && normX >= zones.S.minX && normX <= zones.S.maxX && normY >= zones.S.minY && normY <= zones.S.maxY) {
      drawnLettersRef.current.S = true;
      updated = true;
    }
    if (!drawnLettersRef.current.P && normX >= zones.P.minX && normX <= zones.P.maxX && normY >= zones.P.minY && normY <= zones.P.maxY) {
      drawnLettersRef.current.P = true;
      updated = true;
    }
    if (!drawnLettersRef.current.Y && normX >= zones.Y.minX && normX <= zones.Y.maxX && normY >= zones.Y.minY && normY <= zones.Y.maxY) {
      drawnLettersRef.current.Y = true;
      updated = true;
    }

    if (updated) {
      const hits = (drawnLettersRef.current.S ? 1 : 0) + (drawnLettersRef.current.P ? 1 : 0) + (drawnLettersRef.current.Y ? 1 : 0);
      const score = Math.round((hits / 3) * 100);
      setDrawProgress(score);
      if (hits === 3) {
        setTracingFinished(true);
      }
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    isDrawingRef.current = true;
    setUserInteracted(true);
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const x = (e.clientX - rect.left) * dpr;
    const y = (e.clientY - rect.top) * dpr;

    currentStrokeRef.current = [{ x, y, alpha: 1 }];

    const normX = (e.clientX - rect.left) / rect.width;
    const normY = (e.clientY - rect.top) / rect.height;
    checkLetterHit(normX, normY);

    // Capture pointer
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const x = (e.clientX - rect.left) * dpr;
    const y = (e.clientY - rect.top) * dpr;

    currentStrokeRef.current.push({ x, y, alpha: 1 });

    const normX = (e.clientX - rect.left) / rect.width;
    const normY = (e.clientY - rect.top) / rect.height;
    checkLetterHit(normX, normY);

    redrawAll();
  };

  const handlePointerUp = () => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    if (currentStrokeRef.current.length > 0) {
      strokesRef.current.push({ points: [...currentStrokeRef.current] });
      currentStrokeRef.current = [];
    }
    redrawAll();

    // If user drew at least 2 strokes or hit 2 letters, mark progress
    if (strokesRef.current.length >= 3 && !tracingFinished) {
      setTracingFinished(true);
    }
  };

  return (
    <div className={`preloader-overlay ${isExiting ? 'is-exiting' : ''}`}>
      {/* Blurred background preview of the initial hero frame */}
      <div className="preloader-bg-wrapper" aria-hidden="true">
        <img
          src="/frames/frame_0001.webp"
          alt=""
          className="preloader-bg-image"
        />
        <div className="preloader-vignette" />
      </div>

      {/* Top Header info & Skip button */}
      <div className="preloader-header">
        <div className="preloader-brand">
          <span className="wordmark-mark">T</span>
          <span className="preloader-brand-text">Thought Trace</span>
        </div>
        <button
          type="button"
          className="preloader-skip-btn"
          onClick={handleStartExit}
          aria-label="Skip preloader and enter experience"
        >
          <span>Skip</span>
          <X size={14} />
        </button>
      </div>

      {/* Interactive Trace Section */}
      <div className="preloader-content">
        <div className="preloader-instruction">
          <div className="preloader-eyebrow">
            <Sparkles size={13} className="sparkle-icon" />
            <span>Interactive Tracing</span>
          </div>
          <h2 className="preloader-title">
            Trace <em>the pattern</em>
          </h2>
          <p className="preloader-hint">
            Draw across the letters <strong className="glow-letters">S P Y</strong> to illuminate the trace
          </p>
        </div>

        {/* The Letter Drawing Stage */}
        <div className="preloader-drawing-stage">
          {/* Subtle letter guides rendered underneath drawing canvas */}
          <div className="letter-guides" aria-hidden="true">
            <div className={`letter-guide ${drawnLettersRef.current.S ? 'is-lit' : ''}`}>
              <span>S</span>
            </div>
            <div className={`letter-guide ${drawnLettersRef.current.P ? 'is-lit' : ''}`}>
              <span>P</span>
            </div>
            <div className={`letter-guide ${drawnLettersRef.current.Y ? 'is-lit' : ''}`}>
              <span>Y</span>
            </div>
          </div>

          {/* Interactive drawing canvas */}
          <canvas
            ref={canvasRef}
            className="preloader-canvas"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
          />
        </div>

        {/* Progress & Entry Controller */}
        <div className="preloader-status">
          <div className="preloader-meter-wrap">
            <div className="preloader-meter-bar">
              <div
                className="preloader-meter-fill"
                style={{ width: `${Math.max(loadingProgress, drawProgress)}%` }}
              />
            </div>
            <div className="preloader-meter-labels">
              <span>{isReady ? 'Cinematic sequence ready' : `Synthesizing frames ${loadingProgress}%`}</span>
              <span className="meter-percentage">{Math.max(loadingProgress, drawProgress)}%</span>
            </div>
          </div>

          {isReady ? (
            <div className="preloader-enter-btn animate-fade-in flex justify-center">
              <VenomButton
                label={tracingFinished ? 'Enter Experience' : userInteracted ? 'Continue to Thought Trace' : 'Explore Sequence'}
                size={48}
                stageHeight={72}
                stageWidth={280}
                onClick={handleStartExit}
              />
            </div>
          ) : (
            <div className="preloader-buffering-hint">
              <span className="pulsing-dot" />
              <span>Calibrating neural canvas...</span>
            </div>
          )}
        </div>
      </div>

      <div className="preloader-footer">
        <span>Draw with mouse or touch</span>
        <span className="preloader-sep">•</span>
        <span>Every problem leaves a trace</span>
      </div>
    </div>
  );
};
