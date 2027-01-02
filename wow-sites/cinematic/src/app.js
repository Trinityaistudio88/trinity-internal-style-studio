// The gallery and the editor. A downloaded website carries its data in window.SITE and shows only itself.
import { mountSite } from './site.js'
import { TEMPLATES, FONTS } from './templates.js'

const app = document.getElementById('app'), SAVE = 'cinematic-templates'
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n }
let saved = {}; try { saved = JSON.parse(localStorage.getItem(SAVE)) ?? {} } catch {}
const load = (tp) => ({ ...structuredClone(tp), ...structuredClone(saved[tp.id] ?? {}) })
let live

const shrink = (file, edge) => new Promise((done, fail) => {
  const url = URL.createObjectURL(file), img = new Image()
  img.onload = () => { const k = Math.min(1, edge / Math.max(img.width, img.height)), c = el('canvas', { width: Math.round(img.width * k), height: Math.round(img.height * k) }); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); done(c.toDataURL('image/jpeg', 0.86)) }
  img.onerror = () => { URL.revokeObjectURL(url); fail(new Error('That file is not a picture I can open.')) }
  img.src = url
})

function pageFor(data) {
  const json = JSON.stringify(data).replace(/</g, '\\u003c'), css = document.getElementById('css').textContent, engine = document.getElementById('engine').textContent
  const title = data.brand.replace(/[<>&]/g, '')
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><style id="css">${css}</style></head><body><div id="app"></div><script>window.SITE=${json}</` + `script><script id="engine">${engine.replace(/<\/script/gi, '<\\/script')}</` + `script></body></html>`
}

// Inside a claude.ai page a normal download is blocked, so ask the page host to save the file instead.
const host = window.claude?.use?.('downloads')
async function saveFile(filename, data) {
  const downloads = await host
  if (downloads) return downloads.save({ filename, data })
  const a = el('a', { href: URL.createObjectURL(new Blob([data], { type: 'text/html' })), download: filename }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000)
}

function gallery() {
  live?.destroy(); live = null; app.className = ''; app.textContent = ''
  app.append(el('header', {}, el('h1', { textContent: 'Cinematic 3D templates' }), el('p', { textContent: 'Pick a niche. Open it, change anything, then download the website.' })),
    el('div', { className: 'cards' }, ...TEMPLATES.map((tp) => {
      const d = load(tp), card = el('button', { className: 'card' }, el('img', { src: d.photo || window.THUMBS?.[tp.id] || '', alt: '' }), el('span', {}, el('b', { textContent: tp.niche }), el('small', { textContent: d.brand + (saved[tp.id] ? ' · your changes' : '') })))
      card.onclick = () => { location.hash = tp.id }
      return card
    })))
}

function editor(tp) {
  live?.destroy(); app.textContent = ''; app.className = 'editing'
  const data = load(tp), root = el('div'), note = el('p', { className: 'note' })
  const save = () => { saved[tp.id] = data; try { localStorage.setItem(SAVE, JSON.stringify(saved)); note.textContent = 'Saved in this browser.' } catch { note.textContent = 'Too large to keep in this browser. Download the website to keep it.' } }
  const apply = () => { save(); live.refresh() }
  const color = (label, key) => el('label', {}, label, el('input', { type: 'color', value: data[key], oninput(e) { data[key] = e.target.value }, onchange: apply }))
  const font = el('select', { onchange(e) { data.font = e.target.value; save(); remount() } }, ...Object.entries(FONTS).map(([v, n]) => el('option', { value: v, textContent: n, selected: v === data.font })))
  const pick = (label, multiple, done) => el('label', { className: 'file' }, label, el('input', { type: 'file', accept: 'image/*', multiple, async onchange(e) { try { await done([...e.target.files]) } catch (err) { note.textContent = err.message } e.target.value = '' } }))
  const remount = () => { live?.destroy(); root.textContent = ''; live = mountSite(root, data, { onEdit: save }) }
  const panel = el('aside', {},
    el('button', { textContent: '← All templates', onclick: () => { location.hash = '' } }),
    el('h2', { textContent: tp.niche }),
    el('p', { textContent: 'Click any words on the page and type.' }),
    color('3D object', 'main'), color('Highlight', 'accent'), color('Background', 'bg'),
    el('label', {}, 'Headline font', font),
    pick('Use my photo instead of 3D', false, async ([f]) => { if (!f) return; data.photo = await shrink(f, 2000); apply() }),
    el('button', { textContent: 'Bring back the 3D', onclick: () => { data.photo = ''; apply() } }),
    pick('Add my gallery photos', true, async (fs) => { for (const f of fs.slice(0, 6)) data.gallery.push(await shrink(f, 1200)); data.gallery = data.gallery.slice(-6); save(); remount() }),
    el('button', { textContent: 'Remove gallery', onclick: () => { data.gallery = []; save(); remount() } }),
    el('button', { className: 'main', textContent: 'Download website', async onclick() { try { await saveFile(tp.id + '-website.html', pageFor(data)); note.textContent = 'Downloaded. Open the file to see your website.' } catch { note.textContent = 'The file was not saved. Press Download again.' } } }),
    el('button', { textContent: 'Start over', onclick(e) { const b = e.currentTarget; if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'Press again to remove your changes'; return } delete saved[tp.id]; try { localStorage.setItem(SAVE, JSON.stringify(saved)) } catch {} editor(tp) } }),
    note)
  const toggle = el('button', { className: 'toggle', textContent: 'Hide editor', onclick() { const off = app.classList.toggle('clean'); toggle.textContent = off ? 'Edit' : 'Hide editor' } })
  app.append(root, panel, toggle); remount()
}

if (window.SITE) { const root = el('div'); app.append(root); mountSite(root, window.SITE) }
else {
  const route = () => { const tp = TEMPLATES.find((x) => x.id === location.hash.slice(1)); tp ? editor(tp) : gallery() }
  addEventListener('hashchange', route); route()
}
