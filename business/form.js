import {paymentHelpDraft} from './payment-help.js'
import {weeklyHours} from './schedule.js'
import {feeControl} from './staff-fee.js'
import {pilotSelection,directoryLink} from './pilot-selection.js?v=section-1'
import {reader, squareSandbox} from './config.js?v=pilot-1'
import {directoryPlan, businessDate, cents, dollars} from './pricing.js?v=term-1'
import {liveConfiguration,checkOwnerEmail, pilotEnabled, labView, labRecipientAllowed, postCheckout, renewalDate, calendarDate, cardDetails, attachSquareCard, attachWallet, destroy, walletNames, walletPayload} from './square.js?v=checkout-7'

const $ = id=>document.getElementById(id)
const all = selector=>[...document.querySelectorAll(selector)]
const fields = ['name','address','phone','hours','description','website','logo_url','order_url']
const labels = {directory:'Business Directory', hiring:'Now Hiring', weekend:'Weekend Specials', bid:'Top Spot inquiry'}
const stages = ['categoryStep','profileStep','reviewStep','finish']
const local = location.origin==='http://127.0.0.1:55174'
const sandbox = window.top===window && window.isSecureContext && pilotEnabled(location.href,squareSandbox)
const lab = sandbox && labView(location.href,squareSandbox)
const hostedDemo = sandbox && !lab
const checkoutEnabled = ()=>local || sandbox || live
let api = local ? {api:'http://127.0.0.1:55321',key:'sb_publishable_apnn_local'} : sandbox ? squareSandbox : reader
let live=false
const services = ()=>catalog?.weekend===0?['directory','weekend']:['directory']
const form = $('signup')
let groups=[], categories=[], rates=[], catalog, step=0, card, busy=false, locked=false
let renderId=0, wallets={}, renewalSource='', renewalTimeout
let approvedLabEmail='', restaurantFile
const method=()=>sandbox ? document.querySelector('[name=method]:checked').value : 'card'
const group = ()=>groups.find(g=>g.id===$('group').value)
const category = ()=>categories.find(c=>c.id===$('category').value && c.group_id===group()?.id)
const applianceCategoryId = '9ca94aeb-8e59-4833-bc25-2a9b086413ba'
const shortProfile = ()=>category()?.id===applianceCategoryId
const optionalApplianceFields = ['phone','address','description','logo_url','order_url']
const rate = ()=>rates.find(r=>r.category_id===category()?.id)
const restaurant = ()=>rate()?.restaurant ?? group()?.name.toLowerCase()==='restaurants'
const term = ()=>catalog && services().includes('directory') ? $('billing').value : 'monthly'
const hours=weeklyHours($,display)
const fee=feeControl($,()=>({api,email:value('email'),shop:value('name'),category:category()?.id,version:catalog.version,
  max:catalog.setup_directory,busy:busy||locked,live:live&&step===2,total:plan().today}),restart=>{
    if(step!==2||busy||locked)return
    if(restart){closePayment();review()}
    else if(fee.editing())review(true)
    showPrice()
    updateButtons()
})
const plan = ()=>directoryPlan(fee.amount===undefined?catalog:{...catalog,setup_directory:fee.amount},rate()?.tier ?? (group()?.name.toLowerCase()==='restaurants'?'standard':'review'),term())
function breakdown(q){
  const rows=[line('One-time onboarding',dollars(q.setup)),line(q.prepaid?'12 months':'First month',dollars(q.gross??q.first))]
  if(q.savings)rows.push(line('Annual savings · '+q.percent+'%', '−'+dollars(q.savings)))
  return rows
}
const canSubmit = ()=>checkoutEnabled() && Boolean(plan().today || plan().interest)
const node = (type,text='',cls='')=>Object.assign(document.createElement(type),{textContent:text,className:cls})
const value = key=>$(key).value.trim()
let supportAttempt
let supportStatus='Checkout open; payment not submitted.'
function paymentHelpStatus(status){
  supportStatus=status
  for(const link of [$('headerHelp'),$('paymentHelpLink')])link.href='mailto:contact@ascensionparishnewsnow.net'
  $('helpFallback').hidden=true
  $('helpFallback').open=false
  $('helpDraft').value=''
  $('copyHelpStatus').textContent=''
}
function prepareHelpEmail(event){
  if($('paymentHelp').hidden)return
  const context=supportAttempt??{business:value('name'),email:value('email'),amount:dollars(plan().today)}
  const draft=paymentHelpDraft({...context,status:supportStatus},new Date())
  event.currentTarget.href=draft.href
  $('helpDraft').value=draft.body
  $('helpFallback').hidden=false
}
$('paymentHelpLink').onclick=$('headerHelp').onclick=prepareHelpEmail
$('copyHelp').onclick=async()=>{
  try{
    await navigator.clipboard.writeText($('helpDraft').value)
    $('copyHelpStatus').textContent='Message copied.'
  }catch{
    $('helpDraft').select()
    $('copyHelpStatus').textContent='Select Copy to copy the message.'
  }
}
function error(text){
  $('error').textContent=text
  $('error').hidden=!text
  if (text) $('error').focus()
}
function line(label,price){
  const row=node('div','','costline')
  row.append(node('span',label),node('b',price))
  return row
}
function showPrice(){
  const box=$('cost'), q=plan()
  $('paymentOptions').hidden=!catalog || !services().includes('directory')
  const pct=catalog?.annual_discount_percent
  $('billingHelp').textContent=(catalog?.weekend===0?'Weekend Specials included. ':'')+'A 12-month agreement is required. Pay monthly or pay in full upfront'+(pct?' and save '+pct+'% on service.':'.')
  $('saving').textContent=pct?'Save '+pct+'% on 12 months of service when you pay in full by card or check. The onboarding fee stays the same.':'Pay monthly or prepay one year.'
  $('planDetail').textContent=q.reason || (q.prepaid?(q.check?'Payment pending until APNN verifies your check. ':'')+dollars(q.today)+' including onboarding. No automatic renewal.':dollars(q.today)+' today including onboarding. Then '+dollars(q.monthly)+' a month for 11 more months. Total including onboarding: '+dollars(q.today+11*q.monthly)+'.')
  $('testCard').hidden=!sandbox || q.check
  const products=services()
  if(catalog && !local && !sandbox){
    $('directoryRate').textContent=category() && ['standard','premium'].includes(rate()?.tier)?' · '+dollars(rate().tier==='premium'?catalog.premium_directory:catalog.directory)+'/month':''
  }
  const needsCategory=products.includes('directory') && !products.includes('hiring')
  $('eligibility').hidden=!checkoutEnabled() || (!category() && (!q.reason || needsCategory))
  $('eligibility').textContent=q.reason || (q.today ?
    (live?(q.check?'Payment by check':'Card payment'):sandbox?'Test checkout':'Test checkout')+' · '+dollars(q.today)+' today. '+schedule(q,businessDate()):'')
  $('finishLabel').hidden=!canSubmit()
  $('reviewLabel').textContent=q.today&&checkoutEnabled()?'3 · Review & pay':'3 · Review'
  box.replaceChildren()
  if(!category()) return box.append(node('p','Choose a category to see your plan.'))
  box.append(node('p',category().name),node('p',services().map(x=>labels[x]).join(' + ')))
  if(q.reason) return box.append(node('p',q.reason))
  box.append(node('strong',dollars(q.today)),node('p',!checkoutEnabled()?'Estimated initial cost':live?(q.check?'Amount due by check':step===3?'Order total':'Due today'):step===3?'Initial test amount':'Due today · test only'),
    ...breakdown(q),
    node('p',checkoutEnabled()?schedule(q,businessDate()):q.prepaid?'12 months. No automatic renewal.':dollars(q.monthly)+' per month after the first month.'))
}
function schedule(q,start){
  if(q.prepaid){
    const [year,m,d]=start.split('-').map(Number)
    const ends=new Date(Date.UTC(year+1,m-1,Math.min(d,new Date(Date.UTC(year+1,m,0)).getUTCDate())))
    return 'Service ends '+calendarDate(ends.toISOString().slice(0,10))+'. No automatic renewal.'
  }
  return '11 more monthly payments of '+dollars(q.monthly)+' starting '+calendarDate(renewalDate(start))+'. No automatic renewal.'
}
function profile(){
  const p=Object.fromEntries(fields.map(k=>[k,value(k)]))
  if(shortProfile()){
    for(const key of [...optionalApplianceFields,'hours']) p[key]=''
  }else if(!$('week').hidden){
    p.address=[p.address,value('city'),[value('state'),value('zip')].filter(Boolean).join(' ')].filter(Boolean).join(', ')
    p.hours=hours()
  }
  p.fields=Object.fromEntries(all('#extra input').map(x=>[x.dataset.field,x.value.trim()]))
  if(restaurant()) p.menu=[]
  return p
}
function display(){
  const box=$('preview'), p=profile()
  box.replaceChildren(node('div',category()?.name||'Your category','category'),node('h3',p.name||'Your business'))
  if(p.logo_url && $('logo_url').validity.valid && step>=2){
    const logo=new Image()
    logo.alt='Business logo'
    logo.referrerPolicy='no-referrer'
    logo.onerror=()=>logo.replaceWith(node('p','Logo unavailable. Check the image link.'))
    logo.src=p.logo_url
    box.prepend(logo)
  }
  for (const v of [p.description,p.address,p.phone,p.hours]) if(v) box.append(node('p',v))
  for (const [k,v] of Object.entries(p.fields)) if(v) box.append(node('p',k+' · '+v))
  for (const [k,t] of [['website','Website or Facebook'],['order_url',$('orderLabel').textContent]]) {
    if(p[k] && $(k).validity.valid) box.append(Object.assign(node('a',t+' ↗'),{href:p[k],target:'_blank',rel:'noopener noreferrer'}))
  }
  $('reader').hidden=step===0
}
function selectGroup(){
  const list=categories.filter(c=>c.group_id===group()?.id)
  $('category').replaceChildren(new Option('Choose a category',''),...list.map(c=>new Option(c.name,c.id)))
  $('extra').replaceChildren()
  for(const k of group()?.fields||[]){
    const label=node('label',k)
    const input=document.createElement('input')
    input.dataset.field=k
    input.maxLength=2000
    label.append(input)
    $('extra').append(label)
  }
  selectCategory()
}
function selectCategory(){
  $('categoryName').textContent=category()?group().name+' / '+category().name:''
  const compact=shortProfile()
  const imported=local||sandbox
  for(const key of optionalApplianceFields) $(key).closest('label').hidden=compact
  $('week').hidden=$('locationFields').hidden=$('verifyLabel').hidden=compact||imported
  $('legacyHours').hidden=compact||!imported
  $('orderLabel').textContent='Make a Reservation URL'
  showPrice()
  display()
}
function draft(){
  return {format:'apnn-listing-1',demo:local||sandbox,group:group().name,category:category().name,email:value('email'),
    services:services(),profile:profile()}
}
async function sampleRestaurant(){
  if(!lab)throw Error()
  if(!restaurantFile){
    const response=await fetch('/restaurant.json',{cache:'no-store',redirect:'error',credentials:'omit',signal:AbortSignal.timeout(15000)})
    if(!response.ok)throw Error()
    restaurantFile=await response.blob()
  }
  return restaurantFile
}
async function upload(sample=false,reviewNow=false){
  if (live || !checkoutEnabled() || step!==0 || busy || (sample && !lab))return
  $('sample').disabled=$('upload').disabled=$('next').disabled=true
  try{
    const file=sample?await sampleRestaurant():$('upload').files[0]
    if(!file)return
    if(file.size>260000)throw Error()
    const d=JSON.parse(await file.text()), p=d.profile
    const g=groups.find(x=>x.name===d.group)
    const c=categories.find(x=>x.name===d.category && x.group_id===g?.id)
    if(!g||!c||d.format!=='apnn-listing-1'||!Array.isArray(d.services)||!p||
      !Array.isArray(p.menu??[])||(p.menu?.length||0)>100||p.menu?.some(x=>!x||typeof x!=='object'))throw Error()
    if(d.demo!==true || !d.services.length || d.services.some(x=>!Object.hasOwn(labels,x)))throw Error()
    $('group').value=g.id
    selectGroup()
    $('category').value=c.id
    for(const k of fields)$(k).value=typeof p[k]==='string'?p[k]:''
    $('email').value=approvedLabEmail||d.email||''
    for(const x of all('#extra input')) x.value=p.fields?.[x.dataset.field]||''
    selectCategory()
    show(1)
    if(reviewNow && validate())show(2)
  }catch{error(sample?'The sample restaurant could not load. Choose your category below or try again.':'Choose an APNN test listing with a current category and up to 100 menu items.')}
  finally{
    $('upload').value=''
    $('sample').disabled=$('upload').disabled=false
    updateButtons()
  }
}
function show(n){
  if(step===2 && n!==2)closePayment()
  if(n<2){
    fee.clear()
    supportAttempt=undefined
    paymentHelpStatus('Checkout open; payment not submitted.')
  }
  if(n===3)$('staffPassword').value=''
  $('watchListing').hidden=n!==0
  error('')
  step=n
  stages.forEach((id,i)=>$(id).hidden=i!==n)
  all('.steps span').forEach((el,i)=>i===n?el.setAttribute('aria-current','step'):el.removeAttribute('aria-current'))
  $('prev').hidden=n===0||n===3
  if(n===2){
    $('cardbox').after($('paymentHelp'))
    review()
  }
  if(n===3)$('ref').after($('paymentHelp'))
  updateButtons()
  showPrice()
  display()
  const title=$(stages[n]).querySelector('h2')
  title.tabIndex=-1
  title.focus({preventScroll:true})
  document.querySelector('.steps').scrollIntoView({block:'start',behavior:'instant'})
}
function updateButtons(){
  const q=plan()
  const needsCard=!q.check && (live||sandbox) && step===2 && Boolean(q.today)
  const wallet=method()!=='card'
  $('next').hidden=step===3 || !!renewalSource || (step===2 && !canSubmit())
  $('next').disabled=busy || locked || (needsCard && !card) || (step===2 && (fee.blocked() || (live && !ownerVerified)))
  for(const b of all('#staffFee button'))b.disabled=busy||locked||fee.pending||(b.id==='confirmFee'&&$('feeMessage').dataset.error==='true')
  $('paymentHelp').hidden=!(live && q.today && !q.check && (step===2 || step===3))
  $('prev').disabled=busy||fee.pending
  $('next').textContent=busy?'Processing…':['Continue →',q.today&&checkoutEnabled()?'Review & pay →':'Review listing →',
    q.interest?(live?'Submit inquiry':'Submit test inquiry'):
    q.check?'Send for check verification →':wallet?'Verify renewal card →':'Pay now · '+dollars(q.today)+(live?'':' · Test only'),''][step]
}
function review(preview=false){
  $('staffFee').hidden=!live || !category()
  const q=plan()
  $('reviewHeading').textContent=q.today&&checkoutEnabled()?'Review & pay':'Review your listing'
  $('review').replaceChildren(node('p',value('name')+' · '+category().name),
    node('p','Account email · '+value('email')),node('p',services().map(x=>labels[x]).join(' + ')))
  $('checkout').hidden=!q.today||!checkoutEnabled()
  if(!preview && (live||hostedDemo) && canSubmit())void verifyOwner()
  $('jump').hidden=fee.editing() || q.check || !(live||sandbox) || !q.today
  $('contact').hidden=canSubmit()
  $('accept').checked=$('recurring').checked=false
  $('signature').value=''
  if(!canSubmit())$('instructions').textContent=(q.reason||'Online payment is unavailable. You can contact APNN for a quote.')+(checkoutEnabled()?' Use Back to change your selection. Nothing was submitted.':'')
  else if(q.interest)$('instructions').textContent='This inquiry carries no charges.'
  else if(live)$('instructions').textContent=q.check?'Your listing will be reviewed after APNN verifies your check.':'APNN will review your listing after payment. Your listing becomes public only after approval.'
  else $('instructions').textContent=lab?.simulated?lab.banner:'Your listing will be reviewed before publication. No real funds will be transferred.'
  if(!canSubmit())inquiry()
  if(!q.today||!checkoutEnabled())return
  $('legal').value=value('name')
  $('today').value=businessDate()
  $('terms').textContent=catalog.terms
  $('review').append(...breakdown(q),line(q.check?'Due by check':'Due today',dollars(q.today)))
  const scheduleBox=node('div','','payment-schedule')
  if(q.prepaid)scheduleBox.append(node('strong',q.check?'Pay in full by check':'Pay in full by card'),node('p',schedule(q,value('today'))))
  else scheduleBox.append(node('strong','12-month agreement · monthly payments'),node('p',schedule(q,value('today'))),
    node('p','Today’s payment covers the first month. The onboarding fee is charged only once.'),
    line('Total for 12 months, including onboarding',dollars(q.today+11*q.monthly)))
  scheduleBox.append(node('p','Leaving early? Email contact@ascensionparishnewsnow.net. APNN will remove your listing. Any unpaid balance for the year is due within 30 days of your request.'))
  $('review').append(scheduleBox)
  updateAuthorization()
  if(!preview && !fee.editing() && (live||sandbox) && !q.check)openPayment(q)
}
function updateAuthorization(){
  const q=plan(), wallet=walletNames[method()]
  clearRenewal()
  $('recurring').checked=$('autopay').checked=false
  $('renewalConsent').hidden=!wallet
  $('cardTitle').textContent=wallet?'Card for monthly payments only':'Credit or debit card'
  $('authorization').textContent=q.prepaid?(q.check?'I will pay APNN by check for ':live?'I authorize a single card payment of ':'I authorize a single test payment of ')+dollars(q.today)+' for 12 months. No automatic renewal.':'I authorize APNN to charge '+dollars(q.today)+' today'+
    (wallet?' using '+wallet:' and securely store this card for the remaining payments')+
    (live?'. I authorize ':' for this test. I authorize ')+schedule(q,value('today'))
  updateButtons()
}
function clearRenewal(){
  clearTimeout(renewalTimeout)
  renewalSource=''
  $('walletConfirm').hidden=true
  $('methodChoice').disabled=false
  document.querySelector('.card-entry').hidden=false
  for(const field of all('#reviewStep input'))field.disabled=false
}
function closePayment(){
  renderId++
  clearRenewal()
  destroy(card)
  card=undefined
  for(const wallet of Object.values(wallets)) destroy(wallet)
  wallets={}
  $('card').replaceChildren()
  $('walletButtons').replaceChildren()
  $('appleChoice').hidden=$('googleChoice').hidden=$('methodChoice').hidden=$('cardbox').hidden=true
  document.querySelector('[name=method][value=card]').checked=true
  resetEmailCheck()
}
async function openPayment(q){
  const version=++renderId
  const target=node('div')
  target.id='square-card-'+version
  $('card').replaceChildren(target)
  $('cardbox').hidden=false
  $('cardStatus').textContent=live?'Loading card form…':'Loading the test form…'
  $('retrySquare').hidden=true
  let attached
  try{
    attached=await attachSquareCard(api,target)
    if(version!==renderId || !attached)return destroy(attached?.card)
    card=attached.card
    $('cardStatus').textContent=''
    updateButtons()
  }catch{
    if(version!==renderId)return
    $('cardStatus').textContent='The card form could not load. No payment was submitted.'
    $('retrySquare').hidden=false
    return
  }
  if(q.prepaid || api.wallets!==true)return
  for(const name of Object.keys(walletNames)){
    const area=node('div','','wallet-button')
    area.id=name+'-'+version
    area.hidden=true
    $('walletButtons').append(area)
    attachWallet(name,attached.payments,squareSandbox,q.today,area).then(wallet=>{
      if(!wallet || version!==renderId)return destroy(wallet)
      area.onclick=event=>{
        event.preventDefault()
        if(method()===name && renewalSource && !busy && !locked)payWallet(wallet)
      }
      wallets[name]=wallet
      $(name==='apple_pay'?'appleChoice':'googleChoice').hidden=false
      $('methodChoice').hidden=false
    }).catch(()=>area.remove())
  }
}
function inquiry(){
  const d=draft()
  const p=d.profile
  const summary=['Hello APNN,','I would like to discuss a listing for '+p.name+'.',d.group+' / '+d.category,
    d.services.map(x=>labels[x]).join(', '),d.listed?'Please verify my previous setup fee or listing.':'New inquiry',d.email,p.phone]
  const body=[...summary,p.address,p.hours,p.description,p.website,p.logo_url,p.order_url,
    ...Object.entries(p.fields).map(([k,v])=>k+' · '+v),
    ...(p.menu||[]).map(i=>[i.name,dollars(i.price_cents),i.available?'Available':'Sold out',i.description].join(' · '))].filter(Boolean)
  const subject='mailto:contact@ascensionparishnewsnow.net?subject=APNN%20business%20inquiry&body='
  $('summary').value=body.join('\n')
  const encoded=encodeURIComponent($('summary').value)
  const long=encoded.length>1600
  $('copied').textContent=''
  $('mailHelp').textContent=(long?'Copy this inquiry, open the blank draft and paste it into your email. ':'Open the draft and send it from your email app. ')+
    'Nothing has been sent or charged yet.'
  $('mail').href=subject+(long?'':encoded)
}
function agreement(q){
  if(q.interest)return {}
  return {version:catalog.version,...(fee.id?{onboarding_id:fee.id}:{}),...(catalog.directory_term_months===12?{term_months:12}:{}),legal_name:value('legal'),signature:value('signature'),
    start_date:value('today'),accepted:$('accept').checked,billing:term(),salesperson:value('salesperson'),recurring:!q.prepaid && $('recurring').checked,amount_cents:q.today,monthly_cents:q.monthly,
    ...(method()!=='card'?{autopay_card_consent:$('autopay').checked}:{})}
}
function refreshAgreement(){
  closePayment()
  show(2)
  error('The date changed. Review the updated billing dates and sign again.')
}
function authorizeRenewal(token){
  renewalSource=token
  for(const x of all('#reviewStep input'))x.disabled=true
  document.querySelector('.card-entry').hidden=true
  for(const area of all('.wallet-button'))area.hidden=area.id!==method()+'-'+renderId
  $('walletInstructions').textContent='Finish the '+dollars(plan().today)+' test payment with '+walletNames[method()]+'. Your renewal card is reserved for monthly payments.'
  $('walletConfirm').hidden=false
  $('walletInstructions').focus()
  renewalTimeout=setTimeout(()=>{
    if(!busy && renewalSource && !locked){
      clearRenewal()
      updateButtons()
      error('The renewal card verification expired. Verify the card again to continue.')
    }
  },5*60*1000)
}
async function payWallet(wallet){
  if(!renewalSource || step!==2 || locked || busy)return
  if(value('today')!==businessDate())return refreshAgreement()
  const consent=agreement(plan())
  if(!consent.autopay_card_consent || !consent.accepted || !consent.recurring){
    clearRenewal()
    updateButtons()
    return error('Review and authorize both payments to continue.')
  }
  try{
    // Apple Pay requires tokenize to run in the original button's click gesture.
    const sheet=wallet.tokenize()
    setBusy(true)
    const result=await sheet
    if(result.status!=='OK' || !result.token)throw Error()
    const payment=walletPayload(method(),result.token,renewalSource,consent)
    await submitOrder(draft(),payment)
  }catch{
    if(!locked){
      clearRenewal()
      error('Wallet checkout did not finish. Verify your renewal card again or pay by card.')
    }
  }finally{setBusy(false)}
}
const ownerMessages={
  email:'Use a valid business email separate from APNN staff. Select Back to change it. No payment was submitted.',
  limited:'Too many attempts. Try again later. No payment was submitted.',
  unavailable:'The email check could not complete. Select Back and try again. No payment was submitted.',
  ok:'Business email accepted. New owners will get their password link after APNN approval.'
}
let emailCheckId=0,ownerVerified=false
function resetEmailCheck(){
  ownerVerified=false
  emailCheckId++
  $('emailCheck').hidden=true
  $('emailCheck').textContent=''
}
async function verifyOwner(){
  ownerVerified=false
  updateButtons()
  const id=++emailCheckId
  const box=$('emailCheck')
  box.hidden=false
  box.textContent='Checking the business email…'
  const state=await checkOwnerEmail(api,value('email')).catch(()=>'unavailable')
  if(id!==emailCheckId)return false
  ownerVerified=state==='ok'
  updateButtons()
  box.textContent=ownerMessages[state]
  if(state!=='ok' && busy)error(ownerMessages[state])
  return state==='ok'
}
async function checkout(){
  const q=plan(), d=draft()
  if(!canSubmit())return
  supportAttempt=undefined
  paymentHelpStatus('Checking the listing and payment details; payment not submitted.')
  if(lab&&!labRecipientAllowed(d.email,approvedLabEmail))return error($('emailHelp').textContent)
  if(local&&!/@example\.(test|org|com)$/i.test(d.email))return error('Use an example.test address for this local test.')
  if((live||hostedDemo) && !await verifyOwner())return
  if(!q.interest && value('today')!==businessDate())return refreshAgreement()
  let token=''
  if(q.today && (live||sandbox) && !q.check){
    if(!card)return error('Wait for the card form to load.')
    if(method()!=='card' && !wallets[method()])return error('That wallet is unavailable. Choose the card option.')
    const details=cardDetails(d.profile,d.email,q.today,method())
    const result=await card.tokenize(q.prepaid?{...details,intent:'CHARGE'}:details)
    if(result.status!=='OK'||!result.token){
      paymentHelpStatus('Card details could not be verified before submission.')
      return error('Payment was not submitted. Check the card number, expiration date, security code and billing ZIP code, then try again.')
    }
    token=result.token
    if(method()!=='card')return authorizeRenewal(token)
  } else if(q.today && local && !q.check) token='cnon:card-nonce-ok'
  await submitOrder(d,{agreement:agreement(q),source_id:token})
}
async function submitOrder(d,payment){
  const id=crypto.randomUUID()
  const body={request_id:id,category_id:category().id,email:d.email,services:d.services,
    profile:d.profile,...payment}
  supportAttempt={id,attemptedAt:new Date(),business:d.profile.name,email:d.email,amount:dollars(plan().today)}
  paymentHelpStatus('Payment submitted; awaiting confirmation.')
  locked=true
  try{
    const data=await postCheckout(api,body)
    paymentHelpStatus(data.status==='card_correction'?'Confirmed card decline · '+data.reason:data.status)
    if(live && data.status==='card_correction'){
      const advice={
        INVALID_EXPIRATION:'Check the expiration month and year printed on your card.',
        CARD_DETAILS:'Check your card number, expiration date, security code and billing ZIP code.',
        CARD_DECLINED:'Use another card or contact your bank.'
      }
      locked=false
      clearRenewal()
      $('recurring').checked=false
      const status=$('cardStatus')
      status.textContent='No payment was completed. '+advice[data.reason]+
        ' Review the '+dollars(plan().today)+' total, authorize the payment again and select Pay now.'
      status.tabIndex=-1
      status.focus()
      return
    }
    if(data.status==='limited'){
      locked=false
      clearRenewal()
      return error(ownerMessages.limited)
    }
    if(data.status==='ineligible'){
      locked=false
      clearRenewal()
      return error(ownerMessages.email)
    }
    if(data.status==='forbidden'){
      locked=false
      clearRenewal()
      return error(lab?'Only local test orders with an @example.test account are allowed. No order was confirmed.':'Checkout is unavailable. No order was confirmed.')
    }
    if(live){
      const check=payment.agreement?.billing==='check'
      const messages={
        paid:['Payment received',dollars(data.total_cents)+' paid. APNN will review your listing. After approval, new owners receive a password link by email. Returning owners keep their password. Sign in under Settings → Business Login.'],
        interest:['Inquiry received','Sponsorship requires a separate agreement. No charge.'],
        manual_review:[check?'Pending check verification':'APNN review required',check?'No card was charged. Contact APNN to arrange check verification.':'Contact APNN with this reference before trying again.'],
        processing:['Payment being checked','Do not pay again. Contact APNN with the reference below.'],
        invalid_expiration:['Check the card expiration date','This payment failed. No charge was completed. Start a new order with the expiration date printed on the card or use another card. If APNN adjusted your onboarding fee, ask your salesperson to apply it again before paying.'],
        declined:['Payment declined','Your card was declined. Contact APNN with this reference before starting another order.']
      }
      const [title,message]=messages[data.status]
      $('result').textContent=title
      $('message').textContent=message
    }else{
    $('result').textContent={paid:'Test payment received',interest:'Test inquiry received',manual_review:'APNN review required',processing:'Payment being checked'}[data.status]
    if(lab){
      $('labReview').href=lab.reviewLink(id)
      $('labReview').hidden=false
      if(data.status==='paid' && lab.simulated)$('result').textContent='Payment simulated · Test application submitted'
    }
    if(data.status==='paid' && lab){
      const note=lab.simulated?'The lab simulated payment after you filled out the Test checkout form. ':''
      $('message').textContent=note+'Your test application is ready for review in the local APNN WCM. '+
        'After approval, a new owner can set a password from the test invitation for '+d.email+'. No real charge or external email was sent.'
    }else if(data.status==='paid'){
      $('message').textContent='APNN received your test listing for review. No money moved. Once approved, a new owner sets a password from an invitation sent to the account email. Returning owners use their current password.'
      if(hostedDemo){
        $('message').textContent='Your test payment was confirmed. APNN will review your listing before publishing it. After approval, new owners receive an email to set their password. Returning owners keep their password. Open Settings → Business Login in the test app.'
        $('labReview').textContent='Open the APNN test app ↗'
        $('labReview').href='/pilot/app/'
        $('labReview').hidden=false
      }
    }else{
      $('message').textContent=payment.agreement?.billing==='check' && data.status==='manual_review'?'APNN must verify your test check and review your application. No card was charged.':data.status==='interest'?'Sponsorship requires a separate agreement. No charge.':'Keep the reference below and contact APNN before trying again.'
    }
    }
  }catch{
    paymentHelpStatus('Result unconfirmed. Check the reference before retrying.')
    $('result').textContent='We could not confirm the result'
    $('message').textContent='Do not submit again. Ask APNN to check this reference before retrying.'
  }
  $('ref').textContent='Reference · '+id
  show(3)
}
function setBusy(state){
  busy=state
  form.setAttribute('aria-busy',String(busy))
  for(const x of all('#reviewStep input'))x.disabled=busy||!!renewalSource
  $('salesperson').disabled=busy
  $('changePayment').disabled=busy
  updateButtons()
}
function validate(){
  for(const x of $(stages[step]).querySelectorAll('input,textarea,select')){
    if(x.closest('[hidden]'))continue
    if(x.id==='verifyEmail' && value('email').toLowerCase()!==value('verifyEmail').toLowerCase())x.setCustomValidity('The email addresses must match.')
    else if(x.type==='time' && x===x.closest('.weekday').querySelector('input') && x.value && x.value===x.closest('.weekday').querySelectorAll('input')[1].value)x.setCustomValidity('Select different times or choose 24 hours.')
    else if(x.required && x.type!=='checkbox' && !x.value.trim())x.setCustomValidity('Please fill in this field.')
    else if(x.id==='email' && lab && !labRecipientAllowed(x.value.trim(),approvedLabEmail))x.setCustomValidity($('emailHelp').textContent)
    else if(x.dataset.key==='price' && cents(x.value)===null)x.setCustomValidity('Use a price up to $100,000 with up to two decimals.')
    else if(x.maxLength>0 && x.value.length>x.maxLength)x.setCustomValidity('Use up to '+x.maxLength+' characters.')
    else x.setCustomValidity('')
    if(!x.reportValidity())return false
  }
  if(!services().length || !category()){error('Choose a category and at least one service.');return false}
  return true
}
form.noValidate=true
form.onsubmit=async event=>{
  event.preventDefault()
  if(busy||locked||renewalSource||step===3||$('next').disabled||(step===2&&!canSubmit())||!validate())return
  if(step<2)return show(step+1)
  if(fee.blocked())return error('Please confirm the onboarding fee before payment.')
  error('')
  setBusy(true)
  try{await checkout()}catch{error('Payment could not start. Please check your payment method.')}
  finally{setBusy(false)}
}
$('retrySquare').onclick=()=>openPayment(plan())
$('changePayment').onclick=()=>{clearRenewal();updateAuthorization();$('cardTitle').scrollIntoView({block:'center'})}
$('methodChoice').onchange=updateAuthorization
$('prev').onclick=()=>show(step-1)
$('sample').onclick=()=>upload(true)
$('upload').onchange=()=>upload()
$('copy').onclick=async()=>{
  try{
    await navigator.clipboard.writeText($('summary').value)
    $('copied').textContent='Inquiry copied.'
  }catch{
    $('summary').select()
    $('copied').textContent='Use Copy to copy the selected text.'
  }
}
$('group').onchange=selectGroup
$('category').onchange=selectCategory
form.oninput=event=>{
  event.target.setCustomValidity?.('')
  if(step<=1)showPrice()
  if(step===1){display();updateButtons()}
}
async function rows(source,path){
  const r=await fetch(source.api+'/rest/v1/'+path,{headers:{apikey:source.key},cache:'no-store',signal:AbortSignal.timeout(15000)})
  if(!r.ok)throw Error()
  return r.json()
}
async function loadDirectory(source,withPricing){
  const read=path=>rows(source,path)
  const [gs,cs,billing,tiers]=await Promise.all([read('directory_groups?select=id,name,fields,visible&order=position.asc'),
    read('directory_categories?select=id,name,group_id,visible&order=position.asc'),
    withPricing?read('business_catalog?select=*'):[],withPricing?read('business_category_rates?select=*'):[]])
  const categories=cs.filter(c=>c.visible)
  const groups=gs.filter(g=>g.visible && g.name.toLowerCase()!=='hiring directory' && categories.some(c=>c.group_id===g.id))
  if(!groups.length||withPricing&&!billing.length)throw Error()
  return {groups,categories,catalog:billing[0],rates:tiers}
}
function configureMode(){
  const imported=local||sandbox
  $('week').hidden=$('locationFields').hidden=$('verifyLabel').hidden=imported
  $('legacyHours').hidden=!imported
  $('hours').required=imported
  if(live){
    $('test').hidden=true
    $('emailHelp').textContent='Use a business email you can access. After approval, new owners receive a link to set their password.'
    $('paymentNote').textContent='Your credit or debit card will be charged the amount shown when you select Pay.'
    $('testCard').hidden=true
    return
  }
  if(sandbox){
    $('provider').textContent='Test checkout'
    $('paymentNote').textContent='Use a test card only. No real money will move.'
  }
  $('test').hidden=false
  $('test').textContent=lab?lab.banner:
    local?'Local demo · Fictional businesses only. Payments and email are simulated.':
    sandbox?'Demo · Use fictional details, your business email and the test card below. APNN will receive your submission for review. No real charges.':
    'Inquiries only · Online checkout is not available on this page. Preview your listing and email APNN for a quote.'
  $('emailHelp').textContent=lab?'Use a test address such as owner@example.test.':checkoutEnabled()?'Use the approved test email.':'Use the email you want to manage this listing with.'
  if(sandbox){
    for(const x of all('input[autocomplete]'))x.autocomplete='off'
    $('signature').placeholder='Use a fictional name'
    $('testCard').hidden=false
  }
  if(hostedDemo){
    document.title='Test listing · Test checkout | APNN'
    $('emailHelp').textContent='Use a business email you can access, separate from APNN staff. After approval, new owners receive a link to set their password. Returning owners keep their current password.'
    $('email').placeholder='Business account email'
    $('signup').autocomplete='off'
    for(const link of document.querySelectorAll('a[href="../"]'))link.href='../?pilot=sandbox'
  }
}
function installDirectory(directory){
  groups=directory.groups
  categories=directory.categories
  catalog=directory.catalog
  rates=directory.rates
  $('reader').hidden=true
  $('group').replaceChildren(new Option('Choose a group',''),...groups.map(g=>new Option(g.name,g.id)))
  $('import').hidden=live || !checkoutEnabled() || hostedDemo
  $('billingHelp').hidden=$('quoteHelp').hidden=!catalog
  $('next').disabled=false
  $('sample').disabled=!lab
}
async function start(){
  const params=new URLSearchParams(location.search)
  if(!local && (params.has('pilot') || squareSandbox?.localLab || squareSandbox?.sandboxSite) && !sandbox){
    $('group').replaceChildren(new Option('Sandbox unavailable',''))
    return error('The APNN test checkout is unavailable at this address. Open the demo from the APNN home page.')
  }
  if(!local && !sandbox && window.top===window && window.isSecureContext){
    const config=await liveConfiguration(location.href,reader).catch(()=>null)
    if(config){api=config;live=true}
  }
  configureMode()
  if(lab){
    $('sample').hidden=false
    if(!lab.simulated){
      const file=await sampleRestaurant()
      const sample=JSON.parse(await file.text())
      if(sample.demo!==true || !labRecipientAllowed(sample.email))throw Error()
      approvedLabEmail=sample.email
      $('email').value=approvedLabEmail
      $('email').readOnly=true
      $('emailHelp').textContent='This test checkout uses the approved test account shown here.'
    }
  }
  const directory=await loadDirectory(api,checkoutEnabled()||api===reader)
  if(!local && !sandbox && (!/^live-[\w-]+$/.test(directory.catalog?.version)||/\b(test|testing|sandbox|demo)\b/i.test(directory.catalog?.terms)))throw Error()
  if(live && directory.catalog?.directory_term_months!==12)throw Error('Refresh to load the current agreement.')
  installDirectory(directory)
  let link=directoryLink(directory,params)
  // Links from the editorial app may be opened directly in the sandbox.
  // Resolve the source IDs in that catalog first, then match both names.
  if(hostedDemo && !link && params.has('group')){
    try {
      const source=await loadDirectory(reader,false)
      const original=directoryLink(source,params)
      if(original)link=pilotSelection(directory,
        source.groups.find(g=>g.id===original.groupId),
        source.categories.find(c=>c.id===original.categoryId))
    } catch { /* The user can still pick a section by hand. */ }
  }
  if(link){
    $('group').value=link.groupId
    selectGroup()
    $('category').value=link.categoryId
    selectCategory()
  }
  showPrice()
  if(lab && params.get('example')==='restaurant')await upload(true,true)
}
start().catch(()=>{ $('group').replaceChildren(new Option('Unable to load categories',''));error('The directory could not load. Please refresh or contact APNN using the link above.') })
