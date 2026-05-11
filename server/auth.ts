import crypto from 'node:crypto'
import type { Request, Response } from 'express'

const COOKIE_NAME = 'imageaigen_auth'

function getPassword() {
  return process.env.APP_LOGIN_PASSWORD || ''
}

function getSessionSecret() {
  return process.env.APP_SESSION_SECRET || process.env.APP_LOGIN_PASSWORD || 'imageaigen-dev-secret'
}

function sign(value: string) {
  return crypto.createHmac('sha256', getSessionSecret()).update(value).digest('hex')
}

function createSessionToken() {
  const payload = `authenticated:${Date.now()}`
  return `${payload}.${sign(payload)}`
}

function verifySessionToken(token?: string) {
  if (!token) return false

  const [payload, signature] = token.split('.')
  if (!payload || !signature) return false

  const expected = sign(payload)
  return crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))
}

export function isAuthEnabled() {
  return Boolean(getPassword())
}

export function isAuthenticated(req: Request) {
  if (!isAuthEnabled()) return true
  return verifySessionToken(req.cookies?.[COOKIE_NAME])
}

export function setAuthCookie(res: Response) {
  res.cookie(COOKIE_NAME, createSessionToken(), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 1000 * 60 * 60 * 24 * 30,
    path: '/',
  })
}

export function clearAuthCookie(res: Response) {
  res.clearCookie(COOKIE_NAME, { path: '/' })
}

export function passwordMatches(password: unknown) {
  return typeof password === 'string' && password === getPassword()
}
