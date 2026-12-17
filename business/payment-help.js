const recipient='contact@ascensionparishnewsnow.net'

function timestamp(date){
  const central=new Intl.DateTimeFormat('en-US',{
    timeZone:'America/Chicago', dateStyle:'medium', timeStyle:'long'
  }).format(date)
  return central+' ('+date.toISOString()+')'
}

// Only checkout context is accepted here. Never pass a card token, signature,
// payment provider payload, or the contents of the payment form into the draft.
export function paymentHelpDraft({business,email,amount,id,attemptedAt,status},clickedAt){
  const line=value=>String(value??'').replace(/[\r\n]+/g,' ').trim()
  const subject='APNN payment help'+(id?' · '+line(id):'')
  const body=[
    'Hi APNN team,',
    'I need help with my business listing payment. Please check its status and let me know what to do next.',
    '',
    'Business: '+line(business),
    'Account email: '+line(email),
    'Checkout amount: '+line(amount)+' USD',
    'APNN reference: '+(id||'No order submitted'),
    ...(attemptedAt?['Attempt started: '+timestamp(attemptedAt)]:[]),
    'Help requested: '+timestamp(clickedAt),
    'Checkout status: '+line(status),
    '',
    'Additional information (optional):',
    'Please leave out card numbers, security codes and passwords.'
  ].join('\r\n')
  return {body,href:'mailto:'+recipient+'?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body)}
}
