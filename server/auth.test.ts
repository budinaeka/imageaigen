import request from 'supertest'
import { describe, expect, it, vi } from 'vitest'
import { createApp } from './app'

describe('password-only auth', () => {
  it('rejects image generation when the password session cookie is missing', async () => {
    process.env.APP_LOGIN_PASSWORD = 'rahasia-kuat'
    process.env.APP_SESSION_SECRET = 'secret-session-key'

    const service = { generateImage: vi.fn() }
    const app = createApp(service)

    const response = await request(app)
      .post('/api/generate-image')
      .send({ prompt: 'Poster klinik hewan', size: '1:1', referenceImageUrl: '' })

    expect(response.status).toBe(401)
    expect(response.body.error).toMatch(/login/i)
    expect(service.generateImage).not.toHaveBeenCalled()
  })

  it('creates a session cookie when the correct password is submitted', async () => {
    process.env.APP_LOGIN_PASSWORD = 'rahasia-kuat'
    process.env.APP_SESSION_SECRET = 'secret-session-key'

    const app = createApp({ generateImage: vi.fn() })
    const response = await request(app)
      .post('/api/login')
      .send({ password: 'rahasia-kuat' })

    expect(response.status).toBe(200)
    expect(response.body.authenticated).toBe(true)
    expect(response.headers['set-cookie']?.[0]).toMatch(/imageaigen_auth=/)
  })

  it('allows image generation with a valid session cookie', async () => {
    process.env.APP_LOGIN_PASSWORD = 'rahasia-kuat'
    process.env.APP_SESSION_SECRET = 'secret-session-key'

    const service = {
      generateImage: vi.fn().mockResolvedValue({
        imageUrl: 'https://growthcircle.id/api/assets/ai-images/sample.png',
        prompt: 'Workspace hijau emerald',
        taskId: 'imgtask_123',
        status: 'completed',
      }),
    }

    const app = createApp(service)
    const loginResponse = await request(app).post('/api/login').send({ password: 'rahasia-kuat' })
    const cookie = loginResponse.headers['set-cookie']?.[0]

    const response = await request(app)
      .post('/api/generate-image')
      .set('Cookie', cookie)
      .send({ prompt: 'Workspace hijau emerald', size: '16:9', referenceImageUrl: '' })

    expect(response.status).toBe(200)
    expect(service.generateImage).toHaveBeenCalledOnce()
  })
})
