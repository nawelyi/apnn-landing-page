import { squareSandbox as pilot, reader } from '../../business/config.js'
if (pilot.api !== 'https://xjytnzhlqnrfswhaamvg.supabase.co')
  throw Error('Pilot only')
const panel = document.querySelector('#panel'),
  warning = document.querySelector('#warning')
let busy = false,
  pick = null,
  accepted = false,
  data,
  proof,
  target
const store = 'apnn.practice.tab'
let token = sessionStorage.getItem(store) || ''
const format = (t) =>
  new Date(t).toLocaleString('en-US', {
    timeZone: 'America/Chicago',
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }) + ' CT'
function element(type, text = '', parent = panel, cls = '') {
  const e = document.createElement(type)
  e.textContent = text
  e.className = cls
  parent.append(e)
  return e
}
function reset() {
  panel.replaceChildren()
  warning.textContent = ''
  window.scrollTo(0, 0)
}
async function run(job) {
  if (busy) return
  busy = true
  warning.textContent = ''
  panel.setAttribute('aria-busy', 'true')
  try {
    await job()
  } catch (e) {
    warning.textContent =
      e.message === 'Failed to fetch'
        ? 'Check your connection and try again.'
        : e.message
    if (!panel.querySelector('button')) button('TRY AGAIN', reload)
  } finally {
    busy = false
    panel.removeAttribute('aria-busy')
  }
}
function button(text, fn, cls = '') {
  const b = element('button', text, panel, cls)
  b.onclick = () => run(fn)
  return b
}
function input(title, numeric = false) {
  const e = element('input')
  e.autocapitalize = 'characters'
  e.autocomplete = 'off'
  e.spellcheck = false
  e.placeholder = title
  e.setAttribute('aria-label', title)
  e.maxLength = numeric ? 6 : 16
  if (numeric) e.inputMode = 'numeric'
  return e
}
async function rpc(name, args) {
  const r = await fetch(pilot.api + '/rest/v1/rpc/giveaway_' + name, {
    method: 'POST',
    headers: { apikey: pilot.key, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
    signal: AbortSignal.timeout(16000),
  })
  const body = await r.json()
  if (!r.ok || body.error) {
    const msg = body.message || body.error || ''
    if (msg.includes('Invitation'))
      throw Error('Check your invitation code or ask APNN for a new one.')
    if (msg.includes('wait'))
      throw Error('Wait one minute before requesting another code.')
    if (msg.includes('code'))
      throw Error(
        'Check the six digits in the practice inbox. Request a new code if it expired.',
      )
    throw Error('Practice unavailable. Reload this page to check your status.')
  }
  return body
}
async function publication(table, slug, cols) {
  const r = await fetch(
    reader.api +
      '/rest/v1/' +
      table +
      '?select=' +
      cols +
      '&slug=eq.' +
      encodeURIComponent(slug),
    {
      headers: { apikey: reader.key },
      cache: 'no-store',
      signal: AbortSignal.timeout(11000),
    },
  )
  if (!r.ok) throw Error('Could not load the directory. Please try again.')
  return (await r.json())[0]
}
async function play(action = 'read', extra = {}) {
  const result = await rpc('play', { action, payload: { token, ...extra } })
  if (!result.pilot) throw Error('Practice is closed.')
  return result
}
function prize() {
  const card = element('article')
  element('small', 'THIS WEEK’S PRACTICE PRIZE', card)
  element('h1', data.plan.prize, card)
  element('h2', data.plan.provider, card)
  element('p', 'Drawing · ' + format(data.draw), card)
}
function start() {
  reset()
  if (data.plan) prize()
  element('h2', 'ENTER YOUR INVITATION CODE')
  element(
    'p',
    'Use the private code from APNN. You’ll play as a guest. No personal details or real email needed.',
  )
  const code = input('INVITATION CODE')
  const btn = button('START PRACTICE', async () => {
    const invite = code.value.trim().replace(/[ -]/g, '').toUpperCase()
    if (!/^[A-F0-9]{12}$/.test(invite))
      throw Error('Enter the 12 characters from your invitation.')
    proof = await rpc('practice', { invite })
    verify()
  })
  code.onkeydown = (e) => {
    if (e.key === 'Enter') btn.click()
  }
}
function verify() {
  reset()
  element('h1', 'VERIFY YOUR ENTRY')
  const card = element('article')
  element('small', 'PRACTICE INBOX', card)
  element('p', 'Your six-digit code expires in 10 minutes.', card)
  element('div', proof.practicePin, card, 'pin')
  element('p', 'This is a test mailbox. No email was sent.')
  const pin = input('VERIFICATION CODE', true)
  const b = button('VERIFY & CONTINUE', async () => {
    if (!/^\d{6}$/.test(pin.value)) throw Error('Enter six digits.')
    const v = await rpc('access', {
      action: 'verify',
      payload: { challenge: proof.challenge, pin: pin.value },
    })
    token = v.token
    sessionStorage.setItem(store, token)
    proof = null
    reset()
    await reload()
  })
  pin.onkeydown = (e) => {
    if (e.key === 'Enter') b.click()
  }
  button('REQUEST A NEW CODE', start, 'line')
}
const refs = () => ({ day: data.day, week: data.week })
async function explore() {
  const section = await publication(
    'sections',
    data.mission.target,
    'title,reader_settings',
  )
  const groups = section?.reader_settings?.groups
  if (!groups?.length)
    throw Error(
      'Open the featured widget in the APNN app, then come back here.',
    )
  await play('explore', refs())
  reset()
  element('small', 'LIVE DIRECTORY · CATEGORIES')
  element('h1', section.title)
  element('p', section.reader_settings.subtitle)
  const card = element('article')
  for (const [i, g] of groups.entries()) {
    element('small', String(i + 1).padStart(2, '0'), card)
    element('h2', g, card)
  }
  button('BACK TO TODAY’S QUESTION', question)
}
function question() {
  reset()
  const m = data.mission
  element('small', 'TODAY’S QUESTION · ONE ATTEMPT')
  element('h1', m.question)
  element('p', 'Closes ' + format(data.closing))
  button('EXPLORE ' + target.title.toUpperCase(), explore, 'line')
  const choices = m.choices.map((v, i) =>
    button(
      String.fromCharCode(65 + i) + '   ·   ' + v,
      () => {
        pick = i
        paint()
      },
      'answer',
    ),
  )
  const label = element('label')
  const check = element('input', '', label)
  check.type = 'checkbox'
  check.checked = accepted
  check.onchange = () => {
    accepted = check.checked
    paint()
  }
  element('span', 'I agree to the practice rules below.', label)
  const send = button('SUBMIT MY ANSWER', async () => {
    data = await play('answer', { ...refs(), agree: accepted, pick })
    show()
  })
  function paint() {
    choices.forEach((b, i) =>
      b.setAttribute('aria-pressed', String(i === pick)),
    )
    send.disabled = pick === null || !accepted
  }
  paint()
  element('p', data.plan.rules)
}
function show() {
  reset()
  if (!data.verified) return start()
  const award = data.awards?.[0]
  if (award) {
    element('small', 'SIMULATION ONLY · NOT REDEEMABLE')
    element('h1', award.prize)
    if (award.status === 'offered') {
      element(
        'p',
        'You were selected in the practice draw. Claim by ' +
          format(award.deadline),
      )
      button('CLAIM MY PRACTICE PRIZE', async () => {
        data = await play('claim', { id: award.id })
        show()
      })
    } else if (award.code) {
      element('h2', award.code.match(/.{4}/g).join(' '))
      element('p', award.instructions)
      element('p', 'Expires ' + format(award.until))
    } else element('p', award.status.toUpperCase())
  } else if (!data.mission) {
    element('h1', data.last?.pending ? 'DRAW IN PROGRESS' : 'PRACTICE CLOSED')
    element('p', 'There is no open question right now.')
  } else if (data.answered) {
    element('small', 'PRACTICE RESULT')
    element('h1', data.correct ? 'YOU’RE ENTERED' : 'NOT QUITE')
    element('p', data.mission.hint)
    element(
      'h2',
      data.correct
        ? 'Your answer earned one practice entry. This is not a win.'
        : 'No entry for this question.',
    )
    element('p', 'Practice entries this week · ' + data.entries)
    prize()
    element(
      'p',
      'Return here after the drawing to check your result. No real prize will be issued.',
    )
  } else return question()
  button('REFRESH STATUS', reload, 'line')
}
async function reload() {
  const previous = data?.day
  data = await play()
  if (data.day !== previous) {
    pick = null
    accepted = false
  }
  if (data.mission && !data.answered)
    target = await publication('sections', data.mission.target, 'title')
  show()
}
publication('published_community_zones', 'ascension-parish-giveaways', 'title')
  .then((row) => {
    if (row) document.querySelector('#brand').textContent = row.title
  })
  .catch(() => {})
run(reload)
