import crypto from 'node:crypto'
import {
  buildStoryboardVideoPrompt,
  createStoryboardPanels,
  type StoryboardInput,
  type StoryboardPanel,
  type StoryboardResult,
} from './storyboard'
import { addStoryboardHistoryItem } from './storyboardHistory'

export type StoryboardJobStatus = 'queued' | 'running' | 'completed' | 'failed'

export type StoryboardJob = {
  id: string
  jobId: string
  status: StoryboardJobStatus
  progress: number
  message: string
  panels: StoryboardPanel[]
  videoPrompt: string
  result?: unknown
  error?: string
  createdAt: number
  updatedAt: number
}

const jobs = new Map<string, StoryboardJob>()

function cleanOldJobs() {
  const ttlMs = 12 * 60 * 60 * 1000
  const now = Date.now()
  for (const [id, job] of jobs) {
    if (now - job.createdAt > ttlMs) jobs.delete(id)
  }
}

export function previewStoryboard(input: StoryboardInput) {
  const artStyle = input.artStyle?.trim() || 'cinematic production storyboard, consistent characters, dynamic camera movement, clean lighting'
  const aspectRatio = input.aspectRatio?.trim() || '16:9'
  const panels = createStoryboardPanels({ ...input, artStyle })
  const useTransitionChain = Boolean(input.useTransitionChain)
  const videoPrompt = buildStoryboardVideoPrompt(panels, artStyle, aspectRatio, useTransitionChain, input.conversationLanguage || 'id')
  return { panels, videoPrompt, artStyle, aspectRatio, panelCount: panels.length, useTransitionChain }
}

export function createStoryboardJob(
  input: StoryboardInput,
  generateStoryboard: (input: StoryboardInput) => Promise<StoryboardResult | unknown>,
) {
  cleanOldJobs()
  const preview = previewStoryboard(input)
  const now = Date.now()
  const job: StoryboardJob = {
    id: `story_${crypto.randomBytes(8).toString('hex')}`,
    status: 'queued',
    jobId: '',
    progress: 5,
    message: 'Job storyboard dibuat. Menunggu submit ke GrowthCircle...',
    panels: preview.panels,
    videoPrompt: preview.videoPrompt,
    createdAt: now,
    updatedAt: now,
  }
  job.jobId = job.id
  jobs.set(job.id, job)

  void (async () => {
    try {
      job.status = 'running'
      job.progress = 15
      job.message = 'Mengirim storyboard video ke GrowthCircle...'
      job.updatedAt = Date.now()

      const progressTimer = setInterval(() => {
        if (job.status !== 'running') return
        job.progress = Math.min(90, job.progress + 5)
        job.message = 'GrowthCircle sedang memproses video storyboard...'
        job.updatedAt = Date.now()
      }, 5000)

      try {
        const result = await generateStoryboard(input)
        job.status = 'completed'
        job.progress = 100
        job.message = 'Video storyboard selesai.'
        job.result = result
        job.updatedAt = Date.now()
        addStoryboardHistoryItem({
          jobId: job.id,
          input,
          panels: job.panels,
          videoPrompt: job.videoPrompt,
          result,
        })
      } finally {
        clearInterval(progressTimer)
      }
    } catch (error) {
      job.status = 'failed'
      job.progress = 100
      job.message = 'Generate storyboard gagal.'
      job.error = error instanceof Error ? error.message : 'Terjadi error saat generate storyboard.'
      job.updatedAt = Date.now()
    }
  })()

  return job
}

export function getStoryboardJob(id: string) {
  return jobs.get(id)
}
