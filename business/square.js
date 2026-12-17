// Square Web Payments SDK for the opt-in APNN pilot. Never import server credentials here.
const scriptUrl = 'https://sandbox.web.squarecdn.com/v1/square.js'
const labOrigin = 'http://localhost:55184'
const publicSite = ['ascensionparishnewsnow.net','www.ascensionparishnewsnow.net']

// The same-origin lab has no hosted pilot credentials. The server must still
// restrict its own listener, request origin, recipients and payment provider.
export function localLab(url,config) {
  return config?.localLab===true && config.wallets===false &&
    new URL(url).origin===labOrigin && config.origin===labOrigin && config.api===labOrigin
}

export function labRecipientAllowed(email,approved='') {
  return /^[a-z0-9._+-]+@example\.test$/i.test(email) &&
    !/^(owner[12]|publisher|employee|review|accounting)@/i.test(email) &&
    (!approved || email===approved)
}

export function labView(url,config) {
  if(!pilotEnabled(url,config) || !localLab(url,config))return null
  const simulated=config.processor!=='square-sandbox'
  return {
    simulated,
    banner: simulated
      ? 'Square Sandbox card form · The lab simulates payment and sends a test application to the local APNN WCM. No real charges or external emails.'
      : 'Square Sandbox · Local APNN WCM test. Use fictional details only. No real charges or external emails.',
    reviewLink:id=>'http://127.0.0.1:55183/#BusinessApplications/'+encodeURIComponent(id)
  }
}

export function pilotEnabled(url, config) {
  const page = new URL(url)
  const modes = page.searchParams.getAll('pilot')
  if (config?.origin !== page.origin) return false
  const local = page.origin === labOrigin
  if (page.protocol !== 'https:' && !local) return false
  const dedicated = config.sandboxSite===true && !local && !publicSite.includes(page.hostname)
  if (modes.length ? modes.length!==1 || modes[0]!=='sandbox' : !dedicated && !localLab(url,config)) return false
  if (config.localLab && !localLab(url,config)) return false
  if (!/^sandbox-[A-Za-z0-9_-]+$/.test(config.appId || '') ||
      !/^[A-Za-z0-9_-]+$/.test(config.locationId || '') ||
      !/^sb_publishable_[A-Za-z0-9_-]+$/.test(config.key || '')) return false
  try {
    const api = new URL(config.api)
    if (api.origin !== config.api) return false
    return (api.protocol === 'https:' && /^[a-z0-9]+\.supabase\.co$/.test(api.hostname)) ||
      (local && api.protocol === 'http:' && ['127.0.0.1','localhost'].includes(api.hostname))
  } catch { return false }
}

export async function postCheckout(config,body,send=fetch) {
  const headers={'Content-Type':'application/json',apikey:config.key}
  const response=await send(config.api+'/functions/v1/apnn-square/checkout',{
    method:'POST',headers,body:JSON.stringify(body),redirect:'error',
    cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(60000)
  })
  if(config.mode==='production' && response.status===402){
    const failure=await response.json().catch(()=>null)
    return {status:failure?.reason==='INVALID_EXPIRATION'?'invalid_expiration':'declined'}
  }
  if(response.status===429)return {status:'limited'}
  if(response.status===403)return {status:'forbidden'}
  if(response.status===422)return {status:'ineligible'}
  if(!response.ok)throw Error('Unconfirmed order')
  const result=await response.json()
  if(config.mode==='production' && result.id===body.request_id && result.status==='card_correction' &&
      ['INVALID_EXPIRATION','CARD_DETAILS','CARD_DECLINED'].includes(result.reason))return result
  if(result.id!==body.request_id || !['paid','interest','manual_review','processing'].includes(result.status))
    throw Error('Unconfirmed order')
  if(config.mode==='production' && result.status==='paid' && result.total_cents!==body.agreement.amount_cents)throw Error('Amount mismatch')
  return result
}

export function renewalDate(date) {
  const [year, month, day] = date.split('-').map(Number)
  const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate()
  return new Date(Date.UTC(year, month, Math.min(day, last))).toISOString().slice(0,10)
}
export function calendarDate(iso) {
  return new Intl.DateTimeFormat('en-US',{dateStyle:'long',timeZone:'UTC'}).format(new Date(iso+'T00:00:00Z'))
}

let pending
function loadSdk(config) {
  const src=config.mode==='production'?'https://web.squarecdn.com/v1/square.js':scriptUrl
  if (window.Square?.payments && !document.querySelector('script[src="'+src+'"]'))throw Error('Payment environment mismatch')
  if (window.Square?.payments) return Promise.resolve(window.Square)
  if (!pending) pending = new Promise((resolve, reject) => {
    const script = document.createElement('script')
    const fail = () => {
      clearTimeout(timer)
      script.remove()
      pending = undefined
      reject(new Error('Square is unavailable.'))
    }
    const timer = setTimeout(fail, 18000)
    script.src = src
    script.onload = () => {
      clearTimeout(timer)
      if (window.Square?.payments) resolve(window.Square)
      else fail()
    }
    script.onerror = fail
    document.head.append(script)
  })
  return pending
}

export async function attachSquareCard(config, target) {
  const sdk = await loadSdk(config)
  if (!target.isConnected) return
  const payments = sdk.payments(config.appId, config.locationId)
  const card = await payments.card({
    style: {
      input: {color:'#091b30',fontSize:'16px'},
      '.input-container': {borderColor:'#94a4b2',borderWidth:'1px'},
      '.input-container.is-focus': {borderColor:'#1875ba',borderWidth:'2px'},
      '.input-container.is-error': {borderColor:'#a21824'},
    }
  })
  try {
    if (!target.isConnected) return destroy(card)
    await card.attach('#'+target.id)
    return {payments,card}
  } catch (e) {
    destroy(card)
    throw e
  }
}
export function destroy(method) {
  if (method?.destroy) Promise.resolve(method.destroy()).catch(()=>{})
}

// A Square wallet can pay the first charge only. An independently verified
// card is required for all later installments. Do not show placeholder buttons.
export async function attachWallet(method, payments, config, today, container) {
  if (!config.wallets || location.protocol !== 'https:' ||
      ['localhost','127.0.0.1','[::1]'].includes(location.hostname)) return
  const apple = method === 'apple_pay'
  if (apple && (!config.applePayDomainVerified || !window.ApplePaySession?.canMakePayments() ||
      !window.CSS?.supports('-webkit-appearance','-apple-pay-button'))) return
  const request = payments.paymentRequest({
    countryCode:'US', currencyCode:'USD',
    total:{amount:(today/100).toFixed(2),label:'APNN listing · Sandbox'}
  })
  const wallet = apple ? await payments.applePay(request) : await payments.googlePay(request)
  if (!container.isConnected) return destroy(wallet)
  try {
    if (apple) {
      const button=document.createElement('button')
      button.type='button'
      button.className='apple-pay'
      button.setAttribute('aria-label','Pay with Apple Pay')
      container.append(button)
    } else {
      await wallet.attach('#'+container.id,{buttonColor:'black',buttonSizeMode:'fill',buttonType:'long'})
    }
    return wallet
  } catch (e) {
    destroy(wallet)
    throw e
  }
}

export const walletNames = {apple_pay:'Apple Pay',google_pay:'Google Pay'}
export function cardDetails(profile,email,amount,method) {
  const phone = (profile.phone || '').replace(/[^0-9]/g,'')
  const verification = {
    billingContact:{email,countryCode:'US',...(phone.length>=10 && phone.length<=15 ? {phone} : {})},
    customerInitiated:true, sellerKeyedIn:false
  }
  if (Object.hasOwn(walletNames,method)) return {...verification,intent:'STORE'}
  if (method !== 'card') throw new Error('Unknown payment method')
  return {...verification,amount:(amount/100).toFixed(2),currencyCode:'USD',intent:'CHARGE_AND_STORE'}
}

export function walletPayload(method,walletSource,renewalSource,agreement) {
  if (!Object.hasOwn(walletNames, method) || !walletSource || !renewalSource ||
      walletSource===renewalSource || agreement.accepted!==true || agreement.recurring!==true ||
      agreement.autopay_card_consent!==true) throw Error('Missing wallet payment details')
  return {payment_method:method,source_id:walletSource,recurring_source_id:renewalSource,agreement}
}

// Check eligibility in the reviewed demo. Never send card,
// signature, menu or account details beyond the email to this route.
export async function checkOwnerEmail(config,email,send=fetch){
  const response=await send(config.api+'/functions/v1/apnn-square/owner-email',{
    method:'POST',headers:{'Content-Type':'application/json',apikey:config.key},
    body:JSON.stringify({email}),redirect:'error',cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(12000)
  })
  if(response.status===429)return 'limited'
  if(response.status===422)return 'email'
  if(!response.ok || (await response.json()).eligible!==true)throw Error('Unable to verify the business email.')
  return 'ok'
}

// Switch only on the canonical listing page and only after a server-side
// merchant, scheduler, WCM and Square subscription preflight. No URL overrides.
export async function liveConfiguration(url,reader,send=fetch){
  const page=new URL(url)
  if(page.origin!=='https://ascensionparishnewsnow.net'||!['/business/','/business/index.html'].includes(page.pathname)||
     page.searchParams.has('pilot')||reader.api!=='https://ucvppwnstnwagdbsfbzj.supabase.co')return null
  const r=await send(reader.api+'/functions/v1/apnn-square/configuration',{
    method:'POST',headers:{apikey:reader.key},credentials:'omit',cache:'no-store',
    redirect:'error',signal:AbortSignal.timeout(14000)
  })
  if(!r.ok)return null
  const {mode,appId,locationId}=await r.json()
  if(mode!=='production'||!/^sq0idp-[\w-]+$/.test(appId)||!/^\w{5,32}$/.test(locationId))return null
  return {...reader,mode,appId,locationId,wallets:false}
}
