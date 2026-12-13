import { createLucideIcon } from 'lucide-react'

/** Vito's face as a line icon (the speech bubble with eyes), to sit with the other menu icons. */
export const VitoIcon = createLucideIcon('vito', [
  ['path', { d: 'M8.5 3h7a6.5 6.5 0 0 1 6.5 6.5v3a6.5 6.5 0 0 1-6.5 6.5H9.6l-3.9 3a.6.6 0 0 1-1-.5l.3-3A6.5 6.5 0 0 1 2 12.5v-3A6.5 6.5 0 0 1 8.5 3Z', key: 'bubble' }],
  ['path', { d: 'M9.5 9v3', key: 'left-eye' }],
  ['path', { d: 'M14.5 9v3', key: 'right-eye' }],
])
