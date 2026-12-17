import test from 'node:test'
import assert from 'node:assert/strict'
import {paymentHelpDraft} from '../business/payment-help.js'

test('support draft routes to APNN and timestamps the help click separately from the attempt',()=>{
  const attempt={business:'Jones & Sons',email:'owner+shop@example.test',amount:'$100.00',
    id:'order-id',attemptedAt:new Date('2026-12-17T18:00:00Z'),status:'Confirmed card decline · INVALID_EXPIRATION',
    source_id:'secret-token',signature:'private-signature'}
  const draft=paymentHelpDraft(attempt,new Date('2026-12-17T18:07:00Z'))
  const link=new URL(draft.href)
  assert.equal(link.pathname,'contact@ascensionparishnewsnow.net')
  assert.match(link.searchParams.get('subject'),/order-id/)
  assert.equal(link.searchParams.get('body'),draft.body)
  for(const text of ['Jones & Sons','$100.00','INVALID_EXPIRATION','owner+shop@example.test','18:00:00.000Z','18:07:00.000Z'])assert.ok(draft.body.includes(text))
  assert.doesNotMatch(draft.body,/secret-token|private-signature/)
})
test('help before the first submission does not invent a payment reference',()=>{
  const {body}=paymentHelpDraft({amount:'$100.00',status:'Card details could not be verified before submission.'},new Date())
  assert.match(body,/No order submitted/)
  assert.doesNotMatch(body,/Attempt started:/)
})
