import request from 'supertest'
import { describe, expect, it, vi } from 'vitest'
import { createApp } from './app'
import { clearStoryboardHistoryForTests } from './storyboardHistory'

describe('storyboard gallery history', () => {
  it('stores completed storyboard jobs and lists latest history items', async () => {
    clearStoryboardHistoryForTests()
    vi.useFakeTimers()
    const service = {
      generateImage: vi.fn(),
      generateStoryboard: vi.fn().mockResolvedValue({
        panels: [{ id: 1, title: 'Scene 1', description: 'Opening clinic', prompt: 'Prompt 1' }],
        videoUrl: 'https://growthcircle.id/api/assets/ai-videos/history-video.mp4',
        taskId: 'vidtask_history',
        status: 'completed',
        model: 'doubao-seedance-1-5-pro',
        prompt: 'video prompt',
      }),
    }
    const app = createApp(service)

    const startResponse = await request(app).post('/api/storyboard-jobs').send({
      script: 'Dokter hewan membuka klinik dan memeriksa kucing.',
      artStyle: 'warm educational explainer',
      stylePreset: 'warm-educational-explainer',
      heroSubject: 'Dokter hewan perempuan',
      mainLocation: 'Klinik hewan modern',
      aspectRatio: '16:9',
      panelCount: 3,
      referenceImageUrls: ['/uploads/references/ref.png'],
      storyboardFrameUrls: ['https://growthcircle.id/api/assets/images/frame-1.png'],
      useTransitionChain: true,
      stitchInterpolationChain: false,
    })

    expect(startResponse.status).toBe(202)
    await vi.advanceTimersByTimeAsync(1)

    const historyResponse = await request(app).get('/api/storyboard-history')
    expect(historyResponse.status).toBe(200)
    expect(historyResponse.body.items).toHaveLength(1)
    expect(historyResponse.body.items[0]).toMatchObject({
      jobId: startResponse.body.jobId,
      taskId: 'vidtask_history',
      status: 'completed',
      title: 'Dokter hewan membuka klinik dan memeriksa kucing.',
      videoUrl: 'https://growthcircle.id/api/assets/ai-videos/history-video.mp4',
      model: 'doubao-seedance-1-5-pro',
      aspectRatio: '16:9',
      panelCount: 3,
      stylePreset: 'warm-educational-explainer',
      heroSubject: 'Dokter hewan perempuan',
      mainLocation: 'Klinik hewan modern',
      useTransitionChain: true,
      stitchInterpolationChain: false,
    })
    expect(historyResponse.body.items[0].panels).toHaveLength(1)
    expect(historyResponse.body.items[0].referenceImageUrls).toEqual(expect.arrayContaining([
      expect.stringContaining('/uploads/references/ref.png'),
      'https://growthcircle.id/api/assets/images/frame-1.png',
    ]))
    expect(historyResponse.body.items[0].storyboardFrameUrls).toEqual(['https://growthcircle.id/api/assets/images/frame-1.png'])
    vi.useRealTimers()
  })

  it('protects storyboard history behind login', async () => {
    const originalPassword = process.env.APP_LOGIN_PASSWORD
    process.env.APP_LOGIN_PASSWORD = 'secret-history-test'
    try {
      const app = createApp({ generateImage: vi.fn(), generateStoryboard: vi.fn() })
      const response = await request(app).get('/api/storyboard-history')
      expect(response.status).toBe(401)
      expect(response.body.error).toMatch(/login/i)
    } finally {
      if (originalPassword === undefined) {
        delete process.env.APP_LOGIN_PASSWORD
      } else {
        process.env.APP_LOGIN_PASSWORD = originalPassword
      }
    }
  })

  it('deletes a storyboard history item', async () => {
    clearStoryboardHistoryForTests()
    vi.useFakeTimers()
    const service = {
      generateImage: vi.fn(),
      generateStoryboard: vi.fn().mockResolvedValue({
        panels: [],
        videoUrl: 'https://growthcircle.id/api/assets/ai-videos/delete-me.mp4',
        taskId: 'vidtask_delete',
        status: 'completed',
        model: 'doubao-seedance-1-5-pro',
        prompt: 'video prompt',
      }),
    }
    const app = createApp(service)

    const startResponse = await request(app).post('/api/storyboard-jobs').send({
      script: 'History item to delete.',
      artStyle: 'cinematic storyboard',
      aspectRatio: '16:9',
      panelCount: 3,
    })
    await vi.advanceTimersByTimeAsync(1)

    const deleteResponse = await request(app).delete(`/api/storyboard-history/${startResponse.body.jobId}`)
    expect(deleteResponse.status).toBe(200)
    expect(deleteResponse.body.deleted).toBe(true)

    const historyResponse = await request(app).get('/api/storyboard-history')
    expect(historyResponse.body.items).toHaveLength(0)
    vi.useRealTimers()
  })
})
