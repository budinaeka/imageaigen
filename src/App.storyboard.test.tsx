import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import App from './App'

describe('App storyboard mode', () => {
  it('can close storyboard reference collection and storyboard gallery history after loading', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ authenticated: true }) })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          items: [{ url: '/uploads/references/reference-story-close.png', name: 'reference-story-close.png' }],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          items: [{
            id: 'story_hist_1',
            jobId: 'story_hist_1',
            title: 'Storyboard kucing pulih',
            createdAt: '2026-05-11T10:00:00.000Z',
            taskId: 'vidtask_history',
            videoUrl: 'https://growthcircle.id/api/assets/videos/history.mp4',
            model: 'doubao-seedance-1-5-pro',
            status: 'completed',
            script: 'Dokter memeriksa kucing.',
            artStyle: 'warm educational explainer',
            stylePreset: 'custom',
            heroSubject: '',
            mainLocation: '',
            aspectRatio: '16:9',
            panelCount: 1,
            referenceImageUrls: [],
            storyboardFrameUrls: [],
            useTransitionChain: false,
            stitchInterpolationChain: false,
            panels: [],
          }],
        }),
      })

    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()
    render(<App />)

    await user.click(await screen.findByRole('button', { name: /storyboard video/i }))
    await user.click(screen.getByRole('button', { name: /refresh koleksi reference storyboard/i }))
    expect(await screen.findByText(/reference-story-close\.png/i)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /tutup koleksi reference storyboard/i }))
    expect(screen.queryByText(/reference-story-close\.png/i)).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /^refresh history$/i }))
    expect(await screen.findByText(/storyboard kucing pulih/i)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /tutup history storyboard/i }))
    expect(screen.queryByText(/storyboard kucing pulih/i)).not.toBeInTheDocument()
  })

  it('loads storyboard gallery history and can restore a saved item', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ authenticated: true }) })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          items: [
            {
              id: 'story_saved',
              jobId: 'story_saved',
              title: 'Kucing pulih setelah pemeriksaan',
              createdAt: '2026-05-09T10:00:00.000Z',
              taskId: 'vidtask_saved',
              videoUrl: 'https://growthcircle.id/api/assets/videos/saved.mp4',
              model: 'doubao-seedance-1-5-pro',
              status: 'completed',
              script: 'Dokter hewan memeriksa kucing lalu kucing pulih.',
              artStyle: 'warm educational explainer',
              stylePreset: 'warm-educational-explainer',
              heroSubject: 'Dokter hewan perempuan',
              mainLocation: 'Klinik hewan modern',
              aspectRatio: '16:9',
              panelCount: 3,
              useTransitionChain: true,
              stitchInterpolationChain: false,
              referenceImageUrls: ['/uploads/references/ref.png'],
              storyboardFrameUrls: ['https://growthcircle.id/api/assets/images/frame-1.png'],
              panels: [{ id: 1, title: 'Scene 1', description: 'Pemeriksaan kucing', prompt: 'prompt 1' }],
            },
          ],
        }),
      })

    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()
    render(<App />)

    await user.click(await screen.findByRole('button', { name: /storyboard video/i }))
    await user.click(screen.getByRole('button', { name: /refresh history/i }))
    expect(fetchMock).toHaveBeenNthCalledWith(2, '/api/storyboard-history')
    expect(await screen.findByRole('heading', { name: /gallery history/i })).toBeInTheDocument()
    expect(screen.getByText(/kucing pulih setelah pemeriksaan/i)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /download video/i })).toHaveAttribute(
      'href',
      '/api/download-video?url=https%3A%2F%2Fgrowthcircle.id%2Fapi%2Fassets%2Fvideos%2Fsaved.mp4',
    )

    await user.click(screen.getByRole('button', { name: /load project/i }))
    expect(screen.getByLabelText(/script storyboard/i)).toHaveValue('Dokter hewan memeriksa kucing lalu kucing pulih.')
    expect(screen.getByLabelText(/transition-chain prompt/i)).toBeChecked()
    expect(screen.getByLabelText(/karakter\/subjek utama/i)).toHaveValue('Dokter hewan perempuan')
    expect(screen.getByText(/pemeriksaan kucing/i)).toBeInTheDocument()
  })

  it('previews panels, starts async storyboard job, polls progress, and uses backend video download', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ authenticated: true }) })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          panels: [{ id: 1, title: 'Panel 1', description: 'Opening clinic scene', prompt: 'Opening prompt' }],
          videoPrompt: 'Storyboard sequence preview',
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          jobId: 'story_123',
          status: 'running',
          progress: 15,
          message: 'Mengirim storyboard video ke GrowthCircle...',
          panels: [{ id: 1, title: 'Panel 1', description: 'Opening clinic scene', prompt: 'Opening prompt' }],
          videoPrompt: 'Storyboard sequence preview',
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          jobId: 'story_123',
          status: 'completed',
          progress: 100,
          message: 'Video storyboard selesai.',
          panels: [{ id: 1, title: 'Panel 1', description: 'Opening clinic scene', prompt: 'Opening prompt' }],
          videoPrompt: 'Storyboard sequence preview',
          result: {
            panels: [{ id: 1, title: 'Panel 1', description: 'Opening clinic scene', prompt: 'Opening prompt' }],
            videoUrl: 'https://growthcircle.id/api/assets/videos/storyboard.mp4',
            taskId: 'vidtask_123',
            status: 'completed',
            model: 'doubao-seedance-1-5-pro',
          },
        }),
      })

    vi.stubGlobal('fetch', fetchMock)

    const user = userEvent.setup()
    render(<App />)

    await user.click(await screen.findByRole('button', { name: /storyboard video/i }))
    await user.type(screen.getByLabelText(/script storyboard/i), 'A veterinarian opens the clinic. A cat recovers happily.')
    await user.click(screen.getByRole('button', { name: /preview panel storyboard/i }))

    expect(fetchMock).toHaveBeenNthCalledWith(2, '/api/storyboard-preview', expect.objectContaining({ method: 'POST' }))
    expect(await screen.findByText(/opening clinic scene/i)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /generate storyboard video/i }))
    expect(fetchMock).toHaveBeenNthCalledWith(3, '/api/storyboard-jobs', expect.objectContaining({ method: 'POST' }))

    await waitFor(() => {
      expect(fetchMock).toHaveBeenNthCalledWith(4, '/api/storyboard-jobs/story_123')
    })

    expect(await screen.findByText(/vidtask_123/i)).toBeInTheDocument()
    expect(screen.getByText(/doubao-seedance-1-5-pro/i)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /download video/i })).toHaveAttribute(
      'href',
      '/api/download-video?url=https%3A%2F%2Fgrowthcircle.id%2Fapi%2Fassets%2Fvideos%2Fstoryboard.mp4',
    )
  })

  it('previews transition-chain prompt and sends transition-chain flag to video job', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ authenticated: true }) })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          panels: [
            { id: 1, title: 'Scene 1', description: 'Opening clinic', prompt: 'prompt 1' },
            { id: 2, title: 'Scene 2', description: 'Cat exam', prompt: 'prompt 2' },
          ],
          videoPrompt: 'Transition-chain storyboard video\nTransition 1, Scene 1 → Scene 2: camera movement.',
          useTransitionChain: true,
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          jobId: 'story_transition',
          status: 'running',
          progress: 15,
          message: 'Mengirim storyboard video ke GrowthCircle...',
          panels: [],
          videoPrompt: 'Transition-chain storyboard video',
        }),
      })

    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()
    render(<App />)

    await user.click(await screen.findByRole('button', { name: /storyboard video/i }))
    await user.type(screen.getByLabelText(/script storyboard/i), 'Dokter membuka klinik. Kucing diperiksa.')
    await user.click(screen.getByLabelText(/transition-chain prompt/i))
    await user.click(screen.getByRole('button', { name: /preview panel storyboard/i }))

    expect(await screen.findByText(/transition-chain storyboard video/i)).toBeInTheDocument()
    expect(screen.getByText(/transition 1/i)).toBeInTheDocument()
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toMatchObject({ useTransitionChain: true })

    await user.click(screen.getByRole('button', { name: /generate storyboard video/i }))
    expect(JSON.parse(fetchMock.mock.calls[2][1].body)).toMatchObject({ useTransitionChain: true })
  })

  it('replaces panel count input with conversation language and sends Indonesian by default', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ authenticated: true }) })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          panels: [{ id: 1, title: 'Panel 1', description: 'Adegan pembuka', prompt: 'prompt' }],
          videoPrompt: 'Prompt video storyboard berbahasa Indonesia',
        }),
      })

    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()
    render(<App />)

    await user.click(await screen.findByRole('button', { name: /storyboard video/i }))
    expect(screen.queryByLabelText(/jumlah panel/i)).not.toBeInTheDocument()
    expect(screen.getByLabelText(/bahasa percakapan/i)).toHaveValue('id')

    await user.type(screen.getByLabelText(/script storyboard/i), 'Dokter hewan menyapa pemilik kucing.')
    await user.click(screen.getByRole('button', { name: /preview panel storyboard/i }))

    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toMatchObject({ conversationLanguage: 'id' })
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).not.toHaveProperty('panelCount')
  })

  it('shows style preset, hero subject, main location, and generates storyboard frame images', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ authenticated: true }) })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          panels: [{ id: 1, title: 'Pembukaan', description: 'Dokter menyambut kucing', prompt: 'prompt' }],
          frames: [{ panelId: 1, title: 'Pembukaan', imageUrl: 'https://growthcircle.id/api/assets/images/frame.png', taskId: 'imgtask_1', status: 'completed', prompt: 'prompt' }],
        }),
      })

    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()
    render(<App />)

    await user.click(await screen.findByRole('button', { name: /storyboard video/i }))
    await user.type(screen.getByLabelText(/script storyboard/i), 'Dokter hewan memeriksa kucing.')
    await user.selectOptions(screen.getByLabelText(/style preset storyboard/i), 'veterinary-clinic-documentary')
    await user.type(screen.getByLabelText(/karakter\/subjek utama/i), 'Dokter hewan perempuan memakai jas putih.')
    await user.type(screen.getByLabelText(/lokasi utama/i), 'Klinik hewan modern.')
    await user.click(screen.getByRole('button', { name: /generate frame storyboard/i }))

    const frameCall = fetchMock.mock.calls[1]
    expect(frameCall[0]).toBe('/api/storyboard-frames')
    expect(JSON.parse(frameCall[1].body)).toMatchObject({
      stylePreset: 'veterinary-clinic-documentary',
      heroSubject: 'Dokter hewan perempuan memakai jas putih.',
      mainLocation: 'Klinik hewan modern.',
    })
    expect(await screen.findByRole('heading', { name: /frame storyboard/i })).toBeInTheDocument()
    expect(screen.getByAltText(/frame storyboard pembukaan/i)).toHaveAttribute('src', 'https://growthcircle.id/api/assets/images/frame.png')
    expect(screen.getByRole('link', { name: /download frame pembukaan/i })).toHaveAttribute(
      'href',
      '/api/download-image?url=https%3A%2F%2Fgrowthcircle.id%2Fapi%2Fassets%2Fimages%2Fframe.png',
    )
  })

  it('edits a scene frame prompt before regenerating that frame', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ authenticated: true }) })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          panels: [{ id: 1, title: 'Scene 1', description: 'Opening', prompt: 'original prompt' }],
          frames: [{ panelId: 1, title: 'Scene 1', description: 'Opening', imageUrl: 'https://growthcircle.id/api/assets/images/frame-1.png', taskId: 'imgtask_1', status: 'completed', prompt: 'original prompt' }],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          panels: [{ id: 1, title: 'Scene 1', description: 'Opening revised', prompt: 'edited prompt from api' }],
          frames: [{ panelId: 1, title: 'Scene 1', description: 'Opening revised', imageUrl: 'https://growthcircle.id/api/assets/images/frame-1b.png', taskId: 'imgtask_1b', status: 'completed', prompt: 'edited prompt from api' }],
        }),
      })

    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()
    render(<App />)

    await user.click(await screen.findByRole('button', { name: /storyboard video/i }))
    await user.type(screen.getByLabelText(/script storyboard/i), 'Dokter memeriksa kucing.')
    await user.click(screen.getByRole('button', { name: /generate frame storyboard/i }))
    const promptEditor = await screen.findByLabelText(/edit prompt frame scene 1/i)
    await user.clear(promptEditor)
    await user.type(promptEditor, 'Edited prompt: close-up veterinary examination with calm cat and blue gloves.')
    await user.click(screen.getByRole('button', { name: /regenerate frame scene 1/i }))

    const regenerateCall = fetchMock.mock.calls[2]
    expect(regenerateCall[0]).toBe('/api/storyboard-frames')
    expect(JSON.parse(regenerateCall[1].body)).toMatchObject({
      panelId: 1,
      framePromptOverrides: {
        1: 'Edited prompt: close-up veterinary examination with calm cat and blue gloves.',
      },
    })
    expect(await screen.findByAltText(/frame storyboard scene 1/i)).toHaveAttribute('src', 'https://growthcircle.id/api/assets/images/frame-1b.png')
  })

  it('regenerates a single scene frame and sends frame urls as references for video generation', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ authenticated: true }) })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          panels: [
            { id: 1, title: 'Scene 1', description: 'Opening', prompt: 'prompt 1' },
            { id: 2, title: 'Scene 2', description: 'Exam', prompt: 'prompt 2' },
          ],
          frames: [
            { panelId: 1, title: 'Scene 1', description: 'Opening', imageUrl: 'https://growthcircle.id/api/assets/images/frame-1.png', taskId: 'imgtask_1', status: 'completed', prompt: 'prompt 1' },
            { panelId: 2, title: 'Scene 2', description: 'Exam', imageUrl: 'https://growthcircle.id/api/assets/images/frame-2.png', taskId: 'imgtask_2', status: 'completed', prompt: 'prompt 2' },
          ],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          panels: [{ id: 2, title: 'Scene 2', description: 'Exam revised', prompt: 'prompt 2 revised' }],
          frames: [
            { panelId: 2, title: 'Scene 2', description: 'Exam revised', imageUrl: 'https://growthcircle.id/api/assets/images/frame-2b.png', taskId: 'imgtask_2b', status: 'completed', prompt: 'prompt 2 revised' },
          ],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          jobId: 'story_frames',
          status: 'running',
          progress: 15,
          message: 'Mengirim storyboard video ke GrowthCircle...',
          panels: [],
          videoPrompt: 'video prompt',
        }),
      })

    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()
    render(<App />)

    await user.click(await screen.findByRole('button', { name: /storyboard video/i }))
    await user.type(screen.getByLabelText(/script storyboard/i), 'Dokter memeriksa kucing. Kucing pulang sehat.')
    await user.click(screen.getByRole('button', { name: /generate frame storyboard/i }))
    expect(await screen.findByAltText(/frame storyboard scene 2/i)).toHaveAttribute('src', 'https://growthcircle.id/api/assets/images/frame-2.png')

    await user.click(screen.getByRole('button', { name: /regenerate frame scene 2/i }))
    const regenerateCall = fetchMock.mock.calls[2]
    expect(regenerateCall[0]).toBe('/api/storyboard-frames')
    expect(JSON.parse(regenerateCall[1].body)).toMatchObject({ panelId: 2 })
    expect(await screen.findByAltText(/frame storyboard scene 2/i)).toHaveAttribute('src', 'https://growthcircle.id/api/assets/images/frame-2b.png')

    await user.click(screen.getByRole('button', { name: /generate storyboard video/i }))
    const videoCall = fetchMock.mock.calls[3]
    expect(videoCall[0]).toBe('/api/storyboard-jobs')
    expect(JSON.parse(videoCall[1].body)).toMatchObject({
      storyboardFrameUrls: [
        'https://growthcircle.id/api/assets/images/frame-1.png',
        'https://growthcircle.id/api/assets/images/frame-2b.png',
      ],
    })
  })

  it('uploads storyboard image references before the multi-scene editor and includes them in preview payload', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ authenticated: true }) })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ urls: ['/uploads/references/storyboard-ref.png'] }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          panels: [{ id: 1, title: 'Panel 1', description: 'Reference-guided scene', prompt: 'Prompt' }],
          videoPrompt: 'Storyboard sequence preview with reference',
        }),
      })

    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()
    render(<App />)

    await user.click(await screen.findByRole('button', { name: /storyboard video/i }))
    const scriptInput = screen.getByLabelText(/script storyboard/i)
    const uploadInput = screen.getByLabelText(/upload image reference storyboard/i)
    const sceneEditor = screen.getByText(/multi-scene editor/i)
    expect(uploadInput.compareDocumentPosition(sceneEditor) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()

    await user.type(scriptInput, 'A consistent veterinarian character helps a cat recover.')
    await user.upload(uploadInput, new File(['ref'], 'storyboard-ref.png', { type: 'image/png' }))

    expect(await screen.findByText(/1 image reference storyboard berhasil diupload/i)).toBeInTheDocument()
    expect(screen.getByText('storyboard-ref.png')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /preview panel storyboard/i }))

    const previewCall = fetchMock.mock.calls[2]
    expect(previewCall[0]).toBe('/api/storyboard-preview')
    expect(JSON.parse(previewCall[1].body)).toMatchObject({
      referenceImageUrls: ['/uploads/references/storyboard-ref.png'],
    })
  })

  it('loads saved reference collection and reuses selected references in storyboard preview', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ authenticated: true }) })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          items: [
            { url: '/uploads/references/reference-story-saved.png', name: 'reference-story-saved.png' },
          ],
        }),
      })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ deleted: true }) })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          panels: [{ id: 1, title: 'Panel 1', description: 'Saved reference scene', prompt: 'Prompt' }],
          videoPrompt: 'Storyboard sequence preview with saved reference',
        }),
      })

    vi.stubGlobal('fetch', fetchMock)
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    const user = userEvent.setup()
    render(<App />)

    await user.click(await screen.findByRole('button', { name: /storyboard video/i }))
    await user.click(screen.getByRole('button', { name: /refresh koleksi reference storyboard/i }))
    expect(await screen.findByText(/reference-story-saved\.png/i)).toBeInTheDocument()
    expect(screen.getByRole('img', { name: /preview reference-story-saved\.png/i })).toHaveAttribute('src', '/uploads/references/reference-story-saved.png')

    const savedReference = screen.getByText(/reference-story-saved\.png/i).closest('li')
    expect(savedReference).not.toBeNull()
    await user.click(within(savedReference as HTMLElement).getByRole('button', { name: /gunakan/i }))
    await user.click(within(savedReference as HTMLElement).getByRole('button', { name: /hapus/i }))

    await waitFor(() => {
      expect(screen.queryByRole('button', { name: /gunakan/i })).not.toBeInTheDocument()
    })

    await user.type(screen.getByLabelText(/script storyboard/i), 'Dokter hewan membantu kucing pulih.')
    await user.click(screen.getByRole('button', { name: /preview panel storyboard/i }))

    expect(fetchMock).toHaveBeenNthCalledWith(2, '/api/reference-collection')
    expect(fetchMock).toHaveBeenNthCalledWith(3, '/api/upload-reference', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: '/uploads/references/reference-story-saved.png' }),
    })
    const previewCall = fetchMock.mock.calls[3]
    expect(previewCall[0]).toBe('/api/storyboard-preview')
    expect(JSON.parse(previewCall[1].body)).toMatchObject({
      referenceImageUrls: [],
    })
  })

  it('edits, adds, removes, and reorders multi-scene editor entries before preview', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ authenticated: true }) })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          panels: [
            { id: 1, title: 'Scene 2', description: 'Second custom scene', prompt: 'Scene 2 prompt' },
            { id: 2, title: 'Scene 1', description: 'Opening custom scene revised', prompt: 'Scene 1 prompt' },
          ],
          videoPrompt: 'Storyboard sequence preview',
        }),
      })

    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()
    render(<App />)

    await user.click(await screen.findByRole('button', { name: /storyboard video/i }))
    await user.click(screen.getByRole('button', { name: /tambah scene/i }))
    await user.click(screen.getByRole('button', { name: /tambah scene/i }))

    const sceneItems = screen.getAllByTestId(/scene-item-/i)
    await user.clear(within(sceneItems[0]).getByLabelText(/judul scene/i))
    await user.type(within(sceneItems[0]).getByLabelText(/judul scene/i), 'Scene 1')
    await user.clear(within(sceneItems[0]).getByLabelText(/deskripsi scene/i))
    await user.type(within(sceneItems[0]).getByLabelText(/deskripsi scene/i), 'Opening custom scene revised')

    await user.clear(within(sceneItems[1]).getByLabelText(/judul scene/i))
    await user.type(within(sceneItems[1]).getByLabelText(/judul scene/i), 'Scene 2')
    await user.clear(within(sceneItems[1]).getByLabelText(/deskripsi scene/i))
    await user.type(within(sceneItems[1]).getByLabelText(/deskripsi scene/i), 'Second custom scene')

    await user.click(within(sceneItems[1]).getByRole('button', { name: /naik/i }))
    await user.click(screen.getByRole('button', { name: /tambah scene/i }))
    const updatedItems = screen.getAllByTestId(/scene-item-/i)
    await user.click(within(updatedItems[2]).getByRole('button', { name: /hapus scene/i }))

    await user.click(screen.getByRole('button', { name: /preview panel storyboard/i }))

    const previewCall = fetchMock.mock.calls[1]
    expect(previewCall[0]).toBe('/api/storyboard-preview')
    expect(JSON.parse(previewCall[1].body)).toMatchObject({
      scenes: [
        { title: 'Scene 2', description: 'Second custom scene' },
        { title: 'Scene 1', description: 'Opening custom scene revised' },
      ],
    })
  })
})


