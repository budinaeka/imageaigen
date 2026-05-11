import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  buildStoryboardVideoPrompt,
  createStoryboardPanels,
  generateStoryboardVideoWithGrowthCircle,
  pickVideoUrl,
} from './storyboard'

describe('storyboard prompt builder', () => {
  it('adds Indonesian conversation language guidance and creates one default panel', () => {
    const panels = createStoryboardPanels({
      script: 'Dokter menyapa pemilik kucing. Kucing diperiksa dengan tenang.',
      artStyle: 'warm cinematic veterinary animation',
    })

    expect(panels).toHaveLength(1)
    expect(panels[0].description).toBe('Dokter menyapa pemilik kucing. Kucing diperiksa dengan tenang.')
    expect(panels[0].prompt).toContain('[CONVERSATION LANGUAGE]: Indonesian / Bahasa Indonesia')
    expect(buildStoryboardVideoPrompt(panels, 'warm cinematic veterinary animation', '16:9')).toContain('Conversation/dialogue language: Indonesian / Bahasa Indonesia')
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    delete process.env.GC_API_KEY
    delete process.env.GC_BASE_URL
    delete process.env.GC_MAX_POLL_ATTEMPTS
    delete process.env.GC_POLL_INTERVAL_MS
  })

  it('splits a script into storyboard panels with consistent style prompts', () => {
    const panels = createStoryboardPanels({
      script: 'A cat enters the clinic. The veterinarian prepares a vaccine. The owner smiles. The cat goes home healthy.',
      artStyle: 'warm cinematic veterinary animation',
      panelCount: 4,
    })

    expect(panels).toHaveLength(4)
    expect(panels[0].title).toBe('Panel 1')
    expect(panels[0].prompt).toContain('warm cinematic veterinary animation')
    expect(buildStoryboardVideoPrompt(panels, 'warm cinematic veterinary animation', '16:9')).toContain('Storyboard sequence')
  })

  it('uses explicit multi-scene editor entries as ordered storyboard panels', () => {
    const panels = createStoryboardPanels({
      script: '',
      artStyle: 'warm veterinary storyboard',
      scenes: [
        { title: 'Opening Clinic', description: 'Wide shot of the clinic opening at sunrise.' },
        { title: 'Cat Exam', description: 'Close-up of the veterinarian examining the cat.' },
      ],
    })

    expect(panels).toEqual([
      expect.objectContaining({ id: 1, title: 'Opening Clinic', description: 'Wide shot of the clinic opening at sunrise.' }),
      expect.objectContaining({ id: 2, title: 'Cat Exam', description: 'Close-up of the veterinarian examining the cat.' }),
    ])
    expect(panels[0].prompt).toContain('[SCENE 1]: Opening Clinic - Wide shot of the clinic opening at sunrise.')
  })

  it('adds style preset, hero subject, and main location guidance to every storyboard prompt', () => {
    const panels = createStoryboardPanels({
      script: '',
      artStyle: 'warm educational explainer',
      stylePreset: 'veterinary-clinic-documentary',
      heroSubject: 'Dokter hewan perempuan memakai jas putih dan stetoskop biru.',
      mainLocation: 'Klinik hewan modern dengan meja pemeriksaan stainless.',
      scenes: [
        { title: 'Pembukaan', description: 'Dokter hewan menyambut pemilik kucing.' },
        { title: 'Pemeriksaan', description: 'Kucing diperiksa dengan lembut.' },
      ],
    })

    expect(panels[0].prompt).toContain('[STYLE PRESET]: veterinary-clinic-documentary')
    expect(panels[0].prompt).toContain('[HERO SUBJECT]: Dokter hewan perempuan memakai jas putih dan stetoskop biru.')
    expect(panels[1].prompt).toContain('[MAIN LOCATION]: Klinik hewan modern dengan meja pemeriksaan stainless.')
  })

  it('builds transition-chain prompts with opening, scene transitions, and closing shot', () => {
    const panels = [
      { id: 1, title: 'Scene 1', description: 'Dokter hewan membuka pintu klinik.', prompt: 'p1' },
      { id: 2, title: 'Scene 2', description: 'Kucing diperiksa di meja stainless.', prompt: 'p2' },
      { id: 3, title: 'Scene 3', description: 'Pemilik membawa pulang kucing sehat.', prompt: 'p3' },
    ]

    const prompt = buildStoryboardVideoPrompt(panels, 'warm documentary', '16:9', true)

    expect(prompt).toContain('Transition-chain storyboard video')
    expect(prompt).toContain('Opening shot: Scene 1')
    expect(prompt).toContain('Transition 1, Scene 1 → Scene 2')
    expect(prompt).toContain('Transition 2, Scene 2 → Scene 3')
    expect(prompt).toContain('Closing shot: Scene 3')
    expect(prompt).toContain('camera movement')
  })

  it('extracts video url from completed task responses', () => {
    expect(
      pickVideoUrl({
        data: {
          result: {
            videos: [{ url: ['/api/assets/videos/result.mp4'] }],
          },
        },
      }),
    ).toBe('https://growthcircle.id/api/assets/videos/result.mp4')
  })

  it('submits storyboard video generation with doubao seedance model and references', async () => {
    process.env.GC_API_KEY = 'test-key'
    process.env.GC_BASE_URL = 'https://mock.growthcircle.test'
    process.env.GC_MAX_POLL_ATTEMPTS = '1'
    process.env.GC_POLL_INTERVAL_MS = '1'

    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: [{ task_id: 'vidtask_123' }] }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        data: {
          status: 'completed',
          result: { videos: [{ url: ['/api/assets/videos/storyboard.mp4'] }] },
        },
      }), { status: 200 }))

    vi.stubGlobal('fetch', fetchMock)

    const result = await generateStoryboardVideoWithGrowthCircle({
      script: 'Scene one. Scene two. Scene three.',
      artStyle: 'cinematic storyboard',
      aspectRatio: '16:9',
      panelCount: 3,
      referenceImageUrls: ['https://example.com/ref.png'],
    })

    expect(result.videoUrl).toBe('https://growthcircle.id/api/assets/videos/storyboard.mp4')
    const submitBody = JSON.parse(fetchMock.mock.calls[0][1].body)
    expect(fetchMock.mock.calls[0][0]).toBe('https://mock.growthcircle.test/v1/video/generations')
    expect(submitBody).toMatchObject({
      model: 'doubao-seedance-1-5-pro',
      size: '16:9',
      image_urls: ['https://example.com/ref.png'],
    })
    expect(submitBody.prompt).toContain('Create a cohesive short storyboard video')
  })
})
