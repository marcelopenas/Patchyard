import { useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { Github, Loader2 } from 'lucide-react'
import { type FormEvent, useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { authClient } from '../lib/auth-client'
import { useAuthConfig } from '../lib/queries'

type Mode = 'signin' | 'signup'

export function SignInPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const config = useAuthConfig()
  const githubAvailable = config.data?.githubAuth !== false
  const [mode, setMode] = useState<Mode>('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  async function finish() {
    await queryClient.invalidateQueries({ queryKey: ['me'] })
    navigate({ to: '/feed', search: { signed_in: '1' }, replace: true })
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setPending(true)
    try {
      const result =
        mode === 'signin'
          ? await authClient.signIn.email({ email, password })
          : await authClient.signUp.email({ email, password, name })
      if (result.error) {
        setError(result.error.message ?? 'Sign-in failed. Check your details and try again.')
        return
      }
      await finish()
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Sign-in failed.')
    } finally {
      setPending(false)
    }
  }

  async function signInWithGitHub() {
    setError(null)
    setPending(true)
    try {
      const result = await authClient.signIn.social({
        provider: 'github',
        callbackURL: `${window.location.origin}/feed?signed_in=1`,
      })
      if (result.error) {
        const message = result.error.message ?? ''
        setError(
          /provider not found|not configured/i.test(message)
            ? 'GitHub sign-in is not configured on this deployment. Use your email and password below.'
            : message || 'GitHub sign-in is unavailable. Use your email and password or try again.'
        )
        return
      }
      if (result.data?.url) window.location.assign(result.data.url)
    } catch (githubError) {
      setError(
        githubError instanceof Error
          ? githubError.message
          : 'GitHub sign-in failed. Use your email and password or try again.'
      )
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="flex min-h-[calc(100dvh-var(--topbar)-96px)] items-center justify-center py-6">
      <div className="w-full max-w-sm">
        <Card>
          <CardHeader className="gap-2 text-center">
            <img src="/icon.svg" alt="" width={44} height={44} className="mx-auto" />
            <CardTitle className="text-lg" role="heading" aria-level={1}>
              {mode === 'signin' ? 'Sign in to Patchyard' : 'Create your account'}
            </CardTitle>
            <CardDescription>
              {mode === 'signin'
                ? 'Browse security work and save bookmarks for the issues you want to pick up.'
                : 'Save bookmarks and get matched with projects that need your skills.'}
            </CardDescription>
          </CardHeader>

          <CardContent className="flex flex-col gap-4">
            <Tabs
              value={mode}
              onValueChange={(value) => {
                setMode(value as Mode)
                setError(null)
              }}
            >
              <TabsList className="w-full">
                <TabsTrigger value="signin" className="flex-1">
                  Sign in
                </TabsTrigger>
                <TabsTrigger value="signup" className="flex-1">
                  Create account
                </TabsTrigger>
              </TabsList>
            </Tabs>

            <Button
              type="button"
              variant="outline"
              className="w-full"
              onClick={signInWithGitHub}
              disabled={pending || config.isLoading || !githubAvailable}
            >
              {pending ? <Loader2 className="animate-spin" aria-hidden /> : <Github aria-hidden />}
              Continue with GitHub
            </Button>

            {!config.isLoading && !githubAvailable ? (
              <p className="rounded-md border border-dashed border-border px-3 py-2 text-xs text-muted-foreground">
                GitHub sign-in is not configured on this deployment. Use your email and password
                below, or set <code>GITHUB_CLIENT_ID</code> and <code>GITHUB_CLIENT_SECRET</code>.
              </p>
            ) : null}

            <div className="flex items-center gap-3">
              <Separator className="flex-1" />
              <span className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
                or
              </span>
              <Separator className="flex-1" />
            </div>

            <form className="flex flex-col gap-3" onSubmit={onSubmit}>
              {mode === 'signup' ? (
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="username">Username</Label>
                  <Input
                    id="username"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    autoComplete="username"
                    required
                    minLength={2}
                    maxLength={39}
                  />
                  <span className="text-xs text-muted-foreground">
                    Your public handle. Use your GitHub login if you want your profile to match
                    GitHub.
                  </span>
                </div>
              ) : null}

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  autoComplete="email"
                  placeholder="you@example.com"
                  required
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="password">Password</Label>
                <Input
                  id="password"
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                  required
                  minLength={10}
                />
                {mode === 'signup' ? (
                  <span className="text-xs text-muted-foreground">At least 10 characters.</span>
                ) : null}
              </div>

              {error ? (
                <p
                  role="alert"
                  className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive"
                >
                  {error}
                </p>
              ) : null}

              <Button type="submit" className="w-full" disabled={pending}>
                {pending ? <Loader2 className="animate-spin" aria-hidden /> : null}
                {mode === 'signin' ? 'Sign in' : 'Create account'}
              </Button>
            </form>
          </CardContent>

          <CardFooter className="justify-center gap-1 text-xs text-muted-foreground">
            <Link to="/" className="text-button">
              Back to home
            </Link>
            <span aria-hidden>·</span>
            <span>Your email is never shown publicly.</span>
          </CardFooter>
        </Card>
      </div>
    </div>
  )
}
