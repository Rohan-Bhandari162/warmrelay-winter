const {test}=require('node:test')
const assert=require('node:assert/strict')
const {randomUUID}=require('node:crypto')
const {createDrive,updateDrive}=require('../src/drive')

function fixture(){
  const row={admin:randomUUID(),invite:randomUUID(),data:JSON.stringify(createDrive({name:'Test',sample:true}))}
  const user=randomUUID()
  function act(action,data={}){
    const next=updateDrive({key:row.admin,user,action,...data},row)
    row.data=next.data
    const d=next.output
    for(const [i,initial] of [18,8].entries()){
      const s=d.stock[i]
      const active=d.runs.filter(r=>r.stock===s.id && r.status!=='Released')
      assert.equal(s.qty+active.reduce((a,r)=>a+r.qty,0),initial)
      assert.ok(s.qty>=0 && d.need.every(n=>n.qty>=0))
      assert.ok(active.every(r=>d.need.find(n=>n.id===r.need).item===s.item))
    }
    return d
  }
  return act
}
test('two reductions preserve seniority even after partial retention',()=>{
  const act=fixture(), d=act('view')
  const route={stock:d.stock[0].id,need:d.need[0].id}
  for(const alias of ['first','second','third'])act('claim',{...route,alias,qty:4})
  const revise=(qty,version)=>act('revise',{need:route.need,qty,version})
  revise(6,3)
  const remaining=revise(3,4).runs.filter(r=>r.status==='Reserved')
  assert.deepEqual(remaining.map(r=>[r.alias,r.qty]),[['first',3]])
})
test('changed destination invalidates the entire plan, even when the other stop still fits',()=>{
  const act=fixture(),d=act('view')
  const route={stock:d.stock[0].id,need:d.need[0].id}
  act('claim',{...route,alias:'Runner',qty:12})
  const held=act('revise',{need:route.need,qty:4,version:1}).runs.find(r=>r.status==='Needs rerouting')
  assert.deepEqual(held.plan.map(x=>x.qty),[3,5])
  act('revise',{need:held.plan[0].need,version:0,qty:1})
  assert.throws(()=>act('rescue',{id:held.id,plan:held.plan}),{status:409})
  assert.equal(act('view').need[1].qty,10)
  const fresh=act('view').runs.find(r=>r.id===held.id)
  assert.deepEqual(fresh.plan.map(x=>x.qty),[1,7])
  const result=act('rescue',{id:fresh.id,plan:fresh.plan})
  for(const run of result.runs)act('deliver',{id:run.id})
  assert.equal(act('view').stock[0].qty,6)
})
test('four-stop limit leaves unassigned items with the carrier and permits a physical return',()=>{
  const act=fixture(),d=act('view')
  act('claim',{alias:'Volunteer',stock:d.stock[1].id,need:d.need[2].id,qty:6})
  act('revise',{need:d.need[2].id,qty:0,version:1})
  for(let i=0;i<5;i++)act('post',{kind:'need',area:'West',item:'Jackets',name:'Stop '+i,qty:1})
  const held=act('view').runs[0]
  assert.equal(held.plan.length,4)
  const split=act('rescue',{id:held.id,plan:held.plan})
  assert.equal(split.runs[0].qty,2)
  assert.equal(split.runs[0].status,'Needs rerouting')
  assert.equal(act('release',{id:split.runs[0].id}).stock[1].qty,4)
})
