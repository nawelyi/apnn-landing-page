// Display only. The server checks the current WCM catalog and prior agreements.
export function quote(catalog, services, tier, existing) {
  const has = key => services.includes(key)
  if (!services.length) return {reason:'Choose at least one service.'}
  if (services.every(s => s==='bid')) return {interest:true,reason:'Sponsorship inquiry only. No charge.'}
  if (!catalog) return {reason:'This page currently accepts inquiries only. Online payment is unavailable.'}
  if (['pilot-sandbox-1','lab-qa-1'].includes(catalog.version))
    return {reason:'The previous agreement has expired. Refresh to load the current pricing before checkout.'}
  if (existing) return {reason:'APNN needs to verify your existing listing or setup fee before charging you again.'}
  if (has('directory') && has('hiring')) return {reason:'Choose Business Directory or Now Hiring for checkout. Ask APNN for a combined quote to verify the one-time fee and monthly rates.'}
  if (has('weekend') && !has('directory')) return {reason:'Weekend Specials requires a directory listing. Select Business Directory or contact APNN to verify an active listing.'}
  if (has('directory') && !['standard','premium'].includes(tier))
    return {reason:'APNN must confirm the price for this category before accepting payment.'}
  const setup = has('directory') ? catalog.setup_directory : catalog.setup_hiring
  const first = (has('directory') ? tier==='premium' ? catalog.premium_directory : catalog.directory : 0) +
    (has('weekend') ? catalog.weekend : 0) + (has('hiring') ? catalog.hiring_first : 0)
  const monthly = has('hiring') ? catalog.hiring_renewal : first
  if (![setup,first,monthly].every(v=>Number.isSafeInteger(v)&&v>=0) || !first || !monthly)
    return {reason:'Price unavailable. Ask APNN to check this plan.'}
  return {setup, first, monthly, today:setup+first, renewals:has('directory') && catalog.directory_term_months===12 ? 11 : null}
}
export const businessDate = () => new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Chicago'}).format(new Date())
export const dollars = cents => new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(cents/100)
export function cents(value) {
  const m = /^([0-9]{1,6})(?:\.([0-9]{1,2}))?$/.exec(value)
  if (!m) return null
  const n = Number(m[1])*100+Number((m[2]||'').padEnd(2,'0'))
  return n<=10000000?n:null
}

export function directoryPlan(catalog, tier, term) {
  const q=quote(catalog,['directory'],tier,false)
  if (!q.today || term==='monthly') return q
  const percent=catalog.annual_discount_percent??0
  if (!['annual','check'].includes(term) || !Number.isInteger(percent) || percent<0 || percent>=100)
    return {reason:'Refresh the page to confirm the current plan.'}
  const gross=q.first*12
  const savings=Math.round(gross*percent/100)
  const first=gross-savings
  return {...q,prepaid:true,check:term==='check',gross,percent,savings,first,today:q.setup+first,monthly:0}
}
