import type { FeedFilters, SessionUser } from '@patchyard/shared'
import {
  COMMON_LICENSES,
  COMPLEXITY_MAX,
  ITEM_KINDS,
  POPULARITY_MAX,
  STAR_FILTER_MAX,
} from '@patchyard/shared'
import { ChevronDown, Search, SlidersHorizontal } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Slider } from '@/components/ui/slider'
import { formatNumber, kindLabel } from '../lib/format'

const LANGUAGES = [
  'Rust',
  'TypeScript',
  'Python',
  'Go',
  'JavaScript',
  'Java',
  'C',
  'C++',
  'Ruby',
  'PHP',
]

const COMPLEXITY_OPTIONS = Array.from({ length: COMPLEXITY_MAX }, (_, index) => index + 1)

interface RangeFieldProps {
  label: string
  min: number
  max: number
  step: number
  value: [number, number]
  onChange: (value: [number, number]) => void
  format: (value: number) => string
}

function RangeField({ label, min, max, step, value, onChange, format }: RangeFieldProps) {
  const [low, high] = value
  const display =
    low === min && high >= max
      ? 'Any'
      : high >= max
        ? `${format(low)}+`
        : `${format(low)} – ${format(high)}`

  return (
    <div className="field range-field">
      <span>{label}</span>
      <div className="range-values">{display}</div>
      <Slider
        min={min}
        max={max}
        step={step}
        value={[low, high]}
        thumbLabels={[`${label} minimum`, `${label} maximum`]}
        onValueChange={(next) => onChange([next[0] ?? min, next[1] ?? max])}
      />
    </div>
  )
}

interface Props {
  filters: FeedFilters
  user: SessionUser | null
  onChange: (patch: Partial<FeedFilters>) => void
  onReset: () => void
  onSavePreset: (name: string) => Promise<void>
  savingPreset: boolean
}

export function FilterRail({
  filters,
  user,
  onChange,
  onReset,
  onSavePreset,
  savingPreset,
}: Props) {
  const [query, setQuery] = useState(filters.q)
  const [presetName, setPresetName] = useState('')
  const [presetStatus, setPresetStatus] = useState<string | null>(null)
  const [mobileOpen, setMobileOpen] = useState(false)

  useEffect(() => {
    setQuery(filters.q)
  }, [filters.q])

  useEffect(() => {
    if (query === filters.q) return
    const timer = window.setTimeout(() => onChange({ q: query }), 250)
    return () => window.clearTimeout(timer)
  }, [query, filters.q, onChange])

  function toggleList<T extends string>(values: T[], value: T): T[] {
    return values.includes(value) ? values.filter((entry) => entry !== value) : [...values, value]
  }

  const activeCount =
    (filters.q ? 1 : 0) +
    (filters.languages.length > 0 ? 1 : 0) +
    (filters.kinds.length > 0 ? 1 : 0) +
    (filters.provenance !== 'all' ? 1 : 0) +
    (filters.starsMin > 0 || filters.starsMax !== null ? 1 : 0) +
    (filters.popularityMin > 0 || filters.popularityMax !== null ? 1 : 0) +
    (filters.commentsMin > 0 || filters.commentsMax !== null ? 1 : 0) +
    (filters.activityDays !== null ? 1 : 0) +
    (filters.externalPrs ? 1 : 0) +
    (filters.engagement !== 'all' ? 1 : 0) +
    (filters.health !== 'all' ? 1 : 0) +
    (filters.minComplexity > 0 ? 1 : 0) +
    (filters.license !== 'all' ? 1 : 0)

  const advancedCount =
    (filters.provenance !== 'all' ? 1 : 0) +
    (filters.starsMin > 0 || filters.starsMax !== null ? 1 : 0) +
    (filters.popularityMin > 0 || filters.popularityMax !== null ? 1 : 0) +
    (filters.commentsMin > 0 || filters.commentsMax !== null ? 1 : 0) +
    (filters.activityDays !== null ? 1 : 0) +
    (filters.externalPrs ? 1 : 0) +
    (filters.engagement !== 'all' ? 1 : 0) +
    (filters.health !== 'all' ? 1 : 0) +
    (filters.minComplexity > 0 ? 1 : 0) +
    (filters.license !== 'all' ? 1 : 0) +
    (filters.sort !== 'match' ? 1 : 0)

  return (
    <aside className="filter-rail" aria-label="Feed filters">
      <div className="filter-heading">
        <h2>
          <SlidersHorizontal size={15} aria-hidden /> Filters
          {activeCount > 0 ? <span className="count">{activeCount}</span> : null}
        </h2>
        <button
          type="button"
          className="text-button"
          onClick={onReset}
          disabled={activeCount === 0}
        >
          Reset
        </button>
      </div>

      <div className="filter-mobile-bar">
        <button
          type="button"
          className="filter-rail-toggle"
          aria-expanded={mobileOpen}
          aria-controls="feed-filter-body"
          onClick={() => setMobileOpen((open) => !open)}
        >
          <span className="filter-rail-toggle-label">
            <SlidersHorizontal size={15} aria-hidden /> Filters
            {activeCount > 0 ? <span className="count">{activeCount}</span> : null}
          </span>
          <ChevronDown className="filter-more-icon" size={16} aria-hidden />
        </button>
        {activeCount > 0 ? (
          <button type="button" className="text-button" onClick={onReset}>
            Reset
          </button>
        ) : null}
      </div>

      <div id="feed-filter-body" className="filter-rail-body" data-open={mobileOpen || undefined}>
        <label className="field search-field">
          <span>Search</span>
          <div className="input-with-icon">
            <Search size={14} aria-hidden />
            <input
              id="feed-search"
              type="search"
              value={query}
              placeholder="Repo, title or label"
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
        </label>

        <fieldset className="field">
          <legend>Language</legend>
          <div className="chip-grid">
            {LANGUAGES.map((language) => (
              <button
                key={language}
                type="button"
                className={`chip ${filters.languages.includes(language) ? 'active' : ''}`}
                aria-pressed={filters.languages.includes(language)}
                onClick={() => onChange({ languages: toggleList(filters.languages, language) })}
              >
                {language}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset className="field">
          <legend>Item type</legend>
          <div className="chip-grid">
            {ITEM_KINDS.map((kind) => (
              <button
                key={kind}
                type="button"
                className={`chip ${filters.kinds.includes(kind) ? 'active' : ''}`}
                aria-pressed={filters.kinds.includes(kind)}
                onClick={() => onChange({ kinds: toggleList(filters.kinds, kind) })}
              >
                {kindLabel(kind)}
              </button>
            ))}
          </div>
        </fieldset>

        <details className="filter-more" open={advancedCount > 0 || undefined}>
          <summary>
            <span>More filters{advancedCount > 0 ? ` (${advancedCount})` : ''}</span>
            <ChevronDown className="filter-more-icon" size={14} aria-hidden />
          </summary>
          <div className="filter-more-body">
            <div className="field-grid">
              <label className="field">
                <span>Provenance</span>
                <select
                  value={filters.provenance}
                  onChange={(event) =>
                    onChange({ provenance: event.target.value as FeedFilters['provenance'] })
                  }
                >
                  <option value="all">All</option>
                  <option value="declared">Declared</option>
                  <option value="detected">Detected</option>
                </select>
              </label>
              <label className="field">
                <span>Health</span>
                <select
                  value={filters.health}
                  onChange={(event) =>
                    onChange({ health: event.target.value as FeedFilters['health'] })
                  }
                >
                  <option value="all">All</option>
                  <option value="active">Active</option>
                  <option value="slow">Slow</option>
                  <option value="dormant">Dormant</option>
                </select>
              </label>
              <label className="field">
                <span>Activity</span>
                <select
                  value={filters.activityDays ?? ''}
                  onChange={(event) =>
                    onChange({
                      activityDays: event.target.value
                        ? (Number(event.target.value) as 7 | 30 | 90)
                        : null,
                    })
                  }
                >
                  <option value="">Any</option>
                  <option value="7">7 days</option>
                  <option value="30">30 days</option>
                  <option value="90">90 days</option>
                </select>
              </label>
              <label className="field">
                <span>Engagement</span>
                <select
                  value={filters.engagement}
                  onChange={(event) =>
                    onChange({ engagement: event.target.value as FeedFilters['engagement'] })
                  }
                >
                  <option value="all">All</option>
                  <option value="public-pr">Public PR</option>
                  <option value="private-advisory">Private advisory</option>
                </select>
              </label>
              <label className="field">
                <span>Min complexity</span>
                <select
                  value={filters.minComplexity}
                  onChange={(event) =>
                    onChange({ minComplexity: Number(event.target.value) as 0 | 1 | 2 | 3 | 4 | 5 })
                  }
                >
                  <option value="0">Any</option>
                  {COMPLEXITY_OPTIONS.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>License</span>
                <select
                  value={filters.license}
                  onChange={(event) => onChange({ license: event.target.value })}
                >
                  <option value="all">Any</option>
                  <option value="none">No license</option>
                  {COMMON_LICENSES.map((license) => (
                    <option key={license} value={license}>
                      {license}
                    </option>
                  ))}
                  <option value="other">Other</option>
                </select>
              </label>
              <label className="field">
                <span>Sort</span>
                <select
                  value={filters.sort}
                  onChange={(event) =>
                    onChange({ sort: event.target.value as FeedFilters['sort'] })
                  }
                >
                  <option value="match">Match</option>
                  <option value="newest">Newest</option>
                  <option value="stars">Stars</option>
                  <option value="popularity">Popularity</option>
                  <option value="activity">Activity</option>
                </select>
              </label>
              <label className="field">
                <span>Min comments</span>
                <input
                  type="number"
                  min={0}
                  value={filters.commentsMin}
                  onChange={(event) =>
                    onChange({ commentsMin: Math.max(0, Number(event.target.value) || 0) })
                  }
                />
              </label>
              <label className="field">
                <span>Max comments</span>
                <input
                  type="number"
                  min={0}
                  value={filters.commentsMax ?? ''}
                  placeholder="Any"
                  onChange={(event) =>
                    onChange({
                      commentsMax: event.target.value ? Number(event.target.value) : null,
                    })
                  }
                />
              </label>
            </div>

            <div className="range-grid">
              <RangeField
                label="Stars"
                min={0}
                max={STAR_FILTER_MAX}
                step={100}
                value={[filters.starsMin, filters.starsMax ?? STAR_FILTER_MAX]}
                format={formatNumber}
                onChange={([starsMin, starsMax]) =>
                  onChange({
                    starsMin,
                    starsMax: starsMax >= STAR_FILTER_MAX ? null : starsMax,
                  })
                }
              />
              <RangeField
                label="Popularity"
                min={0}
                max={POPULARITY_MAX}
                step={1}
                value={[filters.popularityMin, filters.popularityMax ?? POPULARITY_MAX]}
                format={(value) => `${value}`}
                onChange={([popularityMin, popularityMax]) =>
                  onChange({
                    popularityMin,
                    popularityMax: popularityMax >= POPULARITY_MAX ? null : popularityMax,
                  })
                }
              />
            </div>

            <label className="checkbox-field">
              <input
                type="checkbox"
                checked={filters.externalPrs}
                onChange={(event) => onChange({ externalPrs: event.target.checked })}
              />
              Accepts external PRs
            </label>
          </div>
        </details>

        {user ? (
          <details className="filter-more">
            <summary>
              <span>Save as preset</span>
              <ChevronDown className="filter-more-icon" size={14} aria-hidden />
            </summary>
            <div className="filter-more-body">
              <label className="field">
                <span>Preset name</span>
                <input
                  type="text"
                  value={presetName}
                  placeholder="e.g. Rust auth"
                  onChange={(event) => setPresetName(event.target.value)}
                />
              </label>
              <button
                type="button"
                className="button"
                disabled={!presetName.trim() || savingPreset}
                onClick={async () => {
                  await onSavePreset(presetName.trim())
                  setPresetName('')
                  setPresetStatus('Preset saved.')
                  window.setTimeout(() => setPresetStatus(null), 1500)
                }}
              >
                {savingPreset ? 'Saving…' : 'Save preset'}
              </button>
              {presetStatus ? <p className="muted">{presetStatus}</p> : null}
            </div>
          </details>
        ) : null}
      </div>
    </aside>
  )
}
