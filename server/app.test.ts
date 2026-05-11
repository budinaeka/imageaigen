import request from 'supertest'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp } from './app'

describe('createApp', () => {
  beforeEach(() => {
    delete process.env.APP_LOGIN_PASSWORD
    delete process.env.APP_SESSION_SECRET
  })

  it('returns generated image data from the service', async () => {
    const service = {
      generateImage: vi.fn().mockResolvedValue({
        imageUrl: 'https://growthcircle.id/api/assets/ai-images/sample.png',
        prompt: 'Workspace hijau emerald',
        taskId: 'imgtask_123',
        status: 'completed',
      }),
    }

    const app = createApp(service)
    const response = await request(app)
      .post('/api/generate-image')
      .send({ prompt: 'Workspace hijau emerald', size: '16:9', referenceImageUrl: '' })

    expect(response.status).toBe(200)
    expect(response.body.imageUrl).toBe('https://growthcircle.id/api/assets/ai-images/sample.png')
    expect(service.generateImage).toHaveBeenCalledWith({
      prompt: 'Workspace hijau emerald',
      size: '16:9',
      referenceImageUrl: '',
      referenceImageUrls: [],
    })
  })

  it('converts uploaded reference image paths to absolute public urls before sending to the service', async () => {
    const service = {
      generateImage: vi.fn().mockResolvedValue({
        imageUrl: 'https://growthcircle.id/api/assets/ai-images/sample.png',
        prompt: 'Workspace hijau emerald',
        taskId: 'imgtask_123',
        status: 'completed',
      }),
    }

    const app = createApp(service)
    const response = await request(app)
      .post('/api/generate-image')
      .set('Host', 'imageaigen.budinaeka.my.id')
      .set('X-Forwarded-Proto', 'https')
      .send({
        prompt: 'Workspace hijau emerald',
        size: '1:1',
        referenceImageUrls: [
          '/uploads/references/reference-abc123.png',
          '/uploads/references/reference-def456.jpg',
        ],
      })

    expect(response.status).toBe(200)
    expect(service.generateImage).toHaveBeenCalledWith({
      prompt: 'Workspace hijau emerald',
      size: '1:1',
      referenceImageUrl: 'https://imageaigen.budinaeka.my.id/uploads/references/reference-abc123.png',
      referenceImageUrls: [
        'https://imageaigen.budinaeka.my.id/uploads/references/reference-abc123.png',
        'https://imageaigen.budinaeka.my.id/uploads/references/reference-def456.jpg',
      ],
    })
  })

  it('generates storyboard videos with absolute reference urls', async () => {
    const service = {
      generateImage: vi.fn(),
      generateStoryboard: vi.fn().mockResolvedValue({
        panels: [{ id: 1, title: 'Panel 1', description: 'Opening', prompt: 'Opening prompt' }],
        videoUrl: 'https://growthcircle.id/api/assets/videos/storyboard.mp4',
        taskId: 'vidtask_123',
        status: 'completed',
        model: 'doubao-seedance-1-5-pro',
      }),
    }

    const app = createApp(service)
    const response = await request(app)
      .post('/api/generate-storyboard')
      .set('Host', 'imageaigen.budinaeka.my.id')
      .set('X-Forwarded-Proto', 'https')
      .send({
        script: 'A vet enters the clinic. The cat recovers.',
        artStyle: 'cinematic veterinary storyboard',
        aspectRatio: '16:9',
        referenceImageUrls: ['/uploads/references/reference-abc123.png'],
      })

    expect(response.status).toBe(200)
    expect(service.generateStoryboard).toHaveBeenCalledWith(expect.objectContaining({
      script: 'A vet enters the clinic. The cat recovers.',
      artStyle: 'cinematic veterinary storyboard',
      aspectRatio: '16:9',
      conversationLanguage: 'id',
      referenceImageUrls: ['https://imageaigen.budinaeka.my.id/uploads/references/reference-abc123.png'],
      scenes: [],
    }))
  })

  it('passes per-request generation settings to image and storyboard services', async () => {
    const service = {
      generateImage: vi.fn().mockResolvedValue({
        imageUrl: 'https://growthcircle.id/api/assets/ai-images/custom.png',
        prompt: 'Custom settings prompt',
        taskId: 'imgtask_custom',
        status: 'completed',
      }),
      generateStoryboard: vi.fn().mockResolvedValue({
        panels: [],
        videoUrl: 'https://growthcircle.id/api/assets/videos/custom.mp4',
        taskId: 'vidtask_custom',
        status: 'completed',
        model: 'custom-video-model',
        prompt: 'video prompt',
      }),
    }
    const app = createApp(service)

    await request(app).post('/api/generate-image').send({
      prompt: 'Custom settings prompt',
      size: '1:1',
      generationSettings: {
        apiKey: 'custom-key',
        baseUrl: 'https://custom.endpoint.test',
        assetBaseUrl: 'https://custom.assets.test',
        imageModel: 'custom-image-model',
        videoModel: 'custom-video-model',
      },
    })

    expect(service.generateImage).toHaveBeenCalledWith(expect.objectContaining({
      generationSettings: expect.objectContaining({
        apiKey: 'custom-key',
        baseUrl: 'https://custom.endpoint.test',
        assetBaseUrl: 'https://custom.assets.test',
        imageModel: 'custom-image-model',
        videoModel: 'custom-video-model',
      }),
    }))

    await request(app).post('/api/generate-storyboard').send({
      script: 'Opening scene.',
      aspectRatio: '16:9',
      generationSettings: {
        apiKey: 'custom-key',
        baseUrl: 'https://custom.endpoint.test',
        assetBaseUrl: 'https://custom.assets.test',
        imageModel: 'custom-image-model',
        videoModel: 'custom-video-model',
      },
    })

    expect(service.generateStoryboard).toHaveBeenCalledWith(expect.objectContaining({
      generationSettings: expect.objectContaining({
        videoModel: 'custom-video-model',
      }),
    }))
  })

  it('rejects unsupported aspect ratios', async () => {
    const service = {
      generateImage: vi.fn(),
    }

    const app = createApp(service)
    const response = await request(app)
      .post('/api/generate-image')
      .send({ prompt: 'Poster klinik hewan', size: '1024x1024', referenceImageUrl: '' })

    expect(response.status).toBe(400)
    expect(response.body.error).toMatch(/rasio/i)
    expect(service.generateImage).not.toHaveBeenCalled()
  })
})
