// Run with a sibling apnn-wcm checkout and its business lab installed.
// Uses only in-memory Postgres, the WCM QA catalog and a fictional restaurant.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createDb,createUser,asRole} from '../../apnn-wcm/tests/business-lab/db.mjs'
import fixture from '../../apnn-wcm/tests/business-lab/square/restaurant.qa.json' with {type:'json'}
import catalog from '../../apnn-wcm/tests/business-lab/catalog.qa.json' with {type:'json'}
import {quote,businessDate} from '../business/pricing.js'
import {renewalDate} from '../business/square.js'

test('the public form and WCM agree on all 45 new-business tier and service combinations',async t=>{
  const db=await createDb()
  t.after(()=>db.close())
  const pub=await createUser(db,{email:'qa-tariffs@example.test',staffRole:'publisher'})
  const publish=(sql,args)=>asRole(db,'authenticated',pub,tx=>tx.query(sql,args))
  const {id:category}=(await db.query(
    'select c.id from directory_categories c join directory_groups g on c.group_id=g.id where c.name=$1 and g.name=$2',
    [fixture.category,fixture.group]
  )).rows[0]
  await publish('insert into business_catalog select (json_populate_record(null::business_catalog,$1::json)).*',
    [JSON.stringify({...catalog,id:1})])
  const services=['directory','hiring','weekend','bid']
  for(const tier of ['standard','premium','review']){
    await publish('insert into business_category_rates(category_id,tier,restaurant) values ($1,$2,true) on conflict(category_id) do update set tier=excluded.tier',
      [category,tier])
    for(let mask=1;mask<1<<services.length;mask++){
      const keys=services.filter((_,i)=>mask&(1<<i))
      const q=quote(catalog,keys,tier,false),name='Test '+tier+' '+keys.join(' ')
      const agreement=q.today?{accepted:true,recurring:true,legal_name:name,signature:'Demo',
        amount_cents:q.today,monthly_cents:q.monthly,start_date:businessDate(),version:catalog.version}:{}
      const {rows}=await asRole(db,'service_role',null,tx=>tx.query(
        'select public.reserve_business_checkout($1,$2,$3,$4,$5,$6,$7) as state',
        [crypto.randomUUID(),fixture.email,category,JSON.stringify({...fixture.profile,name}),
          keys,JSON.stringify(agreement),'b'.repeat(64)]
      ))
      const r=rows[0].state
      assert.equal(r.status,q.today?'checkout':q.interest?'interest':'manual_review',name)
      assert.equal(r.total_cents,q.today??0,name)
      assert.equal(r.monthly_cents,q.monthly??0,name)
      if(q.today){
        assert.equal(q.renewals,null,name)
        assert.equal(r.schedules[0].periods,q.renewals,name)
        assert.equal(r.schedules[0].start_date,renewalDate(agreement.start_date),name)
      }
    }
  }
})
