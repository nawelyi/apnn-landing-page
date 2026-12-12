import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {
  pilotEnabled, renewalDate, calendarDate, cardDetails,
  attachWallet, attachSquareCard, walletPayload, destroy
} from '../business/square.js'

const config={
  origin:'https://ascensionparishnewsnow.net',
  api:'https://exampletest.supabase.co',
  key:'sb_publishable_demo',
  appId:'sandbox-sq0idb-demo',
  locationId:'TEST'
}
const path='/business/?pilot=sandbox'
test('payments require opt-in, a matching secure site, a publishable key and a configured sandbox',()=>{
  const site=config.origin
  assert.equal(pilotEnabled(site+path,config),true)
  for(const url of [site+'/business/',site+'/business/?pilot=live',site+path+'&pilot=live',
    'https://www.ascensionparishnewsnow.net'+path,'https://ascensionparishnewsnow.net.example.test'+path]){
    assert.equal(pilotEnabled(url,config),false)
  }
  for(const altered of [null,{...config,key:'sb_secret_demo'},{...config,appId:'sq0idp-demo'},
    {...config,locationId:''},{...config,api:'https://bad.supabase.co.example.org'},
    {...config,api:'http://127.0.0.1:55321'},{...config,api:'https://exampletest.supabase.co/user'},
    {...config,api:'https://fake@exampletest.supabase.co'}]){
    assert.equal(pilotEnabled(site+path,altered),false)
  }
  const local={...config,origin:'http://localhost:55184',api:'http://127.0.0.1:55321'}
  assert.equal(pilotEnabled(local.origin+path,local),true)
  for(const origin of ['http://localhost:55185','http://ascensionparishnewsnow.net']) {
    assert.equal(pilotEnabled(origin+path,{...local,origin}),false)
  }
})
test('the first renewal starts next calendar month, including short months',()=>{
  assert.equal(calendarDate(renewalDate('2026-12-12')),'January 12, 2027')
  assert.equal(renewalDate('2027-01-31'),'2027-02-28')
  assert.equal(renewalDate('2028-01-31'),'2028-02-29')
  assert.equal(renewalDate('2026-08-31'),'2026-09-30')
})
test('one card is charged and stored only once, wallet renewal cards are stored only',()=>{
  const info={phone:'(225) 555-0116',name:'Fictional'}
  const email='qa@example.test'
  const details=method=>cardDetails(info,email,49800,method)
  assert.deepEqual(details('card'),{
    intent:'CHARGE_AND_STORE',amount:'498.00',currencyCode:'USD',
    customerInitiated:true,sellerKeyedIn:false,
    billingContact:{email,phone:'2255550116',countryCode:'US'}
  })
  for(const method of ['apple_pay','google_pay']){
    assert.equal(details(method).intent,'STORE')
    assert.equal(details(method).amount,undefined)
    assert.equal(details(method).currencyCode,undefined)
    const agreement={accepted:true,recurring:true,autopay_card_consent:true}
    assert.deepEqual(walletPayload(method,'wallet','card',agreement),{
      payment_method:method,source_id:'wallet',recurring_source_id:'card',agreement
    })
    for(const field of Object.keys(agreement)){
      assert.throws(()=>walletPayload(method,'wallet','card',{...agreement,[field]:false}))
    }
    assert.throws(()=>walletPayload(method,'wallet','wallet',agreement))
    assert.throws(()=>walletPayload(method,'wallet','',agreement))
  }
  assert.throws(()=>details('wire'))
})
test('Square SDK mounts only one card iframe per review and no wallet on local or ineligible devices',async t=>{
  const origWindow=globalThis.window, origLocation=globalThis.location
  t.after(()=>{globalThis.window=origWindow;globalThis.location=origLocation})
  let mounts=0, cleanups=0
  const card={attach:async selector=>{assert.equal(selector,'#square-card-1');mounts++},destroy:()=>{cleanups++}}
  const payments={
    card:async()=>card,
    paymentRequest:args=>args,
    googlePay:async request=>{
      assert.equal(request.total.amount,'498.00')
      return {attach:async (selector,opts)=>{assert.equal(selector,'#gpay');assert.equal(opts.buttonSizeMode,'fill')}}
    }
  }
  globalThis.window={Square:{payments:(appId,id)=>{assert.equal(appId,config.appId);assert.equal(id,config.locationId);return payments}}}
  const mounted=await attachSquareCard(config,{id:'square-card-1',isConnected:true})
  assert.equal(mounts,1)
  destroy(mounted.card)
  assert.equal(cleanups,1)
  assert.equal(await attachSquareCard(config,{isConnected:false}),undefined)
  const target={isConnected:true,id:'gpay'}
  const wallets={...config,wallets:true}
  globalThis.location=new URL('http://localhost:55184')
  assert.equal(await attachWallet('google_pay',payments,wallets,49800,target),undefined)
  globalThis.location=new URL(config.origin)
  assert.equal(await attachWallet('google_pay',payments,config,49800,target),undefined)
  assert.equal(await attachWallet('apple_pay',payments,wallets,49800,target),undefined)
  assert.equal(await attachWallet('apple_pay',payments,{...wallets,applePayDomainVerified:true},49800,target),undefined)
  assert.ok(await attachWallet('google_pay',payments,wallets,49800,target))
})
test('checkout contains only a Square mount, CSP, separate recurring authorization and a protected pilot code',()=>{
  const html=readFileSync(new URL('../business/index.html',import.meta.url),'utf8')
  assert.match(html,/Content-Security-Policy/)
  assert.match(html,/https:\/\/sandbox.web.squarecdn.com/)
  assert.doesNotMatch(html,/https:\/\/web.squarecdn.com|name="(?:cvv|cvc|card_number)"|autocomplete="cc-/)
  assert.match(html,/id="card" role="group"/)
  assert.match(html,/id="pilot" type="password"/)
  assert.match(html,/id="autopay" required/)
  const js=readFileSync(new URL('../business/form.js',import.meta.url),'utf8')
  const draft=js.slice(js.indexOf('function draft()'),js.indexOf('function download()'))
  assert.doesNotMatch(draft,/source_id|renewalSource|pilot|signature|agreement|cardDetails/)
  assert.doesNotMatch(js,/localStorage|sessionStorage|console\./)
})
