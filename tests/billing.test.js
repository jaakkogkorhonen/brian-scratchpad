const test = require('node:test');
const assert = require('node:assert/strict');
const billingMeasures = require('../web/billing.js');
test('work purpose and billing status are independent and weighted by actual minutes', () => {
  const result = billingMeasures([
    { purpose: 'internal', billing: 'billable', minutes: 15 },
    { purpose: 'internal', billing: 'nonbillable', minutes: 45 },
    { purpose: 'internal', billing: 'unknown', minutes: 90 },
    { purpose: 'customer', billing: 'nonbillable', minutes: 30 },
    { purpose: 'customer', billing: 'billable', minutes: 10 },
    { purpose: 'customer', billing: 'billable', minutes: 0 },
  ]);
  assert.equal(result.internal.percent, 25);
  assert.equal(result.internal.pending, 1);
  assert.equal(result.customer.percent, 75);
  assert.equal(result.customer.missing, 1);
});
test('unmeasured billing is not a zero percentage', () => {
  assert.equal(
    billingMeasures([{ purpose: 'internal', billing: 'unknown', minutes: 0 }]).internal.percent,
    null,
  );
});
