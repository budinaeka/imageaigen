import crypto from 'node:crypto'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { GrowthCircleApiError } from './growthcircle'
import { createStoryboardPanels, pickVideoUrl, type StoryboardInput, type StoryboardPanel } from './storyboard'

export type InterpolationClipPlan = {
  index: number
  prompt: string
  firstFrameUrl: string
  lastFrameUrl?: string
  durationSeconds: number
  isClosing: boolean
}

export type ClipGenerator = (plan: InterpolationClipPlan) => Promise<string>

type GrowthCircleVideoClipOptions = {
  apiKey?: string
  baseUrl?: string
  assetBaseUrl?: string
  model?: string
  maxPollAttempts?: number
  pollIntervalMs?: number
}

function resolveClipOptions(options: GrowthCircleVideoClipOptions = {}) {
  return {
    ...options,
    apiKey: options.apiKey || process.env.GC_API_KEY,
    baseUrl: options.baseUrl || process.env.GC_BASE_URL || DEFAULT_BASE_URL,
    assetBaseUrl: options.assetBaseUrl || process.env.GC_ASSET_BASE_URL || DEFAULT_ASSET_BASE_URL,
    model: options.model || process.env.GC_VIDEO_MODEL || DEFAULT_VIDEO_MODEL,
  }
}

type BuildPlansInput = {
  panels: StoryboardPanel[]
  storyboardFrameUrls: string[]
  artStyle: string
  aspectRatio: string
}

type StitchOptions = {
  outputDir?: string
  runFfmpeg?: (args: string[]) => Promise<void>
}

type GenerateInterpolationInput = {
  input: StoryboardInput
  generateClip: ClipGenerator
  stitchClips: (clipPaths: string[]) => Promise<string>
}

const DEFAULT_STORYBOARD_VIDEO_DIR = path.resolve(process.cwd(), 'public', 'uploads', 'storyboard-videos')
const DEFAULT_BASE_URL = 'https://ai.growthcircle.id'
const DEFAULT_ASSET_BASE_URL = 'https://growthcircle.id'
const DEFAULT_VIDEO_MODEL = 'doubao-seedance-1-5-pro'

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function parseJson(response: Response) {
  const text = await response.text()
  try {
    return JSON.parse(text)
  } catch {
    throw new GrowthCircleApiError(`Response GrowthCircle bukan JSON valid: ${text}`)
  }
}

export function buildInterpolationChainPlans({ panels, storyboardFrameUrls, artStyle, aspectRatio }: BuildPlansInput): InterpolationClipPlan[] {
  if (panels.length < 2 || storyboardFrameUrls.length < 2) {
    throw new Error('Minimal 2 frame storyboard dibutuhkan untuk interpolation-chain video.')
  }

  const frameUrls = storyboardFrameUrls.map((url) => url.trim()).filter(Boolean)
  const transitionPlans: InterpolationClipPlan[] = panels.slice(0, -1).map((panel, index) => {
    const nextPanel = panels[index + 1]
    return {
      index,
      firstFrameUrl: frameUrls[index],
      lastFrameUrl: frameUrls[index + 1],
      durationSeconds: 6,
      isClosing: false,
      prompt: `Transition ${index + 1}, ${panel.title} → ${nextPanel.title}. Aspect ratio: ${aspectRatio}. Visual style: ${artStyle}. Start from: ${panel.description}. End at: ${nextPanel.description}. Create smooth camera movement, natural subject motion, consistent character/location continuity, and no text overlays.`,
    }
  })

  const closingPanel = panels[panels.length - 1]
  transitionPlans.push({
    index: transitionPlans.length,
    firstFrameUrl: frameUrls[panels.length - 1] || frameUrls[frameUrls.length - 1],
    lastFrameUrl: undefined,
    durationSeconds: 6,
    isClosing: true,
    prompt: `Closing shot: ${closingPanel.title}. Aspect ratio: ${aspectRatio}. Visual style: ${artStyle}. Hold on final frame: ${closingPanel.description}. Add gentle cinematic finish, subtle camera movement, no text overlays.`,
  })

  return transitionPlans
}

async function defaultRunFfmpeg(args: string[]) {
  await new Promise<void>((resolve, reject) => {
    let stderr = ''
    const child = spawn(args[0], args.slice(1), { stdio: ['ignore', 'ignore', 'pipe'] })
    child.stderr?.on('data', (chunk) => {
      stderr += chunk.toString()
      if (stderr.length > 4000) stderr = stderr.slice(-4000)
    })
    child.on('error', reject)
    child.on('close', (code) => {
      if (code === 0) resolve()
      else reject(new Error(`ffmpeg exited with code ${code}${stderr ? `: ${stderr.trim()}` : ''}`))
    })
  })
}

function isRemoteClip(clipPath: string) {
  return /^https?:\/\//i.test(clipPath)
}

function extensionFromClipPath(clipPath: string) {
  try {
    const parsed = new URL(clipPath)
    const ext = path.extname(parsed.pathname)
    return ext || '.mp4'
  } catch {
    return path.extname(clipPath) || '.mp4'
  }
}

async function materializeClip(clipPath: string, index: number, outputDir: string) {
  if (!isRemoteClip(clipPath)) return clipPath

  const response = await fetch(clipPath)
  if (!response.ok) {
    throw new Error(`Gagal download clip video ${index + 1} untuk stitching: HTTP ${response.status}`)
  }

  const contentType = response.headers.get('content-type') || ''
  if (contentType && !contentType.toLowerCase().includes('video')) {
    throw new Error(`Clip video ${index + 1} bukan file video valid: ${contentType}`)
  }

  const localPath = path.join(outputDir, `clip-${index}${extensionFromClipPath(clipPath)}`)
  await writeFile(localPath, Buffer.from(await response.arrayBuffer()))
  return localPath
}

export async function stitchVideoClips(clipPaths: string[], options: StitchOptions = {}) {
  if (clipPaths.length === 0) {
    throw new Error('Tidak ada clip video untuk distitch.')
  }

  const outputDir = options.outputDir || DEFAULT_STORYBOARD_VIDEO_DIR
  await mkdir(outputDir, { recursive: true })
  const materializedClipPaths = await Promise.all(clipPaths.map((clipPath, index) => materializeClip(clipPath, index, outputDir)))
  const outputName = `full-story-${crypto.randomBytes(8).toString('hex')}.mp4`
  const outputPath = path.join(outputDir, outputName)
  const concatPath = path.join(outputDir, `concat-${crypto.randomBytes(8).toString('hex')}.txt`)
  const concatContent = materializedClipPaths.map((clipPath) => `file '${clipPath.replace(/'/g, "'\\''")}'`).join('\n')
  await writeFile(concatPath, concatContent)

  const args = ['ffmpeg', '-y', '-f', 'concat', '-safe', '0', '-i', concatPath, '-c', 'copy', outputPath]
  await (options.runFfmpeg || defaultRunFfmpeg)(args)

  return `/uploads/storyboard-videos/${outputName}`
}

export async function generateGrowthCircleClip(plan: InterpolationClipPlan, options: GrowthCircleVideoClipOptions = {}) {
  const resolvedOptions = resolveClipOptions(options)
  const apiKey = resolvedOptions.apiKey
  if (!apiKey) throw new GrowthCircleApiError('GC_API_KEY belum diisi. Tambahkan ke file .env sebelum generate clip video atau isi API key di Setting.')
  const baseUrl = resolvedOptions.baseUrl
  const assetBaseUrl = resolvedOptions.assetBaseUrl
  const model = resolvedOptions.model
  const maxPollAttempts = resolvedOptions.maxPollAttempts || Number(process.env.GC_VIDEO_MAX_POLL_ATTEMPTS || 120)
  const pollIntervalMs = resolvedOptions.pollIntervalMs || Number(process.env.GC_VIDEO_POLL_INTERVAL_MS || 2500)
  const imageUrls = [plan.firstFrameUrl, plan.lastFrameUrl].filter((url): url is string => Boolean(url))

  const submitResponse = await fetch(`${baseUrl}/v1/video/generations`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      prompt: plan.prompt,
      aspect_ratio: '16:9',
      duration: plan.durationSeconds,
      image_urls: imageUrls,
      ...(plan.lastFrameUrl ? {
        first_frame_image: plan.firstFrameUrl,
        last_frame_image: plan.lastFrameUrl,
      } : {
        first_frame_image: plan.firstFrameUrl,
      }),
    }),
  })
  const submitJson = await parseJson(submitResponse)
  if (!submitResponse.ok) {
    throw new GrowthCircleApiError(submitJson?.message || submitJson?.error?.message || 'Gagal submit clip video ke GrowthCircle.')
  }
  const taskId = submitJson?.data?.[0]?.task_id || submitJson?.data?.task_id
  if (!taskId) throw new GrowthCircleApiError('Task ID clip video tidak ditemukan pada response GrowthCircle.')

  for (let attempt = 0; attempt < maxPollAttempts; attempt += 1) {
    const taskResponse = await fetch(`${baseUrl}/v1/tasks/${taskId}`, {
      headers: { Authorization: `Bearer ${apiKey}` },
    })
    const taskJson = await parseJson(taskResponse)
    if (!taskResponse.ok) throw new GrowthCircleApiError(taskJson?.message || 'Gagal mengambil status task clip video GrowthCircle.')
    const status = taskJson?.data?.status || 'unknown'
    if (status === 'completed') return pickVideoUrl(taskJson, assetBaseUrl)
    if (status === 'failed' || status === 'cancelled') throw new GrowthCircleApiError(`Task clip video GrowthCircle berakhir dengan status ${status}.`)
    await sleep(pollIntervalMs)
  }

  throw new GrowthCircleApiError('Batas polling habis sebelum clip video selesai.')
}

export async function generateInterpolationChainVideo({ input, generateClip, stitchClips }: GenerateInterpolationInput) {
  const artStyle = input.artStyle?.trim() || 'cinematic production storyboard, consistent characters, dynamic camera movement, clean lighting'
  const aspectRatio = input.aspectRatio?.trim() || '16:9'
  const panels = createStoryboardPanels({ ...input, artStyle })
  const storyboardFrameUrls = (input.storyboardFrameUrls || []).map((url) => url.trim()).filter(Boolean)
  const plans = buildInterpolationChainPlans({ panels, storyboardFrameUrls, artStyle, aspectRatio })
  const clipPaths: string[] = []
  for (const plan of plans) {
    clipPaths.push(await generateClip(plan))
  }
  const videoUrl = await stitchClips(clipPaths)

  return {
    panels,
    clips: plans.map((plan, index) => ({ ...plan, videoPath: clipPaths[index] })),
    videoUrl,
    taskId: `stitched_${crypto.randomBytes(6).toString('hex')}`,
    status: 'completed',
    model: 'interpolation-chain-stitch',
    prompt: plans.map((plan) => plan.prompt).join('\n\n'),
  }
}
