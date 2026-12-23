"""V2D1 patches for small Android updates.
make:  v2delta.py make old.apk new.apk out.v2d   (unchanged zip entries are copied from old.apk)
apply: v2delta.py apply old.apk patch.v2d out.apk
A changed entry that is stored (not compressed) in both APKs is copied piece by piece.
Format (gzip): b'V2D1', then ops: 'C' u64 offset u32 length (copy from old) | 'D' u32 length bytes | 'E'."""
import sys, zipfile, hashlib, struct, gzip


def entries(path, full=False):
    """(offset, length) of every entry's stored data in the zip, in file order (with full: name and method too)."""
    z = zipfile.ZipFile(path)
    f = open(path, 'rb')
    out = []
    for i in z.infolist():
        f.seek(i.header_offset)
        h = f.read(30)
        n, e = struct.unpack('<HH', h[26:30])
        out.append((i.header_offset + 30 + n + e, i.compress_size) + ((i.filename, i.compress_type) if full else ()))
    return sorted(out)


B = 32  # block for matching inside a changed stored entry


def inner(ob, oo, ol, nb, no, nl):
    """C/D pieces for a changed entry that is stored (not compressed) in both APKs: the parts of the new file that
    are also somewhere in the old one are copied from the phone's APK (rsync-like: 32-byte blocks of the old file,
    looked up at every offset of the new one, then grown both ways). Go libraries and the web UI change in many
    small places between two versions, so most of the file is still copied."""
    o, n = ob[oo:oo + ol], nb[no:no + nl]
    idx = {}
    for i in range(0, len(o) - B, B // 2):
        idx.setdefault(o[i:i + B], i)
    out, pos, i, N = [], 0, 0, len(n)
    while i <= N - B:
        j = idx.get(n[i:i + B])
        if j is None:
            i += 1
            continue
        s, js = i, j
        while s > pos and js > 0 and n[s - 1] == o[js - 1]:
            s -= 1; js -= 1
        e, je = i + B, j + B
        while e < N and je < len(o) and n[e] == o[je]:
            e += 1; je += 1
        if e - s >= 24:
            out.append(('D', no + pos, s - pos))
            out.append(('C', oo + js, e - s))
            pos = e
        i = e
    out.append(('D', no + pos, N - pos))
    return out


def make(old, new, dst):
    ob, nb = open(old, 'rb').read(), open(new, 'rb').read()
    idx, oname = {}, {}
    for off, ln, name, meth in entries(old, True):
        if ln >= 512:
            idx.setdefault((ln, hashlib.sha256(ob[off:off + ln]).digest()), off)
        oname[name] = (off, ln, meth)
    lit, cur, ops = bytearray(), 0, []

    def flush():
        if lit:
            ops.append(b'D' + struct.pack('>I', len(lit)) + bytes(lit))
            lit.clear()

    copied = 0
    for off, ln, name, meth in entries(new, True):
        if off < cur:
            continue
        k = (ln, hashlib.sha256(nb[off:off + ln]).digest()) if ln >= 512 else None
        if k in idx:
            lit += nb[cur:off]
            flush()
            ops.append(b'C' + struct.pack('>QI', idx[k], ln))
            copied += ln
            cur = off + ln
            continue
        o = oname.get(name)
        if meth == 0 and o and o[2] == 0 and ln >= 65536:
            lit += nb[cur:off]
            for t, a, b in inner(ob, o[0], o[1], nb, off, ln):
                if t == 'D':
                    lit += nb[a:a + b]
                else:
                    flush()
                    ops.append(b'C' + struct.pack('>QI', a, b))
                    copied += b
            cur = off + ln
    lit += nb[cur:]
    flush()
    ops.append(b'E')
    data = gzip.compress(b'V2D1' + b''.join(ops), 9, mtime=0)
    open(dst, 'wb').write(data)
    return len(data), copied, len(nb)


def apply(old, patch, dst):
    ob = open(old, 'rb').read()
    p = gzip.decompress(open(patch, 'rb').read())
    assert p[:4] == b'V2D1'
    i, out = 4, bytearray()
    while True:
        op = p[i:i + 1]; i += 1
        if op == b'C':
            o, n = struct.unpack('>QI', p[i:i + 12]); i += 12
            out += ob[o:o + n]
        elif op == b'D':
            n, = struct.unpack('>I', p[i:i + 4]); i += 4
            out += p[i:i + n]; i += n
        elif op == b'E':
            break
        else:
            raise ValueError('bad op')
    open(dst, 'wb').write(out)


if __name__ == '__main__':
    if sys.argv[1] == 'make':
        print(make(*sys.argv[2:5]))
    else:
        apply(*sys.argv[2:5])
