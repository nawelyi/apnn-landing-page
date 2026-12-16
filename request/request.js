import { reader } from '../business/config.js'
const el = (x) => document.getElementById(x)
const params = new URLSearchParams(location.search)
const mode = ['services', 'promotion'].includes(params.get('type'))
  ? params.get('type')
  : 'jobs'
document
  .querySelector('nav a[href="?type=' + mode + '"]')
  .setAttribute('aria-current', 'page')
const status = el('status'),
  form = document.querySelector('form'),
  btn = form.querySelector('button')
async function api(path, payload) {
  const r = await fetch(reader.api + '/rest/v1/' + path, {
    signal: AbortSignal.timeout(20000),
    method: payload ? 'POST' : 'GET',
    headers: { apikey: reader.key, 'Content-Type': 'application/json' },
    body: payload ? JSON.stringify(payload) : undefined,
  })
  if (!r.ok) throw Error()
  return r.json()
}
function add(parent, tag, text) {
  const n = document.createElement(tag)
  if (text) n.textContent = text
  parent.append(n)
  return n
}
async function services() {
  const [{ title, config: c }] = await api(
    'community_zones?select=title,config&slug=eq.our-services&visible=eq.true',
  )
  const s = el('services')
  if (c.banner?.startsWith(reader.api + '/storage/')) {
    const img = add(s, 'img')
    img.src = c.banner
    img.alt = title
    img.className = 'hero'
  }
  add(s, 'h1', c.subtitle || title)
  add(s, 'p', c.intro)
  const links = add(s, 'div')
  links.className = 'links'
  if (c.phone)
    add(links, 'a', 'Call ' + c.phone).href =
      'tel:' + c.phone.replace(/[^\d+]/g, '')
  if (c.email)
    add(links, 'a', c.email).href = 'mailto:' + encodeURIComponent(c.email)
  for (const row of c.guides || []) {
    const details = add(s, 'details')
    add(details, 'summary', row.label)
    add(details, 'p', row.body)
    if (/^https:\/\//.test(row.url))
      add(details, 'a', 'Learn more').href = row.url
  }
  add(s, 'p', c.footer)
  s.hidden = false
}
let retry
const get = (id) => el(id).value.trim()
async function quote() {
  const jobs = mode === 'jobs'
  document.querySelector('h1').textContent = jobs
    ? 'Find your next hire.'
    : 'Promote a local offer.'
  el('prompt').textContent = jobs ? 'Job title' : 'Offer headline'
  el('details').textContent = jobs
    ? 'Role, schedule and qualifications'
    : 'Offer details, restrictions and where to redeem'
  el('hiring').hidden = !jobs
  el('schedule').hidden = jobs
  for (const id of ['category', 'location', 'apply']) el(id).required = jobs
  el('dates').required = !jobs
  if (jobs) {
    el('method').onchange = () => {
      const hosted = get('method') === 'hosted'
      el('externalMethod').hidden = hosted
      el('apply').required = !hosted
      el('methodHint').hidden = !hosted
    }
    el('method').onchange()
    const [group] = await api(
      'directory_groups?select=id&visible=eq.true&name=eq.Hiring%20Directory',
    )
    const categories = await api(
      'directory_categories?select=id,name&visible=eq.true&order=position.asc&group_id=eq.' +
        group.id,
    )
    if (!categories.length) throw Error()
    for (const c of categories)
      add(el('category'), 'option', c.name).value = c.id
    if (categories.some((c) => c.id === params.get('category')))
      el('category').value = params.get('category')
  }
  el('quote').hidden = false
  btn.disabled = false
}
form.onsubmit = async (e) => {
  e.preventDefault()
  if (btn.disabled) return
  const details = { business: get('business'), title: get('title') }
  if (mode === 'jobs')
    Object.assign(details, {
      category: get('category'),
      section: el('category').selectedOptions[0].textContent,
      apply: get('method') === 'hosted' ? 'Apply Now in APNN' : get('apply'),
      hosted: get('method') === 'hosted',
      location: get('location'),
      pay: get('pay'),
    })
  else details.dates = get('dates')
  const draft = JSON.stringify({
    details,
    kind: mode,
    email: get('email'),
    message: get('body'),
  })
  if (!retry || retry.draft !== draft)
    retry = {
      draft,
      device: Array.from(crypto.getRandomValues(new Uint8Array(32)), (n) =>
        n.toString(16).padStart(2, '0'),
      ).join(''),
      request_id: crypto.randomUUID(),
    }
  btn.disabled = true
  form.inert = true
  status.textContent = 'Sending…'
  try {
    const result = await api('rpc/reader_conversation', {
      ...JSON.parse(draft),
      device: retry.device,
      request_id: retry.request_id,
    })
    if (!result.ref) throw Error()
    el('quote').hidden = true
    status.textContent =
      'Request received · ' +
      result.ref.slice(0, 8).toUpperCase() +
      '. The APNN team will contact you by email. No payment has been taken.'
  } catch {
    status.textContent =
      'Unable to confirm receipt. Check your details and retry in a minute.'
    btn.disabled = false
    form.inert = false
  }
  status.focus()
}
try {
  await (mode === 'services' ? services() : quote())
  status.textContent = ''
} catch {
  status.textContent =
    'Unable to load this page. Refresh or email contact@ascensionparishnewsnow.net.'
}
