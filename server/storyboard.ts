import { GrowthCircleApiError, normalizeAssetUrl, type GrowthCircleRuntimeSettings } from './growthcircle'

const DEFAULT_BASE_URL = 'https://ai.growthcircle.id'
const DEFAULT_ASSET_BASE_URL = 'https://growthcircle.id'
const DEFAULT_VIDEO_MODEL = 'doubao-seedance-1-5-pro'

export type StoryboardPanel = {
  id: number
  title: string
  description: string
  prompt: string
}

export type StoryboardScene = {
  title?: string
  description: string
}

export type StoryboardInput = {
  script: string
  artStyle?: string
  stylePreset?: string
  heroSubject?: string
  mainLocation?: string
  aspectRatio?: string
  panelCount?: number
  conversationLanguage?: string
  referenceImageUrls?: string[]
  storyboardFrameUrls?: string[]
  scenes?: StoryboardScene[]
  useTransitionChain?: boolean
  stitchInterpolationChain?: boolean
  generationSettings?: GrowthCircleRuntimeSettings
}

export type StoryboardResult = {
  panels: StoryboardPanel[]
  videoUrl: string
  taskId: string
  status: string
  model: string
  prompt: string
}

type TaskResponse = {
  data?: {
    status?: string
    result?: {
      videos?: Array<{ url?: string[] | string }>
      video?: { url?: string[] | string }
      url?: string[] | string
    }
  }
}

function getConfig(overrides: GrowthCircleRuntimeSettings = {}) {
  const apiKey = overrides.apiKey?.trim() || process.env.GC_API_KEY
  if (!apiKey) {
    throw new GrowthCircleApiError('GC_API_KEY belum diisi. Tambahkan ke file .env sebelum generate storyboard atau isi API key di Setting.')
  }

  return {
    apiKey,
    baseUrl: overrides.baseUrl?.trim() || process.env.GC_BASE_URL || DEFAULT_BASE_URL,
    assetBaseUrl: overrides.assetBaseUrl?.trim() || process.env.GC_ASSET_BASE_URL || DEFAULT_ASSET_BASE_URL,
    model: overrides.videoModel?.trim() || process.env.GC_VIDEO_MODEL || DEFAULT_VIDEO_MODEL,
    maxPollAttempts: Number(process.env.GC_VIDEO_MAX_POLL_ATTEMPTS || 120),
    pollIntervalMs: Number(process.env.GC_VIDEO_POLL_INTERVAL_MS || 2500),
  }
}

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

function clampPanelCount(panelCount?: number) {
  if (!panelCount || Number.isNaN(panelCount)) return 1
  return Math.min(10, Math.max(1, Math.round(panelCount)))
}

function splitScriptIntoBeats(script: string, count: number) {
  const sentences = script
    .split(/(?<=[.!?])\s+|\n+/)
    .map((sentence) => sentence.trim())
    .filter(Boolean)

  if (sentences.length === 0) return []

  const beats: string[] = []
  const chunkSize = Math.ceil(sentences.length / count)
  for (let i = 0; i < sentences.length && beats.length < count; i += chunkSize) {
    beats.push(sentences.slice(i, i + chunkSize).join(' '))
  }

  while (beats.length < count) {
    beats.push(sentences[Math.min(beats.length, sentences.length - 1)])
  }

  return beats.slice(0, count)
}

function conversationLanguageLabel(language?: string) {
  const value = language?.trim() || 'id'
  const labels: Record<string, string> = {
    id: 'Indonesian / Bahasa Indonesia',
    en: 'English',
    mixed: 'Mixed Indonesian-English natural conversation',
  }
  return labels[value] || value
}

function buildPromptPrefix(input: StoryboardInput, artStyle: string) {
  const stylePreset = input.stylePreset?.trim()
  const heroSubject = input.heroSubject?.trim()
  const mainLocation = input.mainLocation?.trim()
  return [
    `[STYLE]: ${artStyle}`,
    `[CONVERSATION LANGUAGE]: ${conversationLanguageLabel(input.conversationLanguage)}`,
    stylePreset ? `[STYLE PRESET]: ${stylePreset}` : '',
    heroSubject ? `[HERO SUBJECT]: ${heroSubject}` : '',
    mainLocation ? `[MAIN LOCATION]: ${mainLocation}` : '',
  ].filter(Boolean).join('\n')
}

export function createStoryboardPanels(input: StoryboardInput): StoryboardPanel[] {
  const script = input.script.trim()
  const explicitScenes = (input.scenes || [])
    .map((scene) => ({
      title: scene.title?.trim() || '',
      description: scene.description.trim(),
    }))
    .filter((scene) => scene.description)

  if (!script && explicitScenes.length === 0) {
    throw new Error('Script storyboard wajib diisi.')
  }

  const panelCount = clampPanelCount(input.panelCount)
  const artStyle = input.artStyle?.trim() || 'cinematic production storyboard, consistent characters, dynamic camera movement, clean lighting'
  const promptPrefix = buildPromptPrefix(input, artStyle)

  if (explicitScenes.length > 0) {
    return explicitScenes.slice(0, 10).map((scene, index) => {
      const title = scene.title || `Scene ${index + 1}`
      const sceneText = `${title} - ${scene.description}`
      return {
        id: index + 1,
        title,
        description: scene.description,
        prompt: `${promptPrefix}\n[SCENE ${index + 1}]: ${sceneText}\n[FRAME FORMAT]: Generate exactly ONE full-frame cinematic image for this scene, not a storyboard sheet, not a comic grid, not multiple panels.\n[INSTRUCTIONS]: Maintain visual continuity, clear subject staging, cinematic composition, single storyboard frame for an AI video sequence.`,
      }
    })
  }

  const beats = splitScriptIntoBeats(script, panelCount)

  return beats.map((beat, index) => ({
    id: index + 1,
    title: `Panel ${index + 1}`,
    description: beat,
    prompt: `${promptPrefix}\n[SCENE ${index + 1}]: ${beat}\n[FRAME FORMAT]: Generate exactly ONE full-frame cinematic image for this scene, not a storyboard sheet, not a comic grid, not multiple panels.\n[INSTRUCTIONS]: Maintain visual continuity, clear subject staging, cinematic composition, single storyboard frame for an AI video sequence.`,
  }))
}

export function buildStoryboardVideoPrompt(panels: StoryboardPanel[], artStyle: string, aspectRatio: string, useTransitionChain = false, conversationLanguage = 'id') {
  const conversationGuidance = `Conversation/dialogue language: ${conversationLanguageLabel(conversationLanguage)}.`
  const panelPrompt = panels
    .map((panel) => `${panel.title}: ${panel.description}`)
    .join('\n')

  if (!useTransitionChain) {
    return `Create a cohesive short storyboard video.\nAspect ratio: ${aspectRatio}.\nVisual style: ${artStyle}.\n${conversationGuidance}\nStoryboard sequence:\n${panelPrompt}\nUse smooth cinematic transitions, consistent characters and locations, coherent beginning-middle-ending, no text overlays unless requested.`
  }

  const opening = panels[0]
  const closing = panels[panels.length - 1]
  const transitions = panels.slice(0, -1).map((panel, index) => {
    const nextPanel = panels[index + 1]
    return `Transition ${index + 1}, ${panel.title} → ${nextPanel.title}: Start from "${panel.description}" and move into "${nextPanel.description}". Describe clear camera movement, subject motion, continuity of character/location, and a smooth visual bridge.`
  }).join('\n')

  return `Transition-chain storyboard video.\nAspect ratio: ${aspectRatio}.\nVisual style: ${artStyle}.\n${conversationGuidance}\nOpening shot: ${opening.title} — ${opening.description}. Establish subject, location, mood, and visual continuity.\n${transitions}\nClosing shot: ${closing.title} — ${closing.description}. Hold the final frame with a gentle cinematic finish.\nUse coherent chronological flow, consistent characters and locations, natural camera movement, no text overlays unless requested.`
}

export function pickVideoUrl(taskResponse: TaskResponse, assetBaseUrl = DEFAULT_ASSET_BASE_URL): string {
  const result = taskResponse.data?.result
  const rawUrl = result?.videos?.[0]?.url || result?.video?.url || result?.url
  const firstUrl = Array.isArray(rawUrl) ? rawUrl[0] : rawUrl

  if (!firstUrl) {
    throw new GrowthCircleApiError('URL video tidak ditemukan di hasil task.')
  }

  return normalizeAssetUrl(firstUrl, assetBaseUrl)
}

export async function generateStoryboardVideoWithGrowthCircle(input: StoryboardInput): Promise<StoryboardResult> {
  const script = input.script.trim()
  if (!script) {
    throw new Error('Script storyboard wajib diisi.')
  }

  const { apiKey, assetBaseUrl, baseUrl, model, maxPollAttempts, pollIntervalMs } = getConfig(input.generationSettings)
  const artStyle = input.artStyle?.trim() || 'cinematic production storyboard, consistent characters, dynamic camera movement, clean lighting'
  const aspectRatio = input.aspectRatio?.trim() || '16:9'
  const panels = createStoryboardPanels({ ...input, artStyle })
  const prompt = buildStoryboardVideoPrompt(panels, artStyle, aspectRatio, Boolean(input.useTransitionChain), input.conversationLanguage || 'id')
  const referenceImageUrls = (input.referenceImageUrls || []).map((url) => url.trim()).filter(Boolean)

  const buildPayload = (selectedModel: string): Record<string, unknown> => ({
    model: selectedModel,
    prompt,
    size: aspectRatio,
    n: 1,
    ...(referenceImageUrls.length > 0 ? { image_urls: referenceImageUrls } : {}),
  })

  async function submitVideo(selectedModel: string) {
    const response = await fetch(`${baseUrl}/v1/video/generations`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(buildPayload(selectedModel)),
    })
    return { response, json: await parseJson(response), selectedModel }
  }

  let submitResult = await submitVideo(model)
  if (!submitResult.response.ok) {
    throw new GrowthCircleApiError(
      submitResult.json?.message || submitResult.json?.error?.message || 'Gagal submit request generate video storyboard ke GrowthCircle.',
    )
  }

  const taskId = submitResult.json?.data?.[0]?.task_id || submitResult.json?.data?.task_id
  if (!taskId) {
    throw new GrowthCircleApiError('Task ID tidak ditemukan pada response submit video GrowthCircle.')
  }

  for (let attempt = 0; attempt < maxPollAttempts; attempt += 1) {
    const taskResponse = await fetch(`${baseUrl}/v1/tasks/${taskId}`, {
      headers: { Authorization: `Bearer ${apiKey}` },
    })
    const taskJson = await parseJson(taskResponse)

    if (!taskResponse.ok) {
      throw new GrowthCircleApiError(taskJson?.message || 'Gagal mengambil status task video GrowthCircle.')
    }

    const status = taskJson?.data?.status || 'unknown'
    if (status === 'completed') {
      return {
        panels,
        videoUrl: pickVideoUrl(taskJson, assetBaseUrl),
        taskId,
        status,
        model: submitResult.selectedModel,
        prompt,
      }
    }

    if (status === 'failed' || status === 'cancelled') {
      throw new GrowthCircleApiError(`Task video GrowthCircle berakhir dengan status ${status}.`)
    }

    await sleep(pollIntervalMs)
  }

  throw new GrowthCircleApiError('Batas polling habis sebelum video selesai. Coba lagi beberapa saat lagi.')
}
