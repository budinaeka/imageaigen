import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import type { GenerateImageInput } from './growthcircle'

export type ImageGenerationResult = {
  imageUrl: string
  prompt: string
  taskId: string
  status: string
}

export type ImageHistoryItem = {
  id: string
  title: string
  createdAt: string
  updatedAt: string
  imageUrl: string
  prompt: string
  size: string
  taskId: string
  status: string
  referenceImageUrl: string
  referenceImageUrls: string[]
}

const historyDir = path.resolve(process.cwd(), 'data')
const historyFile = path.join(historyDir, 'image-history.json')
let memoryHistory: ImageHistoryItem[] = []

function ensureHistoryDir() {
  fs.mkdirSync(historyDir, { recursive: true })
}

function readHistoryFile() {
  try {
    if (!fs.existsSync(historyFile)) return memoryHistory
    const raw = fs.readFileSync(historyFile, 'utf8')
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed as ImageHistoryItem[] : memoryHistory
  } catch {
    return memoryHistory
  }
}

function writeHistoryFile(items: ImageHistoryItem[]) {
  memoryHistory = items
  try {
    ensureHistoryDir()
    fs.writeFileSync(historyFile, JSON.stringify(items, null, 2))
  } catch {
    // Keep in-memory history available for the current process if disk write fails.
  }
}

function titleFromPrompt(prompt: string) {
  const trimmed = prompt.trim() || 'Generated image'
  return trimmed.length > 80 ? `${trimmed.slice(0, 77)}...` : trimmed
}

export function addImageHistoryItem(input: GenerateImageInput, result: ImageGenerationResult) {
  const now = new Date().toISOString()
  const item: ImageHistoryItem = {
    id: `img_${crypto.randomBytes(8).toString('hex')}`,
    title: titleFromPrompt(input.prompt),
    createdAt: now,
    updatedAt: now,
    imageUrl: result.imageUrl,
    prompt: result.prompt || input.prompt,
    size: input.size,
    taskId: result.taskId,
    status: result.status,
    referenceImageUrl: input.referenceImageUrl || '',
    referenceImageUrls: input.referenceImageUrls || [],
  }

  const existing = readHistoryFile().filter((historyItem) => historyItem.taskId !== item.taskId)
  const nextItems = [item, ...existing].slice(0, 80)
  writeHistoryFile(nextItems)
  return item
}

export function listImageHistory() {
  return readHistoryFile().sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
}

export function deleteImageHistoryItem(id: string) {
  const items = readHistoryFile()
  const nextItems = items.filter((item) => item.id !== id && item.taskId !== id)
  writeHistoryFile(nextItems)
  return nextItems.length !== items.length
}

export function clearImageHistoryForTests() {
  memoryHistory = []
  try {
    if (fs.existsSync(historyFile)) fs.unlinkSync(historyFile)
  } catch {
    // ignore test cleanup errors
  }
}
