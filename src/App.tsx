import { useEffect, useState } from 'react'
import './App.css'

type ImageResult = {
  imageUrl: string
  prompt: string
  taskId: string
  status: string
}

type ReferenceImage = {
  url: string
  name: string
}

type StoryboardPanel = {
  id: number
  title: string
  description: string
  prompt: string
}

type StoryboardScene = {
  id: string
  title: string
  description: string
}

type StoryboardResult = {
  panels: StoryboardPanel[]
  videoUrl: string
  taskId: string
  status: string
  model: string
}

type StoryboardFrame = {
  panelId: number
  title: string
  description: string
  imageUrl: string
  prompt: string
  taskId: string
  status: string
}

type StoryboardJob = {
  jobId: string
  status: 'queued' | 'running' | 'completed' | 'failed'
  progress: number
  message: string
  panels: StoryboardPanel[]
  videoPrompt: string
  result?: StoryboardResult
  error?: string
}

type StoryboardHistoryItem = {
  id: string
  jobId: string
  title: string
  createdAt: string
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

type ImageHistoryItem = {
  id: string
  title: string
  createdAt: string
  imageUrl: string
  prompt: string
  size: string
  taskId: string
  status: string
  referenceImageUrl?: string
  referenceImageUrls: string[]
}

const DEFAULT_STORYBOARD_STYLE = 'cinematic production storyboard, consistent characters, dynamic camera movement, clean lighting'

const STORYBOARD_STYLE_PRESETS = [
  { value: 'custom', label: 'Custom', text: DEFAULT_STORYBOARD_STYLE },
  { value: 'veterinary-clinic-documentary', label: 'Veterinary clinic documentary', text: 'documentary-style veterinary clinic scene, natural lighting, realistic animal handling, clean medical environment, warm and trustworthy tone' },
  { value: 'warm-educational-explainer', label: 'Warm educational explainer', text: 'warm educational explainer style, clear visual staging, friendly colors, simple composition, approachable veterinary communication' },
  { value: 'cinematic-realistic', label: 'Cinematic realistic', text: 'cinematic realistic style, detailed practical lighting, shallow depth of field, natural camera movement, high-fidelity production look' },
  { value: 'anime-clean-line', label: 'Anime clean line', text: 'anime clean line style, expressive characters, clean outlines, soft gradients, bright readable veterinary story visuals' },
  { value: 'medical-infographic', label: 'Medical/veterinary infographic', text: 'medical veterinary infographic style, clear composition, soft vector-like clarity, educational visual hierarchy, clean labels avoided unless requested' },
  { value: 'watercolor-storybook', label: 'Watercolor storybook', text: 'watercolor storybook illustration, soft paper texture, gentle colors, warm narrative atmosphere, friendly animal characters' },
]

const ALLOWED_SIZES = ['1:1', '16:9', '9:16', '4:3', '3:4', '3:2', '2:3', '5:4', '4:5', '2:1', '1:2', '21:9', '9:21']

function App() {
  const [authenticated, setAuthenticated] = useState(false)
  const [checkingAuth, setCheckingAuth] = useState(true)
  const [password, setPassword] = useState('')
  const [loginError, setLoginError] = useState('')
  const [loggingIn, setLoggingIn] = useState(false)
  const [mode, setMode] = useState<'image' | 'storyboard'>('image')
  const [showSettings, setShowSettings] = useState(false)
  const [settingsApiKey, setSettingsApiKey] = useState('')
  const [settingsBaseUrl, setSettingsBaseUrl] = useState('')
  const [settingsAssetBaseUrl, setSettingsAssetBaseUrl] = useState('')
  const [settingsImageModel, setSettingsImageModel] = useState('')
  const [settingsVideoModel, setSettingsVideoModel] = useState('')
  const [prompt, setPrompt] = useState('')
  const [size, setSize] = useState('1:1')
  const [imageStylePreset, setImageStylePreset] = useState('custom')
  const [imageArtStyle, setImageArtStyle] = useState(DEFAULT_STORYBOARD_STYLE)
  const [imageHeroSubject, setImageHeroSubject] = useState('')
  const [imageMainLocation, setImageMainLocation] = useState('')
  const [storyboardScript, setStoryboardScript] = useState('')
  const [storyboardScenes, setStoryboardScenes] = useState<StoryboardScene[]>([])
  const [storyboardStylePreset, setStoryboardStylePreset] = useState('custom')
  const [storyboardStyle, setStoryboardStyle] = useState(DEFAULT_STORYBOARD_STYLE)
  const [storyboardHeroSubject, setStoryboardHeroSubject] = useState('')
  const [storyboardMainLocation, setStoryboardMainLocation] = useState('')
  const [storyboardConversationLanguage, setStoryboardConversationLanguage] = useState('id')
  const [storyboardAspectRatio, setStoryboardAspectRatio] = useState('16:9')
  const [useTransitionChain, setUseTransitionChain] = useState(false)
  const [stitchInterpolationChain, setStitchInterpolationChain] = useState(false)
  const [referenceImageUrl, setReferenceImageUrl] = useState('')
  const [referenceImages, setReferenceImages] = useState<ReferenceImage[]>([])
  const [referenceCollection, setReferenceCollection] = useState<ReferenceImage[]>([])
  const [showReferenceCollection, setShowReferenceCollection] = useState(false)
  const [loadingReferenceCollection, setLoadingReferenceCollection] = useState(false)
  const [referenceCollectionStatus, setReferenceCollectionStatus] = useState('')
  const [storyboardReferenceImages, setStoryboardReferenceImages] = useState<ReferenceImage[]>([])
  const [uploadingReference, setUploadingReference] = useState(false)
  const [deletingReferenceUrl, setDeletingReferenceUrl] = useState('')
  const [referenceUploadStatus, setReferenceUploadStatus] = useState('')
  const [storyboardReferenceUploadStatus, setStoryboardReferenceUploadStatus] = useState('')
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<ImageResult | null>(null)
  const [imageHistory, setImageHistory] = useState<ImageHistoryItem[]>([])
  const [loadingImageHistory, setLoadingImageHistory] = useState(false)
  const [showImageHistory, setShowImageHistory] = useState(false)
  const [imageHistoryStatus, setImageHistoryStatus] = useState('')
  const [storyboardResult, setStoryboardResult] = useState<StoryboardResult | null>(null)
  const [storyboardPreview, setStoryboardPreview] = useState<{ panels: StoryboardPanel[]; videoPrompt: string } | null>(null)
  const [storyboardFrames, setStoryboardFrames] = useState<StoryboardFrame[]>([])
  const [framePromptOverrides, setFramePromptOverrides] = useState<Record<number, string>>({})
  const [regeneratingFrameId, setRegeneratingFrameId] = useState<number | null>(null)
  const [storyboardJob, setStoryboardJob] = useState<StoryboardJob | null>(null)
  const [storyboardJobId, setStoryboardJobId] = useState('')
  const [storyboardHistory, setStoryboardHistory] = useState<StoryboardHistoryItem[]>([])
  const [loadingHistory, setLoadingHistory] = useState(false)
  const [showStoryboardHistory, setShowStoryboardHistory] = useState(false)
  const [historyStatus, setHistoryStatus] = useState('')
  const [error, setError] = useState('')
  const [validationError, setValidationError] = useState('')

  useEffect(() => {
    async function checkAuth() {
      try {
        const res = await fetch('/api/auth-status')
        const data = await res.json()
        setAuthenticated(Boolean(data.authenticated))
      } catch {
        setAuthenticated(false)
      } finally {
        setCheckingAuth(false)
      }
    }

    checkAuth()
  }, [])

  useEffect(() => {
    if (!storyboardJobId) return

    const pollJob = async () => {
      try {
        const res = await fetch(`/api/storyboard-jobs/${storyboardJobId}`)
        const data = await res.json()
        if (!res.ok) {
          setError(data.error || 'Gagal mengambil status job storyboard')
          window.clearInterval(timer)
          return
        }

        setStoryboardJob(data)
        if (data.status === 'completed') {
          setStoryboardResult(data.result)
          setStoryboardJobId('')
          void loadStoryboardHistory()
          window.clearInterval(timer)
        }
        if (data.status === 'failed') {
          setError(data.error || 'Generate storyboard gagal')
          setStoryboardJobId('')
          window.clearInterval(timer)
        }
      } catch {
        setError('Gagal mengambil progress storyboard.')
        window.clearInterval(timer)
      }
    }

    void pollJob()
    const timer = window.setInterval(pollJob, 2500)

    return () => window.clearInterval(timer)
  }, [storyboardJobId])

  async function loadImageHistory() {
    setShowImageHistory(true)
    setLoadingImageHistory(true)
    setImageHistoryStatus('')
    try {
      const res = await fetch('/api/image-history')
      const data = await res.json()
      if (!res.ok) {
        if (res.status === 401) {
          setAuthenticated(false)
          setLoginError('Sesi habis. Silakan masuk lagi.')
        }
        setImageHistoryStatus(data.error || 'Gagal memuat Image Gallery History')
        return
      }
      setImageHistory(Array.isArray(data.items) ? data.items : [])
    } catch {
      setImageHistoryStatus('Gagal memuat Image Gallery History.')
    } finally {
      setLoadingImageHistory(false)
    }
  }

  async function loadReferenceCollection() {
    setShowReferenceCollection(true)
    setLoadingReferenceCollection(true)
    setReferenceCollectionStatus('')
    try {
      const res = await fetch('/api/reference-collection')
      const data = await res.json()
      if (!res.ok) {
        if (res.status === 401) {
          setAuthenticated(false)
          setLoginError('Sesi habis. Silakan masuk lagi.')
        }
        setReferenceCollectionStatus(data.error || 'Gagal memuat koleksi reference')
        return
      }
      setReferenceCollection(Array.isArray(data.items) ? data.items : [])
      setReferenceCollectionStatus(data.items?.length ? 'Koleksi reference dimuat.' : 'Belum ada koleksi reference.')
    } catch {
      setReferenceCollectionStatus('Gagal memuat koleksi reference.')
    } finally {
      setLoadingReferenceCollection(false)
    }
  }

  const useReferenceFromCollection = (image: ReferenceImage, target: 'image' | 'storyboard' = 'image') => {
    const setReferences = target === 'storyboard' ? setStoryboardReferenceImages : setReferenceImages
    setReferences((current) => current.some((item) => item.url === image.url) ? current : [...current, image].slice(0, 5))
    setReferenceCollectionStatus(`Reference "${image.name}" digunakan untuk ${target === 'storyboard' ? 'storyboard' : 'generate berikutnya'}.`)
  }

  const deleteReferenceFromCollection = async (image: ReferenceImage) => {
    if (!window.confirm(`Hapus reference "${image.name}" dari koleksi?`)) return
    setDeletingReferenceUrl(image.url)
    setReferenceCollectionStatus('')
    try {
      const res = await fetch('/api/upload-reference', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: image.url }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Gagal menghapus gambar reference.')
      setReferenceCollection((current) => current.filter((item) => item.url !== image.url))
      setReferenceImages((current) => current.filter((item) => item.url !== image.url))
      setStoryboardReferenceImages((current) => current.filter((item) => item.url !== image.url))
      setReferenceCollectionStatus(data.deleted ? `Reference "${image.name}" dihapus dari koleksi.` : `Reference "${image.name}" tidak ditemukan di koleksi.`)
    } catch (error) {
      setReferenceCollectionStatus(error instanceof Error ? error.message : 'Gagal menghapus gambar reference.')
    } finally {
      setDeletingReferenceUrl('')
    }
  }

  const restoreImageHistoryItem = (item: ImageHistoryItem) => {
    setPrompt(item.prompt || '')
    setSize(item.size || '1:1')
    setReferenceImageUrl(item.referenceImageUrl || '')
    setReferenceImages((item.referenceImageUrls || []).map((url) => ({
      url,
      name: url.split('/').pop() || 'reference image',
    })))
    setResult({
      imageUrl: item.imageUrl,
      prompt: item.prompt,
      taskId: item.taskId,
      status: item.status,
    })
    setImageHistoryStatus(`Image prompt "${item.title}" dimuat ke editor.`)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const handleImageStylePresetChange = (value: string) => {
    setImageStylePreset(value)
    const preset = STORYBOARD_STYLE_PRESETS.find((item) => item.value === value)
    if (preset) setImageArtStyle(preset.text)
  }

  const generationSettingsPayload = () => {
    const settings = {
      apiKey: settingsApiKey.trim(),
      baseUrl: settingsBaseUrl.trim(),
      assetBaseUrl: settingsAssetBaseUrl.trim(),
      imageModel: settingsImageModel.trim(),
      videoModel: settingsVideoModel.trim(),
    }
    return Object.values(settings).some(Boolean) ? settings : undefined
  }

  const buildImagePrompt = () => {
    const basePrompt = prompt.trim()
    const artStyle = imageArtStyle.trim()
    const shouldIncludeArtStyle = artStyle && (imageStylePreset !== 'custom' || artStyle !== DEFAULT_STORYBOARD_STYLE)
    const guidance = [
      imageStylePreset !== 'custom' ? `[STYLE PRESET]: ${imageStylePreset}` : '',
      shouldIncludeArtStyle ? `[ART STYLE]: ${artStyle}` : '',
      imageHeroSubject.trim() ? `[KARAKTER/SUBJEK UTAMA]: ${imageHeroSubject.trim()}` : '',
      imageMainLocation.trim() ? `[LOKASI UTAMA]: ${imageMainLocation.trim()}` : '',
    ].filter(Boolean)

    return guidance.length > 0
      ? `${basePrompt}\n\n${guidance.join('\n')}`
      : basePrompt
  }

  const deleteImageHistory = async (id: string) => {
    setImageHistoryStatus('')
    try {
      const res = await fetch(`/api/image-history/${encodeURIComponent(id)}`, { method: 'DELETE' })
      const data = await res.json()
      if (!res.ok) {
        setImageHistoryStatus(data.error || 'Gagal menghapus image history')
        return
      }
      setImageHistory((current) => current.filter((item) => item.id !== id && item.taskId !== id))
      setImageHistoryStatus(data.deleted ? 'Image history dihapus.' : 'Image history tidak ditemukan.')
    } catch {
      setImageHistoryStatus('Gagal menghapus image history.')
    }
  }

  async function loadStoryboardHistory() {
    setShowStoryboardHistory(true)
    setLoadingHistory(true)
    setHistoryStatus('')
    try {
      const res = await fetch('/api/storyboard-history')
      const data = await res.json()
      if (!res.ok) {
        if (res.status === 401) {
          setAuthenticated(false)
          setLoginError('Sesi habis. Silakan masuk lagi.')
        }
        setHistoryStatus(data.error || 'Gagal memuat Gallery History')
        return
      }
      setStoryboardHistory(Array.isArray(data.items) ? data.items : [])
    } catch {
      setHistoryStatus('Gagal memuat Gallery History.')
    } finally {
      setLoadingHistory(false)
    }
  }

  const restoreStoryboardHistoryItem = (item: StoryboardHistoryItem) => {
    setStoryboardScript(item.script || '')
    setStoryboardStylePreset(item.stylePreset || 'custom')
    setStoryboardStyle(item.artStyle || DEFAULT_STORYBOARD_STYLE)
    setStoryboardHeroSubject(item.heroSubject || '')
    setStoryboardMainLocation(item.mainLocation || '')
    setStoryboardAspectRatio(item.aspectRatio || '16:9')
    setStoryboardConversationLanguage('id')
    setUseTransitionChain(Boolean(item.useTransitionChain))
    setStitchInterpolationChain(Boolean(item.stitchInterpolationChain))
    setStoryboardReferenceImages((item.referenceImageUrls || [])
      .filter((url) => url.includes('/uploads/references/'))
      .map((url) => ({ url, name: url.split('/').pop() || 'reference image' })))
    setStoryboardFrames((item.storyboardFrameUrls || []).map((url, index) => ({
      panelId: item.panels?.[index]?.id || index + 1,
      title: item.panels?.[index]?.title || `Scene ${index + 1}`,
      description: item.panels?.[index]?.description || '',
      imageUrl: url,
      prompt: item.panels?.[index]?.prompt || '',
      taskId: `history-frame-${index + 1}`,
      status: 'completed',
    })))
    setFramePromptOverrides(Object.fromEntries((item.panels || []).map((panel) => [panel.id, panel.prompt])))
    setStoryboardPreview({ panels: item.panels || [], videoPrompt: item.videoPrompt || '' })
    setStoryboardResult(item.videoUrl ? {
      panels: item.panels || [],
      videoUrl: item.videoUrl,
      taskId: item.taskId,
      status: item.status,
      model: item.model,
    } : null)
    setHistoryStatus(`Project "${item.title}" dimuat ke editor.`)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const deleteStoryboardHistory = async (id: string) => {
    setHistoryStatus('')
    try {
      const res = await fetch(`/api/storyboard-history/${encodeURIComponent(id)}`, { method: 'DELETE' })
      const data = await res.json()
      if (!res.ok) {
        setHistoryStatus(data.error || 'Gagal menghapus history')
        return
      }
      setStoryboardHistory((current) => current.filter((item) => item.id !== id && item.jobId !== id))
      setHistoryStatus(data.deleted ? 'History storyboard dihapus.' : 'History storyboard tidak ditemukan.')
    } catch {
      setHistoryStatus('Gagal menghapus history storyboard.')
    }
  }

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoginError('')

    if (!password.trim()) {
      setLoginError('Password wajib diisi')
      return
    }

    setLoggingIn(true)

    try {
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      })
      const data = await res.json()

      if (!res.ok) {
        setLoginError(data.error || 'Password salah')
        return
      }

      setAuthenticated(Boolean(data.authenticated))
      setPassword('')
    } catch {
      setLoginError('Gagal terhubung ke server')
    } finally {
      setLoggingIn(false)
    }
  }

  const handleReferenceUpload = async (files?: FileList | null, target: 'image' | 'storyboard' = 'image') => {
    setReferenceUploadStatus('')
    setStoryboardReferenceUploadStatus('')
    setError('')

    const selectedFiles = Array.from(files || [])
    if (selectedFiles.length === 0) return

    const currentReferences = target === 'storyboard' ? storyboardReferenceImages : referenceImages
    if (currentReferences.length + selectedFiles.length > 5) {
      setError(target === 'storyboard' ? 'Maksimal 5 image reference storyboard.' : 'Maksimal 5 gambar referensi.')
      return
    }

    if (selectedFiles.some((file) => !['image/png', 'image/jpeg'].includes(file.type))) {
      setError('Upload gambar referensi hanya mendukung PNG atau JPEG.')
      return
    }

    const formData = new FormData()
    selectedFiles.forEach((file) => formData.append('referenceImages', file))
    setUploadingReference(true)

    try {
      const res = await fetch('/api/upload-reference', {
        method: 'POST',
        body: formData,
      })
      const data = await res.json()

      if (!res.ok) {
        setError(data.error || 'Gagal upload gambar referensi')
        return
      }

      const uploadedUrls = Array.isArray(data.urls) ? data.urls : data.url ? [data.url] : []
      const uploadedReferences = uploadedUrls.map((url: string, index: number) => ({
        url,
        name: selectedFiles[index]?.name || url.split('/').pop() || 'reference image',
      }))
      if (target === 'storyboard') {
        setStoryboardReferenceImages((current) => [...current, ...uploadedReferences])
        setStoryboardReferenceUploadStatus(`${uploadedUrls.length} image reference storyboard berhasil diupload`)
      } else {
        setReferenceImages((current) => [...current, ...uploadedReferences])
        setReferenceUploadStatus(`${uploadedUrls.length} gambar referensi berhasil diupload`)
      }
    } catch {
      setError('Gagal upload gambar referensi. Pastikan server sudah berjalan.')
    } finally {
      setUploadingReference(false)
    }
  }

  const handleDeleteReference = async (url: string, target: 'image' | 'storyboard' = 'image') => {
    setError('')
    setReferenceUploadStatus('')
    setStoryboardReferenceUploadStatus('')
    setDeletingReferenceUrl(url)

    try {
      const res = await fetch('/api/upload-reference', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url }),
      })
      const data = await res.json()

      if (!res.ok) {
        setError(data.error || 'Gagal menghapus gambar referensi')
        return
      }

      if (target === 'storyboard') {
        setStoryboardReferenceImages((current) => current.filter((image) => image.url !== url))
        setStoryboardReferenceUploadStatus(data.deleted ? 'Image reference storyboard dihapus' : 'Image reference storyboard dihapus dari daftar')
      } else {
        setReferenceImages((current) => current.filter((image) => image.url !== url))
        setReferenceUploadStatus(data.deleted ? 'Gambar referensi dihapus' : 'Gambar referensi dihapus dari daftar')
      }
    } catch {
      setError('Gagal menghapus gambar referensi. Pastikan server sudah berjalan.')
    } finally {
      setDeletingReferenceUrl('')
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setValidationError('')
    setResult(null)

    if (!prompt.trim()) {
      setValidationError('Prompt wajib diisi')
      return
    }

    setLoading(true)

    try {
      const res = await fetch('/api/generate-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: buildImagePrompt(),
          size,
          referenceImageUrl: referenceImageUrl.trim() || '',
          referenceImageUrls: referenceImages.map((image) => image.url),
          generationSettings: generationSettingsPayload(),
        }),
      })

      const data = await res.json()

      if (!res.ok) {
        if (res.status === 401) {
          setAuthenticated(false)
          setLoginError('Sesi habis. Silakan masuk lagi.')
        }
        setError(data.error || 'Gagal generate gambar')
        return
      }

      setResult(data)
      void loadImageHistory()
    } catch {
      setError('Gagal terhubung ke server. Pastikan server sudah berjalan.')
    } finally {
      setLoading(false)
    }
  }



  const addStoryboardScene = () => {
    setStoryboardScenes((current) => [
      ...current,
      { id: `scene-${Date.now()}-${current.length}`, title: `Scene ${current.length + 1}`, description: '' },
    ])
  }

  const updateStoryboardScene = (id: string, field: 'title' | 'description', value: string) => {
    setStoryboardScenes((current) => current.map((scene) => (scene.id === id ? { ...scene, [field]: value } : scene)))
  }

  const removeStoryboardScene = (id: string) => {
    setStoryboardScenes((current) => current.filter((scene) => scene.id !== id))
  }

  const moveStoryboardScene = (id: string, direction: -1 | 1) => {
    setStoryboardScenes((current) => {
      const index = current.findIndex((scene) => scene.id === id)
      const nextIndex = index + direction
      if (index < 0 || nextIndex < 0 || nextIndex >= current.length) return current
      const copy = [...current]
      const [scene] = copy.splice(index, 1)
      copy.splice(nextIndex, 0, scene)
      return copy
    })
  }


  const handleStoryboardStylePresetChange = (value: string) => {
    setStoryboardStylePreset(value)
    const preset = STORYBOARD_STYLE_PRESETS.find((item) => item.value === value)
    if (preset && value !== 'custom') {
      setStoryboardStyle(preset.text)
    }
  }

  const storyboardPayload = () => ({
    script: storyboardScript.trim(),
    generationSettings: generationSettingsPayload(),
    artStyle: storyboardStyle.trim() || DEFAULT_STORYBOARD_STYLE,
    stylePreset: storyboardStylePreset,
    heroSubject: storyboardHeroSubject.trim(),
    mainLocation: storyboardMainLocation.trim(),
    aspectRatio: storyboardAspectRatio,
    conversationLanguage: storyboardConversationLanguage,
    scenes: storyboardScenes
      .map((scene) => ({ title: scene.title.trim(), description: scene.description.trim() }))
      .filter((scene) => scene.description),
    referenceImageUrls: storyboardReferenceImages.map((image) => image.url),
    storyboardFrameUrls: storyboardFrames.map((frame) => frame.imageUrl),
    useTransitionChain,
    stitchInterpolationChain,
  })

  const handleStoryboardPreview = async () => {
    setError('')
    setValidationError('')
    setStoryboardPreview(null)

    if (!storyboardScript.trim() && storyboardScenes.every((scene) => !scene.description.trim())) {
      setValidationError('Script storyboard atau minimal satu scene wajib diisi')
      return
    }

    try {
      const res = await fetch('/api/storyboard-preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(storyboardPayload()),
      })
      const data = await res.json()
      if (!res.ok) {
        setError(data.error || 'Gagal preview storyboard')
        return
      }
      setStoryboardPreview({ panels: data.panels, videoPrompt: data.videoPrompt })
    } catch {
      setError('Gagal preview storyboard. Pastikan server sudah berjalan.')
    }
  }

  const handleStoryboardFrameGenerate = async (panelId?: number) => {
    setError('')
    setValidationError('')
    if (!panelId) setStoryboardFrames([])

    if (!storyboardScript.trim() && storyboardScenes.every((scene) => !scene.description.trim())) {
      setValidationError('Script storyboard atau minimal satu scene wajib diisi')
      return
    }

    if (panelId) {
      setRegeneratingFrameId(panelId)
    } else {
      setLoading(true)
    }
    try {
      const res = await fetch('/api/storyboard-frames', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...storyboardPayload(), panelId, framePromptOverrides }),
      })
      const data = await res.json()
      if (!res.ok) {
        if (res.status === 401) {
          setAuthenticated(false)
          setLoginError('Sesi habis. Silakan masuk lagi.')
        }
        setError(data.error || 'Gagal generate frame storyboard')
        return
      }
      setStoryboardPreview({ panels: data.panels, videoPrompt: data.videoPrompt || '' })
      if (panelId) {
        const nextFrame = data.frames?.[0]
        if (nextFrame) {
          setStoryboardFrames((current) => current.map((frame) => (frame.panelId === panelId ? nextFrame : frame)))
          setFramePromptOverrides((current) => ({ ...current, [panelId]: nextFrame.prompt }))
        }
      } else {
        const frames = data.frames || []
        setStoryboardFrames(frames)
        setFramePromptOverrides(Object.fromEntries(frames.map((frame: StoryboardFrame) => [frame.panelId, frame.prompt])))
      }
    } catch {
      setError('Gagal generate frame storyboard. Pastikan server sudah berjalan.')
    } finally {
      setLoading(false)
      setRegeneratingFrameId(null)
    }
  }

  const handleStoryboardSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setValidationError('')
    setStoryboardResult(null)

    if (!storyboardScript.trim() && storyboardScenes.every((scene) => !scene.description.trim())) {
      setValidationError('Script storyboard atau minimal satu scene wajib diisi')
      return
    }

    setLoading(true)

    try {
      const res = await fetch('/api/storyboard-jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(storyboardPayload()),
      })

      const data = await res.json()

      if (!res.ok) {
        if (res.status === 401) {
          setAuthenticated(false)
          setLoginError('Sesi habis. Silakan masuk lagi.')
        }
        setError(data.error || 'Gagal generate storyboard video')
        return
      }

      setStoryboardJob(data as StoryboardJob)
      setStoryboardPreview({ panels: data.panels, videoPrompt: data.videoPrompt })
      setStoryboardJobId(data.jobId)
    } catch {
      setError('Gagal terhubung ke server. Pastikan server sudah berjalan.')
    } finally {
      setLoading(false)
    }
  }

  if (checkingAuth) {
    return (
      <div className="app-container">
        <div className="loading-indicator">
          <div className="spinner" />
          <p>Memeriksa sesi...</p>
        </div>
      </div>
    )
  }

  if (!authenticated) {
    return (
      <div className="app-container auth-container">
        <header className="app-header">
          <h1>ImageAIgen</h1>
          <p className="subtitle">Generate gambar AI gratis via GrowthCircle + gpt-image-2</p>
        </header>

        <main className="auth-card">
          <h2>Masuk ke ImageAIgen</h2>
          <p className="auth-copy">Masukkan password akses untuk membuka generator gambar.</p>
          <form onSubmit={handleLogin} className="chat-form auth-form">
            <div className="input-group">
              <label htmlFor="password-input">Password akses</label>
              <input
                id="password-input"
                type="password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value)
                  if (loginError) setLoginError('')
                }}
                placeholder="Masukkan password"
                autoFocus
              />
              {loginError && <p className="error-text">{loginError}</p>}
            </div>
            <button type="submit" className="generate-btn" disabled={loggingIn}>
              {loggingIn ? 'Memeriksa...' : 'Masuk'}
            </button>
          </form>
        </main>
      </div>
    )
  }

  return (
    <div className="app-container">
      <header className="app-header">
        <h1>ImageAIgen</h1>
        <p className="subtitle">Generate gambar AI gratis via GrowthCircle + gpt-image-2</p>
      </header>

      <main className="app-main">
        <div className="mode-switch">
          <button type="button" className={mode === 'image' ? 'active' : ''} onClick={() => setMode('image')}>Image Generator</button>
          <button type="button" className={mode === 'storyboard' ? 'active' : ''} onClick={() => setMode('storyboard')}>Storyboard Video</button>
        </div>

        <section className="chat-form settings-panel">
          <div className="scene-editor-header">
            <label>Setting GrowthCircle</label>
            <button type="button" className="download-btn small-btn" onClick={() => setShowSettings((value) => !value)}>
              {showSettings ? 'Tutup Setting' : 'Buka Setting'}
            </button>
          </div>
          {showSettings && (
            <div className="settings-grid">
              <div className="input-group">
                <label htmlFor="settings-base-url">Endpoint API</label>
                <input id="settings-base-url" type="text" value={settingsBaseUrl} onChange={(e) => setSettingsBaseUrl(e.target.value)} placeholder="https://ai.growthcircle.id" />
              </div>
              <div className="input-group">
                <label htmlFor="settings-asset-base-url">Endpoint asset</label>
                <input id="settings-asset-base-url" type="text" value={settingsAssetBaseUrl} onChange={(e) => setSettingsAssetBaseUrl(e.target.value)} placeholder="https://growthcircle.id" />
              </div>
              <div className="input-group">
                <label htmlFor="settings-api-key">API key</label>
                <input id="settings-api-key" type="password" value={settingsApiKey} onChange={(e) => setSettingsApiKey(e.target.value)} placeholder="Kosongkan untuk pakai .env server" autoComplete="off" />
              </div>
              <div className="input-group">
                <label htmlFor="settings-image-model">Model image</label>
                <input id="settings-image-model" type="text" value={settingsImageModel} onChange={(e) => setSettingsImageModel(e.target.value)} placeholder="gpt-image-2" />
              </div>
              <div className="input-group">
                <label htmlFor="settings-video-model">Model video</label>
                <input id="settings-video-model" type="text" value={settingsVideoModel} onChange={(e) => setSettingsVideoModel(e.target.value)} placeholder="doubao-seedance-1-5-pro" />
              </div>
              <p className="upload-meta">Kosongkan field setting untuk memakai konfigurasi server/.env. Nilai API key tidak ditampilkan ulang setelah refresh halaman.</p>
            </div>
          )}
        </section>

        {mode === 'image' ? (
        <form onSubmit={handleSubmit} className="chat-form">
          <div className="input-group">
            <label htmlFor="prompt-input">Deskripsikan gambar yang ingin dibuat</label>
            <textarea
              id="prompt-input"
              value={prompt}
              onChange={(e) => {
                setPrompt(e.target.value)
                if (validationError) setValidationError('')
              }}
              placeholder="Contoh: Poster kucing futuristik dengan latar neon"
              rows={3}
            />
            {validationError && <p className="error-text">{validationError}</p>}
          </div>

          <div className="input-row">
            <div className="input-group half">
              <label htmlFor="size-select">Rasio gambar</label>
              <select id="size-select" value={size} onChange={(e) => setSize(e.target.value)}>
                {ALLOWED_SIZES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>

            <div className="input-group half">
              <label htmlFor="reference-input">URL gambar referensi (opsional)</label>
              <input
                id="reference-input"
                type="text"
                value={referenceImageUrl}
                onChange={(e) => {
                  setReferenceImageUrl(e.target.value)
                  setReferenceUploadStatus('')
                }}
                placeholder="https://example.com/reference.png"
              />
            </div>
          </div>

          <div className="input-row">
            <div className="input-group half">
              <label htmlFor="image-style-preset">Style preset gambar</label>
              <select id="image-style-preset" value={imageStylePreset} onChange={(e) => handleImageStylePresetChange(e.target.value)}>
                {STORYBOARD_STYLE_PRESETS.map((preset) => (
                  <option key={preset.value} value={preset.value}>{preset.label}</option>
                ))}
              </select>
            </div>
            <div className="input-group half">
              <label htmlFor="image-art-style">Art style gambar</label>
              <input id="image-art-style" type="text" value={imageArtStyle} onChange={(e) => setImageArtStyle(e.target.value)} />
            </div>
          </div>

          <div className="input-row">
            <div className="input-group half">
              <label htmlFor="image-hero-subject">Karakter/Subjek utama gambar</label>
              <input
                id="image-hero-subject"
                type="text"
                value={imageHeroSubject}
                onChange={(e) => setImageHeroSubject(e.target.value)}
                placeholder="Contoh: Dokter hewan perempuan memakai jas putih dan kucing oranye"
              />
            </div>
            <div className="input-group half">
              <label htmlFor="image-main-location">Lokasi utama gambar</label>
              <input
                id="image-main-location"
                type="text"
                value={imageMainLocation}
                onChange={(e) => setImageMainLocation(e.target.value)}
                placeholder="Contoh: Klinik hewan modern dengan meja pemeriksaan"
              />
            </div>
          </div>

          <div className="input-group upload-group">
            <label htmlFor="reference-upload">Upload gambar referensi (PNG/JPEG)</label>
            <input
              id="reference-upload"
              type="file"
              accept="image/png,image/jpeg"
              multiple
              onChange={(e) => handleReferenceUpload(e.target.files, 'image')}
              disabled={uploadingReference || loading}
            />
            <div className="upload-meta">
              {uploadingReference && <span>Uploading...</span>}
              {referenceUploadStatus && <span className="success-text">{referenceUploadStatus}</span>}
            </div>
            {referenceImages.length > 0 && (
              <ul className="reference-list">
                {referenceImages.map((image) => (
                  <li key={image.url}>
                    <span>{image.name}</span>
                    <button
                      type="button"
                      onClick={() => handleDeleteReference(image.url)}
                      disabled={deletingReferenceUrl === image.url || loading}
                    >
                      {deletingReferenceUrl === image.url ? 'Menghapus...' : 'Hapus'}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="input-group reference-collection-group">
            <div className="scene-editor-header">
              <label>Koleksi foto reference</label>
              <div className="section-actions">
                <button type="button" className="download-btn small-btn" onClick={loadReferenceCollection} disabled={loadingReferenceCollection || loading}>
                  {loadingReferenceCollection ? 'Memuat...' : 'Refresh Koleksi Reference'}
                </button>
                {showReferenceCollection && (
                  <button type="button" className="download-btn small-btn" onClick={() => { setShowReferenceCollection(false); setReferenceCollection([]); setReferenceCollectionStatus('') }}>
                    Tutup Koleksi Reference
                  </button>
                )}
              </div>
            </div>
            <p className="upload-meta">Pilih ulang foto reference yang sudah pernah diupload tanpa upload lagi.</p>
            {showReferenceCollection && referenceCollectionStatus && <p className="upload-meta success-text">{referenceCollectionStatus}</p>}
            {showReferenceCollection && referenceCollection.length > 0 && (
              <ul className="reference-list">
                {referenceCollection.map((image) => (
                  <li key={image.url}>
                    <img className="reference-thumb" src={image.url} alt={`Preview ${image.name}`} loading="lazy" />
                    <span>{image.name}</span>
                    <button type="button" onClick={() => useReferenceFromCollection(image)} disabled={loading || referenceImages.some((item) => item.url === image.url)}>
                      {referenceImages.some((item) => item.url === image.url) ? 'Dipakai' : 'Gunakan'}
                    </button>
                    <button type="button" onClick={() => deleteReferenceFromCollection(image)} disabled={loading || deletingReferenceUrl === image.url}>
                      {deletingReferenceUrl === image.url ? 'Menghapus...' : 'Hapus'}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <button type="submit" className="generate-btn" disabled={loading || uploadingReference}>
            {loading ? '⏳ Generating...' : '✨ Generate Image'}
          </button>
        </form>
        ) : (
          <form onSubmit={handleStoryboardSubmit} className="chat-form storyboard-form">
            <div className="input-group">
              <label htmlFor="storyboard-script">Script storyboard</label>
              <textarea
                id="storyboard-script"
                value={storyboardScript}
                onChange={(e) => {
                  setStoryboardScript(e.target.value)
                  if (validationError) setValidationError('')
                }}
                placeholder="Contoh: Dokter hewan membuka klinik, memeriksa kucing, lalu pemilik membawa pulang kucing sehat."
                rows={5}
              />
              {validationError && <p className="error-text">{validationError}</p>}
            </div>
            <div className="input-group upload-group storyboard-reference-group">
              <label htmlFor="storyboard-reference-upload">Upload image reference storyboard (PNG/JPEG)</label>
              <input
                id="storyboard-reference-upload"
                type="file"
                accept="image/png,image/jpeg"
                multiple
                onChange={(e) => handleReferenceUpload(e.target.files, 'storyboard')}
                disabled={uploadingReference || loading}
              />
              <div className="upload-meta">
                <span>Opsional: gunakan gambar karakter, lokasi, gaya visual, atau moodboard agar prompt storyboard lebih sesuai keinginan.</span>
                {uploadingReference && <span>Uploading...</span>}
                {storyboardReferenceUploadStatus && <span className="success-text">{storyboardReferenceUploadStatus}</span>}
              </div>
              {storyboardReferenceImages.length > 0 && (
                <ul className="reference-list storyboard-reference-list">
                  {storyboardReferenceImages.map((image) => (
                    <li key={image.url}>
                      <span>{image.name}</span>
                      <button
                        type="button"
                        onClick={() => handleDeleteReference(image.url, 'storyboard')}
                        disabled={deletingReferenceUrl === image.url || loading}
                      >
                        {deletingReferenceUrl === image.url ? 'Menghapus...' : 'Hapus'}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="input-group reference-collection-group storyboard-reference-collection-group">
              <div className="scene-editor-header">
                <label>Koleksi foto reference storyboard</label>
                <div className="section-actions">
                  <button type="button" className="download-btn small-btn" onClick={loadReferenceCollection} disabled={loadingReferenceCollection || loading}>
                    {loadingReferenceCollection ? 'Memuat...' : 'Refresh Koleksi Reference Storyboard'}
                  </button>
                  {showReferenceCollection && (
                    <button type="button" className="download-btn small-btn" onClick={() => { setShowReferenceCollection(false); setReferenceCollection([]); setReferenceCollectionStatus('') }}>
                      Tutup Koleksi Reference Storyboard
                    </button>
                  )}
                </div>
              </div>
              <p className="upload-meta">Pilih ulang foto reference yang sudah pernah diupload untuk storyboard tanpa upload lagi.</p>
              {showReferenceCollection && referenceCollectionStatus && <p className="upload-meta success-text">{referenceCollectionStatus}</p>}
              {showReferenceCollection && referenceCollection.length > 0 && (
                <ul className="reference-list storyboard-reference-list">
                  {referenceCollection.map((image) => (
                    <li key={image.url}>
                      <img className="reference-thumb" src={image.url} alt={`Preview ${image.name}`} loading="lazy" />
                      <span>{image.name}</span>
                      <button type="button" onClick={() => useReferenceFromCollection(image, 'storyboard')} disabled={loading || storyboardReferenceImages.some((item) => item.url === image.url)}>
                        {storyboardReferenceImages.some((item) => item.url === image.url) ? 'Dipakai' : 'Gunakan'}
                      </button>
                      <button type="button" onClick={() => deleteReferenceFromCollection(image)} disabled={loading || deletingReferenceUrl === image.url}>
                        {deletingReferenceUrl === image.url ? 'Menghapus...' : 'Hapus'}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="input-group scene-editor">
              <div className="scene-editor-header">
                <label>Multi-scene editor</label>
                <button type="button" className="download-btn" onClick={addStoryboardScene}>Tambah Scene</button>
              </div>
              {storyboardScenes.length === 0 && <p className="upload-meta">Opsional: buat scene manual untuk mengatur panel satu per satu.</p>}
              {storyboardScenes.map((scene, index) => (
                <div className="scene-item" data-testid={`scene-item-${index}`} key={scene.id}>
                  <div className="scene-item-header">
                    <strong>Scene {index + 1}</strong>
                    <div className="scene-actions">
                      <button type="button" onClick={() => moveStoryboardScene(scene.id, -1)} disabled={index === 0}>Naik</button>
                      <button type="button" onClick={() => moveStoryboardScene(scene.id, 1)} disabled={index === storyboardScenes.length - 1}>Turun</button>
                      <button type="button" onClick={() => removeStoryboardScene(scene.id)}>Hapus Scene</button>
                    </div>
                  </div>
                  <label className="scene-title-field">
                    Judul scene
                    <input
                      type="text"
                      value={scene.title}
                      onChange={(e) => updateStoryboardScene(scene.id, 'title', e.target.value)}
                    />
                  </label>
                  <label className="scene-description-field">
                    Deskripsi scene
                    <textarea
                      value={scene.description}
                      onChange={(e) => updateStoryboardScene(scene.id, 'description', e.target.value)}
                      rows={3}
                    />
                  </label>
                </div>
              ))}
            </div>

            <div className="input-row">
              <div className="input-group half">
                <label htmlFor="storyboard-style-preset">Style preset storyboard</label>
                <select id="storyboard-style-preset" value={storyboardStylePreset} onChange={(e) => handleStoryboardStylePresetChange(e.target.value)}>
                  {STORYBOARD_STYLE_PRESETS.map((preset) => (
                    <option key={preset.value} value={preset.value}>{preset.label}</option>
                  ))}
                </select>
              </div>
              <div className="input-group half">
                <label htmlFor="storyboard-style">Art style storyboard</label>
                <input id="storyboard-style" type="text" value={storyboardStyle} onChange={(e) => setStoryboardStyle(e.target.value)} />
              </div>
            </div>
            <div className="input-row">
              <div className="input-group half">
                <label htmlFor="storyboard-hero-subject">Karakter/Subjek utama</label>
                <input
                  id="storyboard-hero-subject"
                  type="text"
                  value={storyboardHeroSubject}
                  onChange={(e) => setStoryboardHeroSubject(e.target.value)}
                  placeholder="Contoh: Dokter hewan perempuan memakai jas putih dan stetoskop biru"
                />
              </div>
              <div className="input-group half">
                <label htmlFor="storyboard-main-location">Lokasi utama</label>
                <input
                  id="storyboard-main-location"
                  type="text"
                  value={storyboardMainLocation}
                  onChange={(e) => setStoryboardMainLocation(e.target.value)}
                  placeholder="Contoh: Klinik hewan modern dengan meja pemeriksaan"
                />
              </div>
            </div>
            <div className="input-row">
              <div className="input-group half">
                <label htmlFor="storyboard-ratio">Rasio video</label>
                <select id="storyboard-ratio" value={storyboardAspectRatio} onChange={(e) => setStoryboardAspectRatio(e.target.value)}>
                  <option value="16:9">16:9</option>
                  <option value="9:16">9:16</option>
                  <option value="1:1">1:1</option>
                </select>
              </div>
              <div className="input-group half">
                <label htmlFor="storyboard-conversation-language">Bahasa percakapan</label>
                <select id="storyboard-conversation-language" value={storyboardConversationLanguage} onChange={(e) => setStoryboardConversationLanguage(e.target.value)}>
                  <option value="id">Bahasa Indonesia</option>
                  <option value="en">English</option>
                  <option value="mixed">Indonesia + English natural</option>
                </select>
              </div>
            </div>
            <div className="input-group transition-chain-toggle">
              <label htmlFor="transition-chain-prompt" className="checkbox-label">
                <input
                  id="transition-chain-prompt"
                  type="checkbox"
                  checked={useTransitionChain}
                  onChange={(e) => setUseTransitionChain(e.target.checked)}
                />
                Transition-chain prompt
              </label>
              <p className="upload-meta">Gunakan struktur Opening → Transition antar scene → Closing agar video lebih sinematik dan urutan scene lebih jelas.</p>
              <label htmlFor="stitch-interpolation-chain" className="checkbox-label">
                <input
                  id="stitch-interpolation-chain"
                  type="checkbox"
                  checked={stitchInterpolationChain}
                  onChange={(e) => {
                    setStitchInterpolationChain(e.target.checked)
                    if (e.target.checked) setUseTransitionChain(true)
                  }}
                />
                Generate clips + stitch with ffmpeg
              </label>
              <p className="upload-meta">Membuat clip video per transisi scene lalu menggabungkannya menjadi satu video. Wajib generate frame storyboard minimal 2 frame dulu.</p>
            </div>
            {storyboardReferenceImages.length > 0 && <p className="upload-meta">Menggunakan {storyboardReferenceImages.length} image reference storyboard yang sudah diupload.</p>}
            <button type="button" className="download-btn" onClick={handleStoryboardPreview} disabled={loading || uploadingReference}>
              Preview Panel Storyboard
            </button>
            <button type="button" className="download-btn" onClick={() => handleStoryboardFrameGenerate()} disabled={loading || uploadingReference}>
              Generate Frame Storyboard
            </button>
            <button type="submit" className="generate-btn" disabled={loading || uploadingReference || Boolean(storyboardJobId)}>
              {storyboardJobId ? '⏳ Video sedang diproses...' : '🎬 Generate Storyboard Video'}
            </button>
          </form>
        )}

        {mode === 'image' && (
          <section className="result-card gallery-history-card">
            <div className="result-header">
              <h2>Image Gallery History</h2>
              <div className="section-actions">
                <button type="button" className="download-btn small-btn" onClick={loadImageHistory} disabled={loadingImageHistory}>
                  {loadingImageHistory ? 'Loading...' : 'Refresh Image History'}
                </button>
                {showImageHistory && (
                  <button type="button" className="download-btn small-btn" onClick={() => { setShowImageHistory(false); setImageHistory([]); setImageHistoryStatus('') }}>
                    Tutup Image History
                  </button>
                )}
              </div>
            </div>
            <p className="upload-meta">Riwayat gambar yang sudah selesai. Load image prompt untuk edit ulang prompt, rasio, dan reference.</p>
            {showImageHistory && imageHistoryStatus && <p className="success-text">{imageHistoryStatus}</p>}
            {showImageHistory && (imageHistory.length === 0 ? (
              <p className="upload-meta">Belum ada image gallery history.</p>
            ) : (
              <div className="image-history-grid">
                {imageHistory.map((item) => (
                  <article key={item.id} className="image-history-item">
                    <img src={item.imageUrl} alt={`History image ${item.title}`} />
                    <div className="history-content">
                      <strong>{item.title}</strong>
                      <p className="upload-meta">{new Date(item.createdAt).toLocaleString()} • {item.size} • Task: {item.taskId}</p>
                      <div className="result-actions history-actions">
                        <a className="download-btn small-btn" href={`/api/download-image?url=${encodeURIComponent(item.imageUrl)}`}>⬇ Download Gambar</a>
                        <button type="button" className="download-btn small-btn" onClick={() => restoreImageHistoryItem(item)}>Load Image Prompt</button>
                        <button type="button" className="download-btn small-btn danger-btn" onClick={() => deleteImageHistory(item.id)}>Hapus History</button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            ))}
          </section>
        )}

        {mode === 'storyboard' && (
          <section className="result-card gallery-history-card">
            <div className="result-header">
              <h2>Gallery History</h2>
              <div className="section-actions">
                <button type="button" className="download-btn small-btn" onClick={loadStoryboardHistory} disabled={loadingHistory}>
                  {loadingHistory ? 'Loading...' : 'Refresh History'}
                </button>
                {showStoryboardHistory && (
                  <button type="button" className="download-btn small-btn" onClick={() => { setShowStoryboardHistory(false); setStoryboardHistory([]); setHistoryStatus('') }}>
                    Tutup History Storyboard
                  </button>
                )}
              </div>
            </div>
            <p className="upload-meta">Riwayat storyboard video yang sudah selesai. Load project untuk melanjutkan/edit ulang workflow produksi.</p>
            {showStoryboardHistory && historyStatus && <p className="success-text">{historyStatus}</p>}
            {showStoryboardHistory && (storyboardHistory.length === 0 ? (
              <p className="upload-meta">Belum ada history storyboard video.</p>
            ) : (
              <div className="history-grid">
                {storyboardHistory.map((item) => (
                  <article key={item.id} className="history-item">
                    <div className="history-video-thumb">
                      {item.videoUrl ? <video src={item.videoUrl} controls /> : <div className="empty-thumb">No video</div>}
                    </div>
                    <div className="history-content">
                      <strong>{item.title}</strong>
                      <p className="upload-meta">{new Date(item.createdAt).toLocaleString()} • {item.aspectRatio} • {item.panelCount} panel</p>
                      <p className="upload-meta">Model: {item.model || '-'} • Task: {item.taskId || item.jobId}</p>
                      <div className="result-actions history-actions">
                        {item.videoUrl && <a className="download-btn small-btn" href={`/api/download-video?url=${encodeURIComponent(item.videoUrl)}`}>⬇ Download Video</a>}
                        <button type="button" className="download-btn small-btn" onClick={() => restoreStoryboardHistoryItem(item)}>Load Project</button>
                        <button type="button" className="download-btn small-btn danger-btn" onClick={() => deleteStoryboardHistory(item.id)}>Hapus History</button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            ))}
          </section>
        )}

        {error && (
          <div className="error-banner">
            <p>{error}</p>
          </div>
        )}

        {loading && (
          <div className="loading-indicator">
            <div className="spinner" />
            <p>Mengirim ke GrowthCircle & menunggu hasil...</p>
          </div>
        )}



        {storyboardJob && (
          <div className="result-card progress-card">
            <div className="result-header">
              <h2>Progress Storyboard</h2>
              <span className="task-id">{storyboardJob.status}</span>
            </div>
            <div className="progress-wrap">
              <div className="progress-bar" style={{ width: `${storyboardJob.progress}%` }} />
            </div>
            <p className="result-prompt">{storyboardJob.message} ({storyboardJob.progress}%)</p>
          </div>
        )}

        {storyboardFrames.length > 0 && !storyboardResult && (
          <div className="result-card">
            <div className="result-header">
              <h2>Frame Storyboard</h2>
              <span className="task-id">{storyboardFrames.length} frame</span>
            </div>
            <div className="storyboard-frame-grid">
              {storyboardFrames.map((frame) => (
                <article key={`${frame.panelId}-${frame.taskId}`} className="storyboard-frame-card">
                  <img src={frame.imageUrl} alt={`Frame storyboard ${frame.title}`} />
                  <strong>{frame.title}</strong>
                  <p>{frame.description}</p>
                  <span className="task-id">{frame.taskId}</span>
                  <label className="frame-prompt-editor">
                    Edit prompt frame {frame.title}
                    <textarea
                      value={framePromptOverrides[frame.panelId] ?? frame.prompt}
                      onChange={(e) => setFramePromptOverrides((current) => ({ ...current, [frame.panelId]: e.target.value }))}
                      rows={4}
                    />
                  </label>
                  <div className="result-actions frame-actions">
                    <a className="download-btn small-btn" href={`/api/download-image?url=${encodeURIComponent(frame.imageUrl)}`}>⬇ Download Frame {frame.title}</a>
                    <button
                      type="button"
                      className="download-btn small-btn"
                      onClick={() => handleStoryboardFrameGenerate(frame.panelId)}
                      disabled={loading || regeneratingFrameId === frame.panelId}
                    >
                      {regeneratingFrameId === frame.panelId ? 'Regenerating...' : `Regenerate Frame ${frame.title}`}
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </div>
        )}

        {storyboardPreview && !storyboardResult && storyboardFrames.length === 0 && (
          <div className="result-card">
            <div className="result-header">
              <h2>Preview Panel Storyboard</h2>
              <span className="task-id">{storyboardPreview.panels.length} panel</span>
            </div>
            <div className="storyboard-panels">
              {storyboardPreview.panels.map((panel) => (
                <article key={panel.id}>
                  <strong>{panel.title}</strong>
                  <p>{panel.description}</p>
                </article>
              ))}
            </div>
            <p className="result-prompt">{storyboardPreview.videoPrompt}</p>
          </div>
        )}


        {storyboardResult && (
          <div className="result-card">
            <div className="result-header">
              <h2>Hasil Storyboard Video</h2>
              <span className="task-id">{storyboardResult.taskId}</span>
            </div>
            <div className="result-image-wrapper">
              <video src={storyboardResult.videoUrl} className="result-image" controls />
            </div>
            <div className="result-actions">
              <a className="download-btn" href={`/api/download-video?url=${encodeURIComponent(storyboardResult.videoUrl)}`}>⬇ Download Video</a>
            </div>
            <p className="result-prompt">Model: {storyboardResult.model}</p>
            <div className="storyboard-panels">
              {storyboardResult.panels.map((panel) => (
                <article key={panel.id}>
                  <strong>{panel.title}</strong>
                  <p>{panel.description}</p>
                </article>
              ))}
            </div>
          </div>
        )}

        {result && (
          <div className="result-card">
            <div className="result-header">
              <h2>Hasil Generate</h2>
              <span className="task-id">{result.taskId}</span>
            </div>
            <div className="result-image-wrapper">
              <img
                src={result.imageUrl}
                alt="Hasil generate dari AI"
                className="result-image"
              />
            </div>
            <div className="result-actions">
              <a
                className="download-btn"
                href={`/api/download-image?url=${encodeURIComponent(result.imageUrl)}`}
              >
                ⬇ Download Gambar
              </a>
            </div>
            <p className="result-prompt">{result.prompt}</p>
          </div>
        )}
      </main>
    </div>
  )
}

export default App
