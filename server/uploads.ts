import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import multer from 'multer'

export const referenceUploadDir = path.resolve(process.cwd(), 'public', 'uploads', 'references')
const referenceUrlPrefix = '/uploads/references/'

function ensureUploadDir() {
  fs.mkdirSync(referenceUploadDir, { recursive: true })
}

function extensionForMime(mimetype: string) {
  if (mimetype === 'image/png') return '.png'
  if (mimetype === 'image/jpeg') return '.jpg'
  return ''
}

export function publicReferenceUrl(filename: string) {
  return `${referenceUrlPrefix}${filename}`
}

export async function listReferenceCollection() {
  ensureUploadDir()
  const entries = await fs.promises.readdir(referenceUploadDir, { withFileTypes: true })
  const items = await Promise.all(entries
    .filter((entry) => entry.isFile() && /^reference-[a-f0-9]+\.(png|jpg|jpeg)$/i.test(entry.name))
    .map(async (entry) => {
      const filePath = path.join(referenceUploadDir, entry.name)
      const stat = await fs.promises.stat(filePath)
      return {
        name: entry.name,
        url: publicReferenceUrl(entry.name),
        size: stat.size,
        updatedAt: stat.mtime.toISOString(),
      }
    }))
  return items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}

export function filePathForReferenceUrl(url: string) {
  let pathname = url.trim()

  if (/^https?:\/\//i.test(pathname)) {
    pathname = new URL(pathname).pathname
  }

  if (!pathname.startsWith(referenceUrlPrefix)) {
    throw new Error('URL gambar referensi tidak valid.')
  }

  const filename = path.basename(pathname)
  if (!/^reference-[a-f0-9]+\.(png|jpg|jpeg)$/i.test(filename)) {
    throw new Error('Nama file gambar referensi tidak valid.')
  }

  const resolvedPath = path.resolve(referenceUploadDir, filename)
  const uploadRoot = path.resolve(referenceUploadDir)
  if (!resolvedPath.startsWith(`${uploadRoot}${path.sep}`)) {
    throw new Error('Path gambar referensi tidak valid.')
  }

  return resolvedPath
}

export async function deleteReferenceByUrl(url: string) {
  const filePath = filePathForReferenceUrl(url)
  try {
    await fs.promises.unlink(filePath)
    return true
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return false
    }
    throw error
  }
}

export const uploadReferenceImage = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => {
      ensureUploadDir()
      cb(null, referenceUploadDir)
    },
    filename: (_req, file, cb) => {
      const extension = extensionForMime(file.mimetype)
      cb(null, `reference-${crypto.randomBytes(8).toString('hex')}${extension}`)
    },
  }),
  limits: {
    fileSize: 8 * 1024 * 1024,
    files: 5,
  },
  fileFilter: (_req, file, cb) => {
    if (['image/png', 'image/jpeg'].includes(file.mimetype)) {
      cb(null, true)
      return
    }

    cb(new Error('Upload hanya mendukung file PNG atau JPEG.'))
  },
})
