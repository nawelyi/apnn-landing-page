import test from 'node:test'
import assert from 'node:assert/strict'
import {directoryPlan} from '../business/pricing.js'
const catalog={directory:9900,premium_directory:29900,setup_directory:39900,weekend:0,annual_discount_percent:10}
for (const [tier,monthly,annual,discount] of [['standard',9900,146820,11880],['premium',29900,362820,35880]]) {
  test(tier+' directory with included specials',()=>{
    const m=directoryPlan(catalog,tier,'monthly')
    assert.equal(m.today,39900+monthly)
    assert.equal(m.monthly,monthly)
    for(const term of ['annual','check']){
      const a=directoryPlan(catalog,tier,term)
      assert.equal(a.today,annual)
      assert.equal(a.savings,discount)
      assert.equal(a.check,term==='check')
      assert.equal(a.monthly,0)
      assert.equal(a.setup,39900)
    }
  })
}
test('unavailable prices and old terms',()=>{
  assert.equal(directoryPlan(catalog,'review','annual').today,undefined)
  assert.equal(directoryPlan({...catalog,annual_discount_percent:100},'standard','annual').today,undefined)
  assert.equal(directoryPlan({...catalog,annual_discount_percent:undefined},'standard','annual').today,158700)
})
