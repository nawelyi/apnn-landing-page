import {test} from 'node:test'
import assert from 'node:assert/strict'
import {directoryLink} from '../business/pilot-selection.js'
const select=q=>directoryLink({groups:[{id:'r'}],categories:[{id:'food',group_id:'r'},{id:'car',group_id:'a'}]},new URLSearchParams(q))
test('only the active section and its categories can be preselected',()=>{
  assert.deepEqual(select('group=r&category=food'),{groupId:'r',categoryId:'food'})
  assert.deepEqual(select('group=r&category=car'),{groupId:'r',categoryId:''})
  assert.deepEqual(select('group=r'),{groupId:'r',categoryId:''})
  assert.equal(select('group=r&group=a'),null)
  assert.equal(select('group=old'),null)
})
