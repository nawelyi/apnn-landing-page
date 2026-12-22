import { reader } from '../business/config.js'

const form = document.querySelector('#remove')
const submit = form.querySelector('button')
const status = document.querySelector('#result')
submit.disabled = false
form.addEventListener('submit', async event => {
  event.preventDefault()
  if (submit.disabled || !form.reportValidity()) return
  submit.disabled = true
  status.textContent = 'Sending your request…'
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 15000)
  try {
    const response = await fetch(reader.api + '/rest/v1/reader_feedback', {
      method: 'POST', signal: controller.signal, credentials: 'omit',
      headers: { apikey: reader.key, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify({
        kind: 'Other', contact: form.querySelector('#address').value.trim(),
        body: 'ACCOUNT DELETION REQUEST — Permanent deletion requested. Verify ownership via the registered email before taking action. Complete within 30 days of verification and notify the owner.'
      })
    })
    if (!response.ok) throw new Error()
    form.reset()
    form.hidden = true
    status.textContent = 'Request received. If the account exists, our team will contact its registered email to confirm ownership. No data has been deleted yet.'
  } catch {
    status.textContent = 'We could not confirm receipt. Please try again or contact our team below.'
    submit.disabled = false
  } finally {
    clearTimeout(timer)
    status.focus()
  }
})
