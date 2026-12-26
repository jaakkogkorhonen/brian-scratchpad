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
const {forecast}=require('../web/learning.js');
const ready=[{item:{id:'a'},selected:true},{item:{id:'b'},selected:true},{item:{id:'c'},selected:false}];
const history=[10,20,60].map(actual=>({a:{group:'X',actual},b:{group:'Y',actual:15}}));
test('No partial forecast on missing types or short histories',()=>{
 assert.equal(forecast(history,[]),null);
 assert.deepEqual(forecast(history,ready,{a:'x'}).missing,[{item:{id:'b'},count:0}]);
 assert.equal(forecast(history.slice(1),ready,{a:'x',b:'y'}).missing.length,2);
});
test('Stable median and cautious total for the selected jobs',()=>{
 const groups={a:' x ',b:'Y'};
 const result=forecast(history,ready,groups);
 assert.deepEqual(result,{typical:35,cautious:75,jobs:2,observations:6});
 assert.deepEqual(forecast(history.slice().reverse(),ready,groups),result);
 const same=forecast(history,ready,{a:'x',b:'x'});
 assert.equal(same.observations,3);
 assert.ok(same.cautious>same.typical && same.cautious<120);
});
