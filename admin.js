// For the person who runs the site: reset a password, back everything up, put a backup back.
// Works on the online database when .env.local holds its DATABASE_URL, otherwise on this computer's file.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { openAccounts } from './accounts.js';
import { WHERE } from './database.js';

const [job, what] = process.argv.slice(2), a = openAccounts(WHERE);
console.log(process.env.DATABASE_URL ? 'Using the online database.' : 'Using the accounts on this computer.');
try {
  if (job === 'reset') {
    const p = await a.reset(what || '');
    console.log(p ? `New password for ${what}: ${p}\nThey should change it after logging in.` : 'There is no account with that name.');
  } else if (job === 'backup') {
    const b = await a.backup(), file = `data/backup-${b.made.slice(0, 19).replace(/:/g, '-')}.json`;
    mkdirSync('data', { recursive: true }); writeFileSync(file, JSON.stringify(b), { flag: 'wx' });
    console.log(`Saved ${b.people.length} accounts to ${file}. Keep it private.`);
  } else if (job === 'restore' && what) {
    const r = await a.restore(JSON.parse(readFileSync(what, 'utf8')));
    console.log(`Added ${r.added} accounts.${r.skipped.length ? ` Left alone because they already exist: ${r.skipped.join(', ')}` : ''}`);
  } else console.log('Use: npm run reset-password -- name, npm run backup, or npm run restore -- file');
} finally { await a.close(); }
