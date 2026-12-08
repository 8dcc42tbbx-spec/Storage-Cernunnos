#!/usr/bin/env python3
"""Bundle the game into one self-contained HTML file.

Inlines every script and base64s the artwork into SQ.ASSET_DATA, so the page
works with no sibling files -- needed for hosts that render it under a strict
CSP, and handy for emailing a single file to whoever is running the night.

    python3 tools/build-single-file.py [output.html]
"""
import base64
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'dist', 'santas-wake-up-call.html')


def main():
    html = open(os.path.join(ROOT, 'index.html')).read()

    style = re.search(r'<style>.*?</style>', html, re.S).group(0)
    # Fonts referenced from the stylesheet are inlined as data URIs too.
    def inline_font(m):
        data = open(os.path.join(ROOT, m.group(1)), 'rb').read()
        return "url('data:font/woff2;base64,%s')" % base64.b64encode(data).decode('ascii')
    style = re.sub(r"url\('(assets/fonts/[^']+\.woff2)'\)", inline_font, style)
    body = re.search(r'<body>(.*?)\n\s*<script src=', html, re.S).group(1)
    boot = re.search(r"<script>\s*(window\.addEventListener\('load'.*?)\s*</script>\s*</body>",
                     html, re.S).group(1)
    srcs = re.findall(r'<script src="([^"]+)"></script>', html)

    # Artwork first, so images.js sees SQ.ASSET_DATA when it runs.
    # Base64 inflates by ~37%, so the artwork is re-encoded to WebP where
    # Pillow is available -- visually identical at these sizes but less than
    # half the bytes, which keeps the single file comfortably embeddable.
    try:
        from PIL import Image
        import io
    except ImportError:
        Image = None

    assets = {}
    asset_dir = os.path.join(ROOT, 'assets')
    for name in sorted(os.listdir(asset_dir)):
        if not name.endswith(('.png', '.jpg')):
            continue
        path = os.path.join(asset_dir, name)
        if Image is not None:
            buf = io.BytesIO()
            Image.open(path).convert('RGB').save(buf, 'WEBP', quality=85, method=6)
            raw, mime = buf.getvalue(), 'image/webp'
        else:
            raw, mime = open(path, 'rb').read(), 'image/jpeg' if name.endswith('.jpg') else 'image/png'
        b64 = base64.b64encode(raw).decode('ascii')
        assets[os.path.splitext(name)[0]] = 'data:%s;base64,%s' % (mime, b64)

    # The orchestra samples: manifest plus base64 MP3s keyed by path.
    orch_dir = os.path.join(asset_dir, 'orchestra')
    audio = {}
    manifest = None
    if os.path.isdir(orch_dir):
        manifest = open(os.path.join(orch_dir, 'manifest.json')).read()
        for dirpath, _, files in os.walk(orch_dir):
            for f in sorted(files):
                if f.endswith('.mp3'):
                    full = os.path.join(dirpath, f)
                    rel = os.path.relpath(full, orch_dir).replace(os.sep, '/')
                    audio[rel] = base64.b64encode(open(full, 'rb').read()).decode('ascii')

    parts = [style, body, '<script>', 'var SQ = SQ || {};', 'SQ.ASSET_DATA = {']
    parts += ['  %s: "%s",' % (k, v) for k, v in assets.items()]
    parts.append('};')
    if manifest:
        parts.append('SQ.AUDIO_MANIFEST = %s;' % manifest)
        parts.append('SQ.AUDIO_DATA = {')
        parts += ['  "%s": "%s",' % (k, v) for k, v in sorted(audio.items())]
        parts.append('};')
    for src in srcs:
        parts.append('// ===== %s =====' % src)
        parts.append(open(os.path.join(ROOT, src)).read())
    parts.append(boot)
    parts.append('</script>')

    out = '\n'.join(parts)
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, 'w') as fh:
        fh.write(out)

    print('%d scripts, %d images, %d audio samples -> %s (%d KB)'
          % (len(srcs), len(assets), len(audio), OUT, len(out) // 1024))


if __name__ == '__main__':
    main()
