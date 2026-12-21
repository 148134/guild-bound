/** Blend a soft and a sharp exposure at native map resolution, before camera magnification.
 * Panning sideways, shaking or standing still reuses the same frame. */
export function terrainLens(canvas: HTMLCanvasElement, src: string, worldWidth: number, worldHeight: number) {
  const ctx = canvas.getContext('2d')
  const soft = document.createElement('canvas')
  const downsample = soft.getContext('2d')
  const map = new Image()
  let lastY = -1, lastH = -1
  map.src = src

  return (plane: number, height: number) => {
    if (!ctx || !map.complete || !map.naturalWidth) return
    const w = map.naturalWidth, h = map.naturalHeight
    const y = Math.round(plane * h / worldHeight), band = Math.round(height * h / worldHeight)
    if (y === lastY && band === lastH) return
    if (lastH < 0) {
      canvas.width = w
      canvas.height = h
      // Downsample only once per room. Bilinear upsampling also works on mobile
      // browsers without CanvasRenderingContext2D.filter.
      soft.width = Math.round(worldWidth * .16)
      soft.height = Math.round(worldHeight * .16)
      if (downsample) {
        downsample.imageSmoothingQuality = 'high'
        downsample.drawImage(map, 0, 0, soft.width, soft.height)
      }
    }
    // Only repaint the union of the last and current sharp bands on a large map.
    ctx.save()
    if (lastH >= 0) {
      const top = Math.floor(Math.min(lastY - lastH / 2, y - band / 2))
      const bottom = Math.ceil(Math.max(lastY + lastH / 2, y + band / 2))
      ctx.beginPath()
      ctx.rect(0, top, w, bottom - top)
      ctx.clip()
    }
    lastY = y
    lastH = band
    ctx.globalCompositeOperation = 'source-over'
    ctx.drawImage(map, 0, 0)
    if (!downsample) { ctx.restore(); return }
    const focus = ctx.createLinearGradient(0, y - band / 2, 0, y + band / 2)
    for (const [offset, color] of [[0, '#0000'], [.1, '#0001'], [.26, '#0009'], [.36, '#000f']] as const) {
      focus.addColorStop(offset, color)
      focus.addColorStop(1 - offset, color)
    }
    ctx.globalCompositeOperation = 'destination-in'
    ctx.fillStyle = focus
    ctx.fillRect(0, 0, w, h)
    ctx.globalCompositeOperation = 'destination-over'
    ctx.drawImage(soft, 0, 0, w, h)
    ctx.restore()
  }
}
