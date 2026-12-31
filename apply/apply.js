import { reader } from '../business/config.js'
const el = (id) => document.getElementById(id)
const form = document.querySelector('form')
const submit = form.querySelector('[type=submit]')
const { resume, experience, consent, mode } = form.elements
const params = new URLSearchParams(location.search)
const request = crypto.randomUUID()
const selected = new Map()
const limit = 100
let jobs = [], step = 0
const pages = ['jobs', 'profile', 'review']
const titles = ['Choose jobs', 'Your profile', 'Review & send']
const actions = ['Your profile →', 'Review →', 'Send application']
const plural = (count, name) => count + ' ' + name + (count === 1 ? '' : 's')
function report(id, text) {
  el(id).textContent = text
  el(id).focus()
}
function add(node, tag, text) {
  const child = document.createElement(tag)
  if (text) child.textContent = text
  node.append(child)
  return child
}
function groupBy(list, key) {
  const result = new Map()
  for (const item of list) {
    if (!result.has(item[key])) result.set(item[key], [])
    result.get(item[key]).push(item)
  }
  return result
}
function employers() {
  return groupBy(selected.values(), 'employer')
}
function count() {
  return plural(selected.size, 'job') + ' · ' + plural(employers().size, 'employer')
}
function updateCount() {
  el('count').textContent = count()
  submit.disabled = step === 0 && !selected.size
  if (step === 2) submit.textContent = 'Send to ' + plural(employers().size, 'employer')
}
async function available() {
  const r = await fetch(reader.api + '/rest/v1/rpc/available_jobs', {
    method: 'POST',
    headers: { apikey: reader.key, 'Content-Type': 'application/json' },
    body: '{}',
    signal: AbortSignal.timeout(20000),
    cache: 'no-store',
  })
  if (!r.ok) throw Error()
  const rows = await r.json()
  if (!Array.isArray(rows)) throw Error()
  return rows
}
function show(i) {
  step = i
  consent.checked = false
  el('error').textContent = ''
  el('role').textContent = titles[i]
  el('progress').textContent = i === 0
    ? plural(jobs.length, 'opening') + ' · Choose positions first, then fill out one profile.' +
      (jobs.length > limit ? ' Up to 100 jobs per application.' : '')
    : ''
  form.hidden = el('steps').hidden = false
  pages.forEach((id, n) => {
    el(id).hidden = n !== i
    const marker = el('steps').children[n]
    if (i === n) marker.setAttribute('aria-current', 'step')
    else marker.removeAttribute('aria-current')
  })
  el('back').hidden = i === 0
  submit.textContent = actions[i]
  if (i === 0) draw()
  if (i === 2) review()
  updateCount()
  el('role').focus({ preventScroll: true })
  window.scrollTo(0, 0)
}
async function load() {
  try {
    jobs = await available()
    if (!jobs.length) {
      el('role').textContent = 'One application, multiple jobs'
      el('overview').hidden = false
      report('progress', 'No openings accept a shared application right now. For current listings, use the application link on each job.')
      return
    }
    const initial = jobs.find((j) =>
      j.job === params.get('job') && j.employer === params.get('employer')
    )
    if (initial) selected.set(initial.job, initial)
    show(0)
    if (params.has('job')) {
      el('progress').textContent = initial
        ? initial.title + ' · ' + initial.business +
          ' is selected. Add or remove positions below.'
        : 'The original posting has changed or closed. Choose another job below.'
    }
  } catch {
    report('progress', 'Couldn’t load jobs. Check your connection and reopen Who’s Hiring.')
  }
}
let by = 'category'
for (const id of ['category', 'business']) {
  el(id).onclick = () => {
    by = id === 'business' ? 'employer' : 'category'
    for (const tab of ['category', 'business']) el(tab).setAttribute('aria-pressed', String(id === tab))
    draw()
  }
}
el('clear').onclick = () => {
  selected.clear()
  el('error').textContent = ''
  draw()
}
function draw() {
  const term = el('search').value.trim().toLowerCase()
  const visible = jobs.filter((j) =>
    [j.category, j.title, j.business, j.summary].join(' ').toLowerCase().includes(term)
  )
  const root = el('groups')
  root.replaceChildren()
  if (!visible.length) add(root, 'p', 'No matches. Clear your search to see other positions.')
  const groups = [...groupBy(visible, by)]
  const first = jobs.find(j => j.job === params.get('job') && j.employer === params.get('employer'))?.[by] ?? (by === 'category' ? params.get('category') : null)
  el('all').disabled = !visible.length
  el('all').textContent = term ? 'Select matches (' + visible.length + ')' : 'Select all jobs (' + jobs.length + ')'
  el('all').onclick = () => {
    if (selected.size + visible.filter(j => !selected.has(j.job)).length > limit) {
      report('error', 'Choose up to 100 jobs per application. Narrow your search or select smaller groups.')
      return
    }
    el('error').textContent = ''
    for (const item of visible) selected.set(item.job, item)
    draw()
  }
  groups.sort(([a], [b]) => Number(b === first) - Number(a === first))
  for (const [key, items] of groups) {
    const category = by === 'employer' ? items[0].business : key
    const block = add(root, 'section')
    block.className = 'category'
    const head = add(block, 'div')
    const label = add(head, 'label')
    const all = add(label, 'input')
    all.type = 'checkbox'
    all.setAttribute('aria-label', (term ? 'Select matches in ' : 'Select all in ') + category)
    const name = add(label, 'span', category)
    const tally = add(name, 'span')
    const more = add(head, 'button')
    more.type = 'button'
    const list = add(block, 'div')
    const boxes = []
    function expand(open) {
      list.hidden = !open
      more.textContent = open ? 'Hide −' : 'View +'
      more.setAttribute('aria-expanded', String(open))
      more.setAttribute('aria-label', (open ? 'Hide ' : 'Show ') + category + ' jobs')
    }
    more.onclick = () => expand(list.hidden)
    function sync() {
      const n = items.filter((j) => selected.has(j.job)).length
      all.checked = n === items.length
      all.indeterminate = n > 0 && n < items.length
      tally.textContent = n + ' of ' + items.length + ' selected' +
        (term ? ' · matches only' : '')
      boxes.forEach((box, i) => box.checked = selected.has(items[i].job))
      updateCount()
    }
    function choose(rows, on) {
      if (on && selected.size + rows.filter((j) => !selected.has(j.job)).length > limit) {
        report('error', 'Choose up to ' + limit + ' positions per application.')
      } else {
        el('error').textContent = ''
        for (const item of rows) on ? selected.set(item.job, item) : selected.delete(item.job)
      }
      sync()
    }
    all.onchange = () => choose(items, all.checked)
    for (const item of items) {
      const line = add(list, 'label')
      const box = add(line, 'input')
      box.type = 'checkbox'
      box.value = item.job
      box.onchange = () => choose([item], box.checked)
      boxes.push(box)
      const copy = add(line, 'span', item.title)
      add(copy, 'span', by === 'employer' ? item.category : item.business)
      if (item.summary && item.summary !== item.business) add(copy, 'small', item.summary)
    }
    expand(!!term || groups.length === 1 || key === first)
    sync()
  }
}
el('search').oninput = draw
function review() {
  const f = new FormData(form)
  el('details').textContent = ['name', 'email', 'phone', 'availability', 'experience'].map((k) =>
    f.get(k).trim()
  )
    .concat(mode.value === 'pdf' ? 'PDF · ' + resume.files[0]?.name : '').filter(Boolean).join(
      '\n',
    )
  const root = el('recipients')
  root.replaceChildren()
  for (const items of employers().values()) {
    const grouped = items.length > 4
    const card = add(root, grouped ? 'details' : 'div')
    add(
      card,
      grouped ? 'summary' : 'strong',
      items[0].business + (grouped ? ' · ' + plural(items.length, 'job') : ''),
    )
    const roles = add(card, 'ul')
    for (const item of items) add(roles, 'li', item.title)
  }
}
form.addEventListener('input', () => {
  el('error').textContent = ''
})
for (const radio of mode) {
  radio.onchange = () => {
    el('attachment').hidden = mode.value !== 'pdf'
    el('manual').hidden = false
    el('description').textContent = mode.value === 'pdf'
      ? 'Experience and skills · optional'
      : 'Experience and skills'
    if (mode.value !== 'pdf') resume.value = ''
  }
}
function profile() {
  const values = new FormData(form)
  if (!values.get('name').trim() || !values.get('availability').trim()) {
    return 'Enter your name and availability.'
  }
  if (
    !form.elements.email.validity.valid ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.get('email').trim())
  ) return 'Check your email address.'
  const phone = values.get('phone').trim()
  if (!/^[+0-9 ().-]{7,30}$/.test(phone) || phone.replace(/\D/g, '').length < 7) {
    return 'Check your phone number.'
  }
  if (!mode.value) return 'Choose whether you have a résumé.'
  if (mode.value === 'manual' && !experience.value.trim()) {
    return 'Describe your experience, skills or interests.'
  }
  const file = resume.files[0]
  if (
    mode.value === 'pdf' && (!file?.size || file.size > 3145728 || !/.+\.pdf$/i.test(file.name))
  ) return 'Choose a PDF up to 3 MB or select the option to write your experience.'
  return ''
}
el('back').onclick = () => show(step - 1)
form.onsubmit = async (event) => {
  event.preventDefault()
  if (submit.disabled || form.inert) return
  if (!selected.size) return report('error', 'Choose at least one job.')
  if (step === 0) return show(1)
  const error = profile()
  if (error) {
    if (step !== 1) show(1)
    return report('error', error)
  }
  if (step === 1) return show(2)
  if (!consent.checked) {
    return report('error', 'Confirm who will receive your application before sending.')
  }
  const values = new FormData(form)
  if (mode.value === 'manual') values.delete('resume')
  values.set(
    'choices',
    JSON.stringify([...selected.values()].map(({ job, stamp }) => ({ job, stamp }))),
  )
  values.set('share', 'selected-employers-email-v1')
  values.set('request', request)
  el('error').textContent = ''
  submit.disabled = form.inert = true
  submit.textContent = 'Sending…'
  try {
    const response = await fetch(reader.api + '/functions/v1/apnn-jobs', {
      method: 'POST',
      headers: { apikey: reader.key },
      body: values,
      signal: AbortSignal.timeout(35000),
      redirect: 'error',
    })
    if (response.status === 410) {
      jobs = await available()
      const lost = []
      for (const [id, item] of selected) {
        if (!jobs.some((j) => j.job === id && j.stamp === item.stamp)) {
          selected.delete(id)
          lost.push(item.title + ' · ' + item.business)
        }
      }
      el('search').value = ''
      show(0)
      return report(
        'error',
        'Nothing was sent. Review the updated list.' +
          (lost.length ? ' Removed changed or closed jobs: ' + lost.join(', ') : ''),
      )
    }
    if ([413, 422].includes(response.status)) {
      show(1)
      return report(
        'error',
        'Choose a valid, unlocked PDF up to 12 pages and 3 MB, or write your experience instead.',
      )
    }
    if (response.status === 429) {
      return report('error', 'Too many applications. Please wait and try again later.')
    }
    if (!response.ok || !(await response.json()).accepted) throw Error()
    form.reset()
    el('steps').hidden = form.hidden = true
    el('role').textContent = 'Application received'
    report(
      'progress',
      count() +
        '. Your application is in each selected business’s inbox. Email delivery is queued.',
    )
    selected.clear()
    el('details').textContent = ''
    el('recipients').replaceChildren()
    window.scrollTo(0, 0)
  } catch {
    report('error', 'We couldn’t confirm delivery. Retry here without changing your information.')
  } finally {
    submit.disabled = form.inert = false
    if (!form.hidden) {
      submit.textContent = actions[step]
      updateCount()
      if (el('error').textContent) el('error').focus()
    }
  }
}
load()
