import {reader, squareSandbox} from './config.js'
import {quote, businessDate, cents, dollars} from './pricing.js'
import {pilotEnabled, renewalDate, calendarDate, cardDetails, attachSquareCard, attachWallet, destroy, walletNames, walletPayload} from './square.js'

const $ = id=>document.getElementById(id)
const all = selector=>[...document.querySelectorAll(selector)]
const fields = ['name','address','phone','hours','description','website','logo_url','order_url']
const labels = {directory:'Business Directory', hiring:'Now Hiring', weekend:'Weekend Specials', bid:'Top Spot inquiry'}
const stages = ['categoryStep','profileStep','reviewStep','finish']
const local = location.origin==='http://127.0.0.1:55174'
const sandbox = window.top===window && window.isSecureContext && pilotEnabled(location.href,squareSandbox)
const test = local || sandbox
const api = local ? {api:'http://127.0.0.1:55321',key:'sb_publishable_apnn_local'} : sandbox ? squareSandbox : reader
const services = ()=>all('[name=service]:checked').map(x=>x.value)
const form = $('signup')
let groups=[], categories=[], rates=[], catalog, step=0, card, busy=false, locked=false
let renderId=0, wallets={}, renewalSource='', renewalTimeout
const method=()=>sandbox ? document.querySelector('[name=method]:checked').value : 'card'
const group = ()=>groups.find(g=>g.id===$('group').value)
const category = ()=>categories.find(c=>c.id===$('category').value && c.group_id===group()?.id)
const rate = ()=>rates.find(r=>r.category_id===category()?.id)
const restaurant = ()=>rate()?.restaurant ?? group()?.name.toLowerCase()==='restaurants'
const plan = ()=>quote(catalog, services(), rate()?.tier ?? (group()?.name.toLowerCase()==='restaurants'?'standard':'review'),$('listed').checked)
const canSubmit = ()=>test && Boolean(plan().today || plan().interest)
const node = (type,text='',cls='')=>Object.assign(document.createElement(type),{textContent:text,className:cls})
const value = key=>$(key).value.trim()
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
  box.replaceChildren()
  if(!category()) return box.append(node('p','Choose a category to see your plan.'))
  box.append(node('p',category().name),node('p',services().map(x=>labels[x]).join(' + ')))
  if(q.reason) return box.append(node('p',q.reason))
  box.append(node('strong',dollars(q.today)),node('p',step===3?'Initial test amount':'Due today · test only'),
    line('One-time onboarding',dollars(q.setup)),line('First month',dollars(q.first)),
    node('p',schedule(q,businessDate())))
}
function schedule(q,start){
  return dollars(q.monthly)+' per month starting '+calendarDate(renewalDate(start))+
    (q.renewals?' for '+q.renewals+' more months.':' until canceled.')
}
function profile(){
  const p=Object.fromEntries(fields.map(k=>[k,value(k)]))
  p.fields=Object.fromEntries(all('#extra input').map(x=>[x.dataset.field,x.value.trim()]))
  if(restaurant()) p.menu=all('.dish').map(row=>{
    const read=k=>row.querySelector('[data-key="'+k+'"]')
    return {name:read('name').value.trim(),description:read('description').value.trim(),
      price_cents:cents(read('price').value),available:read('available').checked}
  })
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
  for (const [k,t] of [['website','Website'],['order_url',$('orderLabel').textContent]]) {
    if(p[k] && $(k).validity.valid) box.append(Object.assign(node('a',t+' ↗'),{href:p[k],target:'_blank',rel:'noopener noreferrer'}))
  }
  if(p.menu?.length)box.append(node('h3','Menu'))
  for(const item of p.menu||[]){
    box.append(line(item.name||'Dish', item.price_cents===null?'—':dollars(item.price_cents)))
    if(!item.available)box.append(node('strong','Sold out'))
    if(item.description)box.append(node('p',item.description))
  }
  $('reader').hidden=step===0
}
function dish(item={}){
  if(all('.dish').length>=100)return error('The menu holds up to 100 dishes.')
  const row=$('dish').content.firstElementChild.cloneNode(true)
  for(const x of row.querySelectorAll('input')){
    const k=x.dataset.key
    if(k==='available') x.checked=item.available!==false
    else if(k==='price') x.value=Number.isSafeInteger(item.price_cents)?(item.price_cents/100).toFixed(2):''
    else x.value=typeof item[k]==='string'?item[k]:''
  }
  row.querySelector('button').onclick=()=>{row.remove();display();$('add').focus()}
  $('dishes').append(row)
  return row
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
  $('orderLabel').textContent=restaurant()?'Order or reservation link':'Booking link'
  $('menuEditor').hidden=!restaurant()
  showPrice()
  display()
}
function draft(){
  return {format:'apnn-listing-1',demo:Boolean(test),group:group().name,category:category().name,email:value('email'),
    services:services(),listed:$('listed').checked,profile:profile()}
}
function download(){
  const blob=new Blob([JSON.stringify(draft(),null,2)],{type:'application/json'})
  const a=Object.assign(document.createElement('a'),{href:URL.createObjectURL(blob),download:'apnn-listing.json'})
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),5000)
}
async function upload(){
  const file=$('upload').files[0]
  if(!file)return
  try{
    if(file.size>260000)throw Error()
    const d=JSON.parse(await file.text()), p=d.profile
    const g=groups.find(x=>x.name===d.group)
    const c=categories.find(x=>x.name===d.category && x.group_id===g?.id)
    if(!g||!c||d.format!=='apnn-listing-1'||!Array.isArray(d.services)||!p||
      !Array.isArray(p.menu??[])||(p.menu?.length||0)>100||p.menu?.some(x=>!x||typeof x!=='object'))throw Error()
    if(!test && d.demo===true)return error('This demonstration file is only for the APNN test site.')
    $('group').value=g.id
    selectGroup()
    $('category').value=c.id
    for(const el of all('[name=service]'))el.checked=d.services.includes(el.value)
    $('listed').checked=d.listed===true
    for(const k of fields)$(k).value=typeof p[k]==='string'?p[k]:''
    $('email').value=d.email||''
    for(const x of all('#extra input')) x.value=p.fields?.[x.dataset.field]||''
    $('dishes').replaceChildren()
    for(const item of p.menu||[])dish(item)
    selectCategory()
    show(0)
  }catch{error('Choose an APNN listing file with a current category and up to 100 menu items.')}
  finally{$('upload').value=''}
}
function show(n){
  if(step===2 && n!==2)closePayment()
  error('')
  step=n
  stages.forEach((id,i)=>$(id).hidden=i!==n)
  all('.steps span').forEach((el,i)=>i===n?el.setAttribute('aria-current','step'):el.removeAttribute('aria-current'))
  $('prev').hidden=n===0||n===3
  $('save').hidden=n===0||n===3
  if(n===2)review()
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
  const needsCard=sandbox && step===2 && Boolean(q.today)
  const wallet=method()!=='card'
  $('next').hidden=step===3 || !!renewalSource
  $('next').disabled=busy || locked || (needsCard && !card)
  $('prev').disabled=$('save').disabled=busy
  $('next').textContent=busy?'Processing…':['Continue →','Review listing →',
    !canSubmit()?'Prepare inquiry →':q.interest?'Submit test inquiry':
    wallet?'Verify renewal card →':'Pay '+dollars(q.today)+' · Test only',''][step]
}
function review(){
  const q=plan()
  $('review').replaceChildren(node('p',value('name')+' · '+category().name),
    node('p','Account email · '+value('email')),node('p',services().map(x=>labels[x]).join(' + ')))
  $('checkout').hidden=!q.today
  $('pilotCode').hidden=!sandbox || !canSubmit()
  $('accept').checked=$('recurring').checked=false
  $('signature').value=''
  $('instructions').textContent=canSubmit()?(q.interest?'This inquiry carries no charges.':'Your listing will be reviewed before publication. No real funds will be transferred.'):
    test?'This combination requires a custom quote. You can download a copy of your test listing on the next page.':
    'Download your listing and open an email draft for APNN. No payment or signature is collected here.'
  if(!q.today)return
  $('legal').value=value('name')
  $('today').value=businessDate()
  $('terms').textContent=catalog.terms
  $('review').append(line('One-time onboarding',dollars(q.setup)),line('First month',dollars(q.first)),line('Due today',dollars(q.today)))
  const scheduleBox=node('div','','payment-schedule')
  scheduleBox.append(node('strong','Monthly payments'),node('p',schedule(q,value('today'))))
  if(q.renewals) scheduleBox.append(line('12-month total',dollars(q.today+q.renewals*q.monthly)))
  $('review').append(scheduleBox)
  updateAuthorization()
  if(sandbox)openPayment(q)
}
function updateAuthorization(){
  const q=plan(), wallet=walletNames[method()]
  clearRenewal()
  $('recurring').checked=$('autopay').checked=false
  $('renewalConsent').hidden=!wallet
  $('cardTitle').textContent=wallet?'Card for monthly payments only':'Credit or debit card'
  $('authorization').textContent='I authorize APNN to charge '+dollars(q.today)+' today'+
    (wallet?' using '+wallet:' and save this card with Square')+
    ' for this test. I agree to pay '+schedule(q,value('today'))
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
  $('pilot').value=''
}
async function openPayment(q){
  const version=++renderId
  const target=node('div')
  target.id='square-card-'+version
  $('card').replaceChildren(target)
  $('cardbox').hidden=false
  $('cardStatus').textContent='Loading the Square test form…'
  $('retrySquare').hidden=true
  let attached
  try{
    attached=await attachSquareCard(squareSandbox,target)
    if(version!==renderId || !attached)return destroy(attached?.card)
    card=attached.card
    $('cardStatus').textContent=''
    updateButtons()
  }catch{
    if(version!==renderId)return
    $('cardStatus').textContent='Square could not load. No payment was submitted.'
    $('retrySquare').hidden=false
    return
  }
  if(squareSandbox.wallets!==true)return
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
  if(test){
    $('result').textContent='Test inquiry · review needed'
    $('message').textContent='This plan needs a quote from APNN. No charge, email or application has been submitted.'
    $('contact').hidden=false
    $('mail').hidden=true
    return show(3)
  }
  $('result').textContent='Your inquiry is ready'
  $('contact').hidden=false
  const p=d.profile
  const summary=['Hello APNN,','I would like to discuss a listing for '+p.name+'.',d.group+' / '+d.category,
    d.services.map(x=>labels[x]).join(', '),d.listed?'Please verify my previous setup fee or listing.':'New inquiry',d.email,p.phone]
  const body=[...summary,p.address,p.hours,p.description,p.website,p.logo_url,p.order_url,
    ...Object.entries(p.fields).map(([k,v])=>k+' · '+v),
    ...(p.menu||[]).map(i=>[i.name,dollars(i.price_cents),i.available?'Available':'Sold out',i.description].join(' · '))].filter(Boolean)
  const subject='mailto:contact@ascensionparishnewsnow.net?subject=APNN%20business%20inquiry&body='
  const encoded=encodeURIComponent(body.join('\n'))
  const attach=encoded.length>1600
  $('message').textContent=(attach?'Download your listing and attach it to the email draft. ':'Your listing fits in the email draft. ')+
    'Review the draft and send it to contact@ascensionparishnewsnow.net. Nothing has been sent or charged yet.'
  $('mail').href=subject+(attach?encodeURIComponent(summary.join('\n')):encoded)
  show(3)
}
function agreement(q){
  if(q.interest)return {}
  return {version:catalog.version,legal_name:value('legal'),signature:value('signature'),
    start_date:value('today'),accepted:$('accept').checked,recurring:$('recurring').checked,amount_cents:q.today,monthly_cents:q.monthly,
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
async function checkout(){
  const q=plan(), d=draft()
  if(!canSubmit())return inquiry()
  if(local&&!/@example\.(test|org|com)$/i.test(d.email))return error('Use an example.test address for this local test.')
  if(!q.interest && value('today')!==businessDate())return refreshAgreement()
  let token=''
  if(q.today && sandbox){
    if(!card)return error('Wait for the test card form to load.')
    if(method()!=='card' && !wallets[method()])return error('That wallet is unavailable. Choose the card option.')
    const result=await card.tokenize(cardDetails(d.profile,d.email,q.today,method()))
    if(result.status!=='OK'||!result.token)return error('Check the Square test card details and try again.')
    token=result.token
    if(method()!=='card')return authorizeRenewal(token)
  } else if(q.today && local) token='cnon:card-nonce-ok'
  await submitOrder(d,{agreement:agreement(q),source_id:token})
}
async function submitOrder(d,payment){
  const id=crypto.randomUUID()
  const body={request_id:id,category_id:category().id,email:d.email,services:d.services,
    profile:d.profile,...payment}
  locked=true
  try{
    const headers={apikey:api.key,'Content-Type':'application/json'}
    if(sandbox)headers['x-apnn-pilot']=value('pilot')
    $('pilot').value=''
    const response=await fetch(api.api+'/functions/v1/apnn-square/checkout',{method:'POST',headers,body:JSON.stringify(body),
      redirect:'error',cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(60000)})
    if(response.status===403 && sandbox){
      locked=false
      clearRenewal()
      return error('Check your test invitation and approved email. No order was confirmed.')
    }
    const data=await response.json()
    if(!response.ok || data.id!==id || !['paid','interest','manual_review','processing'].includes(data.status))throw Error()
    $('result').textContent={paid:'Test payment received',interest:'Test inquiry received',manual_review:'APNN review required',processing:'Payment being checked'}[data.status]
    $('message').textContent=data.status==='paid'?'APNN will review your listing before it goes live. New owners set a password by invitation after approval. Existing owners keep their current sign-in.':
      data.status==='interest'?'Sponsorship requires a separate agreement. No charge.':'Keep the reference below and contact APNN before trying again.'
  }catch{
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
  $('changePayment').disabled=busy
  updateButtons()
}
function validate(){
  for(const x of $(stages[step]).querySelectorAll('input,textarea,select')){
    if(x.closest('[hidden]'))continue
    if(x.required && x.type!=='checkbox' && !x.value.trim())x.setCustomValidity('Please fill in this field.')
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
  if(busy||locked||renewalSource||step===3||!validate())return
  if(step<2)return show(step+1)
  error('')
  setBusy(true)
  try{await checkout()}catch{error('The test payment could not start. Please check your payment method.')}
  finally{setBusy(false)}
}
$('retrySquare').onclick=()=>openPayment(plan())
$('changePayment').onclick=()=>{clearRenewal();updateAuthorization();$('cardTitle').scrollIntoView({block:'center'})}
$('methodChoice').onchange=updateAuthorization
$('prev').onclick=()=>show(step-1)
$('save').onclick=$('download').onclick=download
$('upload').onchange=upload
$('group').onchange=selectGroup
$('category').onchange=selectCategory
$('add').onclick=()=>{dish()?.querySelector('input').focus();display()}
form.oninput=event=>{
  event.target.setCustomValidity?.('')
  if(step===0)showPrice()
  else if(step===1)display()
}
async function rows(path){
  const r=await fetch(api.api+'/rest/v1/'+path,{headers:{apikey:api.key}})
  if(!r.ok)throw Error()
  return r.json()
}
async function start(){
  if(!local && new URLSearchParams(location.search).has('pilot') && !sandbox){
    $('group').replaceChildren(new Option('Sandbox unavailable',''))
    return error('The APNN test checkout is unavailable at this address. Check the invitation link.')
  }
  $('test').hidden=false
  $('test').textContent=local?'Local demo · Fictional businesses only. Payments and email are simulated.':
    sandbox?'Square Sandbox · Test cards only. No funds are transferred.':
    'Preview your listing and send it to APNN for a quote. No payment is taken on this site.'
  const [gs,cs,billing,tiers]=await Promise.all([rows('directory_groups?select=id,name,fields,visible&order=position.asc'),
    rows('directory_categories?select=id,name,group_id,visible&order=position.asc'),
    test?rows('business_catalog?select=*'):[],test?rows('business_category_rates?select=*'):[]])
  categories=cs.filter(c=>c.visible)
  groups=gs.filter(g=>g.visible && g.name!=='Hiring Directory' && categories.some(c=>c.group_id===g.id))
  if(!groups.length||test&&!billing.length)throw Error()
  catalog=billing[0]
  rates=tiers
  $('reader').hidden=true
  $('group').replaceChildren(new Option('Choose a group',''),...groups.map(g=>new Option(g.name,g.id)))
  $('next').disabled=false
  showPrice()
}
start().catch(()=>{ $('group').replaceChildren(new Option('Unable to load categories',''));error('The directory could not load. Please refresh or contact APNN using the link above.') })
