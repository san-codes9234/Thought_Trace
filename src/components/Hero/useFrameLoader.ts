import { useEffect, useRef, useState, useCallback } from 'react';

const TOTAL_FRAMES = 350;
const CRITICAL_FRAME_COUNT = 25;
const MAX_CONCURRENT_LOADS = 6;

export function getFrameUrl(index: number): string {
  // index is 0-based: 0 -> frame_0001.webp, 349 -> frame_0350.webp
  const frameNumber = index + 1;
  const padded = String(frameNumber).padStart(4, '0');
  return `/frames/frame_${padded}.webp`;
}

export interface FrameLoaderState {
  isReady: boolean;
  firstFrameLoaded: boolean;
  loadedCount: number;
  loadingProgress: number;
  getNearestLoadedFrame: (targetIndex: number) => HTMLImageElement | null;
  getFrame: (index: number) => HTMLImageElement | null;
  totalFrames: number;
}

export function useFrameLoader(): FrameLoaderState {
  const imagesRef = useRef<(HTMLImageElement | null)[]>(new Array(TOTAL_FRAMES).fill(null));
  const loadedFlagsRef = useRef<boolean[]>(new Array(TOTAL_FRAMES).fill(false));
  const [loadedCount, setLoadedCount] = useState(0);
  const [firstFrameLoaded, setFirstFrameLoaded] = useState(false);
  const [isReady, setIsReady] = useState(false);

  // Helper to retrieve the nearest loaded frame if the requested one is still loading
  const getNearestLoadedFrame = useCallback((targetIndex: number): HTMLImageElement | null => {
    const clamped = Math.max(0, Math.min(TOTAL_FRAMES - 1, Math.round(targetIndex)));
    const loadedFlags = loadedFlagsRef.current;
    const images = imagesRef.current;

    if (loadedFlags[clamped] && images[clamped]) {
      return images[clamped];
    }

    // Search backwards first (usually more visually coherent during scroll-down)
    for (let i = clamped - 1; i >= 0; i--) {
      if (loadedFlags[i] && images[i]) return images[i];
    }

    // Search forward if no earlier frame is loaded
    for (let i = clamped + 1; i < TOTAL_FRAMES; i++) {
      if (loadedFlags[i] && images[i]) return images[i];
    }

    // Fallback: check index 0
    return images[0] || null;
  }, []);

  const getFrame = useCallback((index: number): HTMLImageElement | null => {
    const clamped = Math.max(0, Math.min(TOTAL_FRAMES - 1, Math.round(index)));
    return imagesRef.current[clamped] || null;
  }, []);

  useEffect(() => {
    let isCancelled = false;
    let currentLoaded = 0;

    const loadSingleImage = (index: number): Promise<HTMLImageElement> => {
      return new Promise((resolve) => {
        if (imagesRef.current[index] && loadedFlagsRef.current[index]) {
          resolve(imagesRef.current[index]!);
          return;
        }

        const img = new Image();
        img.src = getFrameUrl(index);

        const onDone = () => {
          if (isCancelled) return;
          imagesRef.current[index] = img;
          loadedFlagsRef.current[index] = true;
          currentLoaded++;
          setLoadedCount(currentLoaded);

          if (index === 0) {
            setFirstFrameLoaded(true);
          }

          if (currentLoaded >= CRITICAL_FRAME_COUNT) {
            setIsReady(true);
          }

          resolve(img);
        };

        img.onload = onDone;
        img.onerror = () => {
          // Resolve on error to keep queue advancing
          onDone();
        };

        // If cached already
        if (img.complete && img.naturalWidth !== 0) {
          onDone();
        }
      });
    };

    // Stage 1: Load Frame 1 immediately
    loadSingleImage(0).then(() => {
      if (isCancelled) return;

      // Stage 2: Load initial critical batch (1 through CRITICAL_FRAME_COUNT - 1)
      const criticalPromises: Promise<HTMLImageElement>[] = [];
      for (let i = 1; i < CRITICAL_FRAME_COUNT; i++) {
        criticalPromises.push(loadSingleImage(i));
      }

      Promise.all(criticalPromises).then(() => {
        if (isCancelled) return;
        setIsReady(true);

        // Stage 3: Progressive streaming queue for frames CRITICAL_FRAME_COUNT to TOTAL_FRAMES - 1
        let nextIndex = CRITICAL_FRAME_COUNT;
        let activeWorkers = 0;

        const pumpQueue = () => {
          if (isCancelled) return;

          while (activeWorkers < MAX_CONCURRENT_LOADS && nextIndex < TOTAL_FRAMES) {
            const idx = nextIndex++;
            activeWorkers++;

            loadSingleImage(idx).then(() => {
              activeWorkers--;
              pumpQueue();
            });
          }
        };

        pumpQueue();
      });
    });

    return () => {
      isCancelled = true;
    };
  }, []);

  const loadingProgress = Math.min(100, Math.round((loadedCount / TOTAL_FRAMES) * 100));

  return {
    isReady,
    firstFrameLoaded,
    loadedCount,
    loadingProgress,
    getNearestLoadedFrame,
    getFrame,
    totalFrames: TOTAL_FRAMES,
  };
}
