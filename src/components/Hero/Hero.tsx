import React, { useEffect, useLayoutEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ArrowDownRight } from 'lucide-react';
import { HeroFrameSequence, HeroFrameSequenceHandle } from './HeroFrameSequence';
import { FrameLoaderState } from './useFrameLoader';
import { VenomButton } from '@/components/VenomButton';
import './hero.css';

gsap.registerPlugin(ScrollTrigger);

interface HeroProps {
  frameLoader: FrameLoaderState;
}

export const Hero: React.FC<HeroProps> = ({ frameLoader }) => {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const pinRef = useRef<HTMLDivElement | null>(null);
  const sequenceRef = useRef<HeroFrameSequenceHandle | null>(null);

  // Text cards refs (6 distinct features)
  const card0Ref = useRef<HTMLDivElement | null>(null);
  const card1Ref = useRef<HTMLDivElement | null>(null);
  const card2Ref = useRef<HTMLDivElement | null>(null);
  const card3Ref = useRef<HTMLDivElement | null>(null);
  const card4Ref = useRef<HTMLDivElement | null>(null);
  const card5Ref = useRef<HTMLDivElement | null>(null);

  // HUD refs (direct DOM updates to avoid React rerender during scroll)
  const hudRef = useRef<HTMLDivElement | null>(null);
  const hudMeterRef = useRef<HTMLDivElement | null>(null);
  const hudChapterRef = useRef<HTMLSpanElement | null>(null);
  const hudScrollCueRef = useRef<HTMLDivElement | null>(null);

  const { getNearestLoadedFrame, totalFrames } = frameLoader;

  // Initialize ScrollTrigger and GSAP Timeline
  useLayoutEffect(() => {
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // In reduced motion mode, render representative frame and avoid complex pin scrub
    if (prefersReducedMotion) {
      sequenceRef.current?.renderFrame(340);
      return;
    }

    const track = trackRef.current;
    const pin = pinRef.current;
    if (!track || !pin) return;

    const ctx = gsap.context(() => {
      // Direct frame advancement via ScrollTrigger
      const st = ScrollTrigger.create({
        trigger: track,
        start: 'top top',
        end: '+=3600',
        pin: pin,
        pinSpacing: true,
        scrub: 0.5,
        anticipatePin: 1,
        onUpdate: (self) => {
          const progress = self.progress;
          const targetFrame = Math.min(totalFrames - 1, Math.floor(progress * totalFrames));
          sequenceRef.current?.renderFrame(targetFrame);

          // Direct DOM updates for progress meter
          if (hudMeterRef.current) {
            hudMeterRef.current.style.width = `${Math.round(progress * 100)}%`;
          }

          // Dynamic Topic HUD tracking (Clean Thought Trace topics, zero frame numbers)
          let activeTitle = 'What is Thought Trace?';
          if (progress >= 0.83) {
            activeTitle = 'Prepare for Assessments';
          } else if (progress >= 0.67) {
            activeTitle = 'Get Smart Recommendations';
          } else if (progress >= 0.50) {
            activeTitle = 'Understand Your Skills';
          } else if (progress >= 0.33) {
            activeTitle = 'Track Your Progress';
          } else if (progress >= 0.16) {
            activeTitle = 'Learn at Your Own Pace';
          }

          if (hudChapterRef.current && hudChapterRef.current.textContent !== activeTitle) {
            hudChapterRef.current.textContent = activeTitle;
          }
          if (hudScrollCueRef.current) {
            hudScrollCueRef.current.style.opacity = progress > 0.04 ? '0' : '1';
          }
        },
      });

      // Timeline for storytelling text transitions (6 balanced phases, normalized across 1.0 duration)
      const tl = gsap.timeline({
        scrollTrigger: {
          trigger: track,
          start: 'top top',
          end: '+=3600',
          scrub: 0.5,
        },
      });

      // Initial state
      gsap.set(card0Ref.current, { opacity: 1, y: 0, pointerEvents: 'auto' });
      gsap.set(
        [card1Ref.current, card2Ref.current, card3Ref.current, card4Ref.current, card5Ref.current],
        {
          opacity: 0,
          y: 30,
          pointerEvents: 'none',
        }
      );

      // Phase 1: What is Thought Trace? (0.00 to 0.16)
      tl.to(card0Ref.current, { opacity: 0, y: -25, duration: 0.03, ease: 'power2.in', pointerEvents: 'none' }, 0.13);

      // Phase 2: Learn at Your Own Pace (0.16 to 0.33)
      tl.to(card1Ref.current, { opacity: 1, y: 0, duration: 0.03, ease: 'power2.out', pointerEvents: 'auto' }, 0.16)
        .to(card1Ref.current, { opacity: 0, y: -25, duration: 0.03, ease: 'power2.in', pointerEvents: 'none' }, 0.30);

      // Phase 3: Track Your Progress (0.33 to 0.50)
      tl.to(card2Ref.current, { opacity: 1, y: 0, duration: 0.03, ease: 'power2.out', pointerEvents: 'auto' }, 0.33)
        .to(card2Ref.current, { opacity: 0, y: -25, duration: 0.03, ease: 'power2.in', pointerEvents: 'none' }, 0.47);

      // Phase 4: Understand Your Skills (0.50 to 0.67)
      tl.to(card3Ref.current, { opacity: 1, y: 0, duration: 0.03, ease: 'power2.out', pointerEvents: 'auto' }, 0.50)
        .to(card3Ref.current, { opacity: 0, y: -25, duration: 0.03, ease: 'power2.in', pointerEvents: 'none' }, 0.64);

      // Phase 5: Get Smart Recommendations (0.67 to 0.84)
      tl.to(card4Ref.current, { opacity: 1, y: 0, duration: 0.03, ease: 'power2.out', pointerEvents: 'auto' }, 0.67)
        .to(card4Ref.current, { opacity: 0, y: -25, duration: 0.03, ease: 'power2.in', pointerEvents: 'none' }, 0.81);

      // Phase 6: Prepare for Assessments (0.83 to 0.92, complete unpin clearance by 0.95)
      tl.to(card5Ref.current, { opacity: 1, y: 0, duration: 0.03, ease: 'power2.out', pointerEvents: 'auto' }, 0.83)
        .to(card5Ref.current, { opacity: 0, y: -20, duration: 0.03, ease: 'power2.in', pointerEvents: 'none' }, 0.92);

      // Graceful unpin exit for HUD before pin boundary to prevent visual collision
      tl.to(hudRef.current, { opacity: 0, duration: 0.03, ease: 'power2.in', pointerEvents: 'none' }, 0.93);

      return () => {
        st.kill();
        tl.kill();
      };
    }, track);

    return () => {
      ctx.revert();
    };
  }, [totalFrames]);

  // Ensure first frame is drawn once ready
  useEffect(() => {
    sequenceRef.current?.renderFrame(0);
  }, []);

  return (
    <section className="hero-scroll-track" ref={trackRef} id="top">
      <div className="hero-pinned-viewport" ref={pinRef}>
        {/* Canvas Visualizer */}
        <HeroFrameSequence
          ref={sequenceRef}
          getNearestLoadedFrame={getNearestLoadedFrame}
          initialFrame={0}
        />

        {/* Ambient atmosphere & subtle vignette overlay */}
        <div className="hero-canvas-atmosphere" />

        {/* Storytelling Text Layers */}
        <div className="hero-story-layers">
          {/* Stage 1: What is Thought Trace? */}
          <div className="hero-initial-card" ref={card0Ref}>
            <p className="eyebrow">
              Thought Trace Platform <span className="eyebrow-line" />
            </p>
            <h1>
              What is <em>Thought Trace?</em>
            </h1>
            <p className="hero-initial-desc">
              Thought Trace is an intelligent learning platform that helps students prepare for coding interviews and placement assessments.
            </p>
            <div className="hero-actions">
              <VenomButton
                label="Start learning"
                size={48}
                stageHeight={70}
                stageWidth={200}
                onClick={() => {
                  const el = document.querySelector('#problem');
                  if (el) el.scrollIntoView({ behavior: 'smooth' });
                }}
              />
              <VenomButton
                label="See how it works"
                size={48}
                stageHeight={70}
                stageWidth={200}
                onClick={() => {
                  const el = document.querySelector('#method');
                  if (el) el.scrollIntoView({ behavior: 'smooth' });
                }}
              >
                See how it works <ArrowDownRight size={16} />
              </VenomButton>
            </div>
          </div>

          {/* Stage 2: Learn at Your Own Pace */}
          <div className="story-moment story-moment-left" ref={card1Ref}>
            <p className="eyebrow">
              Self-Paced Practice <span className="eyebrow-line" />
            </p>
            <h2 className="story-title">
              Learn at <em>Your Own Pace.</em>
            </h2>
            <p className="story-copy">
              Practice coding problems and improve your understanding of important data structures and algorithms.
            </p>
          </div>

          {/* Stage 3: Track Your Progress */}
          <div className="story-moment story-moment-right" ref={card2Ref}>
            <p className="eyebrow">
              Progress & Analytics <span className="eyebrow-line" />
            </p>
            <h2 className="story-title">
              Track <em>Your Progress.</em>
            </h2>
            <p className="story-copy">
              Track your attempts, accuracy, confidence, and learning progress through a clear dashboard.
            </p>
          </div>

          {/* Stage 4: Understand Your Skills */}
          <div className="story-moment story-moment-left" ref={card3Ref}>
            <p className="eyebrow">
              Knowledge Tracing <span className="eyebrow-line" />
            </p>
            <h2 className="story-title">
              Understand <em>Your Skills.</em>
            </h2>
            <p className="story-copy">
              Bayesian Knowledge Tracing helps estimate your mastery of different programming topics based on your learning evidence.
            </p>
          </div>

          {/* Stage 5: Get Smart Recommendations */}
          <div className="story-moment story-moment-right" ref={card4Ref}>
            <p className="eyebrow">
              Adaptive Guidance <span className="eyebrow-line" />
            </p>
            <h2 className="story-title">
              Get Smart <em>Recommendations.</em>
            </h2>
            <p className="story-copy">
              Receive personalized problem recommendations based on your current skills, performance, and preparation goals.
            </p>
          </div>

          {/* Stage 6: Prepare for Assessments */}
          <div className="story-moment story-moment-center" ref={card5Ref}>
            <p className="eyebrow">
              Placement Readiness <span className="eyebrow-line" />
            </p>
            <h2 className="story-title">
              Prepare for <em>Assessments.</em>
            </h2>
            <p className="story-copy">
              Practice with timed assessments and review your performance to understand where you need to improve.
            </p>
            <div className="story-action-wrap">
              <VenomButton
                label="Explore the Method"
                size={44}
                stageHeight={58}
                stageWidth={210}
                onClick={() => {
                  const el = document.querySelector('#method');
                  if (el) el.scrollIntoView({ behavior: 'smooth' });
                }}
              />
            </div>
          </div>
        </div>

        {/* Minimalist Cinematic HUD (Zero Frame Numbers) */}
        <div className="hero-hud" ref={hudRef}>
          <div className="hero-hud-top">
            <div className="hud-pill">
              <span className="hud-pulse" />
              <span ref={hudChapterRef}>What is Thought Trace?</span>
            </div>
          </div>

          <div className="hero-hud-bottom">
            <div className="hud-status-wrap">
              <span className="hud-status-badge">Thought Trace</span>
              <div className="hud-meter">
                <div className="hud-meter-fill" ref={hudMeterRef} />
              </div>
            </div>

            <div className="hud-scroll-cue" ref={hudScrollCueRef}>
              <span>Scroll to Explore</span>
              <div className="scroll-line-animation" />
            </div>

            <span className="hud-status-label">
              Interactive Guide
            </span>
          </div>
        </div>
      </div>
    </section>
  );
};
