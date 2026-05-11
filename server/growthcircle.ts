const DEFAULT_BASE_URL = 'https://ai.growthcircle.id'
const DEFAULT_ASSET_BASE_URL = 'https://growthcircle.id'
const DEFAULT_MODEL = 'gpt-image-2'
const ALLOWED_SIZES = ['1:1', '16:9', '9:16', '4:3', '3:4', '3:2', '2:3', '5:4', '4:5', '2:1', '1:2', '21:9', '9:21'] as const

export type AspectRatio = (typeof ALLOWED_SIZES)[number]

export type GrowthCircleRuntimeSettings = {
  apiKey?: string
  baseUrl?: string
  assetBaseUrl?: string
  imageModel?: string
  videoModel?: string
}

export type GenerateImageInput = {
  prompt: string
  size: string
  referenceImageUrl?: string
  referenceImageUrls?: string[]
  generationSettings?: GrowthCircleRuntimeSettings
}

export type GenerateImageResult = {
  imageUrl: string
  prompt: string
  taskId: string
  status: string
}

type TaskResponse = {
  data?: {
    status?: string
    result?: {
      images?: Array<{
        url?: string[] | string
      }>
    }
  }
}

export class ValidationError extends Error {}
export class GrowthCircleApiError extends Error {}

export function isAllowedSize(size: string): size is AspectRatio {
  return ALLOWED_SIZES.includes(size as AspectRatio)
}

export function normalizeAssetUrl(url: string, assetBaseUrl = DEFAULT_ASSET_BASE_URL): string {
  if (/^https?:\/\//i.test(url)) {
    return url
  }

  const normalizedBase = assetBaseUrl.endsWith('/') ? assetBaseUrl.slice(0, -1) : assetBaseUrl
  const normalizedPath = url.startsWith('/') ? url : `/${url}`
  return `${normalizedBase}${normalizedPath}`
}

export function pickImageUrl(taskResponse: TaskResponse, assetBaseUrl = DEFAULT_ASSET_BASE_URL): string {
  const rawUrl = taskResponse.data?.result?.images?.[0]?.url
  const firstUrl = Array.isArray(rawUrl) ? rawUrl[0] : rawUrl

  if (!firstUrl) {
    throw new GrowthCircleApiError('URL gambar tidak ditemukan di hasil task.')
  }

  return normalizeAssetUrl(firstUrl, assetBaseUrl)
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function getConfig(overrides: GrowthCircleRuntimeSettings = {}) {
  const apiKey = overrides.apiKey?.trim() || process.env.GC_API_KEY
  if (!apiKey) {
    throw new GrowthCircleApiError('GC_API_KEY belum diisi. Tambahkan ke file .env sebelum generate image atau isi API key di Setting.')
  }

  return {
    apiKey,
    baseUrl: overrides.baseUrl?.trim() || process.env.GC_BASE_URL || DEFAULT_BASE_URL,
    assetBaseUrl: overrides.assetBaseUrl?.trim() || process.env.GC_ASSET_BASE_URL || DEFAULT_ASSET_BASE_URL,
    model: overrides.imageModel?.trim() || process.env.GC_MODEL || DEFAULT_MODEL,
    maxPollAttempts: Number(process.env.GC_MAX_POLL_ATTEMPTS || 60),
    pollIntervalMs: Number(process.env.GC_POLL_INTERVAL_MS || 2500),
  }
}

async function parseJson(response: Response) {
  const text = await response.text()
  try {
    return JSON.parse(text)
  } catch {
    throw new GrowthCircleApiError(`Response GrowthCircle bukan JSON valid: ${text}`)
  }
}

export async function generateImageWithGrowthCircle(input: GenerateImageInput): Promise<GenerateImageResult> {
  const prompt = input.prompt.trim()
  const size = input.size.trim()
  const referenceImageUrls = [
    ...(input.referenceImageUrls || []),
    input.referenceImageUrl || '',
  ]
    .map((url) => url.trim())
    .filter((url, index, urls) => Boolean(url) && urls.indexOf(url) === index)

  if (!prompt) {
    throw new ValidationError('Prompt wajib diisi.')
  }

  if (!isAllowedSize(size)) {
    throw new ValidationError('Size harus memakai rasio yang didukung, misalnya 1:1, 16:9, atau 9:16.')
  }

  const { apiKey, assetBaseUrl, baseUrl, model, maxPollAttempts, pollIntervalMs } = getConfig(input.generationSettings)
  const headers = {
    Authorization: `Bearer ${apiKey}`,
    'Content-Type': 'application/json',
  }

  const payload: Record<string, unknown> = {
    model,
    prompt,
    size,
    n: 1,
  }

  if (referenceImageUrls.length > 0) {
    payload.image_urls = referenceImageUrls
  }

  const submitResponse = await fetch(`${baseUrl}/v1/images/generations`, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  })

  const submitJson = await parseJson(submitResponse)

  if (!submitResponse.ok) {
    throw new GrowthCircleApiError(submitJson?.message || 'Gagal submit request generate image ke GrowthCircle.')
  }

  const taskId = submitJson?.data?.[0]?.task_id
  if (!taskId) {
    throw new GrowthCircleApiError('Task ID tidak ditemukan pada response submit GrowthCircle.')
  }

  for (let attempt = 0; attempt < maxPollAttempts; attempt += 1) {
    const taskResponse = await fetch(`${baseUrl}/v1/tasks/${taskId}`, {
      headers: { Authorization: `Bearer ${apiKey}` },
    })
    const taskJson = await parseJson(taskResponse)

    if (!taskResponse.ok) {
      throw new GrowthCircleApiError(taskJson?.message || 'Gagal mengambil status task GrowthCircle.')
    }

    const status = taskJson?.data?.status || 'unknown'
    if (status === 'completed') {
      return {
        imageUrl: pickImageUrl(taskJson, assetBaseUrl),
        prompt,
        taskId,
        status,
      }
    }

    if (status === 'failed' || status === 'cancelled') {
      throw new GrowthCircleApiError(`Task GrowthCircle berakhir dengan status ${status}.`)
    }

    await sleep(pollIntervalMs)
  }

  throw new GrowthCircleApiError('Batas polling habis sebelum task selesai. Coba lagi beberapa saat lagi.')
}

export const growthCircleAllowedSizes = ALLOWED_SIZES
