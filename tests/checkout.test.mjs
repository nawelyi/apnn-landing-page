import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { quote, cents } from '../business/pricing.js'
import { reader, squareSandbox } from '../business/config.js'
import { pilotEnabled } from '../business/square.js'

const catalog = {
  setup_directory:39900, directory:9900, premium_directory:29900, weekend:4900,
  setup_hiring:19900, hiring_first:9900, hiring_renewal:5999
}
test('One setup fee and the first month at checkout, followed by legacy renewal for saved quotes',()=>{
  const basic=quote(catalog,['directory'],'standard',false)
  assert.deepEqual(basic,{setup:39900,first:9900,monthly:9900,today:49800,renewals:null})
  const premium=quote(catalog,['directory'],'premium',false)
  assert.deepEqual(premium,{setup:39900,first:29900,monthly:29900,today:69800,renewals:null})
  for (const version of ['pilot-sandbox-1','lab-qa-1']) {
    const old=quote({...catalog,version},['directory'],'standard',false)
    assert.equal(old.today,undefined)
    assert.match(old.reason,/current pricing/)
  }
  assert.deepEqual(quote({...catalog,version:'pilot-monthly-2'},['directory'],'standard',false),basic)
})
test('An optional sponsorship inquiry does not change the plan',()=>{
  const both=quote(catalog,['directory','weekend','bid'],'standard',false)
  assert.equal(both.today,54700)
  assert.equal(both.monthly,14800)
  assert.equal(both.renewals,null)
  assert.equal(quote(catalog,['bid']).interest,true)
})
test('Hiring alone bills a different amount after the first month',()=>{
  assert.deepEqual(quote(catalog,['hiring'],'review',false),{setup:19900,first:9900,monthly:5999,today:29800,renewals:null})
})
test('directory requires an explicit full-year acknowledgment and eleven remaining charges',()=>{
  const [site,form,logic]=['index.html','business/index.html','business/form.js'].map(file=>
    readFileSync(new URL('../'+file,import.meta.url),'utf8'))
  for (const page of [site,form])assert.match(page,/12-month agreement/i)
  assert.match(logic,/11 more monthly payments of/)
  assert.match(form,/still owe the unpaid balance for the full year/)
  assert.equal(quote({...catalog,directory_term_months:12},['directory'],'standard',false).renewals,11)
  assert.equal(quote({...catalog,directory_term_months:12},['hiring'],'review',false).renewals,null)
  assert.match(logic,/first month\. The onboarding fee is charged only once/)
  assert.match(logic,/term_months:12/)
  assert.doesNotMatch(form+logic+site,/month.to.month|cancel (?:at )?any ?time|until cancel/i)
  assert.match(form,/12 months · pay once by card/)
  assert.match(form,/id="salesperson" required/)
  assert.match(logic,/No automatic renewal/)
  assert.match(logic,/intent:'CHARGE'/)
})
test('No online charges for existing, ambiguous or unavailable plans',()=>{
  for(const args of [[catalog,['directory'],'standard',true],[catalog,['weekend']],[catalog,['hiring','directory']],[catalog,['directory'],'review'],[null,['directory']],[{},['directory']],[catalog,[]]]){
    assert.ok(quote(...args).reason)
    assert.equal(quote(...args).today,undefined)
  }
})
test('checkout explains why a category or combination requires a quote',()=>{
  assert.match(quote(catalog,['directory'],'standard',true).reason,/existing listing/)
  assert.match(quote(catalog,['directory','hiring'],'standard').reason,/combined quote/)
  assert.match(quote(catalog,['weekend'],'standard').reason,/requires a directory listing/)
  assert.match(quote(catalog,['directory'],'unconfigured').reason,/confirm the price/)
  assert.match(quote(null,['directory'],'standard').reason,/inquiries only/)
})
test('no onboarding step forces a JSON download and each field is wired to the HTML',()=>{
  const html=readFileSync(new URL('../business/index.html',import.meta.url),'utf8')
  const js=readFileSync(new URL('../business/form.js',import.meta.url),'utf8')
  assert.doesNotMatch(html+js,/Download listing|download:|\.download\b|createObjectURL|Save draft/i)
  assert.match(js,/Online checkout is not available/)
  assert.match(js,/postCheckout\(api,body/)
  const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1])
  assert.equal(new Set(ids).size,ids.length)
  for(const [,id] of js.matchAll(/\$\('([^']+)'\)/g))assert.ok(ids.includes(id),'Unknown #'+id)
})
test('Menu dollars are exact and validated',()=>{
  assert.equal(cents('12.50'),1250)
  assert.equal(cents('12.5'),1250)
  assert.equal(cents('0.01'),1)
  for(const bad of ['','-4','3e3','99.999','100000.01'])assert.equal(cents(bad),null)
})
test('Site ships in inquiry mode with public read key and valid screenshots',()=>{
  assert.match(reader.api,/^https:\/\/[a-z0-9]+\.supabase\.co$/)
  assert.match(reader.key,/^sb_publishable_/)
  assert.equal(pilotEnabled('https://ascensionparishnewsnow.net/business/', squareSandbox),false)
  if(squareSandbox) {
    assert.equal(pilotEnabled(squareSandbox.origin+'/business/?pilot=sandbox',squareSandbox),true)
    assert.deepEqual(Object.keys(squareSandbox).filter(k=>!['origin','api','key','appId','locationId','wallets','applePayDomainVerified'].includes(k)),[])
  }
  const html=readFileSync(new URL('../index.html',import.meta.url),'utf8')
  assert.equal((html.match(/<details id=/g)||[]).length,17)
  for(const [,file] of html.matchAll(/data-screen="(.*?)"/g))assert.ok(existsSync(new URL('../assets/screens/'+file+'.jpg',import.meta.url)))
  for(const [,file] of html.matchAll(/(?:src|href)="(assets\/.*?)"/g))assert.ok(existsSync(new URL('../'+file,import.meta.url)))
})
