import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {
  pilotEnabled, localLab, labView, labRecipientAllowed, postCheckout, renewalDate, calendarDate, cardDetails,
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
test('the connected Square lab opens directly from List your business only with loopback configuration',()=>{
  const origin='http://localhost:55184'
  const lab={...config,origin,api:origin,wallets:false,localLab:true}
  for(const query of ['','?example=restaurant','?pilot=sandbox']){
    assert.equal(pilotEnabled(origin+'/business/'+query,lab),true)
    assert.equal(localLab(origin,lab),true)
  }
  for(const config of [{...lab,localLab:false},{...lab,origin:'http://localhost:55185'},
    {...lab,wallets:true},{...lab,api:'https://remote.supabase.co'},{...lab,api:'http://localhost:55185'}]){
    assert.equal(pilotEnabled(origin+'/business/',config),false)
    assert.equal(localLab(origin,config),false)
  }
  assert.equal(pilotEnabled(origin+'/business/?pilot=live',lab),false)
  assert.equal(pilotEnabled(origin+'/business/?pilot=sandbox&pilot=sandbox',lab),false)
})
test('a dedicated HTTPS sandbox can omit the query parameter and still rejects live configuration',()=>{
  const pilot={...config,origin:'https://pilot.example.test',sandboxSite:true}
  assert.equal(pilotEnabled(pilot.origin+'/business/',pilot),true)
  assert.equal(localLab(pilot.origin,pilot),false)
  assert.equal(pilotEnabled(config.origin+'/business/',{...config,sandboxSite:true}),false)
  assert.equal(pilotEnabled(pilot.origin+'/business/',{...pilot,localLab:true}),false)
  assert.equal(pilotEnabled(pilot.origin+'/business/?pilot=live',pilot),false)
  assert.equal(pilotEnabled(pilot.origin+'/business/',{...pilot,api:'http://127.0.0.1:55321'}),false)
  assert.equal(pilotEnabled(pilot.origin+'/business/',{...pilot,appId:'sq0idp-mistake'}),false)
})
test('only the connected loopback lab offers a WCM link and distinguishes processing from simulation',()=>{
  const origin='http://localhost:55184'
  const lab={...config,origin,api:origin,wallets:false,localLab:true}
  const simulated=labView(origin,lab)
  assert.equal(simulated.simulated,true)
  assert.match(simulated.banner,/Square Sandbox card form.*simulates payment.*local APNN WCM/)
  assert.equal(simulated.reviewLink('apnn-id'),'http://127.0.0.1:55183/#BusinessApplications/apnn-id')
  assert.equal(labView(origin,{...lab,processor:'square-sandbox'}).simulated,false)
  assert.equal(labView(origin,{...lab,processor:'production'}).simulated,true)
  assert.equal(labView(config.origin+path,config),null)
  assert.equal(labView(config.origin+path,{...config,localLab:true}),null)
  assert.equal(labView(origin,{...lab,api:config.api}),null)
  assert.equal(labView(origin,{...lab,appId:'sq0idp-live'}),null)
})
test('lab customers must use a fictional non-staff email and match any approved Sandbox recipient',()=>{
  const approved='one@example.test'
  assert.equal(labRecipientAllowed(approved,approved),true)
  assert.equal(labRecipientAllowed('another@example.test'),true)
  assert.equal(labRecipientAllowed('another@example.test',approved),false)
  for(const address of ['test@gmail.com','publisher@example.test','owner1@example.test','x@@example.test','review@example.test']){
    assert.equal(labRecipientAllowed(address),false)
  }
})
test('checkout sends the payment token and listing once and only recognizes a matching receipt',async()=>{
  const origin='http://localhost:55184'
  const lab={...config,origin,api:origin,wallets:false,localLab:true}
  const body={request_id:crypto.randomUUID(),category_id:crypto.randomUUID(),email:'test@example.test',
    services:['directory'],profile:{name:'Test',fields:{},menu:[{name:'Dish',price_cents:550,available:true}]},
    agreement:{signature:'Test',accepted:true,recurring:true},source_id:'cnon:card-nonce-ok'}
  for(const site of [lab,config]){
    let requests=0
    const receipt=await postCheckout(site,body,async(url,options)=>{
      requests++
      assert.equal(url,site.api+'/functions/v1/apnn-square/checkout')
      assert.equal(options.method,'POST')
      assert.equal(options.credentials,'omit')
      assert.equal(options.redirect,'error')
      assert.equal(options.headers['x-apnn-pilot'],undefined)
      assert.deepEqual(JSON.parse(options.body),body)
      return Response.json({id:body.request_id,status:'paid'})
    })
    assert.equal(receipt.status,'paid')
    assert.equal(requests,1)
  }
  for(const response of [Response.json({id:crypto.randomUUID(),status:'paid'}),
    Response.json({id:body.request_id,status:'unknown'}),new Response(null,{status:500})]){
    await assert.rejects(postCheckout(lab,body,async()=>response),/Unconfirmed order/)
  }
  const blocked=await postCheckout(config,body,async()=>new Response(null,{status:403}))
  assert.equal(blocked.status,'forbidden')
  assert.equal((await postCheckout(config,body,async()=>new Response(null,{status:429}))).status,'limited')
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
  assert.deepEqual(cardDetails({name:'Fictional'},email,49800,'card').billingContact,{email,countryCode:'US'})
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
  const originalDoc=globalThis.document
  globalThis.document={querySelector:selector=>selector==='script[src="https://sandbox.web.squarecdn.com/v1/square.js"]'}
  t.after(()=>{globalThis.document=originalDoc})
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
test('checkout contains only a Square mount, CSP, separate recurring authorization and no invitation gate',()=>{
  const html=readFileSync(new URL('../business/index.html',import.meta.url),'utf8')
  assert.match(html,/Content-Security-Policy/)
  assert.match(html,/https:\/\/sandbox.web.squarecdn.com/)
  assert.match(html,/https:\/\/web.squarecdn.com/)
  assert.doesNotMatch(html,/name="(?:cvv|cvc|card_number)"|autocomplete="cc-/)
  assert.match(html,/id="card" role="group"/)
  assert.doesNotMatch(html,/id="pilot"|invitation code|private code/i)
  assert.match(html,/id="autopay" required/)
  const js=readFileSync(new URL('../business/form.js',import.meta.url),'utf8')
  const draft=js.slice(js.indexOf('function draft()'),js.indexOf('async function upload('))
  assert.ok(draft.includes('profile:profile()'))
  assert.doesNotMatch(draft,/source_id|renewalSource|pilot|signature|agreement|cardDetails/)
  assert.doesNotMatch(js,/localStorage|sessionStorage|console\./)
})

test('owner check allows direct guest checkout, transmits no other form fields and fails closed',async()=>{
  const {checkOwnerEmail}=await import('../business/square.js')
  const address='owner@food.shop'
  const cfg={api:'https://example.invalid',key:'public'}
  for(const [status,expected] of [[200,'ok'],[429,'limited'],[422,'email']]){
    assert.equal(await checkOwnerEmail(cfg,address,async(url,options)=>{
      assert.equal(url,cfg.api+'/functions/v1/apnn-square/owner-email')
      assert.equal(options.headers['x-apnn-pilot'],undefined)
      assert.deepEqual(JSON.parse(options.body),{email:address})
      return Response.json({eligible:status===200},{status})
    }),expected)
  }
  await assert.rejects(checkOwnerEmail(cfg,address,async()=>Response.json({})))
})

test('production checkout distinguishes a confirmed invalid expiration from an uncertain outcome', async () => {
  const live={...config,mode:'production'}
  const failure=status=>async()=>Response.json({reason:'INVALID_EXPIRATION'},{status})
  assert.equal((await postCheckout(live,{},failure(402))).status,'invalid_expiration')
  await assert.rejects(postCheckout(live,{},failure(502)),/Unconfirmed order/)
})

test('card correction requires a known reason and the same checkout reference',async()=>{
  const cfg={...config,mode:'production'}, request={request_id:'first'}
  for(const reason of ['INVALID_EXPIRATION','CARD_DETAILS','CARD_DECLINED']){
    const result={id:'first',status:'card_correction',reason}
    assert.deepEqual(await postCheckout(cfg,request,async()=>Response.json(result)),result)
    await assert.rejects(postCheckout(cfg,request,async()=>Response.json({...result,id:'old'})))
  }
  await assert.rejects(postCheckout(cfg,request,async()=>Response.json({id:'first',status:'card_correction',reason:'unknown'})))
})
