// Finland, including Christmas Eve and Midsummer Eve as in the pilot calendar.
export function finnishDayOff(date) {
  const md = date.slice(5);
  if (['01-01','01-06','05-01','12-06','12-24','12-25','12-26'].includes(md)) return true;
  const day = Date.parse(date+'T00:00:00Z');
  if (md >= '06-19' && md <= '06-25' && new Date(day).getUTCDay() === 5) return true;
  // Gregorian Easter (Meeus/Jones/Butcher). Movable weekdays are relative to Easter Sunday.
  const y = Number(date.slice(0,4)), floor = Math.floor;
  const a = y%19, b = floor(y/100), c = y%100;
  const f = floor((b+8)/25), g = floor((b-f+1)/3);
  const h = (19*a+b-floor(b/4)-g+15)%30;
  const l = (32+2*(b%4)+2*floor(c/4)-h-c%4)%7;
  const n = h+l-7*floor((a+11*h+22*l)/451)+114;
  const sunday = Date.UTC(y,floor(n/31)-1,n%31+1);
  return [-2,1,39].includes((day-sunday)/86400000);
}
