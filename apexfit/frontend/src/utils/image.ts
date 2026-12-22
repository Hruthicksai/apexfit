/**
 * Resize + compress an image file in the browser before upload.
 * Keeps food-photo scans fast over slow connections and well under
 * the backend's request size limit, without needing a crop/upload library.
 */
export function resizeImageToBase64(
  file: File,
  maxDim = 1024,
  quality = 0.82,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Could not read that file.'))
    reader.onload = () => {
      const img = new Image()
      img.onerror = () => reject(new Error('That file doesn\'t look like a valid image.'))
      img.onload = () => {
        let { width, height } = img
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height / width) * maxDim)
            width  = maxDim
          } else {
            width  = Math.round((width / height) * maxDim)
            height = maxDim
          }
        }

        const canvas = document.createElement('canvas')
        canvas.width  = width
        canvas.height = height
        const ctx = canvas.getContext('2d')
        if (!ctx) { reject(new Error('Canvas not supported in this browser.')); return }
        ctx.drawImage(img, 0, 0, width, height)

        resolve(canvas.toDataURL('image/jpeg', quality))
      }
      img.src = reader.result as string
    }
    reader.readAsDataURL(file)
  })
}
