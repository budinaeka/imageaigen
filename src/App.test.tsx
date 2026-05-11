import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import App from './App'

describe('App', () => {
  it('submits a prompt and renders the generated image result', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ authenticated: true }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          imageUrl: 'https://growthcircle.id/api/assets/ai-images/sample.png',
          prompt: 'Poster kucing futuristik',
          taskId: 'imgtask_123',
          status: 'completed',
        }),
      })

    vi.stubGlobal('fetch', fetchMock)

    const user = userEvent.setup()
    render(<App />)

    await user.type(await screen.findByLabelText(/deskripsikan gambar/i), 'Poster kucing futuristik')
    await user.click(screen.getByRole('button', { name: /generate image/i }))

    expect(fetchMock).toHaveBeenNthCalledWith(2, '/api/generate-image', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: 'Poster kucing futuristik',
        size: '1:1',
        referenceImageUrl: '',
        referenceImageUrls: [],
      }),
    })

    expect(await screen.findByRole('img', { name: /hasil generate/i })).toHaveAttribute(
      'src',
      'https://growthcircle.id/api/assets/ai-images/sample.png',
    )
    expect(screen.getByText(/imgtask_123/i)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /download gambar/i })).toHaveAttribute(
      'href',
      '/api/download-image?url=https%3A%2F%2Fgrowthcircle.id%2Fapi%2Fassets%2Fai-images%2Fsample.png',
    )
  })

  it('loads image gallery history and restores prompt settings', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ authenticated: true }) })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          items: [
            {
              id: 'img_saved',
              title: 'Poster kucing sehat',
              createdAt: '2026-05-10T10:00:00.000Z',
              imageUrl: 'https://growthcircle.id/api/assets/ai-images/saved.png',
              prompt: 'Poster kucing sehat dengan gaya edukatif',
              size: '16:9',
              taskId: 'imgtask_saved',
              status: 'completed',
              referenceImageUrls: ['/uploads/references/cat-ref.png'],
            },
          ],
        }),
      })

    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()
    render(<App />)

    expect(await screen.findByRole('heading', { name: /image gallery history/i })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /refresh image history/i }))

    expect(fetchMock).toHaveBeenNthCalledWith(2, '/api/image-history')
    expect(await screen.findByText(/poster kucing sehat/i)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /download gambar/i })).toHaveAttribute(
      'href',
      '/api/download-image?url=https%3A%2F%2Fgrowthcircle.id%2Fapi%2Fassets%2Fai-images%2Fsaved.png',
    )

    await user.click(screen.getByRole('button', { name: /load image prompt/i }))
    expect(screen.getByLabelText(/deskripsikan gambar/i)).toHaveValue('Poster kucing sehat dengan gaya edukatif')
    expect(screen.getByLabelText(/rasio gambar/i)).toHaveValue('16:9')
    expect(screen.getByText(/cat-ref.png/i)).toBeInTheDocument()
  })

  it('sends custom GrowthCircle settings from the settings panel during image generation', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ authenticated: true }) })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          imageUrl: 'https://growthcircle.id/api/assets/ai-images/settings.png',
          prompt: 'settings prompt',
          taskId: 'imgtask_settings',
          status: 'completed',
        }),
      })

    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()
    render(<App />)

    await user.click(await screen.findByRole('button', { name: /buka setting/i }))
    await user.type(screen.getByLabelText(/endpoint api/i), 'https://custom.endpoint.test')
    await user.type(screen.getByLabelText(/endpoint asset/i), 'https://custom.assets.test')
    await user.type(screen.getByLabelText(/api key/i), 'custom-key')
    await user.type(screen.getByLabelText(/model image/i), 'custom-image-model')
    await user.type(screen.getByLabelText(/model video/i), 'custom-video-model')
    await user.type(screen.getByLabelText(/deskripsikan gambar/i), 'Poster dengan setting custom')
    await user.click(screen.getByRole('button', { name: /generate image/i }))

    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toMatchObject({
      generationSettings: {
        apiKey: 'custom-key',
        baseUrl: 'https://custom.endpoint.test',
        assetBaseUrl: 'https://custom.assets.test',
        imageModel: 'custom-image-model',
        videoModel: 'custom-video-model',
      },
    })
  })

  it('adds image prompt helper fields to the generated image prompt', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ authenticated: true }) })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          imageUrl: 'https://growthcircle.id/api/assets/ai-images/styled.png',
          prompt: 'styled prompt',
          taskId: 'imgtask_styled',
          status: 'completed',
        }),
      })

    vi.stubGlobal('fetch', fetchMock)

    const user = userEvent.setup()
    render(<App />)

    await user.type(await screen.findByLabelText(/deskripsikan gambar/i), 'Poster edukasi vaksinasi kucing')
    await user.selectOptions(screen.getByLabelText(/style preset gambar/i), 'warm-educational-explainer')
    await user.type(screen.getByLabelText(/karakter\/subjek utama gambar/i), 'Dokter hewan perempuan dan kucing oranye')
    await user.type(screen.getByLabelText(/lokasi utama gambar/i), 'Klinik hewan modern')
    await user.click(screen.getByRole('button', { name: /generate image/i }))

    const body = JSON.parse(fetchMock.mock.calls[1][1].body)
    expect(body.prompt).toContain('Poster edukasi vaksinasi kucing')
    expect(body.prompt).toContain('[STYLE PRESET]: warm-educational-explainer')
    expect(body.prompt).toContain('[ART STYLE]: warm educational explainer style')
    expect(body.prompt).toContain('[KARAKTER/SUBJEK UTAMA]: Dokter hewan perempuan dan kucing oranye')
    expect(body.prompt).toContain('[LOKASI UTAMA]: Klinik hewan modern')
  })

  it('shows validation feedback when prompt is empty', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ authenticated: true }),
    })
    vi.stubGlobal('fetch', fetchMock)

    const user = userEvent.setup()
    render(<App />)

    await user.click(await screen.findByRole('button', { name: /generate image/i }))

    expect(screen.getByText(/prompt wajib diisi/i)).toBeInTheDocument()
  })
})
