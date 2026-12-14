import { Button } from '@/components/ui/button'
import { Link } from '@tanstack/react-router'
import {
  Activity,
  ArrowRight,
  Database,
  GitPullRequest,
  ListCheck,
  PenSquare,
  Scale,
  Search,
  ShieldCheck,
  Layers,
} from 'lucide-react'

const REPOSITORY_URL = 'https://github.com/marcelopenas/Patchyard'

const PRINCIPLES = [
  {
    icon: ListCheck,
    title: 'Work maintainers asked for',
    body: 'Maintainers declare the help they need in .github/security-help.yml. Detected issues and advisories fill the gaps.',
  },
  {
    icon: Activity,
    title: 'Repo health, up front',
    body: 'First-response time, bus factor and merge rate are computed from GitHub metadata and shown before you save anything, so dormant repos are easy to skip.',
  },
  {
    icon: Layers,
    title: 'Aggregated, not tracked',
    body: 'Patchyard indexes public issues, advisories and maintainer declarations. It does not track your contributions, assign account tiers or verify merged work.',
  },
] as const

const STEPS = [
  {
    icon: Search,
    title: 'Find a project',
    body: 'Filter the feed by language, complexity, license, health state and engagement mode. Filters live in the URL, so you can share a search.',
  },
  {
    icon: PenSquare,
    title: 'Save it for later',
    body: 'Bookmark the item and work on it when you are ready. Patchyard does not assign issues or track progress; that stays in Git.',
  },
  {
    icon: GitPullRequest,
    title: 'Ship the fix',
    body: 'Open the pull request with the maintainers and follow the repository security policy.',
  },
  {
    icon: ShieldCheck,
    title: 'Declared needs rank first',
    body: 'Maintainers name the work they need in .github/security-help.yml. Open issues and advisories with security labels fill the gaps.',
  },
  {
    icon: Scale,
    title: 'Ranking ignores engagement',
    body: 'Ranking uses declarations, repository health and freshness. Comments and stars are not part of it, and the order never depends on your account.',
  },
  {
    icon: Database,
    title: 'Only metadata is stored',
    body: 'Patchyard stores links, labels, repository health and maintainer declarations. It never stores vulnerability details.',
  },
] as const

export function LandingPage() {
  return (
    <div className="landing">
      <section className="hero" aria-label="Patchyard">
        <div className="hero-copy">
          <h1>Security work worth doing.</h1>
          <p className="hero-lede">
            Patchyard connects open-source projects that need security help with engineers who want
            to contribute. Every indexed item links back to its public source, so you can check it
            yourself.
          </p>
          <div className="hero-actions">
            <Button asChild>
              <Link to="/feed">
                Browse the feed <ArrowRight size={15} aria-hidden />
              </Link>
            </Button>
            <Button variant="outline" asChild>
              <a href={REPOSITORY_URL} target="_blank" rel="noreferrer">
                Repository
              </a>
            </Button>
          </div>
        </div>

        <div className="hero-logo" aria-hidden="true">
          <img src="/icon.svg" alt="" width={384} height={384} />
        </div>
      </section>

      <section className="principles" aria-labelledby="principles-title">
        <h2 id="principles-title">Built for work beyond the good first issue.</h2>
        <div className="principle-list">
          {PRINCIPLES.map((principle) => (
            <article key={principle.title} className="principle">
              <span className="principle-icon">
                <principle.icon size={22} aria-hidden />
              </span>
              <div>
                <h3>{principle.title}</h3>
                <p>{principle.body}</p>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="process" aria-labelledby="process-title">
        <h2 id="process-title">How it works</h2>
        <ol>
          {STEPS.map((step) => (
            <li key={step.title}>
              <span className="process-icon">
                <step.icon size={16} aria-hidden />
              </span>
              <h3>{step.title}</h3>
              <p>{step.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <footer className="landing-footer">
        <span>AGPL-3.0-or-later</span>
        <span>No vulnerability details are stored</span>
        <a href={REPOSITORY_URL} target="_blank" rel="noreferrer">
          GitHub repository
        </a>
      </footer>
    </div>
  )
}
