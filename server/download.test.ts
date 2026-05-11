import request from 'supertest'
import { describe, expect, it, vi } from 'vitest'
import { createApp } from './app'

describe('image download endpoint', () => {
  it('rejects download requests when the password session cookie is missing', async () => {
    process.env.APP_LOGIN_PASSWORD = 'rahasia-kuat'
    process.env.APP_SESSION_SECRET = 'secret-session-key'

    const app = createApp({ generateImage: vi.fn() })
    const response = await request(app)
      .get('/api/download-image')
      .query({ url: 'https://growthcircle.id/api/assets/ai-images/sample.png' })

    expect(response.status).toBe(401)
    expect(response.body.error).toMatch(/login/i)
  })

  it('downloads a remote image as an attachment for authenticated sessions', async () => {
    process.env.APP_LOGIN_PASSWORD = 'rahasia-kuat'
    process.env.APP_SESSION_SECRET = 'secret-session-key'

    const originalFetch = global.fetch
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      headers: new Headers({ 'content-type': 'image/png' }),
      arrayBuffer: async () => new Uint8Array([137, 80, 78, 71]).buffer,
    }) as typeof fetch

    const app = createApp({ generateImage: vi.fn() })
    const loginResponse = await request(app).post('/api/login').send({ password: 'rahasia-kuat' })
    const cookie = loginResponse.headers['set-cookie']?.[0]

    const response = await request(app)
      .get('/api/download-image')
      .set('Cookie', cookie)
      .query({ url: 'https://growthcircle.id/api/assets/ai-images/sample.png' })

    expect(response.status).toBe(200)
    expect(response.headers['content-disposition']).toMatch(/attachment; filename="imageaigen-sample\.png"/)
    expect(response.headers['content-type']).toMatch(/image\/png/)
    expect(global.fetch).toHaveBeenCalledWith('https://growthcircle.id/api/assets/ai-images/sample.png')

    global.fetch = originalFetch
  })
})
