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
  Verified,
} from 'lucide-react'

const REPOSITORY_URL = 'https://github.com/marcelopenas/Patchyard'

const PRINCIPLES = [
  {
    icon: ListCheck,
    title: 'Real work, not a queue',
    body: 'Maintainers declare the help they need in .github/security-help.yml. Detected issues and advisories fill the gaps, so the feed is never empty.',
  },
  {
    icon: Activity,
    title: 'Health before hype',
    body: 'First-response time, bus factor and merge rate are computed from GitHub metadata and shown before you claim anything. Dormant repos are easy to skip.',
  },
  {
    icon: Verified,
    title: 'Recognition you can verify',
    body: 'Tiers come from merged pull requests, not self-reported claims. Claims, merged PRs and the repositories that accepted your work stay public.',
  },
] as const

const STEPS = [
  {
    icon: Search,
    title: 'Find a project',
    body: 'Filter /feed by language, tier, health state and engagement mode. Filters live in the URL, so a good search is shareable.',
  },
  {
    icon: PenSquare,
    title: 'Claim the work',
    body: 'Save a lead, or open a claim from the item drawer. The claim checklist walks you through the first steps.',
  },
  {
    icon: GitPullRequest,
    title: 'Ship and verify',
    body: 'Open the pull request. Merged work raises your tier and shows on your profile at /u/$login.',
  },
  {
    icon: ShieldCheck,
    title: 'Declared before detected',
    body: 'Maintainers name the work they need in .github/security-help.yml. Declared needs rank first; open issues and advisories with security labels fill the gaps.',
  },
  {
    icon: Scale,
    title: 'Trust, never engagement',
    body: 'Ranking uses declarations, repository health and freshness. Comments, stars and engagement never rank the feed — language fit only breaks ties.',
  },
  {
    icon: Database,
    title: 'Metadata only',
    body: 'Signals are maintainer declarations plus GitHub metadata. Patchyard stores links, labels and repository health, never vulnerability details.',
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
            to contribute, and gives every merged fix a verifiable trail.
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
        <h2 id="principles-title">Built for the work after “good first issue”.</h2>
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
        <span>Runs on Cloudflare’s free tier</span>
        <span>Metadata only, never vulnerability details</span>
        <a href={REPOSITORY_URL} target="_blank" rel="noreferrer">
          Github repository
        </a>
      </footer>
    </div>
  )
}
