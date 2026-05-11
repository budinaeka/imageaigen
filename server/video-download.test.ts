import request from 'supertest'
import { describe, expect, it, vi } from 'vitest'
import { createApp } from './app'

describe('video download endpoint', () => {
  it('downloads GrowthCircle videos as attachments for authenticated sessions', async () => {
    const originalFetch = globalThis.fetch
    process.env.APP_LOGIN_PASSWORD = 'rahasia-kuat'
    process.env.APP_SESSION_SECRET = 'secret-session-key'

    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      headers: new Headers({ 'content-type': 'video/mp4' }),
      arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer,
    })

    const app = createApp({ generateImage: vi.fn() })
    const loginResponse = await request(app).post('/api/login').send({ password: 'rahasia-kuat' })
    const cookie = loginResponse.headers['set-cookie']?.[0]

    const response = await request(app)
      .get('/api/download-video')
      .set('Cookie', cookie)
      .query({ url: 'https://growthcircle.id/api/assets/ai-videos/sample.mp4' })

    expect(response.status).toBe(200)
    expect(response.headers['content-type']).toMatch(/video\/mp4/)
    expect(response.headers['content-disposition']).toContain('attachment')
    expect(response.headers['content-disposition']).toContain('imageaigen-video-sample.mp4')

    globalThis.fetch = originalFetch
  })

  it('rejects unsupported video urls', async () => {
    process.env.APP_LOGIN_PASSWORD = 'rahasia-kuat'
    process.env.APP_SESSION_SECRET = 'secret-session-key'
    const app = createApp({ generateImage: vi.fn() })
    const loginResponse = await request(app).post('/api/login').send({ password: 'rahasia-kuat' })
    const cookie = loginResponse.headers['set-cookie']?.[0]

    const response = await request(app)
      .get('/api/download-video')
      .set('Cookie', cookie)
      .query({ url: 'https://example.com/video.mp4' })

    expect(response.status).toBe(400)
  })
})
