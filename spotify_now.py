"""Spotify for the NEXUS hub: what's playing, the cover, the real "liked" state, liking, and lyrics.

- spotify.ps1 (Windows PowerShell) stays open while the hub asks for it and reads Windows'
  media session + Spotify's accessibility names. It closes itself after 2 minutes unused.
- Lyrics come from LRCLIB (https://lrclib.net), a free lyrics database with time-synced lines.
  Only the song's title, artist, album and length are sent. Answers are cached in data/lyrics_cache.json.
Standard library only.
"""
import json, os, re, subprocess, threading, time, urllib.parse, urllib.request

IS_WIN = os.name == 'nt'
ROOT = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(ROOT, 'data')
ART = os.path.join(DATA, 'spotify_art.bin')
LYR_CACHE = os.path.join(DATA, 'lyrics_cache.json')
BM_FILE = os.path.join(DATA, 'spotify_bookmarks.json')
MUTE_FILE = os.path.join(DATA, 'spotify_mute.json')
LOG = print


class SP:
    proc = None
    lock = threading.Lock()
    last_use = 0.0
    now = None
    now_t = 0.0
    art_type = 'image/png'
    lyr = None          # cache dict, loaded on first use
    lyr_lock = threading.Lock()
    bm_lock = threading.Lock()


def init(log=None):
    global LOG
    if log:
        LOG = log
    threading.Thread(target=_reaper, daemon=True).start()


def _reaper():
    while True:
        time.sleep(15)
        with SP.lock:
            if SP.proc and SP.proc.poll() is None and time.time() - SP.last_use > 120:
                try:
                    SP.proc.stdin.write('\n')       # empty line is ignored; closing stdin ends the loop
                    SP.proc.stdin.close()
                except Exception:
                    pass
                try:
                    SP.proc.wait(3)
                except Exception:
                    SP.proc.kill()
                SP.proc = None


def _worker():
    p = SP.proc
    if p and p.poll() is None:
        return p
    os.makedirs(DATA, exist_ok=True)
    ps1 = os.path.join(ROOT, 'spotify.ps1')
    p = subprocess.Popen(['powershell.exe', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-File', ps1, 'serve', ART],
                         stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
                         creationflags=0x08000000 if IS_WIN else 0, text=True, encoding='utf-8')
    if (p.stdout.readline() or '').strip() != 'ready':
        p.kill()
        raise RuntimeError('spotify reader did not start')
    SP.proc = p
    return p


def _ask(cmd):
    with SP.lock:
        SP.last_use = time.time()
        for _ in range(2):
            try:
                p = _worker()
                p.stdin.write(cmd + '\n')
                p.stdin.flush()
                line = p.stdout.readline()
                if line:
                    return json.loads(line)
            except Exception as e:
                LOG('spotify reader error', e)
            try:
                SP.proc.kill()
            except Exception:
                pass
            SP.proc = None
    return {'ok': 0, 'error': 'reader not available'}


def now():
    if SP.now is not None and time.time() - SP.now_t < 0.3:     # the page and dashboard may ask at once
        return SP.now
    d = _ask('now')
    if d.get('artType'):
        SP.art_type = d['artType']
    SP.now, SP.now_t = d, time.time()
    return d

def web_now():
    """Playback metadata from a Chromium media session; called only while the NEXUS Spotify browser exists."""
    return _ask('webnow')


def like():
    SP.now = None                      # next "now" reads the new state
    return _ask('like')


def toggle(kind):
    """kind: 'shuffle' or 'repeat' (presses Spotify's own button, see spotify.ps1)."""
    SP.now = None
    return _ask(kind)


def volume(pct):
    """Volume of Spotify's own audio session in the Windows mixer, 0-100."""
    SP.now = None
    return _ask('volume %.1f' % max(0.0, min(100.0, pct)))


def _jload(path, default):
    try:
        with open(path, encoding='utf-8') as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


def _jsave(path, obj):
    os.makedirs(DATA, exist_ok=True)
    tmp = path + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as f:
        json.dump(obj, f, ensure_ascii=False)
    os.replace(tmp, path)


# ---------------------------------------------------------------- mute / unmute (Windows volume of Spotify, music keeps playing)
def mute_toggle():
    """Volume to 0 and remember it; the next call puts the remembered volume back."""
    cur = _ask('vol').get('vol')
    if cur is None:
        return {'done': 'nosession'}
    if cur <= 0:
        target = int((_jload(MUTE_FILE, {}) or {}).get('prev') or 50)
        res = volume(target)
        if res.get('done') != 'volume':
            return {'done': res.get('done', 'error'), 'error': res.get('error', '')}
        _jsave(MUTE_FILE, {'prev': None})
        return {'done': 'unmuted', 'vol': target}
    _jsave(MUTE_FILE, {'prev': cur})
    res = volume(0)
    if res.get('done') != 'volume':
        return {'done': res.get('done', 'error'), 'error': res.get('error', '')}
    return {'done': 'muted', 'vol': 0, 'prev': cur}


# ---------------------------------------------------------------- bookmarks (a song and the moment you are at)
def _pos_now(d):
    pos = float(d.get('pos') or 0)
    if d.get('playing') and (d.get('at') or 0) > 0:
        pos += max(0.0, time.time() - d['at'] / 1000.0)      # same sum the page uses for the progress bar
    dur = float(d.get('dur') or 0)
    return max(0.0, min(pos, dur) if dur else pos)


def bm_list():
    with SP.bm_lock:
        return _jload(BM_FILE, [])


def bm_add():
    d = now()
    if not d.get('has') or not d.get('title'):
        return {'done': 'nosong'}
    album_link = ''
    try:
        album_link = (_ask('link') or {}).get('album') or ''
    except Exception:
        pass                                                   # a bookmark without the album link still works
    item = {'id': '%d' % int(time.time() * 1000), 'artist': d.get('artist') or '', 'title': d.get('title') or '',
            'album': d.get('album') or '', 'albumLink': album_link, 't': round(_pos_now(d), 1),
            'dur': round(float(d.get('dur') or 0)), 'added': int(time.time() * 1000), 'note': ''}
    with SP.bm_lock:
        items = _jload(BM_FILE, [])
        items.insert(0, item)
        _jsave(BM_FILE, items[:500])
    return {'done': 'added', 'item': item, 't': item['t']}


def bm_edit(bid, note=None, delete=False):
    with SP.bm_lock:
        items = _jload(BM_FILE, [])
        hit = [b for b in items if b.get('id') == bid]
        if not hit:
            return {'done': 'error', 'error': 'bookmark not found'}
        if delete:
            items = [b for b in items if b.get('id') != bid]
        else:
            hit[0]['note'] = str(note or '')[:200]
        _jsave(BM_FILE, items)
    return {'done': 'deleted' if delete else 'saved'}


def bm_open(bid):
    """Opens the bookmarked song's album in Spotify (or a search for it); Spotify has no link to a single track here."""
    hit = [b for b in bm_list() if b.get('id') == bid]
    if not hit:
        return {'done': 'error', 'error': 'bookmark not found'}
    b = hit[0]
    m = re.search(r'/album/(\w+)', b.get('albumLink') or '')
    uri = 'spotify:album:' + m.group(1) if m else 'spotify:search:' + urllib.parse.quote('%s %s' % (b.get('title', ''), b.get('artist', '')))
    try:
        if IS_WIN:
            os.startfile(uri)
        else:
            import webbrowser
            webbrowser.open(uri)
    except Exception as e:
        return {'done': 'error', 'error': str(e)}
    return {'done': 'opened', 'album': 1 if m else 0}


# ---------------------------------------------------------------- lyrics
_LRC = re.compile(r'\[(\d+):(\d+(?:\.\d+)?)\]')


def _parse_lrc(text):
    out = []
    for line in (text or '').splitlines():
        stamps = _LRC.findall(line)
        words = _LRC.sub('', line).strip()
        for m, s in stamps:
            out.append([round(int(m) * 60 + float(s), 2), words])
    out.sort(key=lambda x: x[0])
    return out


def _get(url):
    req = urllib.request.Request(url, headers={'User-Agent': 'NEXUS-hub/1.0 (personal control hub)'})
    try:
        with urllib.request.urlopen(req, timeout=12) as r:
            return json.loads(r.read().decode('utf-8'))
    except urllib.error.HTTPError as e:
        if e.code == 404:
            return None
        raise


def _clean_title(t):
    # "Song - Remastered 2011", "Song (feat. X)" -> "Song" for a second try
    t = re.sub(r'\s*[\(\[][^)\]]*(feat|with|remaster|version|edit|mix)[^)\]]*[\)\]]', '', t, flags=re.I)
    return re.sub(r'\s+-\s+.*(remaster|version|edit|mix|live).*$', '', t, flags=re.I).strip()


def _fetch_lyrics(artist, title, album, dur):
    base = 'https://lrclib.net/api/'
    q = {'artist_name': artist, 'track_name': title}
    if album:
        q['album_name'] = album
    if dur:
        q['duration'] = str(int(round(dur)))
    hit = _get(base + 'get?' + urllib.parse.urlencode(q))
    if not hit:
        best = None
        for t in dict.fromkeys([title, _clean_title(title)]):
            res = _get(base + 'search?' + urllib.parse.urlencode({'track_name': t, 'artist_name': artist})) or []
            for r in res:
                diff = abs((r.get('duration') or 0) - (dur or 0)) if dur else 0
                if dur and diff > 6:
                    continue
                score = (0 if r.get('syncedLyrics') else 1, diff)
                if best is None or score < best[0]:
                    best = (score, r)
            if best:
                break
        hit = best[1] if best else None
    if not hit and dur:
        # artist spelled differently on LRCLIB (romaji vs Japanese, "feat." etc.): search without the artist,
        # but then only accept a result whose length is within 3 s of the song's
        norm = lambda x: re.sub(r'\W+', '', (x or '').lower())
        best = None
        for qq in dict.fromkeys([title, _clean_title(title), (artist + ' ' + title).strip()]):
            if not qq:
                continue
            for r in (_get(base + 'search?' + urllib.parse.urlencode({'q': qq})) or []):
                diff = abs((r.get('duration') or 0) - dur)
                if diff > 3 or not (r.get('syncedLyrics') or r.get('plainLyrics')):
                    continue
                if norm(title) not in norm(r.get('trackName')) and norm(r.get('trackName')) not in norm(title):
                    continue
                score = (0 if r.get('syncedLyrics') else 1, diff)
                if best is None or score < best[0]:
                    best = (score, r)
            if best:
                break
        hit = best[1] if best else None
    if not hit:
        return {'found': 0}
    return {'found': 1, 'instrumental': 1 if hit.get('instrumental') else 0,
            'synced': _parse_lrc(hit.get('syncedLyrics')),
            'plain': [l for l in (hit.get('plainLyrics') or '').splitlines()],
            'source': 'LRCLIB'}


# ---------------------------------------------------------------- romaji / pinyin / romanized Korean
# Lines in Japanese, Chinese or Korean get a Latin-letter version underneath. Uses the same
# Google Translate service as NEXUS's "translate text on screen" (only the lyric text is sent).
_KANA = re.compile(r'[぀-ヿ]')
_HANGUL = re.compile(r'[가-힯ᄀ-ᇿ㄰-㆏]')
_HAN = re.compile(r'[一-鿿㐀-䶿]')


def _cjk_lang(lines):
    text = '\n'.join(lines)
    if _KANA.search(text):
        return 'ja'
    if _HANGUL.search(text):
        return 'ko'
    if _HAN.search(text):
        return 'zh-CN'
    return ''


def _gt_roman(text, lang):
    data = urllib.parse.urlencode({'q': text}).encode('utf-8')
    url = 'https://translate.googleapis.com/translate_a/single?' + urllib.parse.urlencode({'client': 'gtx', 'sl': lang, 'tl': 'en', 'dt': 'rm'})
    req = urllib.request.Request(url, data=data, headers={'User-Agent': 'Mozilla/5.0 NEXUS-hub', 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8'})
    with urllib.request.urlopen(req, timeout=12) as r:
        d = json.loads(r.read().decode('utf-8'))
    return ''.join((x[3] or '') for x in (d[0] or []) if isinstance(x, list) and len(x) > 3)


def _romanize(lines):
    """{original line: romanized line} for the lines that contain Japanese/Chinese/Korean."""
    lang = _cjk_lang(lines)
    if not lang:
        return {}
    todo = list(dict.fromkeys(l.strip() for l in lines if l.strip() and (_KANA.search(l) or _HANGUL.search(l) or _HAN.search(l))))
    out = {}
    # several lines per request, separated by "#" (plain newlines get merged for Japanese)
    chunk = []
    for line in todo + [None]:
        if line is not None and sum(len(x) + 3 for x in chunk) + len(line) < 1200:
            chunk.append(line)
            continue
        if chunk:
            parts = []
            try:
                parts = [x.strip() for x in _gt_roman('\n#\n'.join(chunk), lang).split('#')]
            except Exception as e:
                LOG('romanize error', e)
            if len(parts) == len(chunk):
                out.update(zip(chunk, parts))
            else:                                     # split went wrong: one line at a time
                for c in chunk:
                    try:
                        out[c] = _gt_roman(c, lang).strip()
                    except Exception as e:
                        LOG('romanize error', e)
        chunk = [line] if line is not None else []
    return {k: v for k, v in out.items() if v and v != k}


def _gt_translate(text):
    """English translation + detected language of the text (Google Translate, same service as above)."""
    data = urllib.parse.urlencode({'q': text}).encode('utf-8')
    url = 'https://translate.googleapis.com/translate_a/single?' + urllib.parse.urlencode({'client': 'gtx', 'sl': 'auto', 'tl': 'en', 'dt': 't'})
    req = urllib.request.Request(url, data=data, headers={'User-Agent': 'Mozilla/5.0 NEXUS-hub', 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8'})
    with urllib.request.urlopen(req, timeout=12) as r:
        d = json.loads(r.read().decode('utf-8'))
    return ''.join((x[0] or '') for x in (d[0] or []) if isinstance(x, list) and x), (d[2] if len(d) > 2 else '')


def _translate(lines):
    """{original line: English line} for songs that aren't in English; {} for English songs."""
    todo = list(dict.fromkeys(l.strip() for l in lines if l.strip()))
    if not todo:
        return {}
    out, chunk = {}, []
    for line in todo + [None]:
        if line is not None and sum(len(x) + 3 for x in chunk) + len(line) < 1200:
            chunk.append(line)
            continue
        if chunk:
            parts = []
            try:
                txt, lang = _gt_translate('\n#\n'.join(chunk))
                if lang == 'en':
                    return {}                         # English song: nothing to translate
                parts = [x.strip() for x in txt.split('#')]
            except Exception as e:
                LOG('translate error', e)
            if len(parts) == len(chunk):
                out.update(zip(chunk, parts))
            else:
                for c in chunk:
                    try:
                        out[c] = _gt_translate(c)[0].strip()
                    except Exception as e:
                        LOG('translate error', e)
        chunk = [line] if line is not None else []
    return {k: v for k, v in out.items() if v and v.lower() != k.lower()}


def _add_roman(res):
    """Adds romaji/pinyin (roma) and an English translation (trans). Version 2 = both."""
    if not res.get('found') or (res.get('romaV') or 0) >= 2:
        return res
    lines = [w for _, w in res.get('synced') or []] or res.get('plain') or []
    if not res.get('romaV'):
        res['roma'] = _romanize(lines)
        res['romaLang'] = _cjk_lang(lines)
    res['trans'] = _translate(lines)
    res['romaV'] = 2
    return res


def lyrics(artist, title, album, dur):
    key = (artist + '|' + title).lower()
    with SP.lyr_lock:
        if SP.lyr is None:
            try:
                with open(LYR_CACHE, encoding='utf-8') as f:
                    SP.lyr = json.load(f)
            except (OSError, ValueError):
                SP.lyr = {}
        cached = SP.lyr.get(key)
    if cached is not None and not cached.get('found') and time.time() - (cached.get('at') or 0) > 6 * 3600:
        cached = None                                              # old miss: try again
    if cached is not None and ((cached.get('romaV') or 0) >= 2 or not cached.get('found')):
        return cached
    try:
        res = cached if cached is not None else _fetch_lyrics(artist, title, album, dur)
        if not res.get('found'):
            res['at'] = time.time()
        res = _add_roman(res)
    except Exception as e:
        LOG('lyrics error', e)
        return {'found': 0, 'error': 'Couldn\'t reach the lyrics service'}
    with SP.lyr_lock:
        SP.lyr[key] = res
        if len(SP.lyr) > 400:                                     # keep the newest 400
            for k in list(SP.lyr)[:len(SP.lyr) - 400]:
                del SP.lyr[k]
        try:
            tmp = LYR_CACHE + '.tmp'
            with open(tmp, 'w', encoding='utf-8') as f:
                json.dump(SP.lyr, f, ensure_ascii=False)
            os.replace(tmp, LYR_CACHE)
        except OSError:
            pass
    return res


# ---------------------------------------------------------------- on-screen lyrics (gaming overlay)
# The AHK overlay asks /api/spotify/overlay about once a second and gets the line being sung
# (plus the one before and after), already in the chosen version (default / romaji / translation).
# Only line timing exists (LRCLIB), so the whole current line is the "bold" part.
OVL = {'off': {}, 'busy': set(), 'fail': {}}


def _ovl_text(res, line, mode):
    k = (line or '').strip()
    if not k:
        return ''
    if mode == 'romaji':
        return (res.get('roma') or {}).get(k) or k
    if mode == 'translation':
        return (res.get('trans') or {}).get(k) or k
    return k


def _ovl_fetch(key, artist, title, album, dur):
    try:
        res = lyrics(artist, title, album, dur)
        if res.get('error'):
            OVL['fail'][key] = time.time()               # service down: wait before asking again
    except Exception as e:
        OVL['fail'][key] = time.time()
        LOG('overlay lyrics error', e)
    finally:
        OVL['busy'].discard(key)


def overlay_lines(mode):
    if mode not in ('default', 'romaji', 'translation'):
        mode = 'default'
    d = now()
    if not d.get('has') or not d.get('dur'):
        return {'show': 0}
    artist, title = d.get('artist') or '', d.get('title') or ''
    key = (artist + '|' + title).lower()
    with SP.lyr_lock:
        res = (SP.lyr or {}).get(key)
    ready = res is not None and ((res.get('romaV') or 0) >= 2 or not res.get('found'))
    if not ready:
        if key not in OVL['busy'] and time.time() - OVL['fail'].get(key, 0) > 30:
            OVL['busy'].add(key)
            threading.Thread(target=_ovl_fetch, daemon=True,
                             args=(key, artist, title, d.get('album') or '', float(d.get('dur') or 0))).start()
        return {'show': 0, 'loading': 1}
    lines = res.get('synced') or []
    if not res.get('found') or res.get('instrumental') or not lines:
        return {'show': 0}
    raw = _pos_now(d) - OVL['off'].get(key, 0.0)           # positive nudge = lyrics later, like the lyrics tab
    p = raw + 0.25
    idx = -1
    for i, ln in enumerate(lines):
        if ln[0] <= p:
            idx = i
        else:
            break
    txt = lambda i: _ovl_text(res, lines[i][1], mode) if 0 <= i < len(lines) else ''
    nxt = lines[idx + 1][0] - p if idx + 1 < len(lines) else -1
    el = max(0.0, raw - lines[idx][0]) if idx >= 0 else 0.0                    # seconds into this line
    span = (lines[idx + 1][0] - lines[idx][0]) if 0 <= idx < len(lines) - 1 else 5.0   # how long until the next line
    return {'show': 1, 'idx': idx, 'el': round(el, 2), 'span': round(span, 2), 'prev': txt(idx - 1), 'cur': txt(idx) or '\u266a', 'next': txt(idx + 1),
            'next_in': round(nxt, 2) if (nxt >= 0 and d.get('playing')) else -1, 'playing': 1 if d.get('playing') else 0}


# ---------------------------------------------------------------- routes (called by server.py, already token-checked)
def _media(method, p, q, body, json_out, send):
    # the Media Universe lives in media_hub.py; its routes ride on /api/spotify/media/ so server.py needs no change
    try:
        import media_hub
    except Exception as e:
        LOG('media hub failed to load', repr(e))
        json_out({'error': 'Media hub failed to load: %s' % e}, 500)
        return True
    return media_hub.handle(method, p, q, body, json_out, send) is not False


def handle_get(h, p, q, json_out, send):
    if p.startswith('/api/spotify/media/'):
        return _media('GET', p, q, None, json_out, send)
    if p == '/api/spotify/now':
        json_out(now())
        return True
    if p == '/api/spotify/webnow':
        json_out(web_now())
        return True
    if p == '/api/spotify/art':
        try:
            with open(ART, 'rb') as f:
                data = f.read()
        except OSError:
            send(404)
            return True
        send(200, data, SP.art_type, cache=True)       # the page adds ?v=<cover version>
        return True
    if p == '/api/spotify/bookmarks':
        json_out(bm_list())
        return True
    if p == '/api/spotify/buttons':                    # debugging: the button names Spotify's bar exposes
        json_out(_ask('buttons'))
        return True
    if p == '/api/spotify/overlay':
        # plain-ASCII JSON (\uXXXX escapes): AutoHotkey would garble Japanese and romaji accents (ō, ī) otherwise
        send(200, json.dumps(overlay_lines((q.get('mode') or ['default'])[0])).encode('ascii'), 'application/json')
        return True
    if p == '/api/spotify/lyrics':
        g = lambda k: (q.get(k) or [''])[0]
        try:
            dur = float(g('dur') or 0)
        except ValueError:
            dur = 0
        json_out(lyrics(g('artist'), g('title'), g('album'), dur))
        return True
    return False


def handle_post(h, p, body, json_out):
    if p.startswith('/api/spotify/media/'):
        return _media('POST', p, {}, body, json_out, None)
    if p == '/api/spotify/like':
        json_out(like())
        return True
    if p == '/api/spotify/link':
        json_out(_ask('link'))
        return True
    if p in ('/api/spotify/shuffle', '/api/spotify/repeat'):
        json_out(toggle(p.rsplit('/', 1)[1]))
        return True
    if p == '/api/spotify/mutetoggle':
        json_out(mute_toggle())
        return True
    if p == '/api/spotify/bookmark':
        json_out(bm_add())
        return True
    if p in ('/api/spotify/bookmark/note', '/api/spotify/bookmark/delete', '/api/spotify/bookmark/open'):
        bid = str(body.get('id') or '')
        if p.endswith('/open'):
            json_out(bm_open(bid))
        else:
            json_out(bm_edit(bid, body.get('note'), delete=p.endswith('/delete')))
        return True
    if p == '/api/spotify/volume':
        try:
            v = float(body.get('v'))
        except (TypeError, ValueError):
            json_out({'done': 'error', 'error': 'bad volume'}, 400)
            return True
        json_out(volume(v))
        return True
    if p == '/api/spotify/lyroff':                      # the lyrics tab's timing nudge for a song
        try:
            OVL['off'][str(body.get('key') or '')] = float(body.get('off') or 0)
        except (TypeError, ValueError):
            pass
        json_out({'done': 'ok'})
        return True
    if p == '/api/spotify/seek':
        try:
            t = max(0.0, float(body.get('t', 0)))
        except (TypeError, ValueError):
            json_out({'done': 'error', 'error': 'bad time'}, 400)
            return True
        SP.now = None
        json_out(_ask('seek %.2f' % t))
        return True
    return False


try:                                                    # auto-sync for the media library, if switched on
    import media_hub
    media_hub.start_background()
except Exception as _e:
    LOG('media hub not started', repr(_e))
