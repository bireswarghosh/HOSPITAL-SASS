const fs = require('fs');
const { Client } = require('pg');

const env = fs.readFileSync('.env', 'utf8');
const localUrl = env.match(/^DATABASE_URL="([^"]+)"/m)[1];
const remoteUrl =
  'postgres://fe237edfbf2cfc7ead007aa14bbe30841acebb1709c9e4c0cd66a35d96b55d29:sk_LuweGfVI0lMNFl6I33kGd@db.prisma.io:5432/postgres?sslmode=require';

async function describe(label, url) {
  const c = new Client({ connectionString: url, connectionTimeoutMillis: 20000 });
  await c.connect();
  const ver = await c.query('SELECT version()');
  const tables = await c.query(
    `SELECT table_name FROM information_schema.tables
     WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
     ORDER BY table_name`
  );
  console.log(`${label}: connected · ${ver.rows[0].version.split(',')[0]}`);
  console.log(`${label}: ${tables.rows.length} tables`);
  const names = tables.rows.map((r) => r.table_name);
  const counts = {};
  for (const t of names) {
    try {
      const r = await c.query(`SELECT COUNT(*)::bigint AS n FROM "${t}"`);
      counts[t] = Number(r.rows[0].n);
    } catch {
      counts[t] = -1;
    }
  }
  await c.end();
  return { label, names, counts };
}

(async () => {
  const local = await describe('LOCAL', localUrl);
  const remote = await describe('REMOTE', remoteUrl);
  fs.writeFileSync('probe-dbdiff.json', JSON.stringify({ local, remote }, null, 1));

  const localSet = new Set(local.names);
  const remoteSet = new Set(remote.names);
  const onlyLocal = local.names.filter((t) => !remoteSet.has(t));
  const onlyRemote = remote.names.filter((t) => !localSet.has(t));
  console.log('\nONLY LOCAL (' + onlyLocal.length + '):', onlyLocal.slice(0, 40).join(', '));
  console.log('ONLY REMOTE (' + onlyRemote.length + '):', onlyRemote.slice(0, 40).join(', '));

  const common = local.names.filter((t) => remoteSet.has(t));
  const rowsLocal = common.reduce((s, t) => s + Math.max(0, local.counts[t]), 0);
  const rowsRemote = common.reduce((s, t) => s + Math.max(0, remote.counts[t]), 0);
  console.log(`\nCOMMON TABLES: ${common.length}`);
  console.log(`rows local=${rowsLocal.toLocaleString()} remote=${rowsRemote.toLocaleString()}`);
  const emptyLocal = common.filter((t) => local.counts[t] === 0).length;
  const emptyRemote = common.filter((t) => remote.counts[t] === 0).length;
  console.log(`empty on local=${emptyLocal}, empty on remote=${emptyRemote}`);
})().catch((e) => {
  console.error('ERR:', e.message);
  process.exit(1);
});
