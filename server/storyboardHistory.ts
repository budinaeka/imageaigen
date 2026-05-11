import fs from 'node:fs'
import path from 'node:path'
import type { StoryboardInput, StoryboardPanel, StoryboardResult } from './storyboard'

export type StoryboardHistoryItem = {
  id: string
  jobId: string
  title: string
  createdAt: string
  updatedAt: string
  taskId: string
  status: string
  videoUrl: string
  model: string
  script: string
  artStyle: string
  stylePreset: string
  heroSubject: string
  mainLocation: string
  aspectRatio: string
  panelCount: number
  referenceImageUrls: string[]
  storyboardFrameUrls: string[]
  useTransitionChain: boolean
  stitchInterpolationChain: boolean
  panels: StoryboardPanel[]
  videoPrompt: string
}

const historyDir = path.resolve(process.cwd(), 'data')
const historyFile = path.join(historyDir, 'storyboard-history.json')
let memoryHistory: StoryboardHistoryItem[] = []

function ensureHistoryDir() {
  fs.mkdirSync(historyDir, { recursive: true })
}

function readHistoryFile() {
  try {
    if (!fs.existsSync(historyFile)) return []
    const raw = fs.readFileSync(historyFile, 'utf8')
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed as StoryboardHistoryItem[] : []
  } catch {
    return memoryHistory
  }
}

function writeHistoryFile(items: StoryboardHistoryItem[]) {
  memoryHistory = items
  try {
    ensureHistoryDir()
    fs.writeFileSync(historyFile, JSON.stringify(items, null, 2))
  } catch {
    // Keep in-memory history available for the current process if disk write fails.
  }
}

function titleFromInput(input: StoryboardInput) {
  const firstScene = input.scenes?.find((scene) => scene.description.trim())
  const baseTitle = firstScene?.title?.trim() || input.script?.trim() || firstScene?.description?.trim() || 'Storyboard video'
  return baseTitle.length > 80 ? `${baseTitle.slice(0, 77)}...` : baseTitle
}

function resultVideoUrl(result: unknown) {
  if (typeof result === 'object' && result !== null && 'videoUrl' in result && typeof result.videoUrl === 'string') {
    return result.videoUrl
  }
  return ''
}

function resultTaskId(result: unknown) {
  if (typeof result === 'object' && result !== null && 'taskId' in result && typeof result.taskId === 'string') {
    return result.taskId
  }
  return ''
}

function resultStatus(result: unknown) {
  if (typeof result === 'object' && result !== null && 'status' in result && typeof result.status === 'string') {
    return result.status
  }
  return 'completed'
}

function resultModel(result: unknown) {
  if (typeof result === 'object' && result !== null && 'model' in result && typeof result.model === 'string') {
    return result.model
  }
  return ''
}

function resultPanels(result: unknown, fallbackPanels: StoryboardPanel[]) {
  if (typeof result === 'object' && result !== null && 'panels' in result && Array.isArray(result.panels)) {
    return result.panels as StoryboardPanel[]
  }
  return fallbackPanels
}

export function addStoryboardHistoryItem({
  jobId,
  input,
  panels,
  videoPrompt,
  result,
}: {
  jobId: string
  input: StoryboardInput
  panels: StoryboardPanel[]
  videoPrompt: string
  result: StoryboardResult | unknown
}) {
  const now = new Date().toISOString()
  const item: StoryboardHistoryItem = {
    id: jobId,
    jobId,
    title: titleFromInput(input),
    createdAt: now,
    updatedAt: now,
    taskId: resultTaskId(result),
    status: resultStatus(result),
    videoUrl: resultVideoUrl(result),
    model: resultModel(result),
    script: input.script || '',
    artStyle: input.artStyle || '',
    stylePreset: input.stylePreset || 'custom',
    heroSubject: input.heroSubject || '',
    mainLocation: input.mainLocation || '',
    aspectRatio: input.aspectRatio || '16:9',
    panelCount: input.panelCount || panels.length,
    referenceImageUrls: input.referenceImageUrls || [],
    storyboardFrameUrls: input.storyboardFrameUrls || [],
    useTransitionChain: Boolean(input.useTransitionChain),
    stitchInterpolationChain: Boolean(input.stitchInterpolationChain),
    panels: resultPanels(result, panels),
    videoPrompt,
  }

  const existing = readHistoryFile().filter((historyItem) => historyItem.id !== item.id)
  const nextItems = [item, ...existing].slice(0, 50)
  writeHistoryFile(nextItems)
  return item
}

export function listStoryboardHistory() {
  return readHistoryFile().sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
}

export function deleteStoryboardHistoryItem(id: string) {
  const items = readHistoryFile()
  const nextItems = items.filter((item) => item.id !== id && item.jobId !== id)
  writeHistoryFile(nextItems)
  return nextItems.length !== items.length
}

export function clearStoryboardHistoryForTests() {
  memoryHistory = []
  try {
    if (fs.existsSync(historyFile)) fs.unlinkSync(historyFile)
  } catch {
    // ignore test cleanup errors
  }
}
