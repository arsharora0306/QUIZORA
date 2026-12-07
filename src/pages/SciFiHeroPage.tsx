import { useEffect, useRef, useState } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import {
  ArrowDown,
  ArrowRight,
  ChevronDown,
  Cpu,
  Layers,
  Lock,
  Menu,
  ShieldCheck,
  Sparkles,
  Timer,
  X,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import {
  ArchitecturalScene3D,
  type ArchitecturalSceneMode,
} from '../components/ArchitecturalScene3D'
import { SciFiHeroCanvas } from '../components/SciFiHeroCanvas'

gsap.registerPlugin(ScrollTrigger)

const FEATURES = [
  {
    icon: Cpu,
    title: 'Reusable Question Bank',
    description:
      'Build a Question Bank with 7 question types or paste ready-made JSON from a one-click Gemini prompt—no API keys needed.',
  },
  {
    icon: ShieldCheck,
    title: 'Automatic Rule-Based Scoring',
    description:
      'Every answer is graded automatically by clear teacher-set rules (no AI), giving fast and accurate results.',
  },
  {
    icon: Lock,
    title: 'Fair Test & Anti-Cheat Rules',
    description:
      'Teachers create exams on phone or PC, while students take tests on desktop/PC with tab-switch and copy warnings.',
  },
  {
    icon: Timer,
    title: 'Timer & Auto-Save',
    description:
      'Live countdown timer, Auto-Save (saves your answers automatically), and shuffled questions for each student.',
  },
  {
    icon: Layers,
    title: 'Answer & Result Setting',
    description:
      'Choose when students see their scores and Answer Key—right after submit, at a set time, or only when you allow it.',
  },
  {
    icon: Sparkles,
    title: 'Instant Exam Code & QR',
    description:
      'Publish an exam in seconds to get a short Exam Code, student link, and QR code—no student sign-up needed.',
  },
]

const SHOWCASE_TABS = [
  {
    id: 'monolith',
    label: 'Exam Builder',
    eyebrow: '01 // SIMPLE SETUP',
    headline: 'Build once, share from your Question Bank.',
    summary:
      'Set exam time, max attempts, and your Answer & Result Setting in a clean studio that works on both phone and PC.',
    highlights: [
      '7 question types (MCQ, Multi-Select, Numerical, True/False, Assertion-Reason, Case Study, One Word)',
      'One-click Copy Prompt & Open Gemini button + easy JSON paste',
      'Preview your test before sharing the Exam Code',
    ],
    metricLabel: 'Question Types',
    metricValue: '07',
  },
  {
    id: 'grading',
    label: 'Rule-Based Scoring',
    eyebrow: '02 // SCORING & RESULTS',
    headline: 'Automatic Rule-Based Scoring with a clear Answer Key.',
    summary:
      'Answers are checked against exact teacher keys and number ranges (no AI), with one-click Excel and CSV exports.',
    highlights: [
      'No AI used to grade student answers',
      'Control when students see their Answer Key in Answer Vault',
      'Download full class results to Excel or CSV anytime',
    ],
    metricLabel: 'AI Grading Used',
    metricValue: 'NONE',
  },
  {
    id: 'guard',
    label: 'Fair Test Mode',
    eyebrow: '03 // STUDENT EXPERIENCE',
    headline: 'Calm desktop testing with Auto-Save.',
    summary:
      'Students enter with their name and ID using an Exam Code—no account needed—inside a clean desktop test screen.',
    highlights: [
      '3 comfortable reading themes (Crisp Daylight, Warm Paper, Calm Night)',
      'Fair Test & Anti-Cheat Rules warn on tab switching or copying',
      'Works on desktop & laptop screens (1024px+)',
    ],
    metricLabel: 'Student Sign-Up',
    metricValue: 'NONE',
  },
]

const FAQS = [
  {
    q: 'Do students need an account to take a test?',
    a: 'No. Students open the exam link or enter the Exam Code on a desktop/PC, type their name and ID, and start right away with Auto-Save saving their answers automatically.',
  },
  {
    q: 'Can teachers create exams from a phone?',
    a: 'Yes. Teachers can build their Question Bank, paste questions, and change their Answer & Result Setting on both phones and PCs.',
  },
  {
    q: 'How does scoring and the Answer Key work?',
    a: 'QUIZORA uses Automatic Rule-Based Scoring (no AI). When your Answer & Result Setting allows it, students can view the Answer Key in Answer Vault.',
  },
]

export function SciFiHeroPage() {
  const rootRef = useRef<HTMLDivElement>(null)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [activeShowcaseId, setActiveShowcaseId] = useState(SHOWCASE_TABS[0].id)
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0)

  const activeShowcase =
    SHOWCASE_TABS.find((tab) => tab.id === activeShowcaseId) || SHOWCASE_TABS[0]

  useEffect(() => {
    const root = rootRef.current
    if (!root) return

    const prefersReducedMotion = window.matchMedia?.(
      '(prefers-reduced-motion: reduce)',
    ).matches
    if (prefersReducedMotion) return

    const ctx = gsap.context(() => {
      gsap.utils.toArray<HTMLElement>('.gsap-reveal').forEach((el) => {
        gsap.from(el, {
          y: 22,
          opacity: 0,
          duration: 0.65,
          ease: 'power2.out',
          immediateRender: false,
          clearProps: 'opacity,transform',
          scrollTrigger: {
            trigger: el,
            start: 'top 90%',
            once: true,
          },
        })
      })

      gsap.from('.gsap-feature-card', {
        y: 24,
        opacity: 0,
        duration: 0.55,
        stagger: 0.08,
        ease: 'power2.out',
        immediateRender: false,
        clearProps: 'opacity,transform',
        scrollTrigger: {
          trigger: '#features',
          start: 'top 82%',
          once: true,
        },
      })

      gsap.from('.gsap-metric-card', {
        y: 20,
        opacity: 0,
        duration: 0.5,
        stagger: 0.08,
        ease: 'power2.out',
        immediateRender: false,
        clearProps: 'opacity,transform',
        scrollTrigger: {
          trigger: '#about',
          start: 'top 82%',
          once: true,
        },
      })

      gsap.from('.gsap-faq-item', {
        y: 18,
        opacity: 0,
        duration: 0.45,
        stagger: 0.08,
        ease: 'power2.out',
        immediateRender: false,
        clearProps: 'opacity,transform',
        scrollTrigger: {
          trigger: '#contact',
          start: 'top 85%',
          once: true,
        },
      })
    }, root)

    return () => ctx.revert()
  }, [])

  return (
    <div
      ref={rootRef}
      className="relative min-h-screen w-full overflow-x-hidden bg-[#020611] text-slate-100"
    >
      <SciFiHeroCanvas />

      {/* Darker upper sky gradient behind hero headline for crisp typography contrast */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-10 bg-gradient-to-b from-[#020611]/90 via-[#020611]/35 to-[#020611]/85"
      />

      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-30 border-b border-sky-400/15 bg-[#020611]/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
          <Link
            to="/"
            className="flex items-center gap-2.5 text-white no-underline"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-sky-400/50 bg-sky-500/15 font-mono text-sm font-bold text-sky-300 shadow-[0_0_16px_rgba(56,189,248,0.25)]">
              Q
            </span>
            <span className="font-mono text-sm font-bold uppercase tracking-[0.22em] text-slate-100">
              QUIZORA
            </span>
          </Link>

          <nav
            aria-label="Primary"
            className="hidden items-center gap-7 text-sm font-medium text-slate-300 md:flex"
          >
            <a href="#features" className="transition-colors hover:text-sky-300">
              Features
            </a>
            <a href="#showcase" className="transition-colors hover:text-sky-300">
              Showcase
            </a>
            <a href="#about" className="transition-colors hover:text-sky-300">
              About
            </a>
            <a href="#contact" className="transition-colors hover:text-sky-300">
              Contact
            </a>
          </nav>

          <div className="hidden items-center gap-3 md:flex">
            <Link
              to="/auth"
              className="rounded-full border border-sky-400/30 bg-[#061329]/70 px-4 py-2 text-xs font-semibold text-sky-200 transition-colors hover:border-sky-300 hover:text-white"
            >
              Teacher Sign In
            </Link>
            <Link
              to="/join"
              className="rounded-full bg-sky-400 px-5 py-2 text-xs font-semibold text-slate-950 shadow-[0_0_20px_rgba(56,189,248,0.4)] transition-colors hover:bg-sky-300"
            >
              Enter Exam
            </Link>
          </div>

          <button
            type="button"
            aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
            onClick={() => setMobileMenuOpen((open) => !open)}
            className="inline-flex items-center justify-center rounded-lg border border-sky-400/30 bg-[#061329] p-2 text-slate-100 md:hidden"
          >
            {mobileMenuOpen ? (
              <X className="h-5 w-5" />
            ) : (
              <Menu className="h-5 w-5" />
            )}
          </button>
        </div>

        {mobileMenuOpen && (
          <nav
            aria-label="Mobile"
            className="border-t border-sky-400/15 bg-[#020611]/95 px-4 py-4 md:hidden"
          >
            <div className="flex flex-col gap-2.5 text-sm font-medium text-slate-200">
              <a
                href="#features"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg px-3 py-2 hover:bg-sky-950/50"
              >
                Features
              </a>
              <a
                href="#showcase"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg px-3 py-2 hover:bg-sky-950/50"
              >
                Showcase
              </a>
              <a
                href="#about"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg px-3 py-2 hover:bg-sky-950/50"
              >
                About
              </a>
              <a
                href="#contact"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg px-3 py-2 hover:bg-sky-950/50"
              >
                Contact
              </a>
              <Link
                to="/auth"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg border border-sky-400/30 px-3 py-2 text-sky-200"
              >
                Teacher Sign In
              </Link>
              <Link
                to="/join"
                onClick={() => setMobileMenuOpen(false)}
                className="mt-1 rounded-full bg-sky-400 px-4 py-2.5 text-center font-semibold text-slate-950"
              >
                Enter Exam
              </Link>
            </div>
          </nav>
        )}
      </header>

      {/* Hero Section (over the 3D canvas) */}
      <main className="relative z-20">
        <section className="mx-auto flex min-h-[calc(100vh-73px)] max-w-6xl flex-col items-center justify-between px-4 pb-10 pt-14 text-center sm:px-6 sm:pt-20 lg:px-8">
          <div className="mx-auto flex max-w-3xl flex-col items-center">
            <div className="inline-flex items-center gap-2 rounded-full border border-sky-400/35 bg-[#020611]/75 px-4 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.22em] text-sky-300 backdrop-blur-md">
              <span className="h-1.5 w-1.5 rounded-full bg-sky-400 shadow-[0_0_10px_#38bdf8]" />
              <span>Simple Online Exams</span>
            </div>

            <h1 className="mt-6 text-4xl font-extrabold uppercase tracking-tight text-white drop-shadow-[0_6px_28px_rgba(2,6,17,0.95)] sm:text-6xl lg:text-7xl">
              Precision Testing.{' '}
              <span className="text-sky-400">Zero Noise.</span>
            </h1>

            <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-300 drop-shadow-[0_2px_14px_rgba(2,6,17,0.95)] sm:text-lg">
              Create tests from a clean Question Bank. Students get calm
              desktop exams with Auto-Save, Fair Test &amp; Anti-Cheat Rules,
              and Automatic Rule-Based Scoring (no AI).
            </p>

            <div className="mt-9 flex flex-wrap items-center justify-center gap-4">
              <Link
                to="/join"
                className="inline-flex items-center gap-2 rounded-full bg-sky-400 px-7 py-3.5 text-sm font-semibold text-slate-950 shadow-[0_0_28px_rgba(56,189,248,0.45)] transition-all hover:bg-sky-300"
              >
                <span>Enter Exam</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              <a
                href="#features"
                className="inline-flex items-center gap-2 rounded-full border border-sky-300/35 bg-[#020611]/75 px-7 py-3.5 text-sm font-semibold text-sky-100 backdrop-blur-md transition-colors hover:border-sky-300 hover:bg-[#061329]/80"
              >
                <span>See Features</span>
              </a>
            </div>
          </div>

          {/* Subtle bottom telemetry & scroll cue */}
          <div className="mt-16 flex w-full max-w-4xl items-center justify-between border-t border-sky-400/15 pt-5 font-mono text-[11px] uppercase tracking-[0.2em] text-slate-400">
            <span className="hidden sm:inline">AUTOMATIC RULE-BASED SCORING</span>
            <a
              href="#features"
              className="mx-auto inline-flex items-center gap-2 text-sky-300 transition-colors hover:text-white sm:mx-0"
            >
              <span>Scroll to Explore</span>
              <ArrowDown className="h-3.5 w-3.5" />
            </a>
            <span className="hidden sm:inline">FAIR TEST &amp; ANTI-CHEAT</span>
          </div>
        </section>

        {/* Below-the-Fold Sections */}
        <div className="border-t border-sky-400/15 bg-[#020611]/92 backdrop-blur-md">
          {/* Features / Capabilities */}
          <section
            id="features"
            className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:px-8"
          >
            <div className="gsap-reveal max-w-2xl">
              <p className="font-mono text-xs font-semibold uppercase tracking-[0.22em] text-sky-400">
                01 // Capabilities
              </p>
              <h2 className="mt-3 text-3xl font-bold tracking-tight text-white sm:text-4xl">
                Built for calm execution under pressure.
              </h2>
              <p className="mt-3 text-base leading-relaxed text-slate-400">
                From building a Question Bank and sharing an Exam Code to
                Auto-Save (saves your answers automatically) and viewing your
                Answer Key—everything stays simple.
              </p>
            </div>

            <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map((item) => {
                const Icon = item.icon
                return (
                  <article
                    key={item.title}
                    className="gsap-feature-card rounded-2xl border border-sky-400/15 bg-[#061329]/65 p-6 transition-colors hover:border-sky-400/40"
                  >
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-sky-400/30 bg-sky-500/10 text-sky-300">
                      <Icon className="h-5 w-5" />
                    </div>
                    <h3 className="mt-4 text-lg font-semibold text-white">
                      {item.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-slate-400">
                      {item.description}
                    </p>
                  </article>
                )
              })}
            </div>
          </section>

          {/* Interactive Showcase / Highlights */}
          <section
            id="showcase"
            className="border-y border-sky-400/15 bg-[#040c1d]/90 py-20"
          >
            <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
              <div className="gsap-reveal flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <p className="font-mono text-xs font-semibold uppercase tracking-[0.22em] text-sky-400">
                    02 // Interactive Showcase
                  </p>
                  <h2 className="mt-3 text-3xl font-bold tracking-tight text-white sm:text-4xl">
                    Inspect the core architecture.
                  </h2>
                </div>

                <div className="flex flex-wrap gap-2">
                  {SHOWCASE_TABS.map((tab) => {
                    const isActive = tab.id === activeShowcase.id
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActiveShowcaseId(tab.id)}
                        className={`rounded-full px-4 py-2 font-mono text-xs font-semibold uppercase tracking-wider transition-colors ${
                          isActive
                            ? 'bg-sky-400 text-slate-950 shadow-[0_0_18px_rgba(56,189,248,0.35)]'
                            : 'border border-sky-400/25 bg-[#061329] text-slate-300 hover:border-sky-400/60 hover:text-white'
                        }`}
                      >
                        {tab.label}
                      </button>
                    )
                  })}
                </div>
              </div>

              <div className="gsap-reveal mt-10 grid gap-8 rounded-2xl border border-sky-400/20 bg-[#020611]/85 p-6 sm:p-8 lg:grid-cols-12 lg:items-center">
                <div className="lg:col-span-8">
                  <p className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-sky-400">
                    {activeShowcase.eyebrow}
                  </p>
                  <h3 className="mt-3 text-2xl font-bold text-white sm:text-3xl">
                    {activeShowcase.headline}
                  </h3>
                  <p className="mt-3 text-sm leading-relaxed text-slate-300 sm:text-base">
                    {activeShowcase.summary}
                  </p>
                  <ul className="mt-6 space-y-2.5 text-sm text-slate-300">
                    {activeShowcase.highlights.map((point) => (
                      <li key={point} className="flex items-start gap-2.5">
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-sky-400" />
                        <span>{point}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="flex flex-col items-center justify-center rounded-xl border border-sky-400/25 bg-[#061329]/80 p-6 text-center lg:col-span-4">
                  <div className="h-36 w-full">
                    <ArchitecturalScene3D
                      mode={
                        (activeShowcase.id === 'grading'
                          ? 'deterministic'
                          : activeShowcase.id) as ArchitecturalSceneMode
                      }
                      className="h-full w-full"
                    />
                  </div>
                  <span className="mt-2 font-mono text-[11px] uppercase tracking-[0.22em] text-sky-300">
                    {activeShowcase.metricLabel}
                  </span>
                  <span className="mt-2 font-mono text-4xl font-extrabold text-white">
                    {activeShowcase.metricValue}
                  </span>
                  <span className="mt-2 text-xs text-slate-400">
                    Fast, rule-based workflow
                  </span>
                </div>
              </div>
            </div>
          </section>

          {/* About / Story */}
          <section
            id="about"
            className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:px-8"
          >
            <div className="grid gap-10 lg:grid-cols-12 lg:items-center">
              <div className="gsap-reveal lg:col-span-7">
                <p className="font-mono text-xs font-semibold uppercase tracking-[0.22em] text-sky-400">
                  03 // Architecture &amp; Story
                </p>
                <h2 className="mt-3 text-3xl font-bold tracking-tight text-white sm:text-4xl">
                  Designed around focus, not feature bloat.
                </h2>
                <p className="mt-4 text-base leading-relaxed text-slate-300">
                  Most exam tools are crowded with confusing settings. QUIZORA
                  keeps things clear: build a Question Bank, share an Exam Code,
                  rely on Auto-Save (saves your answers automatically), and
                  use Fair Test &amp; Anti-Cheat Rules with Automatic Rule-Based
                  Scoring (no AI).
                </p>
              </div>

              <div className="grid grid-cols-2 gap-4 lg:col-span-5">
                <div className="gsap-metric-card rounded-xl border border-sky-400/20 bg-[#061329]/70 p-5">
                  <div className="font-mono text-2xl font-bold text-sky-300">
                    Phone &amp; PC
                  </div>
                  <div className="mt-1 text-xs text-slate-400">
                    Teacher Question Bank setup
                  </div>
                </div>
                <div className="gsap-metric-card rounded-xl border border-sky-400/20 bg-[#061329]/70 p-5">
                  <div className="font-mono text-2xl font-bold text-sky-300">
                    Desktop
                  </div>
                  <div className="mt-1 text-xs text-slate-400">
                    Fair Test &amp; Anti-Cheat Rules
                  </div>
                </div>
                <div className="gsap-metric-card rounded-xl border border-sky-400/20 bg-[#061329]/70 p-5">
                  <div className="font-mono text-2xl font-bold text-sky-300">
                    Auto-Save
                  </div>
                  <div className="mt-1 text-xs text-slate-400">
                    Saves your answers automatically
                  </div>
                </div>
                <div className="gsap-metric-card rounded-xl border border-sky-400/20 bg-[#061329]/70 p-5">
                  <div className="font-mono text-2xl font-bold text-sky-300">
                    No AI
                  </div>
                  <div className="mt-1 text-xs text-slate-400">
                    Automatic Rule-Based Scoring
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* FAQ & Call-to-Action */}
          <section
            id="contact"
            className="border-t border-sky-400/15 bg-[#040c1d]/90 py-20"
          >
            <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
              <div className="grid gap-12 lg:grid-cols-12">
                <div className="lg:col-span-6">
                  <div className="gsap-reveal">
                    <p className="font-mono text-xs font-semibold uppercase tracking-[0.22em] text-sky-400">
                      04 // Questions
                    </p>
                    <h2 className="mt-3 text-3xl font-bold tracking-tight text-white">
                      Frequently asked
                    </h2>
                  </div>
                  <div className="mt-6 space-y-3">
                    {FAQS.map((faq, idx) => {
                      const isOpen = openFaqIndex === idx
                      return (
                        <div
                          key={faq.q}
                          className="gsap-faq-item rounded-xl border border-sky-400/20 bg-[#020611]/85"
                        >
                          <button
                            type="button"
                            onClick={() =>
                              setOpenFaqIndex(isOpen ? null : idx)
                            }
                            className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-semibold text-white"
                          >
                            <span>{faq.q}</span>
                            <ChevronDown
                              className={`h-4 w-4 shrink-0 text-sky-400 transition-transform ${
                                isOpen ? 'rotate-180' : ''
                              }`}
                            />
                          </button>
                          {isOpen && (
                            <p className="border-t border-sky-400/10 px-5 py-4 text-sm leading-relaxed text-slate-400">
                              {faq.a}
                            </p>
                          )}
                        </div>
                      )
                    })}
                  </div>
                </div>

                <div className="gsap-reveal flex flex-col justify-between rounded-2xl border border-sky-400/30 bg-gradient-to-br from-[#061329] to-[#020611] p-8 lg:col-span-6">
                  <div>
                    <p className="font-mono text-xs font-semibold uppercase tracking-[0.22em] text-sky-300">
                      Ready to Launch
                    </p>
                    <h3 className="mt-3 text-3xl font-bold text-white">
                      Start your next assessment session.
                    </h3>
                    <p className="mt-3 text-sm leading-relaxed text-slate-300">
                      Sign in as a teacher to build your Question Bank and
                      Answer &amp; Result Setting, enter an Exam Code to start a
                      test, or open the Answer Vault.
                    </p>
                  </div>

                  <div className="mt-8 flex flex-wrap gap-3">
                    <Link
                      to="/auth"
                      className="inline-flex items-center gap-2 rounded-full bg-sky-400 px-6 py-3 text-sm font-semibold text-slate-950 shadow-[0_0_24px_rgba(56,189,248,0.4)] hover:bg-sky-300"
                    >
                      <span>Teacher Sign In</span>
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                    <Link
                      to="/join"
                      className="inline-flex items-center gap-2 rounded-full border border-sky-400/40 bg-[#020611]/70 px-6 py-3 text-sm font-semibold text-sky-100 hover:border-sky-300"
                    >
                      <span>Enter Exam</span>
                    </Link>
                    <Link
                      to="/answer-vault"
                      className="inline-flex items-center gap-2 rounded-full border border-slate-700 bg-[#020611]/70 px-5 py-3 text-sm font-medium text-slate-300 hover:border-sky-400/50 hover:text-white"
                    >
                      <span>Answer Vault</span>
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Footer */}
          <footer className="border-t border-sky-400/15 bg-[#020611] py-8">
            <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 text-xs text-slate-400 sm:px-6 lg:px-8">
              <div className="flex items-center gap-2 font-mono uppercase tracking-[0.18em] text-slate-300">
                <span className="h-2 w-2 rounded-full bg-sky-400" />
                <span>QUIZORA // ASSESSMENT PLATFORM</span>
              </div>
              <div className="flex flex-wrap items-center gap-6">
                <a href="#features" className="hover:text-sky-300">
                  Features
                </a>
                <a href="#showcase" className="hover:text-sky-300">
                  Showcase
                </a>
                <a href="#about" className="hover:text-sky-300">
                  About
                </a>
                <a href="#contact" className="hover:text-sky-300">
                  Contact
                </a>
                <Link to="/answer-vault" className="hover:text-sky-300">
                  Answer Vault
                </Link>
              </div>
              <span>Create on Phone &amp; PC · Attempt on Desktop/PC</span>
            </div>
          </footer>
        </div>
      </main>
    </div>
  )
}
