const test=require('node:test');
const assert=require('node:assert/strict');
const {stats}=require('../web/learning.js');
test('Oma työtyyppi ja vain vahvistetut aktiiviset minuutit',()=>{
 const days=[{a:{group:' Testi ',actual:20,estimate:30},b:{group:'muu',actual:90}},
 {a:{group:'testi',actual:40,estimate:20},b:{group:'testi',actual:0}}];
 assert.deepEqual(stats(days,'TESTI'),{count:2,pairs:2,typical:null,bias:5,deviation:15});
 days.push({x:{group:'testi',actual:500}});
 assert.equal(stats(days,'testi').typical,40);
 assert.equal(stats(days,'testi').pairs,2);
 assert.equal(stats(days,'').count,0);
});
