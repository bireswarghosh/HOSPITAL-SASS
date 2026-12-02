const fs = require('fs');
const { local, remote } = JSON.parse(fs.readFileSync('probe-dbdiff.json', 'utf8'));

const rows = [];
for (const t of local.names) {
  if (!(t in remote.counts)) continue;
  const l = local.counts[t] || 0;
  const r = remote.counts[t] || 0;
  rows.push({ table: t, local: l, remote: r, delta: l - r });
}

const localAhead = rows.filter((x) => x.delta > 0).sort((a, b) => b.delta - a.delta);
const remoteAhead = rows.filter((x) => x.delta < 0).sort((a, b) => a.delta - b.delta);

console.log('LOCAL HAS MORE ROWS in', localAhead.length, 'tables; total extra =', localAhead.reduce((s, x) => s + x.delta, 0).toLocaleString());
console.log('Top 25:');
for (const x of localAhead.slice(0, 25)) console.log(`  ${x.table}: local ${x.local.toLocaleString()} vs remote ${x.remote.toLocaleString()} (+${x.delta.toLocaleString()})`);

console.log('\nREMOTE HAS MORE ROWS in', remoteAhead.length, 'tables; total =', Math.abs(remoteAhead.reduce((s, x) => s + x.delta, 0)).toLocaleString());
console.log('Top 10:');
for (const x of remoteAhead.slice(0, 10)) console.log(`  ${x.table}: local ${x.local.toLocaleString()} vs remote ${x.remote.toLocaleString()} (${x.delta.toLocaleString()})`);
