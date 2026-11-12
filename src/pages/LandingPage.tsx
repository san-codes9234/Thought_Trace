import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowDownRight, ArrowUpRight, Menu, X } from 'lucide-react';
import { Hero, HeroPreloader, useFrameLoader } from '@/components/Hero';
import { VenomButton } from '@/components/VenomButton';

type Step = {
  number: string;
  title: string;
  copy: string;
};

const steps: Step[] = [
  { number: '01', title: 'Solve', copy: 'Work through a problem in your own way.' },
  { number: '02', title: 'Trace', copy: 'Capture the choices, pauses, and patterns behind the answer.' },
  { number: '03', title: 'Understand', copy: 'See the difference between a right answer and real understanding.' },
  { number: '04', title: 'Improve', copy: 'Turn insight into your next best step.' },
];

type IntelligenceItem = {
  number: string;
  title: string;
  badge: string;
  copy: string;
};

const intelligence: IntelligenceItem[] = [
  {
    number: '01',
    title: 'Knowledge',
    badge: 'Foundation',
    copy: 'What is solid, what is emerging, and what needs another look.',
  },
  {
    number: '02',
    title: 'Behavior',
    badge: 'Cognitive Habits',
    copy: 'The habits and decisions that shape your path to an answer.',
  },
  {
    number: '03',
    title: 'Blind spots',
    badge: 'Diagnostics',
    copy: 'The gaps that are easy to miss when you only see the result.',
  },
  {
    number: '04',
    title: 'Recommendations',
    badge: 'Adaptive Path',
    copy: 'A clearer direction for what to practice next.',
  },
];

export function LandingPage() {
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const [preloaderComplete, setPreloaderComplete] = useState(false);
  const frameLoader = useFrameLoader();

  const closeMenu = () => setMenuOpen(false);

  return (
    <div className="site-shell">
      {/* Accessible Skip Link for Keyboard Navigation */}
      <a href="#main-content" className="skip-to-content">
        Skip to main content
      </a>

      {/* Interactive Non-Blocking Preloader */}
      {!preloaderComplete && (
        <HeroPreloader
          isReady={frameLoader.isReady}
          loadingProgress={frameLoader.loadingProgress}
          onComplete={() => setPreloaderComplete(true)}
        />
      )}

      {/* Primary Fixed Navigation Bar */}
      <header className="site-header">
        <a className="wordmark" href="#top" onClick={closeMenu} aria-label="Thought Trace home">
          <span className="wordmark-mark">T</span>
          <span>Thought Trace</span>
        </a>
        <button
          className="menu-toggle"
          type="button"
          onClick={() => setMenuOpen((open) => !open)}
          aria-label={menuOpen ? 'Close navigation' : 'Open navigation'}
          aria-expanded={menuOpen}
        >
          {menuOpen ? <X size={20} /> : <Menu size={20} />}
        </button>
        <nav className={`main-nav ${menuOpen ? 'is-open' : ''}`} aria-label="Main navigation">
          <a href="#problem" onClick={closeMenu}>
            Explore
          </a>
          <a href="#method" onClick={closeMenu}>
            How it works
          </a>
          <a href="#intelligence" onClick={closeMenu}>
            Insights
          </a>
          <VenomButton
            to="/app"
            label="Get started"
            size={36}
            stageHeight={46}
            stageWidth={152}
            onClick={closeMenu}
            className="nav-venom-btn"
            font={{
              fontSize: 11,
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
              gap: 6,
            }}
          >
            Get started <ArrowUpRight size={14} />
          </VenomButton>
        </nav>
      </header>

      <main id="main-content">
        {/* Scroll-Driven Cinematic Frame Sequence Hero */}
        <Hero frameLoader={frameLoader} />

        {/* The Missing Layer / Problem Statement */}
        <section className="statement section-pad" id="problem" aria-labelledby="problem-heading">
          <p className="eyebrow">
            The missing layer <span className="eyebrow-line" />
          </p>
          <div className="statement-grid">
            <h2 id="problem-heading">
              A correct answer is only <em>the beginning.</em>
            </h2>
            <div className="statement-copy">
              <p>
                Students are often shown what they got right or wrong. But the answer does not tell the whole story.
              </p>
              <p>
                Thought Trace looks closer — at the questions, hesitations, detours, and instincts behind every attempt.
              </p>
            </div>
          </div>
        </section>

        {/* The Thought Trace Method */}
        <section className="method section-pad" id="method" aria-labelledby="method-heading">
          <div className="section-intro">
            <div>
              <p className="eyebrow">
                The Thought Trace method <span className="eyebrow-line" />
              </p>
              <h2 id="method-heading">
                From effort to <em>insight.</em>
              </h2>
            </div>
          </div>
          <div className="steps-list" role="list">
            {steps.map((step) => (
              <article className="step" key={step.number} role="listitem">
                <span className="step-number">{step.number}</span>
                <div className="step-body">
                  <h3>{step.title}</h3>
                  <p>{step.copy}</p>
                  <ArrowUpRight className="step-arrow" size={19} aria-hidden="true" />
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* Intelligence / Cognitive Feedback */}
        <section className="intelligence section-pad" id="intelligence" aria-labelledby="intelligence-heading">
          <div className="intelligence-heading">
            <p className="eyebrow">
              A deeper kind of feedback <span className="eyebrow-line" />
            </p>
            <h2 id="intelligence-heading">
              See the full shape<br />
              of <em>your learning.</em>
            </h2>
          </div>
          <div className="intelligence-list" role="list">
            {intelligence.map((item) => (
              <article className="intelligence-item" key={item.number} role="listitem">
                <span>{item.number}</span>
                <div>
                  <div className="intelligence-meta">
                    <span className="intelligence-badge">{item.badge}</span>
                  </div>
                  <h3>{item.title}</h3>
                  <p>{item.copy}</p>
                </div>
                <ArrowUpRight size={18} aria-hidden="true" />
              </article>
            ))}
          </div>
        </section>

        {/* Final CTA Centerpiece */}
        <section className="final-cta section-pad" id="start" aria-labelledby="start-heading">
          <div className="final-cta-frame">
            <p className="eyebrow">
              05 // Cognitive Discovery <span className="eyebrow-line" />
            </p>
            <h2 id="start-heading">
              Start understanding<br />
              <em>your learning.</em>
            </h2>
            <p className="final-cta-desc">
              Transform problem-solving from simple evaluation into deep, lasting insight. Discover the unseen patterns behind every answer.
            </p>
            <div className="final-cta-actions">
              <VenomButton
                label="Begin Experience"
                size={52}
                stageHeight={78}
                stageWidth={230}
                onClick={() => navigate('/app')}
              />
              <VenomButton
                label="Review Method"
                size={52}
                stageHeight={78}
                stageWidth={210}
                onClick={() => {
                  const el = document.querySelector('#method');
                  if (el) el.scrollIntoView({ behavior: 'smooth' });
                }}
              >
                Review Method <ArrowDownRight size={16} />
              </VenomButton>
            </div>
            <span className="cta-index">05 / 05</span>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="site-footer">
        <a className="wordmark" href="#top" aria-label="Thought Trace home">
          <span className="wordmark-mark">T</span>
          <span>Thought Trace</span>
        </a>
        <span>Learning, made visible.</span>
        <button
          type="button"
          className="footer-top-btn"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          aria-label="Back to top"
        >
          <span>Back to top</span>
          <ArrowUpRight size={14} />
        </button>
        <span>© 2025 Thought Trace</span>
      </footer>
    </div>
  );
}

export default LandingPage;
