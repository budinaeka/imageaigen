import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import App from './App'

describe('App reference image upload', () => {
  it('can close saved reference collection and image gallery history after loading', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ authenticated: true }) })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          items: [{ url: '/uploads/references/reference-close123.png', name: 'reference-close123.png' }],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          items: [{
            id: 'hist_1',
            title: 'Poster kucing sehat',
            createdAt: '2026-05-11T10:00:00.000Z',
            imageUrl: 'https://growthcircle.id/api/assets/ai-images/history.png',
            prompt: 'Poster kucing sehat',
            size: '1:1',
            taskId: 'imgtask_history',
            status: 'completed',
            referenceImageUrls: [],
          }],
        }),
      })

    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()
    render(<App />)

    await user.click(await screen.findByRole('button', { name: /refresh koleksi reference/i }))
    expect(await screen.findByText(/reference-close123\.png/i)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /tutup koleksi reference/i }))
    expect(screen.queryByText(/reference-close123\.png/i)).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /refresh image history/i }))
    expect(await screen.findByText(/poster kucing sehat/i)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /tutup image history/i }))
    expect(screen.queryByText(/poster kucing sehat/i)).not.toBeInTheDocument()
  })

  it('loads saved reference collection and reuses selected references without uploading again', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ authenticated: true }) })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          items: [
            { url: '/uploads/references/reference-saved123.png', name: 'reference-saved123.png' },
          ],
        }),
      })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ deleted: true }) })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          imageUrl: 'https://growthcircle.id/api/assets/ai-images/reused.png',
          prompt: 'Poster kucing sehat',
          taskId: 'imgtask_reused',
          status: 'completed',
        }),
      })

    vi.stubGlobal('fetch', fetchMock)
    vi.spyOn(window, 'confirm').mockReturnValue(true)

    const user = userEvent.setup()
    render(<App />)

    await user.click(await screen.findByRole('button', { name: /refresh koleksi reference/i }))
    expect(await screen.findByText(/reference-saved123\.png/i)).toBeInTheDocument()
    expect(screen.getByRole('img', { name: /preview reference-saved123\.png/i })).toHaveAttribute('src', '/uploads/references/reference-saved123.png')

    const savedReference = screen.getByText(/reference-saved123\.png/i).closest('li')
    expect(savedReference).not.toBeNull()
    await user.click(within(savedReference as HTMLElement).getByRole('button', { name: /gunakan/i }))
    await user.click(within(savedReference as HTMLElement).getByRole('button', { name: /hapus/i }))

    await waitFor(() => {
      expect(screen.queryByRole('button', { name: /gunakan/i })).not.toBeInTheDocument()
    })

    await user.type(screen.getByLabelText(/deskripsikan gambar/i), 'Poster kucing sehat')
    await user.click(screen.getByRole('button', { name: /generate image/i }))

    expect(fetchMock).toHaveBeenNthCalledWith(2, '/api/reference-collection')
    expect(fetchMock).toHaveBeenNthCalledWith(3, '/api/upload-reference', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: '/uploads/references/reference-saved123.png' }),
    })
    expect(fetchMock).toHaveBeenNthCalledWith(4, '/api/generate-image', expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({
        prompt: 'Poster kucing sehat',
        size: '1:1',
        referenceImageUrl: '',
        referenceImageUrls: [],
      }),
    }))
  })

  it('uploads multiple png reference images, can remove one, and uses the remaining urls during generation', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ authenticated: true }) })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          urls: [
            '/uploads/references/reference-abc123.png',
            '/uploads/references/reference-def456.png',
          ],
        }),
      })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ deleted: true }) })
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

    const files = [
      new File(['image-data-1'], 'reference-1.png', { type: 'image/png' }),
      new File(['image-data-2'], 'reference-2.png', { type: 'image/png' }),
    ]
    await user.upload(await screen.findByLabelText(/upload gambar referensi/i), files)

    await waitFor(() => {
      expect(screen.getByText(/reference-1.png/i)).toBeInTheDocument()
      expect(screen.getByText(/reference-2.png/i)).toBeInTheDocument()
      expect(screen.getByText(/2 gambar referensi berhasil diupload/i)).toBeInTheDocument()
    })

    const firstReference = screen.getByText(/reference-1.png/i).closest('li')
    expect(firstReference).not.toBeNull()
    await user.click(within(firstReference as HTMLElement).getByRole('button', { name: /hapus/i }))

    await waitFor(() => {
      expect(screen.queryByText(/reference-1.png/i)).not.toBeInTheDocument()
      expect(screen.getByText(/reference-2.png/i)).toBeInTheDocument()
    })

    await user.type(screen.getByLabelText(/deskripsikan gambar/i), 'Poster kucing futuristik')
    await user.click(screen.getByRole('button', { name: /generate image/i }))

    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/api/upload-reference',
      expect.objectContaining({
        method: 'POST',
        body: expect.any(FormData),
      }),
    )
    expect(fetchMock).toHaveBeenNthCalledWith(3, '/api/upload-reference', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: '/uploads/references/reference-abc123.png' }),
    })
    expect(fetchMock).toHaveBeenNthCalledWith(4, '/api/generate-image', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: 'Poster kucing futuristik',
        size: '1:1',
        referenceImageUrl: '',
        referenceImageUrls: ['/uploads/references/reference-def456.png'],
      }),
    })
  })
})
