import type { FeedItem } from '@patchyard/shared'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { createAppRouter } from './router'

if (typeof globalThis.ResizeObserver === 'undefined') {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver
}

const item: FeedItem = {
  id: 'i1',
  repo: {
    id: 'r1',
    owner: 'acme',
    name: 'auth',
    fullName: 'acme/auth',
    description: 'Authentication library',
    language: 'Rust',
    stars: 1200,
    forks: 80,
    watchers: 120,
    contributors: 40,
    sizeKb: 12_000,
    license: 'MIT',
    popularity: 65,
    htmlUrl: 'https://github.com/acme/auth',
    topics: [],
    archived: false,
    externalPrs: true,
    engagement: 'public-pr',
    health: {
      medianResponseDays: 2,
      externalPrMergeRate: 0.5,
      externalPrsOpened: 10,
      externalPrsMerged: 5,
      busFactor: 2,
      lastCommitAt: new Date().toISOString(),
      lastReleaseAt: null,
      openSecurityItems: 1,
      hasSecurityPolicy: true,
      hasContributing: true,
      hasCi: true,
      computedAt: new Date().toISOString(),
    },
    healthState: 'active',
    declared: null,
    pushedAt: new Date().toISOString(),
    fetchedAt: new Date().toISOString(),
  },
  kind: 'github-issue',
  title: 'OAuth token leak',
  url: 'https://github.com/acme/auth/issues/1',
  source: 'github:acme/auth#1',
  provenance: 'detected',
  state: 'open',
  complexity: 2,
  labels: ['security'],
  linkedGHSA: null,
  linkedCVE: null,
  severity: null,
  author: 'alice',
  comments: 2,
  detail: null,
  firstSeen: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  createdAt: new Date().toISOString(),
}

const renderApp = () => render(<App router={createAppRouter()} />)

function json(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  })
}

beforeEach(() => {
  window.history.pushState({}, '', '/feed')
  vi.stubGlobal('scrollTo', vi.fn())
  Element.prototype.scrollIntoView = vi.fn()
  vi.stubGlobal(
    'fetch',
    vi.fn<(input: RequestInfo | URL) => Promise<Response>>(async (input) => {
      const url = String(input)
      if (url.endsWith('/api/config')) return json({ githubAuth: true, emailPassword: true })
      if (url.endsWith('/api/me')) return json({ user: null })
      if (url.includes('/api/feed')) return json({ items: [item], total: 1, cursor: null })
      return json({})
    })
  )
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('App', () => {
  it('renders the landing page at the root', async () => {
    window.history.pushState({}, '', '/')
    renderApp()
    expect(await screen.findByRole('heading', { name: 'Security work worth doing.' })).toBeTruthy()
    expect(screen.getByRole('link', { name: /Browse the feed/ }).getAttribute('href')).toBe('/feed')
  })

  it('renders the sign-in page with GitHub and email options', async () => {
    window.history.pushState({}, '', '/signin')
    renderApp()
    expect(await screen.findByRole('heading', { name: 'Sign in to Patchyard' })).toBeTruthy()
    expect(await screen.findByRole('button', { name: 'Continue with GitHub' })).toBeTruthy()
    expect(screen.getByLabelText('Email')).toBeTruthy()
    expect(screen.getByLabelText('Password')).toBeTruthy()
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Create account' }))
    fireEvent.click(screen.getByRole('tab', { name: 'Create account' }))
    expect(await screen.findByRole('heading', { name: 'Create your account' })).toBeTruthy()
    expect(screen.getByLabelText('Username')).toBeTruthy()
  })

  it('renders the shell and the feed', async () => {
    renderApp()
    expect(await screen.findByText('OAuth token leak')).toBeTruthy()
    expect(screen.getByText('acme/auth')).toBeTruthy()
  })

  it('does not flash the sign-in button while the session loads', async () => {
    let resolveMe: ((response: Response) => void) | undefined
    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL) => {
        const url = String(input)
        if (url.endsWith('/api/me')) {
          return new Promise<Response>((resolve) => {
            resolveMe = resolve
          })
        }
        if (url.endsWith('/api/config'))
          return Promise.resolve(json({ githubAuth: true, emailPassword: true }))
        if (url.includes('/api/feed'))
          return Promise.resolve(json({ items: [item], total: 1, cursor: null }))
        return Promise.resolve(json({}))
      })
    )

    renderApp()
    await waitFor(() =>
      expect(document.querySelector('.topbar [data-slot="skeleton"]')).toBeTruthy()
    )
    expect(screen.queryByRole('link', { name: 'Sign in' })).toBeNull()

    resolveMe?.(json({ user: null }))
    expect(await screen.findByRole('link', { name: 'Sign in' })).toBeTruthy()
  })

  it('opens the keyboard shortcut help dialog and closes it', async () => {
    renderApp()
    await screen.findByText('OAuth token leak')
    fireEvent.keyDown(window, { key: '?' })
    expect(await screen.findByRole('heading', { name: 'Keyboard shortcuts' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    await waitFor(() =>
      expect(screen.queryByRole('heading', { name: 'Keyboard shortcuts' })).toBeNull()
    )

    fireEvent.keyDown(window, { key: '?' })
    expect(await screen.findByRole('heading', { name: 'Keyboard shortcuts' })).toBeTruthy()
    fireEvent.keyDown(document, { key: 'Escape' })
    await waitFor(() =>
      expect(screen.queryByRole('heading', { name: 'Keyboard shortcuts' })).toBeNull()
    )
  })

  it('writes language filters to the URL and refetches', async () => {
    renderApp()
    await screen.findByText('OAuth token leak')
    fireEvent.click(screen.getByRole('button', { name: 'Rust' }))
    await waitFor(() => expect(window.location.search).toContain('languages=Rust'))
    await waitFor(() =>
      expect(
        (fetch as unknown as { mock: { calls: Array<[string]> } }).mock.calls.some(([url]) =>
          String(url).includes('languages=Rust')
        )
      ).toBe(true)
    )
  })

  it('saves the selected item with the s shortcut', async () => {
    renderApp()
    await screen.findByText('OAuth token leak')
    fireEvent.keyDown(window, { key: 'j' })
    fireEvent.keyDown(window, { key: 's' })
    await waitFor(() =>
      expect(
        (fetch as unknown as { mock: { calls: Array<[string, RequestInit?]> } }).mock.calls.some(
          ([url, init]) => String(url).endsWith('/api/leads') && init?.method === 'POST'
        )
      ).toBe(true)
    )
  })

  it('opens the item drawer from the feed', async () => {
    renderApp()
    fireEvent.click(await screen.findByText('OAuth token leak'))
    expect(await screen.findByRole('dialog', { name: 'OAuth token leak' })).toBeTruthy()
    expect(screen.getByText('Save for later')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Sign in to save' })).toBeTruthy()
  })
})
