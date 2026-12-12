// Display only. The server checks the current WCM catalog and prior agreements.
export function quote(catalog, services, tier, existing) {
  const has = key => services.includes(key)
  if (!services.length) return {reason:'Choose at least one service.'}
  if (services.every(s => s==='bid')) return {interest:true,reason:'Sponsorship inquiry only. No charge.'}
  if (!catalog) return {reason:'APNN will confirm your price and terms before you pay. No online charge today.'}
  if (existing || (has('directory') && (tier==='review' || has('hiring'))) ||
      (has('weekend') && !has('directory'))) {
    return {reason:'APNN needs to confirm eligibility and any prior fees before quoting this selection. No charge today.'}
  }
  const setup = has('directory') ? catalog.setup_directory : catalog.setup_hiring
  const first = (has('directory') ? tier==='premium' ? catalog.premium_directory : catalog.directory : 0) +
    (has('weekend') ? catalog.weekend : 0) + (has('hiring') ? catalog.hiring_first : 0)
  const monthly = has('hiring') ? catalog.hiring_renewal : first
  if (![setup,first,monthly].every(v=>Number.isSafeInteger(v)&&v>=0) || !first || !monthly)
    return {reason:'Price unavailable. Ask APNN to check this plan.'}
  return {setup, first, monthly, today:setup+first, renewals:has('hiring')?null:11}
}
export const businessDate = () => new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Chicago'}).format(new Date())
export const dollars = cents => new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(cents/100)
export function cents(value) {
  const m = /^([0-9]{1,6})(?:\.([0-9]{1,2}))?$/.exec(value)
  if (!m) return null
  const n = Number(m[1])*100+Number((m[2]||'').padEnd(2,'0'))
  return n<=10000000?n:null
}
