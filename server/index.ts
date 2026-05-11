import path from 'node:path'
import { fileURLToPath } from 'node:url'
import dotenv from 'dotenv'
import express from 'express'
import { createApp } from './app'

dotenv.config()

const port = Number(process.env.PORT || 3001)
const host = process.env.HOST || '0.0.0.0'
const app = createApp()

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const distPath = path.resolve(__dirname, '..', 'dist')

// Serve uploaded references and built frontend in production
app.use('/uploads', express.static(path.resolve(__dirname, '..', 'public', 'uploads')))
app.use(express.static(distPath))

// SPA fallback: send index.html for any unmatched GET request
app.use((req, res, next) => {
  if (req.method === 'GET') {
    res.sendFile(path.join(distPath, 'index.html'))
  } else {
    next()
  }
})

app.listen(port, host, () => {
  console.log(`ImageAIgen running on http://${host}:${port}`)
})
