const MAX_DIM = 1200
const MIN_DIM = 400
const MAX_BYTES = 2 * 1024 * 1024

// Validates type, resizes to max 1200px on the longest side, and returns a Blob ready to upload.
export async function processImage(file) {
  const okType = ['image/jpeg', 'image/png'].includes(file.type)
  const okExt = /\.(jpe?g|png)$/i.test(file.name)
  if (!okType || !okExt) throw new Error('Use a JPG, JPEG or PNG image.')

  const bmp = await createImageBitmap(file)
  if (Math.max(bmp.width, bmp.height) < MIN_DIM) {
    throw new Error(`Image is too small. The longest side should be at least ${MIN_DIM}px.`)
  }

  const scale = Math.min(1, MAX_DIM / Math.max(bmp.width, bmp.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bmp.width * scale)
  canvas.height = Math.round(bmp.height * scale)
  canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height)

  const blob = await new Promise((res) => canvas.toBlob(res, file.type, 0.85))
  if (!blob || blob.size > MAX_BYTES) {
    throw new Error('Image is still over 2 MB after resizing. Try a smaller photo.')
  }
  return { blob, type: file.type, ext: file.type === 'image/png' ? 'png' : 'jpg' }
}
