import request from 'supertest'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp } from './app'
import { clearImageHistoryForTests } from './imageHistory'

describe('image gallery history', () => {
  beforeEach(() => {
    clearImageHistoryForTests()
    delete process.env.APP_LOGIN_PASSWORD
    delete process.env.APP_SESSION_SECRET
  })

  it('stores completed image generations and lists latest gallery items', async () => {
    const service = {
      generateImage: vi.fn().mockResolvedValue({
        imageUrl: 'https://growthcircle.id/api/assets/ai-images/history-image.png',
        prompt: 'Poster edukasi kesehatan kucing',
        taskId: 'imgtask_history',
        status: 'completed',
      }),
    }
    const app = createApp(service)

    const generateResponse = await request(app)
      .post('/api/generate-image')
      .set('Host', 'imageaigen.budinaeka.my.id')
      .set('X-Forwarded-Proto', 'https')
      .send({
        prompt: 'Poster edukasi kesehatan kucing',
        size: '1:1',
        referenceImageUrls: ['/uploads/references/cat-ref.png'],
      })

    expect(generateResponse.status).toBe(200)

    const historyResponse = await request(app).get('/api/image-history')
    expect(historyResponse.status).toBe(200)
    expect(historyResponse.body.items).toHaveLength(1)
    expect(historyResponse.body.items[0]).toMatchObject({
      title: 'Poster edukasi kesehatan kucing',
      prompt: 'Poster edukasi kesehatan kucing',
      size: '1:1',
      imageUrl: 'https://growthcircle.id/api/assets/ai-images/history-image.png',
      taskId: 'imgtask_history',
      status: 'completed',
      referenceImageUrls: ['https://imageaigen.budinaeka.my.id/uploads/references/cat-ref.png'],
    })
  })

  it('protects image history behind login', async () => {
    process.env.APP_LOGIN_PASSWORD = 'secret-image-history-test'
    const app = createApp({ generateImage: vi.fn() })

    const response = await request(app).get('/api/image-history')

    expect(response.status).toBe(401)
    expect(response.body.error).toMatch(/login/i)
  })

  it('deletes an image history item', async () => {
    const service = {
      generateImage: vi.fn().mockResolvedValue({
        imageUrl: 'https://growthcircle.id/api/assets/ai-images/delete-me.png',
        prompt: 'Image to delete',
        taskId: 'imgtask_delete',
        status: 'completed',
      }),
    }
    const app = createApp(service)

    await request(app).post('/api/generate-image').send({ prompt: 'Image to delete', size: '1:1' })
    const listResponse = await request(app).get('/api/image-history')
    const id = listResponse.body.items[0].id

    const deleteResponse = await request(app).delete(`/api/image-history/${id}`)
    expect(deleteResponse.status).toBe(200)
    expect(deleteResponse.body.deleted).toBe(true)

    const historyResponse = await request(app).get('/api/image-history')
    expect(historyResponse.body.items).toHaveLength(0)
  })
})
