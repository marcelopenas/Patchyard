import { betterAuth } from 'better-auth'
import type { AppBindings } from '../app-env'

const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30

export function createAuth(env: AppBindings) {
  const baseURL = env.APP_URL ?? 'http://localhost:5173'
  const isHttps = baseURL.startsWith('https://')

  return betterAuth({
    appName: 'Patchyard',
    baseURL,
    basePath: '/api/auth',
    secret: env.SESSION_SECRET,
    database: env.DB,
    trustedOrigins: (request) => {
      const origins = new Set([baseURL])
      if (request) {
        const url = new URL(request.url)
        if (url.hostname === 'localhost' || url.hostname === '127.0.0.1') {
          origins.add(url.origin)
        }
      }
      return [...origins]
    },
    emailAndPassword: {
      enabled: true,
      autoSignIn: true,
      minPasswordLength: 10,
      maxPasswordLength: 128,
    },
    session: {
      modelName: 'sessions',
      expiresIn: SESSION_TTL_SECONDS,
      updateAge: 60 * 60 * 24,
      fields: {
        token: 'token',
        userId: 'user_id',
        expiresAt: 'expires_at',
        createdAt: 'created_at',
        updatedAt: 'updated_at',
        ipAddress: 'ip_address',
        userAgent: 'user_agent',
      },
    },
    user: {
      modelName: 'users',
      fields: {
        name: 'login',
        email: 'email',
        emailVerified: 'email_verified',
        image: 'avatar_url',
        createdAt: 'created_at',
        updatedAt: 'updated_at',
      },
    },
    account: {
      modelName: 'accounts',
      fields: {
        userId: 'user_id',
        providerId: 'provider_id',
        accountId: 'account_id',
        accessToken: 'access_token',
        refreshToken: 'refresh_token',
        idToken: 'id_token',
        accessTokenExpiresAt: 'access_token_expires_at',
        refreshTokenExpiresAt: 'refresh_token_expires_at',
        createdAt: 'created_at',
        updatedAt: 'updated_at',
      },
    },
    verification: {
      modelName: 'verifications',
      fields: {
        expiresAt: 'expires_at',
        createdAt: 'created_at',
        updatedAt: 'updated_at',
      },
    },
    socialProviders:
      env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET
        ? {
            github: {
              clientId: env.GITHUB_CLIENT_ID,
              clientSecret: env.GITHUB_CLIENT_SECRET,
              scope: ['read:user', 'user:email'],
              mapProfileToUser: (profile) => ({
                name: profile.login,
                email: profile.email ?? `${profile.id}+${profile.login}@users.noreply.github.com`,
                image: profile.avatar_url,
              }),
            },
          }
        : {},
    advanced: {
      cookiePrefix: 'patchyard',
      useSecureCookies: isHttps,
      ipAddress: {
        ipAddressHeaders: ['cf-connecting-ip'],
      },
    },
  })
}

export type PatchyardAuth = ReturnType<typeof createAuth>
