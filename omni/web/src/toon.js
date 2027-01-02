// The animation page. It shows what the animation studio is doing and lets the owner act. It uses the helpers in base.js.
const TOON_SECTIONS = ['Characters', 'Test', 'This week', 'Making now', 'Waiting for yes', 'Results and money', 'Accounts', 'Stop all']
const readFile = (f) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = rej; r.readAsDataURL(f) })
const box = (title, ...k) => E('section', { class: 'card' }, E('h2', {}, title), ...k)
const money = (x) => '$' + (+x || 0).toFixed(2)
const bar = (spent, lim) => E('div', { class: 'bar', role: 'img', 'aria-label': `${money(spent)} of ${money(lim)} used` }, E('i', { style: `width:${Math.min(100, lim ? spent / lim * 100 : 0)}%` }))

async function charactersBox(v) {
  const name = E('input', { 'aria-label': 'Character name', placeholder: 'Name, e.g. Bean', required: true })
  const notes = E('textarea', { 'aria-label': 'About this character', placeholder: 'Personality and what they love (short)' })
  const files = E('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp', multiple: true, 'aria-label': 'Character pictures' })
  const add = act('Save character', async () => {
    const fs = [...files.files].slice(0, 4); if (!name.value.trim()) throw new Error('Give the character a name')
    if (fs.length < 1) throw new Error('Choose 1 to 4 pictures: one clear full-body picture on a plain background')
    const ids = []; for (const f of fs) ids.push((await api('POST', '/api/toon/pictures', { name: f.name, base64: await readFile(f) })).id)
    await api('POST', '/api/toon/cast', { name: name.value.trim(), notes: notes.value, images: ids }); name.value = ''; notes.value = ''; files.value = ''
    return 'Character saved. Claude is studying it now.'
  })
  const together = E('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp', 'aria-label': 'Picture of the characters together' })
  const saveTogether = act('Save together picture', async () => {
    const f = together.files[0]; if (!f) throw new Error('Choose a picture first')
    const id = (await api('POST', '/api/toon/pictures', { name: f.name, base64: await readFile(f) })).id
    await api('POST', '/api/toon/together', { image: id }); together.value = ''; return 'Saved. It is used when characters appear together.'
  }, 'quiet')
  return box('Characters', E('p', { class: 'hint' }, 'Upload one clear full-body picture per character on a plain background. Side, back and expression pictures help. Up to 4 pictures each.'),
    v.cast.length ? E('ul', { class: 'cast' }, v.cast.map((c) => E('li', { class: 'ep' }, E('strong', {}, c.name), ' ', st(c.sheet ? 'ready' : 'studying'), E('div', { class: 'thumbs' }, c.pictures.map((p) => E('img', { alt: c.name + ' picture', class: 'pic', 'data-m': p || '' }))), c.notes ? E('p', { class: 'cap' }, c.notes) : null, act('Remove', () => api('POST', '/api/toon/cast/remove', { id: c.id }).then(() => 'Removed'), 'quiet')))) : E('p', { class: 'e' }, 'No characters yet.'),
    E('form', { class: 'add', onsubmit: (e) => e.preventDefault() }, name, notes, files, add),
    E('div', { class: 'row' }, together, saveTogether),
    v.together ? E('p', { class: 'hint' }, 'A together picture is saved.') : null)
}

function testBox(v) {
  const tests = v.episodes.filter((e) => e.test && e.status === 'READY' && e.video)
  return box('Test',
    E('p', { class: 'hint' }, `The test makes one 30-second video two ways, with the cheap and the better LTX model, from the same drawings. It costs about ${money(v.test.usd)}. Then you choose which one the studio keeps.`),
    v.test.thinking ? E('p', { class: 'e' }, 'Claude is writing the test story now.') : act('Start the test', () => api('POST', '/api/toon/test', {}).then(() => 'Test started. It takes a while.'), 'q'),
    ...tests.map((e) => E('div', { class: 'choice' }, E('h3', {}, e.model), thumbFor(e.video), act('Keep this one', () => api('POST', '/api/toon/choose', { id: e.id }).then(() => 'Chosen. The studio now makes videos on its own.')))))
}
const thumbFor = (sum) => { const b = E('video', { controls: true, playsinline: true }); media(sum).then((u) => b.src = u); return b }

function listBox(title, rows, empty, hint) {
  return box(title, hint ? E('p', { class: 'hint' }, hint) : null, rows.length ? E('ul', { class: 'eps' }, rows) : E('p', { class: 'e' }, empty))
}
const epRow = (e) => E('li', { class: 'ep' }, E('strong', {}, e.title), ' ', st(e.status), E('div', { class: 'meta' }, e.gag, e.publishAt ? ' · ' + when(e.publishAt) : ''), e.why ? E('p', { class: 'why' }, e.why) : null)

function yesBox(v) {
  const waiting = v.episodes.filter((e) => e.status === 'READY' && !e.test)
  return listBox('Waiting for yes', waiting.map((e) => E('li', { class: 'ep' }, E('strong', {}, e.title), e.video ? thumbFor(e.video) : null, E('p', { class: 'cap' }, e.caption),
    E('div', { class: 'row' }, act('Yes, post it', () => api('POST', '/api/toon/approve', { id: e.id, batch: e.batch }).then(() => 'Approved. It posts at its time.'), 'q'),
      act('Remake', () => api('POST', '/api/toon/remake', { id: e.id }).then(() => 'Remaking.'), 'quiet'), act('Drop', () => api('POST', '/api/toon/drop', { id: e.id }).then(() => 'Dropped.'), 'quiet')))),
    'Nothing waiting. Videos show here when they are ready and need your yes.', v.yes < v.need ? `You approve the first ${v.need} videos. ${v.yes} of ${v.need} so far. After that, videos that pass every check post on their own.` : 'Automatic posting is on. Videos that pass every check post by themselves.')
}

function resultsBox(v) {
  const m = v.money, posted = v.episodes.filter((e) => e.posts && e.posts.length)
  const viewBox = (e, p) => E('label', {}, p.platform + ' views ', E('input', { type: 'number', min: 0, 'aria-label': e.title + ' ' + p.platform + ' views', value: e.views?.[p.platform] ?? '', onchange: (ev) => api('POST', '/api/toon/views', { campaign: e.id, platform: p.platform, views: +ev.target.value }).then(() => say('Views saved')).catch((x) => say(x.message)) }))
  return box('Results and money',
    E('p', { class: 'hint' }, `Animation share: ${money(m.spent)} of ${money(m.share)} this month. Whole studio: ${money(m.total)} of ${money(m.limit)}.`), bar(m.total, m.limit),
    m.problem ? E('p', { class: 'e' }, m.problem) : null,
    E('p', { class: 'hint' }, 'Views are typed by hand. GoHighLevel gives account totals, not per video.'),
    posted.length ? E('ul', {}, posted.map((e) => E('li', { class: 'ep' }, e.title, ' ', ...e.posts.map((p) => viewBox(e, p))))) : E('p', { class: 'e' }, 'Nothing posted yet.'))
}

function accountsBox(v) {
  const pick = { instagram: null, youtube: null }
  return box('Accounts', E('p', { class: 'hint' }, 'Pick the Instagram and YouTube accounts for the characters. They must be connected in GoHighLevel. The studio never uses an account Trinity posts to.'),
    v.accounts && v.accounts.length ? E('div', {}, ['instagram', 'youtube'].map((p) => {
      const opts = v.accounts.filter((a) => a.platform === p), s = E('select', { 'aria-label': p + ' account', onchange: (e) => pick[p] = e.target.value || null }, E('option', { value: '' }, 'None'), opts.map((a) => E('option', { value: a.id, selected: a.chosen, disabled: a.trinity }, a.name + (a.trinity ? ' (Trinity posts here)' : ''))))
      pick[p] = opts.find((a) => a.chosen)?.id ?? null
      return E('label', {}, p[0].toUpperCase() + p.slice(1) + ': ', s)
    })) : E('p', { class: 'e' }, 'No accounts connected in GoHighLevel yet.'),
    act('Save accounts', () => api('POST', '/api/toon/accounts', { instagram: pick.instagram, youtube: pick.youtube }).then(() => 'Accounts saved.'), 'quiet'))
}

function stopBox(v) {
  return box('Stop all', E('p', { class: 'hint' }, v.running ? 'The animation studio is running on its own.' : 'The animation studio is stopped.'),
    E('div', { class: 'row' }, act('STOP ALL', () => api('POST', '/api/toon/stop', {}).then(() => 'Stopped. Nothing animated will be made or posted.'), 'stop'),
      act('Start again', () => api('POST', '/api/toon/start', {}).then(() => 'Running again.'), 'quiet')))
}

async function show() {
  if (!tok) return
  const m = document.querySelector('main') || document.getElementById('root')
  let v
  try { v = await api('GET', '/api/toon') } catch (x) { say(x.message); return }
  const making = v.episodes.filter((e) => e.status === 'MAKING'), week = v.episodes.filter((e) => e.status !== 'DROPPED' && !e.test && e.publishAt)
  const sections = [
    H('Animation studio', E('p', { class: 'hint' }, 'Original characters, made into short videos for YouTube Shorts and Instagram.')),
    E('div', { class: 'cols' }, await charactersBox(v), testBox(v)),
    listBox('This week', week.map(epRow), 'Nothing planned yet. The studio plans two videos a week after the test is chosen.'),
    listBox('Making now', making.map((e) => E('li', { class: 'ep' }, E('strong', {}, e.title), ' ', E('span', { class: 'step' }, e.step ?? 'Waiting'), e.job ? E('div', { class: 'row' }, E('span', { class: 'why' }, e.job.error), act('Try again', () => api('POST', '/api/toon/retry', { id: e.job.id }).then(() => 'Trying again.'), 'quiet')) : null)), 'Nothing being made right now.'),
    yesBox(v), resultsBox(v), accountsBox(v), stopBox(v)
  ]
  m.replaceChildren(...sections)
  // Pictures are loaded with the sign-in key, so they are fetched and shown here.
  m.querySelectorAll('img[data-m]').forEach((i) => media(i.dataset.m).then((u) => i.src = u))
}

function boot() {
  const r = document.getElementById('root')
  if (!tok) {
    const i = E('input', { type: 'password', autocomplete: 'current-password', 'aria-label': 'Studio key', placeholder: 'Your studio key' })
    r.replaceChildren(E('form', { class: 'k', onsubmit: async (e) => { e.preventDefault(); tok = i.value; try { await api('GET', '/api/toon'); sessionStorage.setItem('t', tok); show() } catch (x) { tok = ''; say(x.message) } } }, E('h1', {}, 'Animation studio'), i, E('button', { class: 'q' }, 'Open')))
    return
  }
  r.replaceChildren(E('main', {}))
  show()
}
addEventListener('hashchange', () => show())
boot()
