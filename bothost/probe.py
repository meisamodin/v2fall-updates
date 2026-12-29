# bot-host «probe»: what a web page sends to the server, summarised (status, size, classes, tables, data URLs, text)
import sys, re, urllib.request, collections, html
GREP = [a[5:] for a in sys.argv[1:] if a.startswith('grep:')]  # «grep:<regex>»: print every match with 300 chars around it
for u in [a for a in sys.argv[1:] if not a.startswith('grep:')]:
    print('===', u)
    try:
        r = urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/130 Mobile Safari/537.36', 'Accept-Language': 'fa,en'}), timeout=25)
        b = r.read().decode('utf-8', 'replace'); print('HTTP', r.status, r.headers.get('content-type'), len(b))
    except Exception as e:
        print('ERR', e); continue
    for g in GREP:
        for m in list(re.finditer(g, b))[:40]: print('GREP', g, '::', re.sub(r'\s+', ' ', b[max(0, m.start() - 300):m.end() + 300]))
    try:  # a list of models (or anything with ids): every id, so the bot's model names can be checked
        import json as _j; _d = _j.loads(b); _l = _d.get('data') if isinstance(_d, dict) else _d
        if isinstance(_l, list) and _l and isinstance(_l[0], dict) and 'id' in _l[0]: print('IDS:', ' '.join(str(x.get('id')) for x in _l[:200]))
    except Exception: pass
    if b.lstrip()[:1] in '{[':  # JSON: its shape (keys, first item of each list, a few levels deep) instead of HTML clues
        import json
        def shape(v, d=0, k=''):
            pad = '  ' * d
            if isinstance(v, dict):
                print(f'{pad}{k}{{}} keys:', list(v)[:30])
                if d < 7:
                    for kk, vv in list(v.items())[:30]:
                        if isinstance(vv, (dict, list)): shape(vv, d + 1, kk + ' ')
                        elif d < 7: print(f'{pad}  {kk} = {str(vv)[:80]}')
            elif isinstance(v, list):
                print(f'{pad}{k}[{len(v)}]')
                if v and d < 7: shape(v[0], d + 1, '0 ')
        try: shape(json.loads(b))
        except Exception as e: print('json?', e)
        continue
    print('classes:', collections.Counter(c for cl in re.findall(r'class="([^"]+)"', b) for c in cl.split()).most_common(45))
    print('data urls:', sorted(set(re.findall(r'''https?://[^\s"'<>]*(?:api|ajax|json|widget|live)[^\s"'<>]*''', b)))[:30])
    print('paths:', sorted(set(re.findall(r'''["'](/(?:api|ajax|match|standing|table|live|tournament)[^"'\s<>]*)''', b)))[:40])
    i = b.find('<table'); print('first table:', b[i:i + 2500] if i >= 0 else 'none')
    t = re.sub(r'<script.*?</script>|<style.*?</style>', ' ', b, flags=re.S); t = html.unescape(re.sub(r'<[^>]+>', ' ', t)); t = re.sub(r'\s+', ' ', t)
    print('text:', t[:3000])
    for k in ['data-match', 'data-id', 'match-row', 'score', 'goal']:
        j = b.find(k)
        if j >= 0: print(f'--- around {k}:', b[max(0, j - 400):j + 900])
    for k in ['standings-row', 'region-row']:
        j = b.find(k)
        if j >= 0: print(f'--- block {k}:', b[max(0, j - 300):j + 3500])
    for k in ['data-matchId', 'match-event', 'event-row', 'timeline', 'goal-', 'score-']:
        idx = [m.start() for m in re.finditer(k, b)][:2]
        for j in idx: print(f'--- {k} @{j}:', b[max(0, j - 200):j + 1600])
