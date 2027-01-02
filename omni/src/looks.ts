// The reel designs a person can choose from. The drawing itself lives in workers/remotion/Looks.tsx; previews are made by web/looks.ts.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
export type Look = { id: string; name: string; feel: string; best: string; words: RegExp; dark: boolean }
export const LOOKS: Look[] = [
  { id: 'cinema', name: 'Cinematic studio', feel: 'Black studio, a ring of light, words that rise', best: 'Product films and big ideas', words: /product|reinvent|luxury|cinematic|perfume|concept/i, dark: true },
  { id: 'kinetic', name: 'Big words', feel: 'Words fill the whole screen and land hard', best: 'Bold opinions and fast hooks', words: /mistake|stop|never|secret|truth|wrong|bold/i, dark: true },
  { id: 'editorial', name: 'Magazine', feel: 'Warm paper, elegant serif, fine lines', best: 'Branding, design and luxury', words: /brand|design|style|elegan|editorial|luxury|story/i, dark: false },
  { id: 'split', name: 'Split screen', feel: 'One half shows, the other half says', best: 'Before and after, comparisons', words: /before|after|versus|\bvs\b|compare|difference|instead/i, dark: true },
  { id: 'blueprint', name: 'Blueprint', feel: 'A drawing board with lines that measure and connect', best: 'Processes, systems and AI agents', words: /system|agent|workflow|process|automat|build|how .* works/i, dark: true },
  { id: 'ribbon', name: 'Running type', feel: 'Oversized lines race across in both directions', best: 'Launches, offers and energy', words: /launch|new|offer|today|announce|event/i, dark: true },
  { id: 'spotlight', name: 'Spotlight', feel: 'A beam searches the dark and finds the line', best: 'Reveals and suspense', words: /reveal|hidden|discover|mystery|what if|imagine/i, dark: true },
  { id: 'cards', name: 'Card stack', feel: 'Real cards dealt onto each other in 3D', best: 'Tips, lists and lessons', words: /tips|ways|steps|ideas|lessons|list|\b(three|four|five|3|4|5)\b/i, dark: true },
  { id: 'command', name: 'Command window', feel: 'A line is typed and the answer arrives', best: 'AI, Claude, ChatGPT and JARVIS', words: /\bai\b|claude|chatgpt|gemini|jarvis|prompt|assistant/i, dark: true },
  { id: 'count', name: 'Giant numbers', feel: 'One huge number carries each step', best: 'Rankings, countdowns and steps', words: /top \d|\d+ (ways|tips|steps|reasons|mistakes)|rank|countdown|number/i, dark: true },
  { id: 'widescreen', name: 'Widescreen film', feel: 'Black bars, slow pictures, words like subtitles', best: 'Your own clips and calm stories', words: /film|clip|footage|behind the scenes|day in|founder|my story/i, dark: true },
  { id: 'tunnel', name: 'Light tunnel', feel: 'The camera flies through frames of light', best: 'Technology and the future', words: /future|technology|innovation|3d|website|immersive|tomorrow/i, dark: true },
]
export const lookById = (x?: string) => LOOKS.find((l) => l.id === x?.toLowerCase().trim())
// The design that suits the idea best, leaving out the last three used. When nothing in the idea points anywhere, the one used longest ago is next.
export function chooseLook(instruction: string, recent: string[] = [], asked?: string, gains: Record<string, number> = {}): Look & { why: string } {
  if (asked) { const l = lookById(asked); if (!l) throw new Error(`There is no reel design called ${asked}`); return { ...l, why: 'You chose this design' } }
  const age = (l: Look) => { const i = recent.indexOf(l.id); return i < 0 ? 99 : i }, open = LOOKS.filter((l) => age(l) >= 3), hits = (l: Look) => (instruction.match(new RegExp(l.words.source, 'gi')) ?? []).length
  const best = [...open].sort((a, b) => hits(b) * (1 + (gains[b.id] ?? 0)) - hits(a) * (1 + (gains[a.id] ?? 0)) || (gains[b.id] ?? 0) - (gains[a.id] ?? 0) || age(b) - age(a))[0]
  return { ...best, why: hits(best) ? `Suits this idea: ${best.best.toLowerCase()}` : 'Not used recently' }
}
export const previewFile = (id: string, ext = 'mp4') => { const f = join(import.meta.dirname, `../library/looks/${id}.${ext}`); return lookById(id) && existsSync(f) ? f : null }
export const looks = () => LOOKS.map(({ words: _, ...l }) => ({ ...l, video: previewFile(l.id) ? `/looks/${l.id}.mp4` : null, poster: previewFile(l.id, 'jpg') ? `/looks/${l.id}.jpg` : null }))
