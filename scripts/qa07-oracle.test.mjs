import {test} from 'node:test'
import assert from 'node:assert/strict'
import {calculateExpected,compareActual} from './qa07-oracle.mjs'
const ingredients=[{id:1,role:'PRIMARY'},{id:2,role:'SECONDARY'}]
test('primary weight2 differs from count ratio',()=>{const x=calculateExpected({ingredients,selectedIds:[1]});assert.equal(x.matchRatio,2/3);assert.equal(x.haveCount,1);assert.deepEqual(x.missingIds,[2])})
test('pantry is opt-in and duplicates do not double-count',()=>{assert.equal(calculateExpected({ingredients,selectedIds:[1,1],pantryIds:[2]}).matchRatio,2/3);assert.equal(calculateExpected({ingredients,selectedIds:[1],pantryIds:[2],pantry:true}).matchRatio,1)})
test('unknown roles are refused, not silently assigned',()=>assert.throws(()=>calculateExpected({ingredients:[{id:1}],selectedIds:[1]})))
test('duplicates and empty recipe are refused',()=>{assert.throws(()=>calculateExpected({ingredients:[ingredients[0],ingredients[0]],selectedIds:[1]}));assert.throws(()=>calculateExpected({ingredients:[],selectedIds:[1]}))})
test('missing IDs and weighted ratio detect independent errors',()=>{const x=calculateExpected({ingredients,selectedIds:[1]});assert.equal(compareActual(x,{match_ratio:.5,have_count:1,total_count:2,missing:[{id:3}]}).length,2)})
test('absent result has a diagnostic, not auto-zero',()=>assert.equal(compareActual(calculateExpected({ingredients,selectedIds:[1]}),null).length,1))
