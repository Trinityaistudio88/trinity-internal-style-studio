// Versioned creative canon and operating policy. Source: Master Prompt 05, sections 02, 38 and 39.
// Change these only through a new version that the owner has approved.
export const POLICY_VERSION = '1.3.0' // 1.3.0: ChatGPT pictures by default, plans and pictures judged before use, 30 December 2026.
// 1.2.0: the 10% orange limit has no exceptions, 30 December 2026.
// 1.1.0: brand bible v1.0 replaces the first colours and fonts, 29 December 2026
export const CANON = {
  colors: { black: '#000000', graphite: '#161616', orange: '#FF6A00', white: '#F4F3EF', smoke: '#B3B3B3' },
  orangeMaxShare: 0.1, // adopted 30 December 2026: measured on every finished picture, cover, second of film and web page, whoever supplied it
  fonts: { display: 'Archivo ExtraBold 800', body: 'Inter', quote: 'Cormorant Garamond Italic', status: 'brand bible 1.0' },
  styleTemplates: Array.from({ length: 23 }, (_, i) => `F${i + 1}`),
} as const
export const GATES = { advance: 95, publish: 99 } as const
// Plans and pictures aim for the target. After the last try, the best one goes on from the floor up. The finished piece still faces GATES.
export const QUALITY = { target: 95, floor: 90 } as const
export const TIMEZONE = 'America/Bogota'
export const BOGOTA_OFFSET = '-05:00' // Colombia has no daylight saving time
export const SPEND_AUTHORIZED_USD = 0
export const RETRY = { initial: 1, corrections: 2, jobAttempts: 3, images: 2, plans: 2 } as const
export type Mode = 'EFFICIENT' | 'SMART' | 'FLAGSHIP' | 'EXPERIMENTAL'
export const DEFAULT_MODE: Mode = 'SMART'
// Modes tune effort. None of them can change spending or publishing rules.
export const MODES: Record<Mode, { maxSkills: number; maxGenerated: number; candidates: number; needsAuthorization: boolean }> = {
  EFFICIENT: { maxSkills: 3, maxGenerated: 1, candidates: 1, needsAuthorization: false },
  SMART: { maxSkills: 5, maxGenerated: 8, candidates: 1, needsAuthorization: false },
  FLAGSHIP: { maxSkills: 8, maxGenerated: 16, candidates: 2, needsAuthorization: false },
  EXPERIMENTAL: { maxSkills: 6, maxGenerated: 6, candidates: 2, needsAuthorization: true },
}
// Smallest model that suits the task. Always a named model, and the reviewer is never one that writes or corrects in the same mode.
export function modelFor(task: 'direct' | 'review' | 'correct' | 'classify', mode: Mode): string {
  const top = mode === 'FLAGSHIP'
  if (task === 'review') return top ? 'sonnet' : 'opus'
  if (task === 'classify' || (task === 'correct' && !top)) return 'haiku'
  return top ? 'opus' : 'sonnet'
}
// How a model is named in the records, both as a maker and as a reviewer.
export const agent = (model: string) => `claude-code/${model}`
export type Format = 'reel' | 'carousel' | 'static' | 'ad' | 'branding' | 'product' | 'story' | 'banner' | 'website' | 'website3d'
export const SPECS: Record<Format, { w: number; h: number; kind: 'video' | 'images' | 'site'; fps?: number; maxSeconds?: number }> = {
  reel: { w: 1080, h: 1920, kind: 'video', fps: 30, maxSeconds: 60 },
  carousel: { w: 1080, h: 1350, kind: 'images' },
  static: { w: 1080, h: 1350, kind: 'images' },
  ad: { w: 1080, h: 1350, kind: 'images' },
  branding: { w: 1080, h: 1350, kind: 'images' },
  product: { w: 1080, h: 1350, kind: 'images' },
  story: { w: 1080, h: 1920, kind: 'images' },
  banner: { w: 1920, h: 1080, kind: 'images' },
  website: { w: 1440, h: 900, kind: 'site' },
  website3d: { w: 1440, h: 900, kind: 'site' },
}
export type Status = 'PROPOSED' | 'IMPLEMENTED' | 'CONNECTED' | 'TESTED' | 'OPERATIONAL' | 'BLOCKED'
