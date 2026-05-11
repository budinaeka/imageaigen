import cookieParser from 'cookie-parser'
import cors from 'cors'
import express, { type Request } from 'express'
import multer from 'multer'
import {
  clearAuthCookie,
  isAuthEnabled,
  isAuthenticated,
  passwordMatches,
  setAuthCookie,
} from './auth'
import {
  generateImageWithGrowthCircle,
  growthCircleAllowedSizes,
  ValidationError,
  type GenerateImageInput,
  type GrowthCircleRuntimeSettings,
} from './growthcircle'
import { addImageHistoryItem, deleteImageHistoryItem, listImageHistory } from './imageHistory'
import { createStoryboardPanels, generateStoryboardVideoWithGrowthCircle, type StoryboardInput } from './storyboard'
import { createStoryboardJob, getStoryboardJob, previewStoryboard } from './storyboardJobs'
import { deleteStoryboardHistoryItem, listStoryboardHistory } from './storyboardHistory'
import { generateGrowthCircleClip, generateInterpolationChainVideo, stitchVideoClips } from './storyboardStitcher'
import { deleteReferenceByUrl, listReferenceCollection, publicReferenceUrl, uploadReferenceImage } from './uploads'

export type ImageService = {
  generateImage: (input: GenerateImageInput) => Promise<{
    imageUrl: string
    prompt: string
    taskId: string
    status: string
  }>
  generateStoryboard?: (input: StoryboardInput) => Promise<unknown>
}

type StoryboardFrameResult = {
  panelId: number
  title: string
  description: string
  imageUrl: string
  prompt: string
  taskId: string
  status: string
}

function toAbsolutePublicUrl(req: Request, value: string) {
  const trimmedValue = value.trim()
  if (!trimmedValue || /^https?:\/\//i.test(trimmedValue)) {
    return trimmedValue
  }

  if (!trimmedValue.startsWith('/')) {
    return trimmedValue
  }

  const protoHeader = req.get('x-forwarded-proto')
  const proto = protoHeader?.split(',')[0]?.trim() || req.protocol
  return `${proto}://${req.get('host')}${trimmedValue}`
}

function parseReferenceImageUrls(req: Request) {
  const urls = Array.isArray(req.body?.referenceImageUrls)
    ? req.body.referenceImageUrls.filter((url: unknown): url is string => typeof url === 'string')
    : []
  const frameUrls = Array.isArray(req.body?.storyboardFrameUrls)
    ? req.body.storyboardFrameUrls.filter((url: unknown): url is string => typeof url === 'string')
    : []
  const legacyUrl = typeof req.body?.referenceImageUrl === 'string' ? req.body.referenceImageUrl : ''

  return [...urls, ...frameUrls, legacyUrl]
    .map((url) => toAbsolutePublicUrl(req, url))
    .filter((url, index, allUrls) => Boolean(url) && allUrls.indexOf(url) === index)
}

function parseStoryboardFrameUrls(req: Request) {
  const urls: string[] = Array.isArray(req.body?.storyboardFrameUrls)
    ? req.body.storyboardFrameUrls.filter((url: unknown): url is string => typeof url === 'string')
    : []
  return urls.map((url: string) => toAbsolutePublicUrl(req, url)).filter((url: string) => Boolean(url))
}


function parseStoryboardInput(req: Request): StoryboardInput {
  const scenes = Array.isArray(req.body?.scenes)
    ? req.body.scenes
        .filter((scene: unknown): scene is { title?: unknown; description?: unknown } => typeof scene === 'object' && scene !== null)
        .map((scene: { title?: unknown; description?: unknown }) => ({
          title: typeof scene.title === 'string' ? scene.title : '',
          description: typeof scene.description === 'string' ? scene.description : '',
        }))
    : []

  return {
    script: typeof req.body?.script === 'string' ? req.body.script : '',
    artStyle: typeof req.body?.artStyle === 'string' ? req.body.artStyle : '',
    stylePreset: typeof req.body?.stylePreset === 'string' ? req.body.stylePreset : '',
    heroSubject: typeof req.body?.heroSubject === 'string' ? req.body.heroSubject : '',
    mainLocation: typeof req.body?.mainLocation === 'string' ? req.body.mainLocation : '',
    aspectRatio: typeof req.body?.aspectRatio === 'string' ? req.body.aspectRatio : '16:9',
    panelCount: Number(req.body?.panelCount || 1),
    conversationLanguage: typeof req.body?.conversationLanguage === 'string' ? req.body.conversationLanguage : 'id',
    referenceImageUrls: parseReferenceImageUrls(req),
    storyboardFrameUrls: parseStoryboardFrameUrls(req),
    scenes,
    useTransitionChain: Boolean(req.body?.useTransitionChain),
    stitchInterpolationChain: Boolean(req.body?.stitchInterpolationChain),
    generationSettings: parseGenerationSettings(req.body),
  }
}

function hasStoryboardContent(input: StoryboardInput) {
  return Boolean(input.script.trim() || (input.scenes && input.scenes.some((scene) => scene.description.trim())))
}

function parseGenerationSettings(body: unknown): GrowthCircleRuntimeSettings | undefined {
  if (typeof body !== 'object' || body === null) return undefined
  const raw = (body as { generationSettings?: unknown }).generationSettings
  if (typeof raw !== 'object' || raw === null) return undefined
  const settings = raw as Record<string, unknown>
  const parsed: GrowthCircleRuntimeSettings = {}
  if (typeof settings.apiKey === 'string') parsed.apiKey = settings.apiKey
  if (typeof settings.baseUrl === 'string') parsed.baseUrl = settings.baseUrl
  if (typeof settings.assetBaseUrl === 'string') parsed.assetBaseUrl = settings.assetBaseUrl
  if (typeof settings.imageModel === 'string') parsed.imageModel = settings.imageModel
  if (typeof settings.videoModel === 'string') parsed.videoModel = settings.videoModel
  return Object.values(parsed).some((value) => value && value.trim()) ? parsed : undefined
}

async function downloadGrowthCircleMedia(req: Request, res: express.Response, mediaKind: 'image' | 'video') {
  if (!isAuthenticated(req)) {
    res.status(401).json({ error: 'Silakan login terlebih dahulu.' })
    return
  }

  const rawUrl = typeof req.query?.url === 'string' ? req.query.url : ''
  if (!rawUrl) {
    res.status(400).json({ error: 'URL media wajib diisi.' })
    return
  }

  const url = new URL(rawUrl)
  if (url.protocol !== 'https:' || !['growthcircle.id', 'ai.growthcircle.id'].includes(url.hostname)) {
    res.status(400).json({ error: 'URL media tidak didukung.' })
    return
  }

  const upstreamResponse = await fetch(url.toString())
  if (!upstreamResponse.ok) {
    res.status(502).json({ error: 'Gagal mengambil media dari server asset.' })
    return
  }

  const contentType = upstreamResponse.headers.get('content-type') || (mediaKind === 'video' ? 'video/mp4' : 'image/png')
  const mediaBuffer = Buffer.from(await upstreamResponse.arrayBuffer())
  const originalName = url.pathname.split('/').filter(Boolean).pop() || (mediaKind === 'video' ? 'result.mp4' : 'result.png')
  const safeName = originalName.replace(/[^a-zA-Z0-9._-]/g, '-')

  res.setHeader('Content-Type', contentType)
  const filenamePrefix = mediaKind === 'video' ? 'imageaigen-video' : 'imageaigen'
  res.setHeader('Content-Disposition', `attachment; filename="${filenamePrefix}-${safeName}"`)
  res.send(mediaBuffer)
}

export function createApp(
  service: ImageService = {
    generateImage: generateImageWithGrowthCircle,
    generateStoryboard: generateStoryboardVideoWithGrowthCircle,
  },
) {
  const app = express()

  app.use(cors())
  app.use(express.json())
  app.use(cookieParser())

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, allowedSizes: growthCircleAllowedSizes })
  })

  app.get('/api/auth-status', (req, res) => {
    res.json({ authenticated: isAuthenticated(req), authEnabled: isAuthEnabled() })
  })

  app.post('/api/login', (req, res) => {
    if (!isAuthEnabled()) {
      res.json({ authenticated: true, authEnabled: false })
      return
    }

    if (!passwordMatches(req.body?.password)) {
      res.status(401).json({ error: 'Password salah.' })
      return
    }

    setAuthCookie(res)
    res.json({ authenticated: true, authEnabled: true })
  })

  app.post('/api/logout', (_req, res) => {
    clearAuthCookie(res)
    res.json({ authenticated: false })
  })

  app.post('/api/upload-reference', (req, res) => {
    if (!isAuthenticated(req)) {
      res.status(401).json({ error: 'Silakan login terlebih dahulu.' })
      return
    }

    uploadReferenceImage.array('referenceImages', 5)(req, res, (error) => {
      if (error) {
        const isFileSizeError = error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE'
        const isFileCountError = error instanceof multer.MulterError && error.code === 'LIMIT_FILE_COUNT'
        res.status(400).json({
          error: isFileSizeError
            ? 'Ukuran tiap file maksimal 8MB.'
            : isFileCountError
              ? 'Upload maksimal 5 gambar referensi.'
              : error.message,
        })
        return
      }

      const files = Array.isArray(req.files) ? req.files : []
      if (files.length === 0) {
        res.status(400).json({ error: 'File gambar referensi wajib diupload.' })
        return
      }

      const urls = files.map((file) => publicReferenceUrl(file.filename))
      res.json({ url: urls[0], urls })
    })
  })

  app.delete('/api/upload-reference', async (req, res) => {
    try {
      if (!isAuthenticated(req)) {
        res.status(401).json({ error: 'Silakan login terlebih dahulu.' })
        return
      }

      const url = typeof req.body?.url === 'string' ? req.body.url : ''
      if (!url) {
        res.status(400).json({ error: 'URL gambar referensi wajib diisi.' })
        return
      }

      const deleted = await deleteReferenceByUrl(url)
      res.json({ deleted })
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Gagal menghapus gambar referensi.'
      res.status(400).json({ error: message })
    }
  })

  app.get('/api/download-image', async (req, res) => {
    try {
      await downloadGrowthCircleMedia(req, res, 'image')
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Terjadi error saat download gambar.'
      res.status(500).json({ error: message })
    }
  })

  app.get('/api/download-video', async (req, res) => {
    try {
      await downloadGrowthCircleMedia(req, res, 'video')
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Terjadi error saat download video.'
      res.status(500).json({ error: message })
    }
  })

  app.get('/api/reference-collection', async (req, res) => {
    try {
      if (!isAuthenticated(req)) {
        res.status(401).json({ error: 'Silakan login terlebih dahulu.' })
        return
      }

      res.json({ items: await listReferenceCollection() })
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Gagal memuat koleksi reference.'
      res.status(500).json({ error: message })
    }
  })

  app.get('/api/image-history', (req, res) => {
    if (!isAuthenticated(req)) {
      res.status(401).json({ error: 'Silakan login terlebih dahulu.' })
      return
    }

    res.json({ items: listImageHistory() })
  })

  app.delete('/api/image-history/:historyId', (req, res) => {
    if (!isAuthenticated(req)) {
      res.status(401).json({ error: 'Silakan login terlebih dahulu.' })
      return
    }

    res.json({ deleted: deleteImageHistoryItem(req.params.historyId) })
  })

  app.post('/api/generate-image', async (req, res) => {
    try {
      if (!isAuthenticated(req)) {
        res.status(401).json({ error: 'Silakan login terlebih dahulu.' })
        return
      }

      const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt : ''
      const size = typeof req.body?.size === 'string' ? req.body.size : ''
      const referenceImageUrls = parseReferenceImageUrls(req)
      const referenceImageUrl = referenceImageUrls[0] || ''

      if (!size || !growthCircleAllowedSizes.includes(size)) {
        res.status(400).json({ error: `Rasio "${size}" tidak didukung. Gunakan rasio yang valid.` })
        return
      }

      const imageInput = { prompt, size, referenceImageUrl, referenceImageUrls, generationSettings: parseGenerationSettings(req.body) }
      const result = await service.generateImage(imageInput)
      addImageHistoryItem(imageInput, result)
      res.json(result)
    } catch (error) {
      if (error instanceof ValidationError) {
        res.status(400).json({ error: error.message })
        return
      }

      const message = error instanceof Error ? error.message : 'Terjadi error yang tidak diketahui.'
      res.status(500).json({ error: message })
    }
  })

  app.post('/api/storyboard-preview', (req, res) => {
    try {
      if (!isAuthenticated(req)) {
        res.status(401).json({ error: 'Silakan login terlebih dahulu.' })
        return
      }

      const input = parseStoryboardInput(req)
      if (!hasStoryboardContent(input)) {
        res.status(400).json({ error: 'Script storyboard atau minimal satu scene wajib diisi.' })
        return
      }

      res.json(previewStoryboard(input))
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Terjadi error saat preview storyboard.'
      res.status(500).json({ error: message })
    }
  })

  app.post('/api/storyboard-frames', async (req, res) => {
    try {
      if (!isAuthenticated(req)) {
        res.status(401).json({ error: 'Silakan login terlebih dahulu.' })
        return
      }

      const input = parseStoryboardInput(req)
      if (!hasStoryboardContent(input)) {
        res.status(400).json({ error: 'Script storyboard atau minimal satu scene wajib diisi.' })
        return
      }

      const aspectRatio = input.aspectRatio?.trim() || '16:9'
      if (!growthCircleAllowedSizes.includes(aspectRatio as typeof growthCircleAllowedSizes[number])) {
        res.status(400).json({ error: `Rasio "${aspectRatio}" tidak didukung. Gunakan rasio yang valid.` })
        return
      }

      const panelId = Number(req.body?.panelId || 0)
      const rawPromptOverrides = typeof req.body?.framePromptOverrides === 'object' && req.body.framePromptOverrides !== null
        ? req.body.framePromptOverrides as Record<string, unknown>
        : {}
      const framePromptOverrides = Object.fromEntries(
        Object.entries(rawPromptOverrides)
          .filter((entry): entry is [string, string] => typeof entry[1] === 'string')
          .map(([id, prompt]) => [id, prompt.trim()]),
      )
      const panels = createStoryboardPanels(input)
      const panelsToGenerate = panelId > 0 ? panels.filter((panel) => panel.id === panelId) : panels
      if (panelId > 0 && panelsToGenerate.length === 0) {
        res.status(400).json({ error: `Panel ${panelId} tidak ditemukan.` })
        return
      }
      const frames: StoryboardFrameResult[] = []
      for (const panel of panelsToGenerate) {
        const promptOverride = framePromptOverrides[String(panel.id)]
        const frame = await service.generateImage({
          prompt: promptOverride || panel.prompt,
          size: aspectRatio,
          referenceImageUrls: input.referenceImageUrls || [],
          generationSettings: input.generationSettings,
        })
        frames.push({
          panelId: panel.id,
          title: panel.title,
          description: panel.description,
          imageUrl: frame.imageUrl,
          prompt: frame.prompt,
          taskId: frame.taskId,
          status: frame.status,
        })
      }

      res.json({ panels, frames })
    } catch (error) {
      if (error instanceof ValidationError) {
        res.status(400).json({ error: error.message })
        return
      }
      const message = error instanceof Error ? error.message : 'Terjadi error saat generate frame storyboard.'
      res.status(500).json({ error: message })
    }
  })

  app.get('/api/storyboard-history', (req, res) => {
    if (!isAuthenticated(req)) {
      res.status(401).json({ error: 'Silakan login terlebih dahulu.' })
      return
    }

    res.json({ items: listStoryboardHistory() })
  })

  app.delete('/api/storyboard-history/:historyId', (req, res) => {
    if (!isAuthenticated(req)) {
      res.status(401).json({ error: 'Silakan login terlebih dahulu.' })
      return
    }

    res.json({ deleted: deleteStoryboardHistoryItem(req.params.historyId) })
  })

  app.post('/api/storyboard-jobs', (req, res) => {
    try {
      if (!isAuthenticated(req)) {
        res.status(401).json({ error: 'Silakan login terlebih dahulu.' })
        return
      }

      const input = parseStoryboardInput(req)
      if (!hasStoryboardContent(input)) {
        res.status(400).json({ error: 'Script storyboard atau minimal satu scene wajib diisi.' })
        return
      }

      const generateStoryboard = input.stitchInterpolationChain
        ? (storyboardInput: StoryboardInput) => generateInterpolationChainVideo({
            input: storyboardInput,
            generateClip: (plan) => generateGrowthCircleClip(plan, {
              apiKey: storyboardInput.generationSettings?.apiKey,
              baseUrl: storyboardInput.generationSettings?.baseUrl,
              assetBaseUrl: storyboardInput.generationSettings?.assetBaseUrl,
              model: storyboardInput.generationSettings?.videoModel,
            }),
            stitchClips: stitchVideoClips,
          })
        : service.generateStoryboard || generateStoryboardVideoWithGrowthCircle
      const job = createStoryboardJob(input, generateStoryboard)
      res.status(202).json(job)
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Terjadi error saat membuat job storyboard.'
      res.status(500).json({ error: message })
    }
  })

  app.get('/api/storyboard-jobs/:jobId', (req, res) => {
    if (!isAuthenticated(req)) {
      res.status(401).json({ error: 'Silakan login terlebih dahulu.' })
      return
    }

    const job = getStoryboardJob(req.params.jobId)
    if (!job) {
      res.status(404).json({ error: 'Job storyboard tidak ditemukan.' })
      return
    }

    res.json(job)
  })

  app.post('/api/generate-storyboard', async (req, res) => {
    try {
      if (!isAuthenticated(req)) {
        res.status(401).json({ error: 'Silakan login terlebih dahulu.' })
        return
      }

      const input = parseStoryboardInput(req)
      if (!hasStoryboardContent(input)) {
        res.status(400).json({ error: 'Script storyboard atau minimal satu scene wajib diisi.' })
        return
      }

      const generateStoryboard = input.stitchInterpolationChain
        ? (storyboardInput: StoryboardInput) => generateInterpolationChainVideo({
            input: storyboardInput,
            generateClip: (plan) => generateGrowthCircleClip(plan, {
              apiKey: storyboardInput.generationSettings?.apiKey,
              baseUrl: storyboardInput.generationSettings?.baseUrl,
              assetBaseUrl: storyboardInput.generationSettings?.assetBaseUrl,
              model: storyboardInput.generationSettings?.videoModel,
            }),
            stitchClips: stitchVideoClips,
          })
        : service.generateStoryboard || generateStoryboardVideoWithGrowthCircle
      const result = await generateStoryboard(input)
      res.json(result)
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Terjadi error saat generate storyboard.'
      res.status(500).json({ error: message })
    }
  })

  return app
}
