import { useEffect, useRef, forwardRef, useImperativeHandle, useCallback } from 'react';

const NATIVE_WIDTH = 1344;
const NATIVE_HEIGHT = 768;
const NATIVE_ASPECT = NATIVE_WIDTH / NATIVE_HEIGHT;

export interface HeroFrameSequenceHandle {
  renderFrame: (index: number) => void;
  getCanvas: () => HTMLCanvasElement | null;
}

interface HeroFrameSequenceProps {
  getNearestLoadedFrame: (index: number) => HTMLImageElement | null;
  className?: string;
  initialFrame?: number;
}

export const HeroFrameSequence = forwardRef<HeroFrameSequenceHandle, HeroFrameSequenceProps>(
  ({ getNearestLoadedFrame, className = '', initialFrame = 0 }, ref) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const currentFrameRef = useRef<number>(initialFrame);

    const drawFrame = useCallback(
      (frameIndex: number) => {
        const canvas = canvasRef.current;
        if (!canvas) return;

        const ctx = canvas.getContext('2d', { alpha: false });
        if (!ctx) return;

        const img = getNearestLoadedFrame(frameIndex);
        if (!img) return;

        currentFrameRef.current = frameIndex;

        const width = canvas.width;
        const height = canvas.height;

        if (width === 0 || height === 0) return;

        // Proportional non-cropping fit: ensure 100% of the frame is visible within its display area
        const canvasAspect = width / height;
        let drawWidth: number;
        let drawHeight: number;
        let offsetX: number;
        let offsetY: number;

        if (canvasAspect >= NATIVE_ASPECT) {
          // Canvas is wider than frame: fit to height, center horizontally
          drawHeight = height;
          drawWidth = height * NATIVE_ASPECT;
          offsetX = (width - drawWidth) / 2;
          offsetY = 0;
        } else {
          // Canvas is taller/narrower than frame: fit to width, center vertically
          drawWidth = width;
          drawHeight = width / NATIVE_ASPECT;
          offsetX = 0;
          offsetY = (height - drawHeight) / 2;
        }

        // Fill background seamlessly with theme base color to prevent letterbox seams
        ctx.fillStyle = '#0a0c0d';
        ctx.fillRect(0, 0, width, height);

        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, offsetX, offsetY, drawWidth, drawHeight);
      },
      [getNearestLoadedFrame]
    );

    const handleResize = useCallback(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;

      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      const targetWidth = Math.round(rect.width * dpr);
      const targetHeight = Math.round(rect.height * dpr);

      if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
        canvas.width = targetWidth;
        canvas.height = targetHeight;
      }

      drawFrame(currentFrameRef.current);
    }, [drawFrame]);

    useImperativeHandle(
      ref,
      () => ({
        renderFrame: (index: number) => {
          drawFrame(index);
        },
        getCanvas: () => canvasRef.current,
      }),
      [drawFrame]
    );

    useEffect(() => {
      handleResize();
      window.addEventListener('resize', handleResize);
      return () => {
        window.removeEventListener('resize', handleResize);
      };
    }, [handleResize]);

    // Render initial frame when component mounts or image becomes available
    useEffect(() => {
      drawFrame(initialFrame);
    }, [drawFrame, initialFrame]);

    return (
      <canvas
        ref={canvasRef}
        className={`hero-canvas ${className}`}
        aria-label="Thought Trace cinematic sequence visualizer"
      />
    );
  }
);

HeroFrameSequence.displayName = 'HeroFrameSequence';
