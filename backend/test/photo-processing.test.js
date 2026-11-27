const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const sharp = require('sharp');
const processPhoto = require('../photo-processing');

test('loading the repair routes does not load the native image library', () => {
  const result = spawnSync(process.execPath, ['-e', `
    const Module = require('node:module');
    const original = Module._load;
    Module._load = function(name, ...args) {
      if (name === 'sharp') throw new Error('Native image library must not load during startup');
      return original.call(this, name, ...args);
    };
    require('./routes/repair-resources');
  `], { cwd: path.join(__dirname, '..'), encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
});

for (const [name, python] of [['Sharp', ''], ['Pillow', process.env.PHOTO_PYTHON]]) {
  test(`${name} photo conversion`, { skip: name === 'Pillow' && !python }, async t => {
    for (const format of ['png', 'jpeg', 'webp']) {
      await t.test(`accepts and rewrites a real ${format}`, async () => {
        const buffer = await sharp({ create: { width: 9, height: 6, channels: 3, background: '#336699' } }).toFormat(format).toBuffer();
        const output = await processPhoto({ buffer, mimetype: `image/${format}` }, python);
        const metadata = await sharp(output).metadata();
        assert.equal(metadata.format, 'webp');
        assert.equal(metadata.width, 9);
        assert.equal(metadata.height, 6);
      });
    }
    await t.test('rotates from EXIF and removes metadata', async () => {
      const buffer = await sharp({ create: { width: 9, height: 6, channels: 3, background: '#336699' } })
        .withMetadata({ orientation: 6 }).jpeg().toBuffer();
      const output = await processPhoto({ buffer, mimetype: 'image/jpeg' }, python);
      const metadata = await sharp(output).metadata();
      assert.equal(metadata.width, 6);
      assert.equal(metadata.height, 9);
      assert.equal(metadata.exif, undefined);
      assert.equal(metadata.icc, undefined);
    });
    await t.test('resizes large images without changing their proportions', async () => {
      const buffer = await sharp({ create: { width: 3000, height: 1500, channels: 3, background: '#336699' } }).png().toBuffer();
      const output = await processPhoto({ buffer, mimetype: 'image/png' }, python);
      const metadata = await sharp(output).metadata();
      assert.equal(metadata.width, 2400);
      assert.equal(metadata.height, 1200);
    });
    await t.test('rejects fake images and mismatched MIME types', async () => {
      await assert.rejects(processPhoto({ buffer: Buffer.from('not an image'), mimetype: 'image/png' }, python));
      const buffer = await sharp({ create: { width: 3, height: 2, channels: 3, background: '#336699' } }).jpeg().toBuffer();
      await assert.rejects(processPhoto({ buffer, mimetype: 'image/png' }, python));
    });
    if (name === 'Pillow') await t.test('rejects animated PNG uploads', async () => {
      const generated = spawnSync(python, ['-c', `
import io, sys
from PIL import Image
first = Image.new('RGB', (3, 2), 'red')
second = Image.new('RGB', (3, 2), 'blue')
output = io.BytesIO()
first.save(output, format='PNG', save_all=True, append_images=[second], duration=100, loop=0)
sys.stdout.buffer.write(output.getvalue())
`]);
      assert.equal(generated.status, 0);
      await assert.rejects(processPhoto({ buffer: generated.stdout, mimetype: 'image/png' }, python));
    });
    await t.test('rejects images over 20 megapixels', async () => {
      const buffer = await sharp({ create: { width: 5000, height: 5000, channels: 3, background: '#336699' } }).png().toBuffer();
      await assert.rejects(processPhoto({ buffer, mimetype: 'image/png' }, python));
    });
  });
}

test('an unavailable Python executable returns a service error', async () => {
  await assert.rejects(processPhoto({ buffer: Buffer.from('image'), mimetype: 'image/png' }, '/missing/repair-crm-python'), { photoStatus: 503 });
});
