'use strict';
// Use recorded minutes only. Rows without a classification contribute to
// coverage, never to the denominator of either conditional percentage.
function billingMeasures(rows) {
  const internal = rows.filter((r) => r.purpose === 'internal');
  const customer = rows.filter((r) => r.purpose === 'customer');
  function measure(group, category) {
    let known = 0,
      selected = 0,
      pending = 0,
      missing = 0;
    for (const row of group) {
      const actual = Number(row.minutes);
      if (!Number.isFinite(actual) || actual <= 0) missing++;
      if (!['billable', 'nonbillable'].includes(row.billing)) {
        pending++;
        continue;
      }
      if (!Number.isFinite(actual) || actual <= 0) continue;
      known += actual;
      if (row.billing === category) selected += actual;
    }
    return {
      count: group.length,
      pending,
      missing,
      known,
      selected,
      percent: known ? (100 * selected) / known : null,
    };
  }
  return { internal: measure(internal, 'billable'), customer: measure(customer, 'nonbillable') };
}
if (typeof module !== 'undefined') module.exports = billingMeasures;
