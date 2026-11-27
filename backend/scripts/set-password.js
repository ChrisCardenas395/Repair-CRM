const fs = require('node:fs/promises');
const path = require('node:path');
const readline = require('node:readline');
const { hashPassword } = require('../password');

// Read the password without showing it or putting it in command history.
function hiddenInput(prompt) {
  return new Promise((resolve, reject) => {
    let value = '';
    process.stdout.write(prompt);
    readline.emitKeypressEvents(process.stdin);
    process.stdin.setRawMode(true);
    process.stdin.resume();
    function finish(error) {
      process.stdin.removeListener('keypress', keypress);
      process.stdin.setRawMode(false);
      process.stdin.pause();
      process.stdout.write('\n');
      if (error) reject(error); else resolve(value);
    }
    function keypress(text, key = {}) {
      if (key.ctrl && key.name === 'c') return finish(new Error('Cancelled.'));
      if (key.name === 'return') return finish();
      if (key.name === 'backspace') value = [...value].slice(0, -1).join('');
      else if (text && !key.ctrl && !key.meta && !/[\x00-\x1f\x7f]/.test(text)) value += text;
    }
    process.stdin.on('keypress', keypress);
  });
}

async function main() {
  if (!process.stdin.isTTY) throw new Error('Run this command directly in your terminal.');
  const password = await hiddenInput('New technician password: ');
  const confirmation = await hiddenInput('Type it again: ');
  if (password !== confirmation) throw new Error('Passwords did not match. Nothing was changed.');
  const hash = await hashPassword(password);
  const filename = path.join(__dirname, '..', '.env');
  let contents = '';
  try { contents = await fs.readFile(filename, 'utf8'); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  // Keep database settings and replace only the technician password hash.
  contents = contents.replace(/^TECHNICIAN_PASSWORD_HASH=.*(?:\r?\n|$)/gm, '');
  const temporary = `${filename}.${process.pid}.tmp`;
  try {
    await fs.writeFile(temporary, `${contents.trimEnd()}\nTECHNICIAN_PASSWORD_HASH=${hash}\n`, { mode: 0o600, flag: 'wx' });
    await fs.rename(temporary, filename);
  } finally { await fs.unlink(temporary).catch(error => { if (error.code !== 'ENOENT') throw error; }); }
  console.log('Password hash saved in backend/.env. Restart the server to use it.');
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
