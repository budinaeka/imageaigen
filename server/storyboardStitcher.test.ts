import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import {
  buildInterpolationChainPlans,
  generateGrowthCircleClip,
  generateInterpolationChainVideo,
  stitchVideoClips,
  type ClipGenerator,
} from './storyboardStitcher'

describe('storyboard interpolation chain video stitching', () => {
  it('builds transition clip plans plus a closing clip from storyboard panels and frame urls', () => {
    const plans = buildInterpolationChainPlans({
      panels: [
        { id: 1, title: 'Scene 1', description: 'Opening clinic.', prompt: 'p1' },
        { id: 2, title: 'Scene 2', description: 'Cat examination.', prompt: 'p2' },
        { id: 3, title: 'Scene 3', description: 'Cat returns home healthy.', prompt: 'p3' },
      ],
      storyboardFrameUrls: [
        'https://growthcircle.id/api/assets/images/frame-1.png',
        'https://growthcircle.id/api/assets/images/frame-2.png',
        'https://growthcircle.id/api/assets/images/frame-3.png',
      ],
      artStyle: 'warm documentary',
      aspectRatio: '16:9',
    })

    expect(plans).toHaveLength(3)
    expect(plans[0]).toMatchObject({
      index: 0,
      firstFrameUrl: 'https://growthcircle.id/api/assets/images/frame-1.png',
      lastFrameUrl: 'https://growthcircle.id/api/assets/images/frame-2.png',
      durationSeconds: 6,
      isClosing: false,
    })
    expect(plans[0].prompt).toContain('Transition 1, Scene 1 → Scene 2')
    expect(plans[2]).toMatchObject({
      index: 2,
      firstFrameUrl: 'https://growthcircle.id/api/assets/images/frame-3.png',
      lastFrameUrl: undefined,
      isClosing: true,
    })
    expect(plans[2].prompt).toContain('Closing shot: Scene 3')
  })

  it('requires at least two storyboard frame urls to generate a stitched interpolation video', async () => {
    const generator: ClipGenerator = vi.fn()
    await expect(generateInterpolationChainVideo({
      input: {
        script: 'Opening. Closing.',
        artStyle: 'cinematic storyboard',
        aspectRatio: '16:9',
        storyboardFrameUrls: ['https://growthcircle.id/api/assets/images/frame-1.png'],
      },
      generateClip: generator,
      stitchClips: vi.fn(),
    })).rejects.toThrow(/minimal 2 frame/i)
    expect(generator).not.toHaveBeenCalled()
  })

  it('generates video clips for each transition and stitches them into a public video url', async () => {
    const generateClip: ClipGenerator = vi.fn()
      .mockResolvedValueOnce('/tmp/clip-1.mp4')
      .mockResolvedValueOnce('/tmp/clip-2.mp4')
      .mockResolvedValueOnce('/tmp/closing.mp4')
    const stitchClips = vi.fn().mockResolvedValue('/uploads/storyboard-videos/full-story.mp4')

    const result = await generateInterpolationChainVideo({
      input: {
        script: 'Opening clinic. Cat examination. Cat returns home healthy.',
        artStyle: 'warm documentary',
        aspectRatio: '16:9',
        panelCount: 3,
        storyboardFrameUrls: [
          'https://growthcircle.id/api/assets/images/frame-1.png',
          'https://growthcircle.id/api/assets/images/frame-2.png',
          'https://growthcircle.id/api/assets/images/frame-3.png',
        ],
      },
      generateClip,
      stitchClips,
    })

    expect(generateClip).toHaveBeenCalledTimes(3)
    expect(generateClip).toHaveBeenNthCalledWith(1, expect.objectContaining({
      firstFrameUrl: 'https://growthcircle.id/api/assets/images/frame-1.png',
      lastFrameUrl: 'https://growthcircle.id/api/assets/images/frame-2.png',
    }))
    expect(stitchClips).toHaveBeenCalledWith(['/tmp/clip-1.mp4', '/tmp/clip-2.mp4', '/tmp/closing.mp4'])
    expect(result.videoUrl).toBe('/uploads/storyboard-videos/full-story.mp4')
    expect(result.clips).toHaveLength(3)
  })

  it('submits GrowthCircle clips with supported video parameters and frame roles', async () => {
    process.env.GC_API_KEY = 'gcl_test'
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: [{ task_id: 'cliptask_123' }] }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        data: {
          status: 'completed',
          result: { videos: [{ url: ['/api/assets/videos/clip.mp4'] }] },
        },
      }), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)

    const clipUrl = await generateGrowthCircleClip({
      index: 0,
      prompt: 'Transition clip prompt',
      firstFrameUrl: 'https://growthcircle.id/api/assets/images/frame-1.png',
      lastFrameUrl: 'https://growthcircle.id/api/assets/images/frame-2.png',
      durationSeconds: 6,
      isClosing: false,
    }, {
      baseUrl: 'https://mock.growthcircle.test',
      pollIntervalMs: 1,
      maxPollAttempts: 1,
    })

    const submitBody = JSON.parse(fetchMock.mock.calls[0][1].body)
    expect(fetchMock.mock.calls[0][0]).toBe('https://mock.growthcircle.test/v1/video/generations')
    expect(submitBody).toMatchObject({
      model: 'doubao-seedance-1-5-pro',
      prompt: 'Transition clip prompt',
      aspect_ratio: '16:9',
      duration: 6,
      image_urls: [
        'https://growthcircle.id/api/assets/images/frame-1.png',
        'https://growthcircle.id/api/assets/images/frame-2.png',
      ],
      first_frame_image: 'https://growthcircle.id/api/assets/images/frame-1.png',
      last_frame_image: 'https://growthcircle.id/api/assets/images/frame-2.png',
    })
    expect(submitBody).not.toHaveProperty('size')
    expect(submitBody).not.toHaveProperty('n')
    expect(clipUrl).toBe('https://growthcircle.id/api/assets/videos/clip.mp4')
    vi.unstubAllGlobals()
  })

  it('downloads remote GrowthCircle clips before stitching with ffmpeg', async () => {
    const tempDir = await mkdtemp(path.join(os.tmpdir(), 'imageaigen-stitch-test-'))
    const runFfmpeg = vi.fn().mockResolvedValue(undefined)
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(Buffer.from('clip-a'), { status: 200 }))
      .mockResolvedValueOnce(new Response(Buffer.from('clip-b'), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)

    const publicUrl = await stitchVideoClips([
      'https://growthcircle.id/api/assets/ai-videos/clip-a.mp4',
      'https://growthcircle.id/api/assets/ai-videos/clip-b.mp4',
    ], { outputDir: tempDir, runFfmpeg })

    expect(fetchMock).toHaveBeenCalledTimes(2)
    const ffmpegArgs = runFfmpeg.mock.calls[0][0]
    const concatPath = ffmpegArgs[ffmpegArgs.indexOf('-i') + 1]
    const concatContent = await readFile(concatPath, 'utf8')
    expect(concatContent).not.toContain('https://growthcircle.id')
    expect(concatContent).toContain('clip-0.mp4')
    expect(concatContent).toContain('clip-1.mp4')
    expect(publicUrl).toMatch(/^\/uploads\/storyboard-videos\/full-story-[a-f0-9]+\.mp4$/)
    vi.unstubAllGlobals()
  })

  it('stitches local mp4 clips with ffmpeg into the storyboard video upload directory', async () => {
    const tempDir = await mkdtemp(path.join(os.tmpdir(), 'imageaigen-stitch-test-'))
    const clipA = path.join(tempDir, 'clip-a.mp4')
    const clipB = path.join(tempDir, 'clip-b.mp4')
    await writeFile(clipA, Buffer.from('clip-a'))
    await writeFile(clipB, Buffer.from('clip-b'))

    const runFfmpeg = vi.fn().mockResolvedValue(undefined)
    const publicUrl = await stitchVideoClips([clipA, clipB], { outputDir: tempDir, runFfmpeg })

    expect(runFfmpeg).toHaveBeenCalledWith(expect.arrayContaining([expect.stringContaining('ffmpeg')]))
    expect(publicUrl).toMatch(/^\/uploads\/storyboard-videos\/full-story-[a-f0-9]+\.mp4$/)
  })
})
