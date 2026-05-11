import fs from 'node:fs'
import path from 'node:path'
import request from 'supertest'
import { describe, expect, it, vi } from 'vitest'
import { createApp } from './app'
import { referenceUploadDir } from './uploads'

describe('reference image upload', () => {
  it('rejects upload requests when the password session cookie is missing', async () => {
    process.env.APP_LOGIN_PASSWORD = 'rahasia-kuat'
    process.env.APP_SESSION_SECRET = 'secret-session-key'

    const app = createApp({ generateImage: vi.fn() })
    const response = await request(app)
      .post('/api/upload-reference')
      .attach('referenceImage', Buffer.from([137, 80, 78, 71]), {
        filename: 'reference.png',
        contentType: 'image/png',
      })

    expect(response.status).toBe(401)
    expect(response.body.error).toMatch(/login/i)
  })

  it('stores multiple png uploads and returns public reference urls for authenticated sessions', async () => {
    process.env.APP_LOGIN_PASSWORD = 'rahasia-kuat'
    process.env.APP_SESSION_SECRET = 'secret-session-key'

    const app = createApp({ generateImage: vi.fn() })
    const loginResponse = await request(app).post('/api/login').send({ password: 'rahasia-kuat' })
    const cookie = loginResponse.headers['set-cookie']?.[0]

    const response = await request(app)
      .post('/api/upload-reference')
      .set('Cookie', cookie)
      .attach('referenceImages', Buffer.from([137, 80, 78, 71]), {
        filename: 'reference-1.png',
        contentType: 'image/png',
      })
      .attach('referenceImages', Buffer.from([137, 80, 78, 71]), {
        filename: 'reference-2.png',
        contentType: 'image/png',
      })

    expect(response.status).toBe(200)
    expect(response.body.urls).toHaveLength(2)
    expect(response.body.urls[0]).toMatch(/^\/uploads\/references\/reference-[a-f0-9]+\.png$/)
    expect(response.body.urls[1]).toMatch(/^\/uploads\/references\/reference-[a-f0-9]+\.png$/)
  })

  it('lists the saved reference image collection for authenticated sessions', async () => {
    process.env.APP_LOGIN_PASSWORD = 'rahasia-kuat'
    process.env.APP_SESSION_SECRET = 'secret-session-key'
    fs.mkdirSync(referenceUploadDir, { recursive: true })
    const filename = 'reference-feedface12345678.png'
    const filePath = path.join(referenceUploadDir, filename)
    fs.writeFileSync(filePath, Buffer.from([137, 80, 78, 71]))

    const app = createApp({ generateImage: vi.fn() })
    const loginResponse = await request(app).post('/api/login').send({ password: 'rahasia-kuat' })
    const cookie = loginResponse.headers['set-cookie']?.[0]

    const response = await request(app)
      .get('/api/reference-collection')
      .set('Cookie', cookie)

    expect(response.status).toBe(200)
    expect(response.body.items).toEqual(expect.arrayContaining([
      expect.objectContaining({
        url: `/uploads/references/${filename}`,
        name: filename,
      }),
    ]))
  })

  it('deletes an uploaded reference image for authenticated sessions', async () => {
    process.env.APP_LOGIN_PASSWORD = 'rahasia-kuat'
    process.env.APP_SESSION_SECRET = 'secret-session-key'
    fs.mkdirSync(referenceUploadDir, { recursive: true })
    const filename = 'reference-deadbeef12345678.png'
    const filePath = path.join(referenceUploadDir, filename)
    fs.writeFileSync(filePath, Buffer.from([137, 80, 78, 71]))

    const app = createApp({ generateImage: vi.fn() })
    const loginResponse = await request(app).post('/api/login').send({ password: 'rahasia-kuat' })
    const cookie = loginResponse.headers['set-cookie']?.[0]

    const response = await request(app)
      .delete('/api/upload-reference')
      .set('Cookie', cookie)
      .send({ url: `/uploads/references/${filename}` })

    expect(response.status).toBe(200)
    expect(response.body.deleted).toBe(true)
    expect(fs.existsSync(filePath)).toBe(false)
  })

  it('rejects non png or jpeg uploads', async () => {
    process.env.APP_LOGIN_PASSWORD = 'rahasia-kuat'
    process.env.APP_SESSION_SECRET = 'secret-session-key'

    const app = createApp({ generateImage: vi.fn() })
    const loginResponse = await request(app).post('/api/login').send({ password: 'rahasia-kuat' })
    const cookie = loginResponse.headers['set-cookie']?.[0]

    const response = await request(app)
      .post('/api/upload-reference')
      .set('Cookie', cookie)
      .attach('referenceImages', Buffer.from('hello'), {
        filename: 'reference.txt',
        contentType: 'text/plain',
      })

    expect(response.status).toBe(400)
    expect(response.body.error).toMatch(/png|jpeg/i)
  })
})
