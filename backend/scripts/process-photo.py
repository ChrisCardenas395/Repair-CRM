import io
import sys
import warnings

# Keep each upload within a fixed memory and processing budget on Altair.
if sys.platform == "linux":
    import resource
    resource.setrlimit(resource.RLIMIT_AS, (512 * 1024 * 1024, 512 * 1024 * 1024))
    resource.setrlimit(resource.RLIMIT_CPU, (10, 10))

try:
    from PIL import Image, ImageOps, features
except ImportError:
    sys.exit(4)

if not features.check("webp"):
    sys.exit(4)

Image.MAX_IMAGE_PIXELS = 20000000
warnings.simplefilter("error", Image.DecompressionBombWarning)
formats = {"image/jpeg": "JPEG", "image/png": "PNG", "image/webp": "WEBP"}
max_bytes = 5 * 1024 * 1024

try:
    data = sys.stdin.buffer.read(max_bytes + 1)
    if len(data) > max_bytes:
        sys.exit(3)
    expected = formats[sys.argv[1]]
    with Image.open(io.BytesIO(data), formats=list(formats.values())) as image:
        if image.format != expected or getattr(image, "n_frames", 1) != 1 or image.width * image.height > Image.MAX_IMAGE_PIXELS:
            sys.exit(2)
        image.verify()

    # Decode, rotate, and resize before saving a fresh image without its metadata.
    with Image.open(io.BytesIO(data), formats=[expected]) as image:
        image.load()
        image = ImageOps.exif_transpose(image)
        image.thumbnail((2400, 2400), Image.Resampling.LANCZOS)
        mode = "RGBA" if "A" in image.getbands() or "transparency" in image.info else "RGB"
        clean = Image.new(mode, image.size)
        clean.paste(image.convert(mode))
        output = io.BytesIO()
        clean.save(output, format="WEBP", quality=85)
        if output.getbuffer().nbytes > max_bytes:
            sys.exit(3)
        sys.stdout.buffer.write(output.getvalue())
except (MemoryError, OSError, ValueError, KeyError, IndexError, Image.DecompressionBombWarning, Image.DecompressionBombError):
    sys.exit(2)
