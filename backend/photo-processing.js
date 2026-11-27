const { execFile } = require('node:child_process');
const path = require('node:path');
const MAX_BYTES = 5 * 1024 * 1024;
const formats = { 'image/jpeg': 'jpeg', 'image/png': 'png', 'image/webp': 'webp' };
let processing = 0;

function photoError(status) {
  const error = new Error('Photo processing failed');
  error.photoStatus = status;
  return error;
}

module.exports = async function processPhoto(file, python = process.env.PHOTO_PYTHON) {
  if (!formats[file.mimetype]) throw photoError(415);
  if (file.buffer.length > MAX_BYTES) throw photoError(413);

  // PHOTO_PYTHON lets Altair use Pillow without loading the incompatible Sharp binary.
  if (python) {
    if (processing >= 2) throw photoError(503);
    processing++;
    try {
      return await new Promise((resolve, reject) => {
        const child = execFile(python, [path.join(__dirname, 'scripts', 'process-photo.py'), file.mimetype], {
          encoding: 'buffer', timeout: 15000, killSignal: 'SIGKILL', maxBuffer: MAX_BYTES + 8192,
        }, (error, output) => {
          if (error) return reject(photoError(error.code === 2 ? 415 : error.code === 3 ? 413 : 503));
          if (!output.length) return reject(photoError(503));
          resolve(output);
        });
        // A rejected image can close stdin before all upload bytes have been sent.
        child.stdin.on('error', () => {});
        child.stdin.end(file.buffer);
      });
    } finally { processing--; }
  }

  // Load Sharp only when processing a photo on a machine that supports it.
  const sharp = require('sharp');
  const image = sharp(file.buffer, { limitInputPixels: 20000000, failOn: 'warning' });
  const metadata = await image.metadata();
  if (metadata.format !== formats[file.mimetype] || (metadata.pages || 1) > 1) throw photoError(415);
  return image.rotate()
    .resize({ width: 2400, height: 2400, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 85 }).toBuffer();
};
