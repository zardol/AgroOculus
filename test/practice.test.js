const {test}=require("node:test");
const assert=require("node:assert/strict");
const lab=require("../dist/practice.js");
test("a dropped frame is reacquired before detection and GPS binding",()=>{
  const cursor=lab.trace("signal");
  assert.deepEqual(Array.from(cursor,s=>s.id).slice(0,5),["start","read","retry","detect","texture"]);
});
test("a texture-only event records its sector and GPS, without entering the object branch",()=>{
  const r=lab.execute("texture");
  assert.equal(r.outcome,"REPORT");assert.equal(r.message.cell,"A5");assert.equal(r.message.count,0);
  assert.equal(r.message.range,38);assert.ok(r.message.gps.lon>64.98);
  assert.equal(r.steps.at(-1).id,"send");assert.ok(!r.steps.some(s=>s.id==="analyse"));
  assert.equal(r.steps.find(s=>s.id==="texture").data.reduce((a,b)=>a+b,0),128*128);
});
test("the two object cases pick different intervals and check a new exposure",()=>{
  for(const [id,expected] of [["object",2],["stable",5]]){
    const r=lab.execute(id);assert.equal(r.outcome,"ADAPT");assert.equal(r.seconds,expected);
    assert.equal(r.steps.at(-1).id,"feedback");assert.ok(Number.isFinite(r.revised));
  }
  assert.equal(lab.execute("clear").outcome,"NEXT");assert.ok(lab.test().every(t=>t.ok));
});
