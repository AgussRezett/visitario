/**
 * The photo's file turned `quarters` quarter turns clockwise (1, 2 or 3), as a new JPEG:
 * the turned photo replaces the old one, so every place shows it right with nothing else
 * to know.
 */
export async function rotatedFile(blob: Blob, quarters: number, name = 'foto.jpg', quality = 0.92): Promise<File> {
  const bitmap = await createImageBitmap(blob)
  const sideways = quarters % 2 === 1
  const canvas = document.createElement('canvas')
  canvas.width = sideways ? bitmap.height : bitmap.width
  canvas.height = sideways ? bitmap.width : bitmap.height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('No canvas')
  ctx.translate(canvas.width / 2, canvas.height / 2)
  ctx.rotate((quarters * Math.PI) / 2)
  ctx.drawImage(bitmap, -bitmap.width / 2, -bitmap.height / 2)
  bitmap.close()
  const out = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality))
  canvas.width = 0
  canvas.height = 0
  if (!out) throw new Error('No JPEG')
  return new File([out], name, { type: 'image/jpeg' })
}
