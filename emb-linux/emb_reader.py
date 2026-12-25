"""Read a Wilcom EMB's information, thread list and stored preview. No Wilcom files needed.

Runs on Linux, macOS and Windows; needs only `pip install olefile`.

    from emb_reader import read_emb
    d = read_emb(open('design.EMB', 'rb').read())
    d['info'], d['colors'], d['preview']      # preview: 256 x 256 JPEG bytes, or None

EMB is an OLE container. The design information, colour stops and preview are stored
unencrypted next to the design, as they were when it was last saved. The stitches are not
read here, so this gives no DST and no larger picture.
"""
import io, struct, zlib

import olefile

_PROPS = '\x05WilcomDesignInformationDDD'
_PER_MM = 180                                  # width / height unit


def _properties(raw):
    """{id: value} for the integer, double and byte-string properties of the first section."""
    start = struct.unpack_from('<I', raw, 44)[0]
    out = {}
    for k in range(struct.unpack_from('<I', raw, start + 4)[0]):
        pid, off = struct.unpack_from('<II', raw, start + 8 + 8 * k)
        at = start + off
        kind = struct.unpack_from('<I', raw, at)[0] & 0xffff
        if kind == 3:
            out[pid] = struct.unpack_from('<i', raw, at + 4)[0]
        elif kind == 5:
            out[pid] = struct.unpack_from('<d', raw, at + 4)[0]
        elif kind in (30, 65):                 # string, blob: length + bytes
            n = struct.unpack_from('<I', raw, at + 4)[0]
            out[pid] = raw[at + 8:at + 8 + n]
    return out


def _short_code(code, chart):
    p = code.split('-')
    if chart in ('Metro Pro', 'Lemiex') and len(p) == 2 and all(v.isdecimal() for v in p):
        return str(min(map(int, p)))           # '27-7878' and '7878-27' -> '27'
    return code


def read_emb(data):
    """{'info', 'colors' (in sewing order), 'preview'}; ValueError when it is not a readable EMB."""
    if not data.startswith(olefile.MAGIC):
        raise ValueError('not an EMB file')
    try:
        with olefile.OleFileIO(io.BytesIO(data)) as ole:
            if not ole.exists(_PROPS):
                raise ValueError('no design information in this EMB')
            p = _properties(ole.openstream(_PROPS).read())
            preview = None
            if ole.exists('TRUEVIEW_ICON'):
                try:
                    jpg = zlib.decompress(ole.openstream('TRUEVIEW_ICON').read()[4:])
                    preview = jpg if jpg.startswith(b'\xff\xd8') else None
                except zlib.error:
                    pass
    except (OSError, struct.error, IndexError) as e:
        raise ValueError(f'damaged EMB file: {e}') from e

    colors = []
    for line in p.get(34, b'').decode('cp1252', 'replace').split('\n'):
        f = line.split('\t')
        if len(f) < 10 or not f[0].strip().isdigit():
            continue
        bgr = int(f[9] or 0)
        colors.append({'sequence': len(colors) + 1, 'code': _short_code(f[5], f[7]), 'original_code': f[5],
                       'name': f[6], 'chart': f[7], 'stitch_count': int(f[3] or 0),
                       'rgb_hex': f'#{bgr & 255:02X}{bgr >> 8 & 255:02X}{bgr >> 16 & 255:02X}'})
    return {
        'info': {'stitch_count': p.get(6), 'trims': p.get(5),
                 'width_mm': round(p.get(17, 0) / _PER_MM, 1), 'height_mm': round(p.get(16, 0) / _PER_MM, 1),
                 'color_count': len({c['rgb_hex'] for c in colors}), 'stops': len(colors),
                 'machine': p.get(19, b'').rstrip(b'\0').decode('cp1252', 'replace')},
        'colors': colors, 'preview': preview,
    }


if __name__ == '__main__':
    import json, sys
    with open(sys.argv[1], 'rb') as fh:
        r = read_emb(fh.read())
    if r['preview'] and len(sys.argv) > 2:
        with open(sys.argv[2], 'wb') as fh:
            fh.write(r['preview'])
    print(json.dumps({k: r[k] for k in ('info', 'colors')}, ensure_ascii=False, indent=2))
