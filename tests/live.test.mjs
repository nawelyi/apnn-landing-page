import {test} from 'node:test'
import assert from 'node:assert/strict'
import {reader} from '../business/config.js'
import {liveConfiguration,postCheckout} from '../business/square.js'
import {quote} from '../business/pricing.js'
const url='https://ascensionparishnewsnow.net/business/'
const config={mode:'production',appId:'sq0idp-fixture',locationId:'LOCATION'}
test('only the sales server on the APNN edition can enable card checkout',async()=>{
  const ok=async()=>Response.json({...config,api:'wrong',key:'wrong',wallets:true})
  const live=await liveConfiguration(url,reader,ok)
  assert.deepEqual(live,{...reader,...config,wallets:false})
  for(const other of [url+'?pilot=sandbox',url+'?pilot=live',url.replace('https','http'),url.replace('.net','.net.invalid')])
    assert.equal(await liveConfiguration(other,reader,ok),null)
  for(const change of [{mode:'sandbox'},{appId:'sandbox-sq0idb-123'},{locationId:''}]){
    assert.equal(await liveConfiguration(url,reader,async()=>Response.json({...config,...change})),null)
  }
  assert.equal(await liveConfiguration(url,reader,async()=>new Response(null,{status:503})),null)
  await assert.rejects(postCheckout(live,{request_id:'order',agreement:{amount_cents:49800}},async()=>Response.json({id:'order',status:'paid',total_cents:1})))
})
test('every authorized service combination has one setup fee, Top Spot is never billed',()=>{
  const catalog={version:'live-fixture',setup_directory:39900,directory:9900,premium_directory:29900,weekend:4900}
  for(const [tier,extra,due,monthly,annual] of [['standard',false,49800,9900,158700],['standard',true,54700,14800,217500],['premium',false,69800,29900,398700],['premium',true,74700,34800,457500]]){
    for(const bid of [true,false]){
      const q=quote(catalog,['directory',...(extra?['weekend']:[]),...(bid?['bid']:[])],tier,false)
      assert.deepEqual([q.today,q.monthly,q.setup+12*q.first],[due,monthly,annual])
    }
  }
})
