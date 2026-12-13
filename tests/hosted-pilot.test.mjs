import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync, readdirSync, existsSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {reader, squareSandbox as pilot} from '../business/config.js'
import {pilotEnabled} from '../business/square.js'

const site = new URL('../',import.meta.url)
const path = name=>new URL(name,site)
const read = name=>readFileSync(path(name),'utf8')
const origin = 'https://'+read('CNAME').trim()

test('the invite-only pilot is isolated from the APNN editorial project',()=>{
  assert.equal(pilot.origin,origin)
  assert.equal(pilot.api,'https://xjytnzhlqnrfswhaamvg.supabase.co')
  assert.notEqual(pilot.api,reader.api)
  assert.notEqual(pilot.key,reader.key)
  assert.equal(pilot.wallets,false)
  assert.equal(pilotEnabled(origin+'/business/?pilot=sandbox',pilot),true)
  assert.equal(pilotEnabled(origin+'/business/',pilot),false)
  assert.equal(pilotEnabled(origin+'/business/?pilot=sandbox&pilot=live',pilot),false)
  assert.equal(pilotEnabled('https://www.'+new URL(origin).hostname+'/business/?pilot=sandbox',pilot),false)
  assert.doesNotMatch(read('business/config.js'),/sk_live|sb_secret_|[a-f0-9]{64}|@example[.]test/)
})

test('all List Your Business links keep the private test mode only when requested',()=>{
  const html = read('index.html')
  for(const query of ['', '?pilot=sandbox','?pilot=live','?pilot=sandbox&pilot=live','?pilot=sandbox&code=ignore']){
    const links=[...html.matchAll(/<a [^>]*href="(business\/)"/g)].map(m=>({href:m[1]}))
    assert.equal(links.length,3)
    const stub={remove(){},before(){}}
    const document={
      querySelectorAll:q=>q==='a[href="business/"]'?links:[],
      querySelector:()=>stub, getElementById:()=>null,
      addEventListener(){},createElement(){return {}}
    }
    const window={}
    window.top=window
    runInNewContext(read('site.js'),{window,document,location:new URL(origin+'/'+query),addEventListener(){}})
    for(const link of links) {
      const expected=query==='?pilot=sandbox'
      assert.equal(link.href,expected?'business/?pilot=sandbox':'business/')
      assert.equal(pilotEnabled(new URL(link.href,origin),pilot),expected)
    }
  }
})

test('Pages serves nested WCM assets for review, invitation and business login',()=>{
  assert.ok(existsSync(path('.nojekyll')))
  const html=read('pilot/wcm/index.html')
  assert.match(html,/name="referrer" content="no-referrer"/)
  assert.match(html,/name="robots" content="noindex,nofollow"/)
  assert.ok(html.includes('connect-src '+pilot.api))
  assert.match(html,/ · TEST<\/title>/)
  const links=[...html.matchAll(/(?:src|href)="([^"]+)"/g)].map(m=>m[1])
  assert.ok(links.length>=3)
  for(const link of links){
    assert.ok(link.startsWith('/pilot/wcm/'))
    assert.ok(existsSync(path(link.slice(1))))
  }
  const files=readdirSync(path('pilot/wcm/'),{recursive:true})
  assert.ok(!files.some(name=>/(?:\.map|\.private|\.env|\.pem|\.sql|\.ts|\.json)$/.test(name)))
  const bundle=files.filter(x=>x.endsWith('.js')).map(x=>read('pilot/wcm/'+x)).join('')
  assert.ok(bundle.includes(pilot.api) && bundle.includes(pilot.key))
  assert.ok(!bundle.includes(reader.key) && !bundle.includes(reader.api))
  for(const s of ['BusinessApplications','My Business','Activate your APNN account','token_hash','/pilot/wcm/'])assert.ok(bundle.includes(s),s)
  assert.ok(!/sb_secret_[\w-]+|-----BEGIN .*PRIVATE KEY|SQUARE_ACCESS_TOKEN|APNN_PILOT_SHA256/.test(bundle))
})
