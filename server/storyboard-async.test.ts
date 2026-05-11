import request from 'supertest'
import { describe, expect, it, vi } from 'vitest'
import { createApp } from './app'

describe('storyboard preview and async jobs', () => {
  it('previews storyboard panels without starting video generation', async () => {
    const service = {
      generateImage: vi.fn(),
      generateStoryboard: vi.fn(),
    }
    const app = createApp(service)

    const response = await request(app).post('/api/storyboard-preview').send({
      script: 'Opening shot. Character enters. Final reveal.',
      artStyle: 'cinematic storyboard',
      panelCount: 3,
    })

    expect(response.status).toBe(200)
    expect(response.body.panels).toHaveLength(3)
    expect(response.body.videoPrompt).toContain('Storyboard sequence')
    expect(service.generateStoryboard).not.toHaveBeenCalled()
  })

  it('previews transition-chain prompts when requested', async () => {
    const service = {
      generateImage: vi.fn(),
      generateStoryboard: vi.fn(),
    }
    const app = createApp(service)

    const response = await request(app).post('/api/storyboard-preview').send({
      script: 'Opening shot. Character enters. Final reveal.',
      artStyle: 'cinematic storyboard',
      panelCount: 3,
      useTransitionChain: true,
    })

    expect(response.status).toBe(200)
    expect(response.body.useTransitionChain).toBe(true)
    expect(response.body.videoPrompt).toContain('Transition-chain storyboard video')
    expect(response.body.videoPrompt).toContain('Transition 1')
  })

  it('generates one storyboard frame per explicit scene and asks for a single cinematic image per scene', async () => {
    const service = {
      generateImage: vi.fn().mockResolvedValue({
        imageUrl: 'https://growthcircle.id/api/assets/images/frame-single.png',
        prompt: 'single scene frame prompt',
        taskId: 'imgtask_single',
        status: 'completed',
      }),
      generateStoryboard: vi.fn(),
    }
    const app = createApp(service)

    const response = await request(app).post('/api/storyboard-frames').send({
      script: '',
      artStyle: 'cinematic storyboard',
      aspectRatio: '16:9',
      scenes: [{ title: 'Scene tunggal', description: 'Skor 1-1 di stadion.' }],
    })

    expect(response.status).toBe(200)
    expect(response.body.frames).toHaveLength(1)
    expect(service.generateImage).toHaveBeenCalledTimes(1)
    expect(service.generateImage).toHaveBeenCalledWith(expect.objectContaining({
      prompt: expect.stringContaining('[FRAME FORMAT]: Generate exactly ONE full-frame cinematic image for this scene, not a storyboard sheet, not a comic grid, not multiple panels.'),
    }))
  })

  it('generates storyboard frame images through the image service', async () => {
    const service = {
      generateImage: vi.fn().mockResolvedValue({
        imageUrl: 'https://growthcircle.id/api/assets/images/frame-1.png',
        prompt: 'frame prompt',
        taskId: 'imgtask_1',
        status: 'completed',
      }),
      generateStoryboard: vi.fn(),
    }
    const app = createApp(service)

    const response = await request(app).post('/api/storyboard-frames').send({
      script: 'Dokter hewan menyambut kucing.',
      artStyle: 'warm educational explainer',
      stylePreset: 'veterinary-clinic-documentary',
      heroSubject: 'Dokter hewan perempuan memakai jas putih.',
      mainLocation: 'Klinik hewan modern.',
      aspectRatio: '16:9',
      panelCount: 3,
      referenceImageUrls: ['/uploads/references/ref.png'],
      scenes: [{ title: 'Pembukaan', description: 'Dokter hewan menyambut pasien kucing.' }],
    })

    expect(response.status).toBe(200)
    expect(response.body.frames).toHaveLength(1)
    expect(response.body.frames[0]).toMatchObject({
      panelId: 1,
      imageUrl: 'https://growthcircle.id/api/assets/images/frame-1.png',
      taskId: 'imgtask_1',
    })
    expect(service.generateImage).toHaveBeenCalledWith(expect.objectContaining({
      size: '16:9',
      referenceImageUrls: [expect.stringContaining('/uploads/references/ref.png')],
      prompt: expect.stringContaining('[HERO SUBJECT]: Dokter hewan perempuan memakai jas putih.'),
    }))
  })

  it('uses edited frame prompt overrides when regenerating a selected storyboard frame', async () => {
    const service = {
      generateImage: vi.fn().mockResolvedValue({
        imageUrl: 'https://growthcircle.id/api/assets/images/frame-2-edited.png',
        prompt: 'edited frame prompt',
        taskId: 'imgtask_edited',
        status: 'completed',
      }),
      generateStoryboard: vi.fn(),
    }
    const app = createApp(service)

    const response = await request(app).post('/api/storyboard-frames').send({
      script: 'Scene one. Scene two. Scene three.',
      artStyle: 'cinematic storyboard',
      aspectRatio: '16:9',
      panelCount: 3,
      panelId: 2,
      framePromptOverrides: {
        2: 'Edited prompt: close-up veterinary examination with calm cat and blue gloves.',
      },
    })

    expect(response.status).toBe(200)
    expect(response.body.frames[0]).toMatchObject({ panelId: 2, prompt: 'edited frame prompt' })
    expect(service.generateImage).toHaveBeenCalledWith(expect.objectContaining({
      prompt: 'Edited prompt: close-up veterinary examination with calm cat and blue gloves.',
    }))
  })

  it('generates only a selected storyboard frame when panelId is provided', async () => {
    const service = {
      generateImage: vi.fn().mockResolvedValue({
        imageUrl: 'https://growthcircle.id/api/assets/images/frame-2.png',
        prompt: 'frame prompt 2',
        taskId: 'imgtask_2',
        status: 'completed',
      }),
      generateStoryboard: vi.fn(),
    }
    const app = createApp(service)

    const response = await request(app).post('/api/storyboard-frames').send({
      script: 'Scene one. Scene two. Scene three.',
      artStyle: 'cinematic storyboard',
      aspectRatio: '16:9',
      panelCount: 3,
      panelId: 2,
    })

    expect(response.status).toBe(200)
    expect(response.body.frames).toHaveLength(1)
    expect(response.body.frames[0].panelId).toBe(2)
    expect(service.generateImage).toHaveBeenCalledTimes(1)
    expect(service.generateImage).toHaveBeenCalledWith(expect.objectContaining({
      prompt: expect.stringContaining('[SCENE 2]'),
    }))
  })

  it('passes generated storyboard frame urls as video references when creating storyboard jobs', async () => {
    vi.useFakeTimers()
    const service = {
      generateImage: vi.fn(),
      generateStoryboard: vi.fn().mockResolvedValue({
        panels: [],
        videoUrl: 'https://growthcircle.id/api/assets/ai-videos/sample.mp4',
        taskId: 'vidtask_frames',
        status: 'completed',
        model: 'doubao-seedance-1-5-pro',
        prompt: 'video prompt',
      }),
    }
    const app = createApp(service)

    const startResponse = await request(app).post('/api/storyboard-jobs').send({
      script: 'Opening shot. Character enters.',
      artStyle: 'cinematic storyboard',
      aspectRatio: '16:9',
      panelCount: 2,
      referenceImageUrls: ['/uploads/references/user-ref.png'],
      storyboardFrameUrls: [
        'https://growthcircle.id/api/assets/images/frame-1.png',
        'https://growthcircle.id/api/assets/images/frame-2.png',
      ],
    })

    expect(startResponse.status).toBe(202)
    await vi.advanceTimersByTimeAsync(1)
    expect(service.generateStoryboard).toHaveBeenCalledWith(expect.objectContaining({
      referenceImageUrls: expect.arrayContaining([
        expect.stringContaining('/uploads/references/user-ref.png'),
        'https://growthcircle.id/api/assets/images/frame-1.png',
        'https://growthcircle.id/api/assets/images/frame-2.png',
      ]),
      storyboardFrameUrls: [
        'https://growthcircle.id/api/assets/images/frame-1.png',
        'https://growthcircle.id/api/assets/images/frame-2.png',
      ],
    }))
    vi.useRealTimers()
  })

  it('starts storyboard generation asynchronously and exposes progress status', async () => {
    vi.useFakeTimers()
    const service = {
      generateImage: vi.fn(),
      generateStoryboard: vi.fn().mockImplementation(async () => {
        await new Promise((resolve) => setTimeout(resolve, 20))
        return {
          panels: [{ id: 1, title: 'Panel 1', description: 'Opening shot', prompt: 'Opening prompt' }],
          videoUrl: 'https://growthcircle.id/api/assets/ai-videos/sample.mp4',
          taskId: 'vidtask_123',
          status: 'completed',
          model: 'doubao-seedance-1-5-pro',
          prompt: 'video prompt',
        }
      }),
    }
    const app = createApp(service)

    const startResponse = await request(app).post('/api/storyboard-jobs').send({
      script: 'Opening shot. Character enters. Final reveal.',
      artStyle: 'cinematic storyboard',
      aspectRatio: '16:9',
      panelCount: 3,
      referenceImageUrls: [],
    })

    expect(startResponse.status).toBe(202)
    expect(startResponse.body.jobId).toMatch(/^story_/)
    expect(['queued', 'running']).toContain(startResponse.body.status)
    expect(startResponse.body.panels).toHaveLength(3)

    const runningResponse = await request(app).get(`/api/storyboard-jobs/${startResponse.body.jobId}`)
    expect(['queued', 'running']).toContain(runningResponse.body.status)

    await vi.advanceTimersByTimeAsync(25)

    const completedResponse = await request(app).get(`/api/storyboard-jobs/${startResponse.body.jobId}`)
    expect(completedResponse.status).toBe(200)
    expect(completedResponse.body.status).toBe('completed')
    expect(completedResponse.body.progress).toBe(100)
    expect(completedResponse.body.result.videoUrl).toBe('https://growthcircle.id/api/assets/ai-videos/sample.mp4')
    vi.useRealTimers()
  })
})
