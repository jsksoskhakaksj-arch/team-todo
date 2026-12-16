/** Shrink a photo in the browser before upload. Phone photos are often 4–12 MB.
 *  GIFs and SVG are not changed so they keep moving / stay sharp. */
export async function shrinkImage(file: File, maxSide = 1600): Promise<File> {
  const type = file.type || ''
  if (!type.startsWith('image/') || type === 'image/gif' || type === 'image/svg+xml') return file
  try {
    const url = URL.createObjectURL(file)
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image()
      i.onload = () => resolve(i)
      i.onerror = () => reject(new Error('decode failed'))
      i.src = url
    })
    URL.revokeObjectURL(url)
    const w0 = img.naturalWidth || img.width
    const h0 = img.naturalHeight || img.height
    if (!w0 || !h0) return file
    const scale = Math.min(1, maxSide / Math.max(w0, h0))
    // Small image with a small file: keep the original bytes.
    if (scale === 1 && file.size < 1.2 * 1024 * 1024) return file
    const w = Math.max(1, Math.round(w0 * scale))
    const h = Math.max(1, Math.round(h0 * scale))
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const g = canvas.getContext('2d')
    if (!g) return file
    g.drawImage(img, 0, 0, w, h)
    const outType = type === 'image/png' ? 'image/png' : 'image/jpeg'
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, outType, 0.85))
    if (!blob || blob.size >= file.size) return file
    const ext = outType === 'image/png' ? '.png' : '.jpg'
    const base = (file.name || 'image').replace(/\.[^.]+$/, '')
    return new File([blob], base + ext, { type: outType, lastModified: Date.now() })
  } catch {
    return file
  }
}
