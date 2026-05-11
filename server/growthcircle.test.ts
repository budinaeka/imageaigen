import { afterEach, describe, expect, it, vi } from 'vitest'
import { generateImageWithGrowthCircle, normalizeAssetUrl, pickImageUrl } from './growthcircle'

describe('growthcircle helpers', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    delete process.env.GC_API_KEY
    delete process.env.GC_BASE_URL
    delete process.env.GC_MAX_POLL_ATTEMPTS
    delete process.env.GC_POLL_INTERVAL_MS
  })

  it('converts relative asset paths into absolute GrowthCircle asset urls', () => {
    expect(normalizeAssetUrl('/api/assets/ai-images/result.png')).toBe(
      'https://growthcircle.id/api/assets/ai-images/result.png',
    )
  })

  it('extracts the first image url from completed task responses', () => {
    expect(
      pickImageUrl({
        data: {
          result: {
            images: [
              {
                url: ['/api/assets/ai-images/result.png'],
              },
            ],
          },
        },
      }),
    ).toBe('https://growthcircle.id/api/assets/ai-images/result.png')
  })

  it('sends all reference image urls to GrowthCircle image_urls', async () => {
    process.env.GC_API_KEY = 'test-key'
    process.env.GC_BASE_URL = 'https://mock.growthcircle.test'
    process.env.GC_MAX_POLL_ATTEMPTS = '1'
    process.env.GC_POLL_INTERVAL_MS = '1'

    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: [{ task_id: 'imgtask_multi' }] }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        data: {
          status: 'completed',
          result: { images: [{ url: ['/api/assets/ai-images/result.png'] }] },
        },
      }), { status: 200 }))

    vi.stubGlobal('fetch', fetchMock)

    await generateImageWithGrowthCircle({
      prompt: 'Poster klinik hewan',
      size: '1:1',
      referenceImageUrls: ['https://example.com/ref-1.png', 'https://example.com/ref-2.jpg'],
    })

    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({
      image_urls: ['https://example.com/ref-1.png', 'https://example.com/ref-2.jpg'],
    })
  })

  it('keeps polling image tasks long enough for slow GrowthCircle jobs', async () => {
    process.env.GC_API_KEY='***'
    process.env.GC_BASE_URL = 'https://mock.growthcircle.test'
    process.env.GC_POLL_INTERVAL_MS = '1'

    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: [{ task_id: 'imgtask_slow' }] }), { status: 200 }))

    for (let index = 0; index < 24; index += 1) {
      fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ data: { status: 'pending' } }), { status: 200 }))
    }
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({
      data: {
        status: 'completed',
        result: { images: [{ url: ['/api/assets/ai-images/slow-result.png'] }] },
      },
    }), { status: 200 }))

    vi.stubGlobal('fetch', fetchMock)

    const result = await generateImageWithGrowthCircle({
      prompt: 'Slow veterinary image generation',
      size: '1:1',
    })

    expect(result.imageUrl).toBe('https://growthcircle.id/api/assets/ai-images/slow-result.png')
    expect(fetchMock).toHaveBeenCalledTimes(26)
  })
})
