import {test} from 'node:test'
import assert from 'node:assert/strict'
import {pilotSelection} from '../business/pilot-selection.js'

const group={id:'original',name:'Restaurants',fields:['Cuisine','Dining options']}
const category={name:'Cajun & Creole',group_id:group.id,id:'public'}
const pilot={
  groups:[{...group,id:'test'}],
  categories:[{...category,group_id:'other',id:'wrong'},{...category,group_id:'test',id:'right'}]
}

test('an invitation can be used before selection, during listing or on review',()=>{
  assert.deepEqual(pilotSelection(pilot),{groupId:'',categoryId:''})
  assert.deepEqual(pilotSelection(pilot,group),{groupId:'test',categoryId:''})
  assert.deepEqual(pilotSelection(pilot,group,category),{groupId:'test',categoryId:'right'})
})
test('never guess a category or drop a field if WCM catalogs diverge',()=>{
  assert.equal(pilotSelection(pilot,{...group,fields:['Other']},category),null)
  assert.equal(pilotSelection(pilot,group,{name:'Unlisted'}),null)
  for(const collection of ['groups','categories']){
    const duplicate={...pilot,[collection]:pilot[collection].concat(pilot[collection])}
    assert.equal(pilotSelection(duplicate,group,category),null)
  }
})
