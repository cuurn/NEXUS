"""NEXUS integrations: Steam (library, disk space, recently played, friends, deals),
Medal (local clips), Brave (save / restore open tabs). Standard library only."""
import glob, hashlib, json, os, re, struct, threading, time, urllib.request, urllib.parse, urllib.error, shutil

IS_WIN = os.name == 'nt'
if IS_WIN:
    import winreg

LOG = print
STORE_GET = STORE_PUT = None          # set by server
SEND_AHK = None
DATA_DIR = '.'

def _reg(root, path, name):
    if not IS_WIN:
        return None
    try:
        with winreg.OpenKey(root, path) as k:
            return winreg.QueryValueEx(k, name)[0]
    except OSError:
        return None

def proc_names():
    """Names of running programs (lower case), read straight from Windows: no extra process started."""
    if not IS_WIN:
        return set()
    import ctypes
    from ctypes import wintypes
    class PE(ctypes.Structure):
        _fields_ = [('dwSize', wintypes.DWORD), ('cntUsage', wintypes.DWORD), ('th32ProcessID', wintypes.DWORD),
                    ('th32DefaultHeapID', ctypes.c_void_p), ('th32ModuleID', wintypes.DWORD), ('cntThreads', wintypes.DWORD),
                    ('th32ParentProcessID', wintypes.DWORD), ('pcPriClassBase', ctypes.c_long), ('dwFlags', wintypes.DWORD),
                    ('szExeFile', ctypes.c_wchar * 260)]
    k = ctypes.WinDLL('kernel32', use_last_error=True)
    k.CreateToolhelp32Snapshot.restype = ctypes.c_void_p
    h = k.CreateToolhelp32Snapshot(2, 0)
    out = set()
    if not h or h == ctypes.c_void_p(-1).value:
        return out
    try:
        e = PE()
        e.dwSize = ctypes.sizeof(PE)
        ok = k.Process32FirstW(ctypes.c_void_p(h), ctypes.byref(e))
        while ok:
            out.add(e.szExeFile.lower())
            ok = k.Process32NextW(ctypes.c_void_p(h), ctypes.byref(e))
    finally:
        k.CloseHandle(ctypes.c_void_p(h))
    return out

if IS_WIN:                                   # STARTF_FORCEOFFFEEDBACK: no busy cursor when we start ffmpeg / PowerShell
    import subprocess as _sp
    _popen_init = _sp.Popen.__init__
    def _quiet_popen(self, *a, **k):
        si = k.get('startupinfo') or _sp.STARTUPINFO()
        si.dwFlags |= 0x80
        k['startupinfo'] = si
        k['creationflags'] = (k.get('creationflags') or 0) | 0x08000000
        _popen_init(self, *a, **k)
    _sp.Popen.__init__ = _quiet_popen

def _http_json(url, timeout=12):
    req = urllib.request.Request(url, headers={'User-Agent': 'NEXUS-hub/1.0'})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read().decode('utf-8', 'replace'))

def human(n):
    n = float(n or 0)
    for u in ('B', 'KB', 'MB', 'GB', 'TB'):
        if n < 1024 or u == 'TB':
            return f'{n:.0f} {u}' if u in ('B', 'KB') else f'{n:.1f} {u}'
        n /= 1024

# ============================================================ STEAM
def vdf_parse(text):
    """Valve KeyValues text -> dict (lower-cased keys)."""
    toks = re.findall(r'"((?:[^"\\]|\\.)*)"|([{}])', text)
    stack, cur, key = [], {}, None
    for s, br in toks:
        if br == '{':
            new = {}
            if key is not None:
                cur[key.lower()] = new
            stack.append(cur)
            cur, key = new, None
        elif br == '}':
            cur = stack.pop() if stack else cur
            key = None
        else:
            s = s.replace('\\\\', '\\')
            if key is None:
                key = s
            else:
                cur[key.lower()] = s
                key = None
    return cur

def _read(path):
    try:
        with open(path, encoding='utf-8', errors='replace') as f:
            return f.read()
    except OSError:
        return ''

class Steam:
    cache = None
    cache_t = 0
    lock = threading.Lock()

    @staticmethod
    def root():
        p = _reg(winreg.HKEY_CURRENT_USER, r'Software\Valve\Steam', 'SteamPath') if IS_WIN else None
        if not p:
            p = _reg(winreg.HKEY_LOCAL_MACHINE, r'SOFTWARE\WOW6432Node\Valve\Steam', 'InstallPath') if IS_WIN else None
        if not p:
            for c in (r'C:\Program Files (x86)\Steam', r'C:\Program Files\Steam', os.path.expanduser('~/.steam/steam')):
                if os.path.isdir(c):
                    p = c
                    break
        return os.path.normpath(p) if p and os.path.isdir(p) else None

    @staticmethod
    def user(root):
        """Most recent Steam user: (steamid64, accountid, name)."""
        lu = vdf_parse(_read(os.path.join(root, 'config', 'loginusers.vdf'))).get('users', {})
        best = None
        for sid, u in lu.items():
            if not isinstance(u, dict):
                continue
            score = (u.get('mostrecent') == '1', int(u.get('timestamp', '0') or 0))
            if best is None or score > best[0]:
                best = (score, sid, u.get('personaname', ''))
        if not best:
            return None, None, ''
        sid = int(best[1])
        return str(sid), str(sid - 76561197960265728), best[2]

    @classmethod
    def library(cls, force=False):
        with cls.lock:
            if cls.cache and not force and time.time() - cls.cache_t < 60:
                return cls.cache
            root = cls.root()
            if not root:
                cls.cache = {'found': False, 'games': [], 'libs': []}
                cls.cache_t = time.time()
                return cls.cache
            sid, acc, pname = cls.user(root)
            play = {}
            if acc:
                lc = vdf_parse(_read(os.path.join(root, 'userdata', acc, 'config', 'localconfig.vdf')))
                apps = (lc.get('userlocalconfigstore', {}).get('software', {}).get('valve', {}).get('steam', {}).get('apps', {}))
                for aid, a in apps.items():
                    if isinstance(a, dict):
                        play[aid] = (int(a.get('playtime', '0') or 0), int(a.get('lastplayed', '0') or 0))
            lf = vdf_parse(_read(os.path.join(root, 'steamapps', 'libraryfolders.vdf'))).get('libraryfolders', {})
            libs = []
            for v in lf.values():
                if isinstance(v, dict) and v.get('path'):
                    libs.append(os.path.normpath(v['path']))
            if not libs:
                libs = [root]
            games, libinfo, seen = [], [], set()
            for lib in libs:
                sa = os.path.join(lib, 'steamapps')
                lsize = 0
                for acf in glob.glob(os.path.join(sa, 'appmanifest_*.acf')):
                    m = vdf_parse(_read(acf)).get('appstate', {})
                    aid = m.get('appid')
                    if not aid or aid in seen or aid == '228980':          # 228980 = Steamworks redist
                        continue
                    seen.add(aid)
                    size = int(m.get('sizeondisk', '0') or 0)
                    lsize += size
                    pt, lp = play.get(aid, (0, 0))
                    lp = max(lp, int(m.get('lastplayed', '0') or 0))
                    games.append({'appid': aid, 'name': m.get('name', aid), 'size': size, 'sizeH': human(size),
                                  'lastPlayed': lp, 'minutes': pt, 'installdir': m.get('installdir', ''), 'lib': lib,
                                  'updating': m.get('stateflags', '4') not in ('4', '6')})
                try:
                    du = shutil.disk_usage(lib)
                    libinfo.append({'path': lib, 'games': lsize, 'gamesH': human(lsize), 'free': du.free, 'freeH': human(du.free), 'total': du.total, 'totalH': human(du.total)})
                except OSError:
                    pass
            games.sort(key=lambda g: g['name'].lower())
            cls.cache = {'found': True, 'root': root, 'user': pname, 'steamid': sid, 'games': games, 'libs': libinfo, 'extra': []}
            cls.cache_t = time.time()
            # for the overlay: install folder -> game name
            try:
                with open(os.path.join(DATA_DIR, 'steam_dirs.txt'), 'w', encoding='utf-8') as f:
                    for g in games:
                        if g['installdir']:
                            f.write(g['installdir'] + '\t' + g['name'] + '\n')
            except OSError:
                pass
            return cls.cache

    @classmethod
    def cover(cls, appid):
        """Local library art if Steam has it cached, else None (page falls back to Steam's CDN)."""
        root = cls.root()
        if not root or not appid.isdigit():
            return None
        base = os.path.join(root, 'appcache', 'librarycache')
        cands = [os.path.join(base, f'{appid}_library_600x900.jpg')]
        cands += glob.glob(os.path.join(base, appid, '**', 'library_600x900*.jpg'), recursive=True)
        cands += [os.path.join(base, f'{appid}_header.jpg')] + glob.glob(os.path.join(base, appid, '**', 'header*.jpg'), recursive=True)
        for c in cands:
            if os.path.isfile(c):
                return c
        return None

    @staticmethod
    def friends():
        cfg = STORE_GET('steam_settings', {}) or {}
        key = (cfg.get('apiKey') or '').strip()
        lib = Steam.library()
        sid = lib.get('steamid')
        if not key:
            return {'error': 'nokey'}
        if not sid:
            return {'error': 'nouser'}
        try:
            fl = _http_json(f'https://api.steampowered.com/ISteamUser/GetFriendList/v1/?key={urllib.parse.quote(key)}&steamid={sid}&relationship=friend')
            ids = [f['steamid'] for f in fl.get('friendslist', {}).get('friends', [])]
            out = []
            for i in range(0, len(ids), 100):
                ps = _http_json(f'https://api.steampowered.com/ISteamUser/GetPlayerSummaries/v2/?key={urllib.parse.quote(key)}&steamids={",".join(ids[i:i + 100])}')
                for p in ps.get('response', {}).get('players', []):
                    out.append({'name': p.get('personaname', ''), 'avatar': p.get('avatarmedium', ''), 'state': p.get('personastate', 0),
                                'game': p.get('gameextrainfo', ''), 'gameid': p.get('gameid', ''), 'url': p.get('profileurl', '')})
            out.sort(key=lambda p: (not p['game'], p['state'] == 0, p['name'].lower()))
            return {'friends': out}
        except Exception as e:
            return {'error': 'fail', 'detail': str(e)[:200]}

# ---------------- deals (watch list, checked every hour)
class Deals:
    prices = {}
    checked = 0

    @staticmethod
    def cc():
        return ((STORE_GET('steam_settings', {}) or {}).get('cc') or 'se').lower()

    @staticmethod
    def search(q):
        try:
            r = _http_json(f'https://store.steampowered.com/api/storesearch/?term={urllib.parse.quote(q)}&cc={Deals.cc()}&l=english')
        except Exception as e:
            return {'error': str(e)[:200]}
        out = []
        for it in r.get('items', [])[:12]:
            pr = it.get('price') or {}
            out.append({'appid': str(it.get('id')), 'name': it.get('name'), 'img': it.get('tiny_image', ''),
                        'price': pr.get('final'), 'currency': pr.get('currency', '')})
        return {'items': out}

    @classmethod
    def check(cls, notify=True):
        watch = STORE_GET('steam_watch', []) or []
        if not watch:
            return cls.prices
        cc = cls.cc()
        for w in watch:
            aid = str(w.get('appid'))
            try:
                r = _http_json(f'https://store.steampowered.com/api/appdetails?appids={aid}&cc={cc}&filters=price_overview')
                d = (r.get(aid) or {}).get('data') or {}
                po = d.get('price_overview') if isinstance(d, dict) else None
            except Exception:
                continue
            prev = cls.prices.get(aid, {})
            if po:
                now = {'final': po.get('final', 0), 'initial': po.get('initial', 0), 'pct': po.get('discount_percent', 0),
                       'finalH': po.get('final_formatted', ''), 'initialH': po.get('initial_formatted', ''), 'free': False}
            else:
                now = {'final': 0, 'initial': 0, 'pct': 0, 'finalH': 'Free' if d else '?', 'initialH': '', 'free': bool(d)}
            now['t'] = int(time.time())
            if notify and now['pct'] > 0 and prev.get('pct', 0) == 0 and SEND_AHK:
                try:
                    SEND_AHK({'cmd': 'toast', 'title': 'STEAM SALE  -' + str(now['pct']) + '%', 'text': f"{w.get('name', aid)}: {now['finalH']}"})
                except Exception:
                    pass
            cls.prices[aid] = now
            time.sleep(1.2)          # the store API rate-limits
        cls.checked = int(time.time())
        try:
            with open(os.path.join(DATA_DIR, 'steam_prices.json'), 'w', encoding='utf-8') as f:
                json.dump({'checked': cls.checked, 'prices': cls.prices}, f)
        except OSError:
            pass
        return cls.prices

    @classmethod
    def loop(cls):
        try:
            with open(os.path.join(DATA_DIR, 'steam_prices.json'), encoding='utf-8') as f:
                j = json.load(f)
                cls.prices, cls.checked = j.get('prices', {}), j.get('checked', 0)
        except (OSError, ValueError):
            pass
        time.sleep(20)
        while True:
            if time.time() - cls.checked > 3600:
                try:
                    cls.check(True)
                except Exception as e:
                    LOG('deals check failed', e)
            time.sleep(300)

# ============================================================ MEDAL
class Medal:
    cache = None
    cache_t = 0
    lock = threading.Lock()
    by_id = {}

    @staticmethod
    def store_dir():
        return os.path.join(os.environ.get('APPDATA', ''), 'Medal', 'store')

    @staticmethod
    def folders():
        cfg = STORE_GET('medal_settings', {}) or {}
        out = [f for f in (cfg.get('folders') or []) if f]
        if not cfg.get('folders'):
            out += [r'D:\MedalVIDS\Clips', r'C:\Medal\Clips', os.path.join(os.path.expanduser('~'), 'Videos', 'Medal', 'Clips')]
        return [os.path.normpath(f) for f in out]

    @staticmethod
    def _entry(o):
        """One clips.json entry -> clip dict (or None)."""
        fp = o.get('FilePath') or o.get('filePath')
        if not isinstance(fp, str) or not os.path.isfile(fp):
            return None
        c = o.get('Content') if isinstance(o.get('Content'), dict) else {}
        url = c.get('contentShareUrl') or ''
        if not (isinstance(url, str) and re.match(r'https?://(www\.)?medal\.tv/', url)):
            url = ''
        t = o.get('TimeCreated') or c.get('created') or 0
        try:
            t = float(t)
            t = int(t / 1000) if t > 1e11 else int(t)
        except (TypeError, ValueError):
            t = 0
        if not t:
            t = int(os.path.getmtime(fp))
        cat = c.get('category') if isinstance(c.get('category'), dict) else {}
        game = o.get('GameTitle') or cat.get('categoryName') or ''
        title = c.get('contentTitle') or os.path.splitext(os.path.basename(fp))[0]
        img = o.get('Image') if isinstance(o.get('Image'), str) and os.path.isfile(o.get('Image')) else ''
        dur = o.get('duration') or c.get('videoLengthSeconds') or 0
        return {'file': fp, 'title': str(title)[:120], 'game': str(game)[:60], 'time': t, 'url': url, 'thumb': img,
                'medalId': str(c.get('contentId') or ''), 'dur': round(float(dur or 0), 1)}

    @classmethod
    def clips(cls, force=False):
        with cls.lock:
            if cls.cache is not None and not force and time.time() - cls.cache_t < 20:
                return cls.cache
            path = os.path.join(cls.store_dir(), 'clips.json')
            found = os.path.isfile(path)
            out, known = [], set()
            if found:
                try:
                    with open(path, encoding='utf-8', errors='replace') as f:
                        raw = json.load(f)
                except (OSError, ValueError) as e:
                    LOG('medal clips.json unreadable', e)
                    raw = {}
                cls._dump_schema(raw)
                entries = raw.values() if isinstance(raw, dict) else raw if isinstance(raw, list) else []
                for o in entries:
                    if isinstance(o, dict):
                        c = cls._entry(o)
                        if c and c['file'].lower() not in known:
                            out.append(c)
                            known.add(c['file'].lower())
                if not out:                                     # unknown layout: fall back to searching it
                    for c in cls._walk(raw):
                        out.append(c)
                        known.add(c['file'].lower())
            # every video in the clip folders (game = the sub-folder it's in), plus NEXUS' own trims
            roots = cls.folders() + [os.path.join(DATA_DIR, 'clips')]
            for root in roots:
                if not os.path.isdir(root):
                    continue
                for dirpath, dirs, files in os.walk(root):
                    if dirpath.count(os.sep) - root.count(os.sep) > 3:
                        dirs[:] = []
                        continue
                    for fn in files:
                        if not re.search(r'\.(mp4|mkv|mov|webm)$', fn, re.I):
                            continue
                        fp = os.path.join(dirpath, fn)
                        if fp.lower() in known:
                            continue
                        known.add(fp.lower())
                        rel = os.path.relpath(dirpath, root)
                        game = 'Trimmed' if root.startswith(DATA_DIR) else ('' if rel == '.' else rel.split(os.sep)[0])
                        out.append({'file': fp, 'title': os.path.splitext(fn)[0], 'game': game, 'time': int(os.path.getmtime(fp)),
                                    'url': '', 'thumb': '', 'medalId': '', 'dur': 0})
            for c in out:
                try:
                    c['size'] = os.path.getsize(c['file'])
                except OSError:
                    c['size'] = 0
                c['sizeH'] = human(c['size'])
                c['id'] = hashlib.md5(c['file'].lower().encode('utf-8')).hexdigest()[:12]
            out.sort(key=lambda c: c['time'], reverse=True)
            cls.by_id = {c['id']: c for c in out}
            cls.cache = {'found': found, 'clips': out, 'store': cls.store_dir(), 'folders': cls.folders()}
            cls.cache_t = time.time()
            return cls.cache

    @staticmethod
    def _dump_schema(raw):
        """Write the key names (no values) of one clip entry, so the format can be checked later."""
        try:
            sample = None
            if isinstance(raw, dict):
                for v in raw.values():
                    if isinstance(v, dict):
                        sample = v
                        break
            elif isinstance(raw, list) and raw and isinstance(raw[0], dict):
                sample = raw[0]
            def keys(o, d=0):
                if not isinstance(o, dict) or d > 2:
                    return type(o).__name__
                return {k: keys(v, d + 1) for k, v in list(o.items())[:60]}
            with open(os.path.join(DATA_DIR, 'medal_schema.txt'), 'w', encoding='utf-8') as f:
                f.write(json.dumps({'top': type(raw).__name__, 'count': len(raw) if hasattr(raw, '__len__') else 0, 'entry': keys(sample)}, indent=1))
        except Exception:
            pass

    @staticmethod
    def _walk(raw):
        """Find clip entries anywhere in clips.json: any object that points at an existing video file."""
        found, seen = [], set()
        def first(o, names):
            for k, v in o.items():
                if k.lower() in names and v not in (None, ''):
                    return v
            return None
        def visit(o, depth=0):
            if depth > 6:
                return
            if isinstance(o, dict):
                fp = None
                for k, v in o.items():
                    if isinstance(v, str) and re.search(r'\.(mp4|mkv|mov|webm)$', v, re.I) and os.path.isfile(v):
                        if 'thumb' not in k.lower():
                            fp = v
                            break
                if fp and fp.lower() not in seen:
                    seen.add(fp.lower())
                    content = o.get('Content') if isinstance(o.get('Content'), dict) else o
                    url = ''
                    for k, v in list(o.items()) + (list(content.items()) if content is not o else []):
                        if isinstance(v, str) and re.match(r'https?://(www\.)?medal\.tv/(.+/)?clips?/', v):
                            url = v
                            break
                    cid = first(content, {'contentid', 'clipid', 'publishedcontentid', 'contentidentifier'}) or ''
                    t = first(o, {'created', 'createdat', 'timecreated', 'clipdate', 'date', 'timestamp', 'created_at'}) \
                        or first(content, {'created', 'createdat', 'timecreated', 'created_at'})
                    try:
                        t = float(t)
                        t = int(t / 1000) if t > 1e11 else int(t)
                    except (TypeError, ValueError):
                        t = int(os.path.getmtime(fp))
                    title = first(o, {'title', 'contenttitle', 'name', 'cliptitle'}) or first(content, {'contenttitle', 'title'}) or os.path.splitext(os.path.basename(fp))[0]
                    game = first(o, {'gamename', 'game', 'categoryname', 'gametitle'}) or first(content, {'gamename', 'categoryname'}) or ''
                    if isinstance(game, dict):
                        game = game.get('name') or game.get('categoryName') or ''
                    thumb = ''
                    for k, v in o.items():
                        if isinstance(v, str) and 'thumb' in k.lower() and os.path.isfile(v):
                            thumb = v
                            break
                    found.append({'file': fp, 'title': str(title)[:120], 'game': str(game)[:60], 'time': t, 'url': url,
                                  'thumb': thumb, 'medalId': str(cid) if cid else ''})
                    return
                for v in o.values():
                    visit(v, depth + 1)
            elif isinstance(o, list):
                for v in o:
                    visit(v, depth + 1)
        visit(raw)
        return found

    @staticmethod
    def ffmpeg(probe=False):
        exe = 'ffprobe.exe' if probe else 'ffmpeg.exe'
        own = os.path.join(os.path.dirname(DATA_DIR), 'ffmpeg', exe)
        if os.path.isfile(own):
            return own
        p = shutil.which('ffprobe' if probe else 'ffmpeg')
        if p:
            return p
        roots = [os.path.join(os.environ.get('LOCALAPPDATA', ''), 'Medal'), os.path.join(os.environ.get('LOCALAPPDATA', ''), 'Programs', 'medal'),
                 os.path.join(os.environ.get('PROGRAMFILES', ''), 'ffmpeg'), r'C:\ffmpeg']
        for r in roots:
            hits = glob.glob(os.path.join(r, '**', exe), recursive=True)
            if hits:
                return sorted(hits)[-1]
        return None

    @staticmethod
    def _ff(args, timeout=900):
        import subprocess
        r = subprocess.run(args, capture_output=True, timeout=timeout, creationflags=0x08000000 if IS_WIN else 0)
        if r.returncode != 0:
            lines = (r.stderr or b'').decode('utf-8', 'replace').strip().splitlines()
            raise RuntimeError(lines[-1] if lines else 'ffmpeg failed')
        return r

    @classmethod
    def edit(cls, cid, start, end, op, exact=False):
        """trim / gif / sound / slow50 / slow25 / fast2 / reverse on a part of a clip."""
        c = cls.by_id.get(cid)
        if not c:
            return {'error': 'Clip not found'}
        ff = cls.ffmpeg()
        if not ff:
            return {'error': 'ffmpeg not found'}
        start, end = max(0.0, float(start)), float(end)
        if end - start < 0.3:
            return {'error': 'Too short'}
        if op == 'reverse' and end - start > 60:
            return {'error': 'Reverse works on up to 60 seconds: trim it shorter first'}
        base = re.sub(r'[\\/:*?"<>|]', '_', os.path.splitext(os.path.basename(c['file']))[0])[:80]
        outdir = os.path.join(DATA_DIR, 'sounds' if op == 'sound' else 'clips')
        os.makedirs(outdir, exist_ok=True)
        ext = {'gif': '.gif', 'sound': '.mp3'}.get(op, '.mp4')
        tag = {'trim': 'trim', 'gif': 'gif', 'sound': 'sound', 'slow50': 'slowmo', 'slow25': 'slowmo4x', 'fast2': 'fast', 'reverse': 'reverse'}.get(op, op)
        out = _unique(os.path.join(outdir, f'{base}_{tag}{ext}'))
        cut = [ff, '-y', '-ss', f'{start:.3f}', '-to', f'{end:.3f}', '-i', c['file']]
        enc = ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart']
        try:
            if op == 'trim':
                if exact:
                    cls._ff(cut + enc + [out])
                else:
                    cls._ff(cut + ['-c', 'copy', '-avoid_negative_ts', 'make_zero', '-movflags', '+faststart', out])
            elif op == 'sound':
                cls._ff(cut + ['-vn', '-c:a', 'libmp3lame', '-q:a', '2', out])
            elif op == 'gif':
                for w, fps in ((480, 15), (360, 12), (270, 10)):
                    cls._ff(cut + ['-vf', f'fps={fps},scale={w}:-2:flags=lanczos,split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=sierra2_4a', '-loop', '0', out])
                    if os.path.getsize(out) <= 20 * 1024 * 1024:
                        break
            elif op in ('slow50', 'slow25', 'fast2'):
                f = {'slow50': 2.0, 'slow25': 4.0, 'fast2': 0.5}[op]
                at = {'slow50': 'atempo=0.5', 'slow25': 'atempo=0.5,atempo=0.5', 'fast2': 'atempo=2.0'}[op]
                vf = f'setpts={f}*PTS' + (',minterpolate=fps=60:mi_mode=blend' if op != 'fast2' and o_smooth() else '')
                cls._ff(cut + ['-vf', vf, '-af', at] + enc + [out])
            elif op == 'reverse':
                cls._ff(cut + ['-vf', 'reverse', '-af', 'areverse'] + enc + [out])
            else:
                return {'error': 'Unknown edit'}
        except Exception as e:
            return {'error': str(e)[:300]}
        cls.cache_t = 0
        return {'ok': 1, 'file': out, 'size': human(os.path.getsize(out))}

    @classmethod
    def trim(cls, cid, start, end, exact):
        return cls.edit(cid, start, end, 'trim', exact)

    @classmethod
    def for_discord(cls, path, limit_mb=20):
        """Return a file small enough for Discord: the clip itself, or a squeezed copy."""
        if not os.path.isfile(path):
            return {'error': 'File not found'}
        size = os.path.getsize(path)
        if size <= limit_mb * 1024 * 1024:
            return {'file': path, 'compressed': False}
        ff = cls.ffmpeg()
        if not ff:
            return {'error': 'ffmpeg is needed to shrink clips over ' + str(limit_mb) + ' MB'}
        dur = Convert.duration(path)
        if not dur:
            return {'error': "Couldn't read the clip length"}
        os.makedirs(os.path.join(DATA_DIR, 'clips'), exist_ok=True)
        base = re.sub(r'[\\/:*?"<>|]', '_', os.path.splitext(os.path.basename(path))[0])[:80]
        out = os.path.join(DATA_DIR, 'clips', base + '_discord.mp4')
        target_bits = (limit_mb - 1.2) * 8 * 1024 * 1024
        factor = 1.0
        for _ in range(3):
            kbps = max(120, int(target_bits * factor / dur / 1000) - 96)
            h = 1080 if kbps > 4500 else 720 if kbps > 1800 else 480 if kbps > 700 else 360
            try:
                cls._ff([ff, '-y', '-i', path, '-vf', f"scale=-2:'min({h},ih)'", '-c:v', 'libx264', '-preset', 'veryfast', '-b:v', f'{kbps}k',
                         '-maxrate', f'{int(kbps * 1.25)}k', '-bufsize', f'{kbps * 2}k', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '96k',
                         '-movflags', '+faststart', out])
            except Exception as e:
                return {'error': str(e)[:300]}
            if os.path.getsize(out) <= limit_mb * 1024 * 1024:
                cls.cache_t = 0
                return {'file': out, 'compressed': True, 'size': human(os.path.getsize(out)), 'was': human(size)}
            factor *= 0.82
        return {'error': "Couldn't get it under the limit"}

def o_smooth():
    return False

# ============================================================ SOUNDBOARD (sounds cut from clips)
class Sounds:
    @staticmethod
    def dir():
        return os.path.join(DATA_DIR, 'sounds')

    @classmethod
    def list(cls):
        out = []
        for fp in glob.glob(os.path.join(cls.dir(), '*')):
            if re.search(r'\.(mp3|wav|ogg|m4a|opus|flac)$', fp, re.I):
                out.append({'name': os.path.basename(fp), 'path': fp, 'size': human(os.path.getsize(fp)), 'time': int(os.path.getmtime(fp))})
        out.sort(key=lambda x: x['time'], reverse=True)
        return out

# ============================================================ TEXT TO SPEECH (Windows voices)
class TTS:
    voices = None
    n = 0
    proc = None
    lock = threading.Lock()

    @classmethod
    def _worker(cls):
        """One PowerShell that stays open with the voices already loaded, so a line doesn't pay startup every time."""
        import subprocess
        p = cls.proc
        if p and p.poll() is None:
            return p
        ps1 = os.path.join(os.path.dirname(DATA_DIR), 'tts.ps1')
        p = subprocess.Popen(['powershell.exe', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-File', ps1, 'serve', ''],
                             stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
                             creationflags=0x08000000 if IS_WIN else 0, text=True, encoding='utf-8')
        if (p.stdout.readline() or '').strip() != 'ready':
            p.kill()
            raise RuntimeError('tts worker did not start')
        cls.proc = p
        return p

    @classmethod
    def warm(cls):
        def go():
            try:
                with cls.lock:
                    cls._worker()
            except Exception as e:
                LOG('tts warm failed', e)
        threading.Thread(target=go, daemon=True).start()

    @classmethod
    def _say_fast(cls, job):
        with cls.lock:
            for _ in range(2):
                try:
                    p = cls._worker()
                    p.stdin.write(job + '\n')
                    p.stdin.flush()
                    return (p.stdout.readline() or '').strip() == 'ok'
                except Exception:
                    try:
                        cls.proc.kill()
                    except Exception:
                        pass
                    cls.proc = None
        return False

    @staticmethod
    def _ps(mode, path):
        import subprocess
        ps1 = os.path.join(os.path.dirname(DATA_DIR), 'tts.ps1')
        subprocess.run(['powershell.exe', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-File', ps1, mode, path],
                       capture_output=True, timeout=60, creationflags=0x08000000 if IS_WIN else 0)

    @classmethod
    def list(cls, force=False):
        if cls.voices is not None and not force:
            return cls.voices
        out = os.path.join(DATA_DIR, 'tts_voices.json')
        try:
            cls._ps('list', out)
            with open(out, encoding='utf-8-sig') as f:
                v = json.load(f)
            cls.voices = v if isinstance(v, list) else [v]
        except Exception as e:
            LOG('tts voices failed', e)
            cls.voices = []
        return cls.voices

    @classmethod
    def say(cls, text, voice='', rate=0, volume=100):
        text = str(text or '').strip()[:1500]
        if not text:
            return {'error': 'Nothing to say'}
        d = os.path.join(DATA_DIR, 'tts')
        os.makedirs(d, exist_ok=True)
        key = hashlib.md5(json.dumps([text, voice, int(rate), int(volume)], ensure_ascii=False).encode('utf-8')).hexdigest()[:16]
        name = f'tts_{key}.wav'
        out = os.path.join(d, name)
        info = {}
        if not os.path.isfile(out):                      # same text + voice + speed + loudness = reuse the file
            for old in sorted(glob.glob(os.path.join(d, 'tts_*.wav')), key=os.path.getmtime)[:-80]:
                for f in (old, old + '.json'):
                    try:
                        os.remove(f)
                    except OSError:
                        pass
            job = os.path.join(d, 'job.json')
            with open(job, 'w', encoding='utf-8') as f:
                json.dump({'text': text, 'voice': voice, 'rate': int(rate), 'volume': int(volume), 'out': out}, f, ensure_ascii=False)
            try:
                if not cls._say_fast(job):
                    cls._ps('say', job)
            except Exception as e:
                return {'error': str(e)[:200]}
            if not os.path.isfile(out):
                return {'error': 'Windows speech failed'}
        try:
            with open(out + '.json', encoding='utf-8-sig') as f:
                info = json.load(f)
        except (OSError, ValueError):
            pass
        if info.get('warn'):                             # the voice didn't switch: don't keep the wrong file around
            try:
                os.replace(out, os.path.join(d, 'tts_last_fallback.wav'))
                os.remove(out + '.json')
            except OSError:
                pass
            name = 'tts_last_fallback.wav'
        return {'name': name, 'used': info.get('used', ''), 'warn': info.get('warn', '')}

    @classmethod
    def keep(cls, name, title):
        """Copy a spoken line into the soundboard (as mp3 if ffmpeg is there)."""
        src = os.path.join(DATA_DIR, 'tts', os.path.basename(name))
        if not os.path.isfile(src):
            return {'error': 'not found'}
        base = re.sub(r'[\\/:*?"<>|]', '_', str(title or 'tts').strip())[:50] or 'tts'
        os.makedirs(Sounds.dir(), exist_ok=True)
        ff = Medal.ffmpeg()
        if ff:
            dst = _unique(os.path.join(Sounds.dir(), base + '.mp3'))
            try:
                Medal._ff([ff, '-y', '-i', src, '-c:a', 'libmp3lame', '-q:a', '2', dst])
                return {'name': os.path.basename(dst)}
            except Exception:
                pass
        dst = _unique(os.path.join(Sounds.dir(), base + '.wav'))
        shutil.copyfile(src, dst)
        return {'name': os.path.basename(dst)}

# ============================================================ SCREENSHOT TEXT (background OCR index)
class ShotText:
    files_getter = None
    idx = {}
    status = {'done': 0, 'total': 0, 'busy': False}

    @classmethod
    def path(cls):
        return os.path.join(DATA_DIR, 'shot_text.json')

    @classmethod
    def load(cls):
        try:
            with open(cls.path(), encoding='utf-8') as f:
                cls.idx = json.load(f)
        except (OSError, ValueError):
            cls.idx = {}

    @classmethod
    def save(cls):
        try:
            with open(cls.path(), 'w', encoding='utf-8') as f:
                json.dump(cls.idx, f, ensure_ascii=False)
        except OSError:
            pass

    @classmethod
    def folder(cls):
        f = (cls.files_getter() or {}).get('cap') if cls.files_getter else None
        return f if f and os.path.isdir(f) else None

    @classmethod
    def todo(cls):
        d = cls.folder()
        if not d:
            return [], 0
        names = [n for n in os.listdir(d) if re.search(r'\.(png|jpe?g|bmp)$', n, re.I)]
        todo = []
        for n in names:
            m = int(os.path.getmtime(os.path.join(d, n)))
            e = cls.idx.get(n)
            if not e or e.get('m') != m:
                todo.append((n, m))
        # forget deleted shots
        gone = set(cls.idx) - set(names)
        for n in gone:
            cls.idx.pop(n, None)
        cls.status['total'] = len(names)
        cls.status['done'] = len(names) - len(todo)
        return todo, len(names)

    @classmethod
    def run_batch(cls, items):
        import subprocess
        d = cls.folder()
        ps1 = os.path.join(os.path.dirname(DATA_DIR), 'ocr_batch.ps1')
        if not d or not os.path.isfile(ps1) or not IS_WIN:
            return
        lst = os.path.join(DATA_DIR, 'ocr_list.txt')
        outp = os.path.join(DATA_DIR, 'ocr_out.txt')
        with open(lst, 'w', encoding='utf-8') as f:
            f.write('\n'.join(os.path.join(d, n) for n, m in items))
        try:
            os.remove(outp)
        except OSError:
            pass
        subprocess.run(['powershell.exe', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-File', ps1, lst, outp],
                       capture_output=True, timeout=600, creationflags=0x08000000 | 0x4000)
        got = {}
        try:
            with open(outp, encoding='utf-8-sig') as f:
                for line in f:
                    try:
                        o = json.loads(line)
                        f = o.get('f')
                        if isinstance(f, dict):                       # older PowerShell wraps strings
                            f = f.get('value', '')
                        t = o.get('t', '')
                        if isinstance(t, dict):
                            t = t.get('value', '')
                        got[os.path.basename(str(f))] = str(t or '')
                    except ValueError:
                        pass
        except OSError:
            pass
        for n, m in items:
            cls.idx[n] = {'m': m, 't': got.get(n, '')}
        cls.save()

    @classmethod
    def loop(cls):
        cls.load()
        time.sleep(30)
        while True:
            try:
                todo, total = cls.todo()
                if todo:
                    cls.status['busy'] = True
                    cls.run_batch(todo[:25])
                    cls.todo()
                cls.status['busy'] = False
            except Exception as e:
                cls.status['busy'] = False
                LOG('shot text index error', e)
            time.sleep(8 if cls.status['done'] < cls.status['total'] else 60)

    @classmethod
    def search(cls, q):
        words = [w for w in q.lower().split() if w]
        hits = [n for n, e in cls.idx.items() if all(w in (e.get('t') or '').lower() for w in words)] if words else []
        return {'names': hits, 'done': cls.status['done'], 'total': cls.status['total'], 'busy': cls.status['busy']}

# ============================================================ QR (read through goqr.me's free API)
def _multipart(field, img):
    import uuid as _u
    b = '----nexus' + _u.uuid4().hex
    body = (f'--{b}\r\nContent-Disposition: form-data; name="{field}"; filename="qr.png"\r\nContent-Type: image/png\r\n\r\n').encode() + img + f'\r\n--{b}--\r\n'.encode()
    return body, 'multipart/form-data; boundary=' + b

def _qr_goqr(img):
    body, ct = _multipart('file', img)
    req = urllib.request.Request('https://api.qrserver.com/v1/read-qr-code/', data=body, headers={'Content-Type': ct, 'User-Agent': 'NEXUS-hub/1.0'})
    with urllib.request.urlopen(req, timeout=20) as r:
        j = json.loads(r.read().decode('utf-8', 'replace'))
    sym = j[0]['symbol'][0]
    return sym.get('data') if not sym.get('error') else None

def _qr_zxing(img):
    import html as _h
    body, ct = _multipart('f', img)
    req = urllib.request.Request('https://zxing.org/w/decode', data=body, headers={'Content-Type': ct, 'User-Agent': 'Mozilla/5.0 NEXUS-hub'})
    with urllib.request.urlopen(req, timeout=20) as r:
        page = r.read().decode('utf-8', 'replace')
    m = re.search(r'<td>Parsed Result</td>\s*<td><pre[^>]*>(.*?)</pre>', page, re.S) or re.search(r'<td>Raw text</td>\s*<td><pre[^>]*>(.*?)</pre>', page, re.S)
    return _h.unescape(m.group(1)).strip() if m else None

def qr_read(path):
    paths = [p for p in str(path).split('|') if p]
    errs = []
    for p in paths:
        if not os.path.isfile(p) or not re.match(r'nexus_qr\w*\.png$', os.path.basename(p), re.I):
            continue
        with open(p, 'rb') as f:
            img = f.read()
        for fn in (_qr_goqr, _qr_zxing):
            try:
                t = fn(img)
                if t:
                    return {'text': t}
            except Exception as e:
                errs.append(f'{fn.__name__[4:]}: {str(e)[:80]}')
    if errs:
        LOG('qr read problems:', '; '.join(errs))
    return {'error': 'No QR code found' if len(errs) < 2 * max(1, len(paths)) else 'QR services unreachable (' + errs[-1] + ')'}

# ============================================================ FFMPEG INSTALL + FILE CONVERTER
FF_URL = 'https://github.com/BtbN/FFmpeg-Builds/releases/download/latest/ffmpeg-n9.0-latest-win64-gpl-9.0.zip'

class FFInstall:
    st = {'busy': False, 'pct': 0, 'msg': '', 'error': ''}

    @classmethod
    def run(cls):
        import zipfile
        cls.st = {'busy': True, 'pct': 0, 'msg': 'Downloading ffmpeg...', 'error': ''}
        dest = os.path.join(os.path.dirname(DATA_DIR), 'ffmpeg')
        tmp = os.path.join(DATA_DIR, 'ffmpeg_download.zip')
        try:
            os.makedirs(dest, exist_ok=True)
            req = urllib.request.Request(FF_URL, headers={'User-Agent': 'NEXUS-hub/1.0'})
            with urllib.request.urlopen(req, timeout=60) as r, open(tmp, 'wb') as f:
                total = int(r.headers.get('Content-Length') or 0)
                got = 0
                while True:
                    chunk = r.read(1 << 20)
                    if not chunk:
                        break
                    f.write(chunk)
                    got += len(chunk)
                    cls.st['pct'] = int(got * 95 / total) if total else 0
                    cls.st['msg'] = f'Downloading ffmpeg... {human(got)}' + (f' of {human(total)}' if total else '')
            cls.st['msg'] = 'Unpacking...'
            n = 0
            with zipfile.ZipFile(tmp) as z:
                for m in z.namelist():
                    base = os.path.basename(m).lower()
                    if base in ('ffmpeg.exe', 'ffprobe.exe') and '/bin/' in m.replace('\\', '/'):
                        with z.open(m) as src, open(os.path.join(dest, base), 'wb') as out:
                            shutil.copyfileobj(src, out)
                        n += 1
            if n < 1:
                raise RuntimeError('ffmpeg.exe was not in the download')
            cls.st = {'busy': False, 'pct': 100, 'msg': 'ffmpeg is installed', 'error': ''}
        except Exception as e:
            cls.st = {'busy': False, 'pct': 0, 'msg': '', 'error': str(e)[:300]}
        finally:
            try:
                os.remove(tmp)
            except OSError:
                pass

KINDS = {
    'video': {'mp4', 'mkv', 'webm', 'mov', 'avi', 'wmv', 'flv', 'm4v', 'ts', 'gif'},
    'audio': {'mp3', 'wav', 'ogg', 'flac', 'm4a', 'opus', 'aac', 'wma'},
    'image': {'png', 'jpg', 'jpeg', 'webp', 'bmp', 'tif', 'tiff', 'ico', 'avif'},
    'data': {'csv', 'json'},
}
TARGETS = {
    'video': ['mp4', 'webm', 'mkv', 'mov', 'avi', 'gif', 'mp3', 'wav', 'ogg', 'flac', 'm4a', 'opus'],
    'audio': ['mp3', 'wav', 'ogg', 'flac', 'm4a', 'opus', 'aac'],
    'image': ['png', 'jpg', 'webp', 'bmp', 'tiff', 'ico', 'gif'],
    'data': ['json', 'csv'],
}

def kind_of(path):
    ext = os.path.splitext(path)[1].lower().lstrip('.')
    for k, exts in KINDS.items():
        if ext in exts:
            return k
    return ''

def _unique(path):
    if not os.path.exists(path):
        return path
    b, e = os.path.splitext(path)
    i = 2
    while os.path.exists(f'{b} ({i}){e}'):
        i += 1
    return f'{b} ({i}){e}'

class Convert:
    jobs = []
    lock = threading.Lock()
    wake = threading.Event()
    seq = 0

    @classmethod
    def add(cls, files, to, opts):
        to = to.lower().lstrip('.')
        added = []
        for f in files:
            if not isinstance(f, str) or not os.path.isfile(f):
                continue
            k = kind_of(f)
            if not k or to not in TARGETS[k] or os.path.splitext(f)[1].lower().lstrip('.') == to and k != 'image':
                continue
            cls.seq += 1
            j = {'id': cls.seq, 'src': f, 'name': os.path.basename(f), 'to': to, 'opts': opts or {}, 'status': 'waiting', 'pct': 0, 'out': '', 'error': '', 'size': ''}
            with cls.lock:
                cls.jobs.append(j)
            added.append(j['id'])
        cls.wake.set()
        return added

    @classmethod
    def list(cls):
        with cls.lock:
            return [{k: v for k, v in j.items() if k != 'opts'} for j in cls.jobs[-60:]]

    @classmethod
    def clear(cls):
        with cls.lock:
            cls.jobs = [j for j in cls.jobs if j['status'] in ('waiting', 'working')]

    @classmethod
    def loop(cls):
        while True:
            cls.wake.wait(5)
            cls.wake.clear()
            while True:
                with cls.lock:
                    j = next((x for x in cls.jobs if x['status'] == 'waiting'), None)
                if not j:
                    break
                j['status'] = 'working'
                try:
                    cls.run(j)
                    j['status'] = 'done'
                    j['pct'] = 100
                    j['size'] = human(os.path.getsize(j['out']))
                except Exception as e:
                    j['status'] = 'failed'
                    j['error'] = str(e)[-300:]

    @staticmethod
    def duration(path):
        import subprocess
        fp = Medal.ffmpeg(True)
        if not fp:
            return 0
        try:
            r = subprocess.run([fp, '-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', path],
                               capture_output=True, timeout=30, creationflags=0x08000000 if IS_WIN else 0)
            return float(r.stdout.decode().strip() or 0)
        except Exception:
            return 0

    @classmethod
    def run(cls, j):
        import subprocess, csv, io
        src, to, o = j['src'], j['to'], j['opts']
        base = os.path.splitext(src)[0]
        out = _unique(base + '.' + to)
        j['out'] = out
        k = kind_of(src)
        if k == 'data':
            if to == 'json':
                with open(src, encoding='utf-8-sig', newline='') as f:
                    rows = list(csv.DictReader(f))
                with open(out, 'w', encoding='utf-8') as f:
                    json.dump(rows, f, ensure_ascii=False, indent=2)
            else:
                with open(src, encoding='utf-8-sig') as f:
                    data = json.load(f)
                if isinstance(data, dict):
                    data = next((v for v in data.values() if isinstance(v, list)), [data])
                rows = [r if isinstance(r, dict) else {'value': r} for r in data]
                cols = []
                for r in rows:
                    for c in r:
                        if c not in cols:
                            cols.append(c)
                with open(out, 'w', encoding='utf-8-sig', newline='') as f:
                    w = csv.DictWriter(f, fieldnames=cols)
                    w.writeheader()
                    for r in rows:
                        w.writerow({c: (json.dumps(v, ensure_ascii=False) if isinstance(v, (dict, list)) else v) for c, v in r.items()})
            return
        ff = Medal.ffmpeg()
        if not ff:
            raise RuntimeError('ffmpeg is not installed yet')
        q = o.get('quality', 'high')
        qi = {'high': 0, 'medium': 1, 'small': 2}.get(q, 0)
        res = str(o.get('res', 'orig'))
        vf = []
        if res.isdigit() and k in ('video', 'image') and to not in ('mp3', 'wav', 'ogg', 'flac', 'm4a', 'opus', 'aac'):
            vf.append(f"scale=-2:'min({res},ih)'")
        args = [ff, '-y', '-hide_banner', '-i', src]
        audio_codec = {'mp3': ['-c:a', 'libmp3lame', '-q:a', ['0', '2', '5'][qi]], 'wav': ['-c:a', 'pcm_s16le'], 'ogg': ['-c:a', 'libvorbis', '-q:a', ['7', '5', '3'][qi]],
                       'flac': ['-c:a', 'flac'], 'm4a': ['-c:a', 'aac', '-b:a', ['256k', '160k', '96k'][qi]], 'opus': ['-c:a', 'libopus', '-b:a', ['160k', '96k', '64k'][qi]],
                       'aac': ['-c:a', 'aac', '-b:a', ['256k', '160k', '96k'][qi]]}
        if to in audio_codec:
            args += ['-vn'] + audio_codec[to]
        elif k == 'video' and to == 'gif':
            fps = str(o.get('fps', 15))
            w = res if res.isdigit() else '480'
            args += ['-vf', f'fps={fps},scale=-2:{w}:flags=lanczos,split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=sierra2_4a', '-loop', '0']
        elif k == 'video':
            crf = ['18', '23', '28'][qi]
            if to == 'webm':
                args += ['-c:v', 'libvpx-vp9', '-b:v', '0', '-crf', ['30', '35', '41'][qi], '-row-mt', '1', '-deadline', 'good', '-cpu-used', '4', '-c:a', 'libopus', '-b:a', '128k']
            elif to == 'avi':
                args += ['-c:v', 'mpeg4', '-q:v', ['3', '5', '8'][qi], '-c:a', 'libmp3lame', '-q:a', '2']
            else:
                args += ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', crf, '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k']
                if to in ('mp4', 'mov'):
                    args += ['-movflags', '+faststart']
            if vf:
                args += ['-vf', ','.join(vf)]
        elif k == 'image':
            if to == 'ico':
                vf = ["scale='min(256,iw)':'min(256,ih)':force_original_aspect_ratio=decrease"]
            if to == 'jpg':
                args += ['-q:v', ['2', '4', '8'][qi]]
            elif to == 'webp':
                args += ['-quality', ['92', '80', '60'][qi]]
            if vf:
                args += ['-vf', ','.join(vf)]
            args += ['-frames:v', '1'] if to != 'gif' else []
        elif k == 'audio':
            args += ['-vn']
        args += ['-progress', 'pipe:1', '-nostats', out]
        dur = cls.duration(src) if k in ('video', 'audio') else 0
        p = subprocess.Popen(args, stdout=subprocess.PIPE, stderr=subprocess.PIPE, creationflags=0x08000000 if IS_WIN else 0)
        err = []
        threading.Thread(target=lambda: err.extend(p.stderr.read().decode('utf-8', 'replace').splitlines()[-6:]), daemon=True).start()
        for line in p.stdout:
            line = line.decode('utf-8', 'replace').strip()
            if line.startswith('out_time_us=') or line.startswith('out_time_ms='):
                try:
                    t = int(line.split('=')[1]) / 1e6
                    if dur:
                        j['pct'] = max(0, min(99, int(t * 100 / dur)))
                except ValueError:
                    pass
        p.wait()
        if p.returncode != 0 or not os.path.isfile(out):
            raise RuntimeError(' / '.join(err) or 'ffmpeg failed')

# ============================================================ BRAVE
class Brave:
    @staticmethod
    def profile():
        return os.path.join(os.environ.get('LOCALAPPDATA', ''), 'BraveSoftware', 'Brave-Browser', 'User Data', 'Default')

    @staticmethod
    def exe():
        p = _reg(winreg.HKEY_LOCAL_MACHINE, r'SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\brave.exe', '') if IS_WIN else None
        if not p and IS_WIN:
            p = _reg(winreg.HKEY_CURRENT_USER, r'SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\brave.exe', '')
        for c in [p, os.path.join(os.environ.get('PROGRAMFILES', ''), r'BraveSoftware\Brave-Browser\Application\brave.exe'),
                  os.path.join(os.environ.get('LOCALAPPDATA', ''), r'BraveSoftware\Brave-Browser\Application\brave.exe')]:
            if c and os.path.isfile(c):
                return c
        return None

    @staticmethod
    def _session_file():
        d = os.path.join(Brave.profile(), 'Sessions')
        files = glob.glob(os.path.join(d, 'Session_*'))
        if not files:
            old = os.path.join(Brave.profile(), 'Current Session')
            return old if os.path.isfile(old) else None
        return max(files, key=os.path.getmtime)

    @staticmethod
    def open_tabs():
        """Replay Brave's session log (SNSS) to get the tabs that are open right now."""
        f = Brave._session_file()
        if not f:
            return {'error': 'Brave session file not found'}
        try:
            with open(f, 'rb') as fh:
                data = fh.read()
        except OSError as e:
            return {'error': str(e)}
        if data[:4] != b'SNSS':
            return {'error': 'Unknown session format'}
        pos = 8
        nav = {}            # tab -> {index: (url, title)}
        sel = {}            # tab -> selected index
        win_of = {}         # tab -> window
        idx_in_win = {}
        closed_tabs, closed_wins = set(), set()
        def rd_str(b, o):
            n = struct.unpack_from('<i', b, o)[0]; o += 4
            s = b[o:o + n].decode('utf-8', 'replace'); o += (n + 3) & ~3
            return s, o
        def rd_str16(b, o):
            n = struct.unpack_from('<i', b, o)[0]; o += 4
            s = b[o:o + n * 2].decode('utf-16-le', 'replace'); o += (n * 2 + 3) & ~3
            return s, o
        while pos + 3 <= len(data):
            size = struct.unpack_from('<H', data, pos)[0]
            if size == 0 or pos + 2 + size > len(data):
                break
            cid = data[pos + 2]
            pl = data[pos + 3: pos + 2 + size]
            pos += 2 + size
            try:
                if cid == 6 and len(pl) >= 16:                     # UpdateTabNavigation (pickled)
                    o = 4
                    tab, idx = struct.unpack_from('<ii', pl, o); o += 8
                    url, o = rd_str(pl, o)
                    title = ''
                    try:
                        title, o = rd_str16(pl, o)
                    except Exception:
                        pass
                    nav.setdefault(tab, {})[idx] = (url, title)
                elif cid == 7 and len(pl) >= 8:                    # SetSelectedNavigationIndex
                    tab, idx = struct.unpack_from('<ii', pl, 0)
                    sel[tab] = idx
                elif cid == 0 and len(pl) >= 8:                    # SetTabWindow
                    w, tab = struct.unpack_from('<ii', pl, 0)
                    win_of[tab] = w
                elif cid == 2 and len(pl) >= 8:                    # SetTabIndexInWindow
                    tab, i = struct.unpack_from('<ii', pl, 0)
                    idx_in_win[tab] = i
                elif cid == 16 and len(pl) >= 4:                   # TabClosed
                    closed_tabs.add(struct.unpack_from('<i', pl, 0)[0])
                elif cid == 17 and len(pl) >= 4:                   # WindowClosed
                    closed_wins.add(struct.unpack_from('<i', pl, 0)[0])
                elif cid in (5, 11) and len(pl) >= 8:              # navigation pruned
                    pass
            except struct.error:
                continue
        tabs = []
        for tab, entries in nav.items():
            if tab in closed_tabs or win_of.get(tab) in closed_wins:
                continue
            i = sel.get(tab, max(entries))
            url, title = entries.get(i) or entries[max(entries)]
            if not re.match(r'(https?|file)://', url):
                continue
            tabs.append({'url': url, 'title': title or url, 'w': win_of.get(tab, 0), 'i': idx_in_win.get(tab, 0)})
        tabs.sort(key=lambda t: (t['w'], t['i']))
        return {'tabs': [{'url': t['url'], 'title': t['title']} for t in tabs], 'file': os.path.basename(f)}

# ============================================================ HTTP routes
def _send_file(h, path, ctype):
    """Stream a file with Range support (so videos can seek)."""
    size = os.path.getsize(path)
    rng = h.headers.get('Range')
    start, end = 0, size - 1
    code = 200
    if rng:
        m = re.match(r'bytes=(\d*)-(\d*)', rng)
        if m:
            if m.group(1):
                start = int(m.group(1))
                if m.group(2):
                    end = min(int(m.group(2)), size - 1)
            elif m.group(2):
                start = max(0, size - int(m.group(2)))
            code = 206
    if start > end:
        h.send_response(416); h.send_header('Content-Range', f'bytes */{size}'); h.end_headers()
        return
    h.send_response(code)
    h.send_header('Content-Type', ctype)
    h.send_header('Accept-Ranges', 'bytes')
    h.send_header('Content-Length', str(end - start + 1))
    h.send_header('Cache-Control', 'max-age=3600')
    if code == 206:
        h.send_header('Content-Range', f'bytes {start}-{end}/{size}')
    h.end_headers()
    if h.command == 'HEAD':
        return
    with open(path, 'rb') as f:
        f.seek(start)
        left = end - start + 1
        try:
            while left > 0:
                chunk = f.read(min(1 << 20, left))
                if not chunk:
                    break
                h.wfile.write(chunk)
                left -= len(chunk)
        except (ConnectionError, OSError):
            pass


# ============================================================== game session recaps
class Recaps:
    lock = threading.Lock()

    @staticmethod
    def _f():
        return os.path.join(DATA_DIR, 'recaps.json')

    @classmethod
    def _load(cls):
        try:
            with open(cls._f(), encoding='utf-8') as f:
                arr = json.load(f)
        except Exception:
            arr = []
        pend = os.path.join(DATA_DIR, 'recaps_pending.jsonl')
        if os.path.isfile(pend):
            try:
                with open(pend, encoding='utf-8-sig') as f:
                    for ln in f:
                        ln = ln.strip()
                        if ln:
                            try:
                                arr.insert(0, json.loads(ln))
                            except Exception:
                                pass
                os.remove(pend)
                cls._save(arr)
            except Exception:
                pass
        return arr

    @classmethod
    def _save(cls, arr):
        arr = arr[:800]
        tmp = cls._f() + '.tmp'
        with open(tmp, 'w', encoding='utf-8') as f:
            json.dump(arr, f)
        os.replace(tmp, cls._f())

    @classmethod
    def all(cls):
        with cls.lock:
            return cls._load()

    @classmethod
    def add(cls, r):
        if not isinstance(r, dict) or not r.get('game'):
            return False
        with cls.lock:
            arr = cls._load()
            if not any(x.get('id') == r.get('id') for x in arr):
                arr.insert(0, r)
                cls._save(arr)
        return True

    @classmethod
    def delete(cls, rid):
        with cls.lock:
            arr = [x for x in cls._load() if x.get('id') != rid]
            cls._save(arr)

    @classmethod
    def clear(cls):
        with cls.lock:
            cls._save([])


# ============================================================== download watcher
# Steam downloads (from its app manifests) and browser downloads (.crdownload / .part files
# in your download folders): progress, speed, time left, and a toast when one finishes.
class Downloads:
    items = {}          # key -> item
    recent = []         # finished
    lock = threading.Lock()
    dirs_cache = (0, [])

    @staticmethod
    def _speed(it, done):
        now = time.time()
        hist = it.setdefault('hist', [])
        hist.append((now, done))
        while hist and now - hist[0][0] > 20:
            hist.pop(0)
        if len(hist) >= 2 and hist[-1][0] - hist[0][0] >= 1.5:
            sp = max(0.0, (hist[-1][1] - hist[0][1]) / (hist[-1][0] - hist[0][0]))
        else:
            sp = it.get('speed', 0.0)
        it['speed'] = sp
        it['done'] = done
        it['seen'] = now

    @classmethod
    def _dirs(cls):
        t, d = cls.dirs_cache
        if time.time() - t < 60:
            return d
        out = []
        if IS_WIN:
            v = _reg(winreg.HKEY_CURRENT_USER, r'Software\Microsoft\Windows\CurrentVersion\Explorer\User Shell Folders',
                     '{374DE290-123F-4565-9164-39C4925E467B}')
            if v:
                out.append(os.path.expandvars(v))
        out.append(os.path.join(os.path.expanduser('~'), 'Downloads'))
        la = os.environ.get('LOCALAPPDATA', '')
        for prof in (r'BraveSoftware\Brave-Browser\User Data\Default', r'Google\Chrome\User Data\Default'):
            try:
                with open(os.path.join(la, prof, 'Preferences'), encoding='utf-8') as f:
                    dd = (json.load(f).get('download') or {}).get('default_directory')
                if dd:
                    out.append(dd)
            except Exception:
                pass
        seen, res = set(), []
        for x in out:
            n = os.path.normcase(os.path.normpath(x))
            if n not in seen and os.path.isdir(x):
                seen.add(n)
                res.append(os.path.normpath(x))
        cls.dirs_cache = (time.time(), res)
        return res

    @classmethod
    def _steam(cls, found):
        root = Steam.root()
        if not root:
            return
        lf = vdf_parse(_read(os.path.join(root, 'steamapps', 'libraryfolders.vdf'))).get('libraryfolders', {})
        libs = [os.path.normpath(v['path']) for v in lf.values() if isinstance(v, dict) and v.get('path')] or [root]
        for lib in libs:
            for acf in glob.glob(os.path.join(lib, 'steamapps', 'appmanifest_*.acf')):
                try:
                    m = vdf_parse(_read(acf)).get('appstate', {})
                    flags = int(m.get('StateFlags', '4') or 4)
                    tot = int(m.get('BytesToDownload', '0') or 0)
                    got = int(m.get('BytesDownloaded', '0') or 0)
                except Exception:
                    continue
                if flags == 4 or tot <= 0 or got >= tot:
                    continue
                key = 'steam:' + str(m.get('appid'))
                it = cls.items.get(key) or {'key': key, 'kind': 'steam', 'name': m.get('name', 'Steam game'),
                                            'appid': m.get('appid'), 'start': time.time()}
                it['total'] = tot
                it['update'] = bool(m.get('LastUpdated')) and flags != 1026 and int(m.get('SizeOnDisk', '0') or 0) > 0
                cls._speed(it, got)
                found[key] = it

    @classmethod
    def _browser(cls, found):
        for d in cls._dirs():
            try:
                names = os.listdir(d)
            except Exception:
                continue
            for n in names:
                low = n.lower()
                if not low.endswith(('.crdownload', '.part', '.partial', '.opdownload')):
                    continue
                f = os.path.join(d, n)
                try:
                    size = os.path.getsize(f)
                except Exception:
                    continue
                key = 'file:' + os.path.normcase(f)
                it = cls.items.get(key)
                if not it:
                    if size < 1024 * 1024:            # ignore tiny ones until they grow
                        continue
                    it = {'key': key, 'kind': 'browser', 'name': n.rsplit('.', 1)[0], 'path': f, 'dir': d, 'start': time.time()}
                it['total'] = 0
                cls._speed(it, size)
                found[key] = it

    @classmethod
    def _finish(cls, it):
        ok = False
        if it['kind'] == 'steam':
            ok = True
            title, text = 'STEAM DOWNLOAD DONE', it['name']
        else:
            final = os.path.join(it['dir'], it['name'])
            ok = os.path.isfile(final) and not it['name'].lower().startswith('unconfirmed')
            if not ok:                               # "Unconfirmed 1234.crdownload": find the newest file instead
                try:
                    cand = [os.path.join(it['dir'], x) for x in os.listdir(it['dir'])]
                    cand = [x for x in cand if os.path.isfile(x) and time.time() - os.path.getmtime(x) < 15
                            and not x.lower().endswith(('.crdownload', '.part', '.partial', '.tmp'))]
                    if cand:
                        final = max(cand, key=os.path.getmtime)
                        it['name'] = os.path.basename(final)
                        ok = True
                except Exception:
                    pass
            it['path'] = final
            title, text = 'DOWNLOAD DONE', it['name']
        if not ok:
            return
        rec = {k: v for k, v in it.items() if k != 'hist'}
        rec['ended'] = time.time()
        rec['done'] = max(rec.get('done', 0), rec.get('total', 0))
        cls.recent.insert(0, rec)
        del cls.recent[12:]
        try:
            SEND_AHK({'cmd': 'toast', 'title': title, 'text': text[:60]})
        except Exception:
            pass

    @classmethod
    def tick(cls, steam_too):
        found = {}
        cls._browser(found)
        if steam_too:
            cls._steam(found)
        else:
            for k, it in cls.items.items():
                if it['kind'] == 'steam':
                    found[k] = it
        with cls.lock:
            for k, it in cls.items.items():
                if k not in found:
                    cls._finish(it)
            cls.items = found

    @classmethod
    def loop(cls):
        n = 0
        while True:
            try:
                cls.tick(n % 3 == 0)                 # Steam every ~6 s, browser every 2 s
            except Exception as e:
                LOG(f'downloads: {e}')
            n += 1
            time.sleep(2)

    @classmethod
    def state(cls):
        with cls.lock:
            act = []
            for it in cls.items.values():
                r = {k: v for k, v in it.items() if k != 'hist'}
                sp, tot, done = r.get('speed', 0), r.get('total', 0), r.get('done', 0)
                r['eta'] = int((tot - done) / sp) if tot and sp > 1024 else None
                r['stalled'] = sp < 1024 and time.time() - r.get('start', 0) > 8
                act.append(r)
            act.sort(key=lambda r: -r.get('speed', 0))
            return {'active': act, 'recent': cls.recent, 'dirs': cls._dirs()}


# ============================================================== free games (Epic + GamerPower for Steam etc.)
class FreeGames:
    data = {'epic': [], 'epicNext': [], 'steam': [], 'checked': 0, 'error': ''}
    lock = threading.Lock()

    @staticmethod
    def _seen_f():
        return os.path.join(DATA_DIR, 'freegames_seen.json')

    @staticmethod
    def _img(el):
        imgs = {i.get('type'): i.get('url') for i in el.get('keyImages') or []}
        for t in ('OfferImageWide', 'DieselStoreFrontWide', 'Thumbnail', 'OfferImageTall'):
            if imgs.get(t):
                return imgs[t]
        return next(iter(imgs.values()), '')

    @classmethod
    def _epic(cls):
        cc = ((STORE_GET('steam_settings', {}) or {}).get('cc') or 'se').upper()
        d = _http_json(f'https://store-site-backend-static.ak.epicgames.com/freeGamesPromotions?locale=en-US&country={cc}&allowCountries={cc}', 15)
        now, nxt = [], []
        for el in (((d.get('data') or {}).get('Catalog') or {}).get('searchStore') or {}).get('elements') or []:
            pr = el.get('promotions') or {}
            slug = el.get('productSlug') or ''
            for m in (el.get('catalogNs') or {}).get('mappings') or []:
                if m.get('pageSlug'):
                    slug = m['pageSlug']
                    break
            if not slug:
                for m in el.get('offerMappings') or []:
                    if m.get('pageSlug'):
                        slug = m['pageSlug']
                        break
            base = {'id': 'epic:' + str(el.get('id')), 'title': el.get('title', ''), 'img': cls._img(el), 'store': 'Epic',
                    'url': 'https://store.epicgames.com/p/' + slug if slug else 'https://store.epicgames.com/free-games',
                    'worth': (((el.get('price') or {}).get('totalPrice') or {}).get('fmtPrice') or {}).get('originalPrice', '')}
            for grp, out in ((pr.get('promotionalOffers') or [], now), (pr.get('upcomingPromotionalOffers') or [], nxt)):
                for g in grp:
                    for o in g.get('promotionalOffers') or []:
                        if ((o.get('discountSetting') or {}).get('discountPercentage')) == 0:
                            out.append(dict(base, start=o.get('startDate'), end=o.get('endDate')))
        return now, nxt

    @classmethod
    def _gp(cls):
        arr = _http_json('https://www.gamerpower.com/api/giveaways?platform=steam&type=game', 15)
        out = []
        if isinstance(arr, list):
            for g in arr[:20]:
                if (g.get('status') or 'Active') != 'Active':
                    continue
                out.append({'id': 'gp:' + str(g.get('id')), 'title': re.sub(r'\s*\((Steam|Epic Games)\)\s*Giveaway$', '', g.get('title', '')).replace(' Giveaway', ''),
                            'img': g.get('image') or g.get('thumbnail', ''), 'store': 'Steam', 'url': g.get('open_giveaway_url') or g.get('gamerpower_url', ''),
                            'end': g.get('end_date') if g.get('end_date') not in (None, 'N/A') else None, 'worth': g.get('worth') if g.get('worth') != 'N/A' else ''})
        return out

    @classmethod
    def check(cls, notify=True):
        err = []
        epic, nxt, steam = cls.data['epic'], cls.data['epicNext'], cls.data['steam']
        try:
            epic, nxt = cls._epic()
        except Exception as e:
            err.append('Epic: ' + str(e)[:80])
        try:
            steam = cls._gp()
        except Exception as e:
            err.append('Steam list: ' + str(e)[:80])
        with cls.lock:
            cls.data = {'epic': epic, 'epicNext': nxt, 'steam': steam, 'checked': time.time(), 'error': '; '.join(err)}
        try:
            with open(cls._seen_f(), encoding='utf-8') as f:
                seen = set(json.load(f))
            first = False
        except Exception:
            seen, first = set(), True
        new = [g for g in epic + steam if g['id'] not in seen]
        if new and notify and not first:
            for g in new[:3]:
                try:
                    SEND_AHK({'cmd': 'toast', 'title': 'FREE GAME · ' + g['store'].upper(), 'text': g['title'][:60]})
                except Exception:
                    pass
        seen |= {g['id'] for g in epic + steam}
        try:
            with open(cls._seen_f(), 'w', encoding='utf-8') as f:
                json.dump(sorted(seen)[-500:], f)
        except Exception:
            pass

    @classmethod
    def loop(cls):
        time.sleep(10)
        while True:
            try:
                cls.check()
            except Exception as e:
                LOG(f'free games: {e}')
            time.sleep(3600)


# ============================================================== Steam achievements (needs the Steam Web API key)
class Achv:
    st = {'busy': False, 'done': 0, 'of': 0, 'games': [], 't': 0, 'error': ''}
    detail = {}
    lock = threading.Lock()

    @staticmethod
    def _key():
        return ((STORE_GET('steam_settings', {}) or {}).get('apiKey') or '').strip()

    @staticmethod
    def _cache_f():
        return os.path.join(DATA_DIR, 'achv_cache.json')

    @classmethod
    def overview(cls, force=False):
        if not cls.st['games'] and not cls.st['t']:
            try:
                with open(cls._cache_f(), encoding='utf-8') as f:
                    c = json.load(f)
                cls.st.update(games=c.get('games', []), t=c.get('t', 0))
            except Exception:
                pass
        key = cls._key()
        if not key:
            return {'error': 'nokey'}
        if not cls.st['busy'] and (force or time.time() - cls.st['t'] > 6 * 3600):
            cls.st['busy'] = True
            threading.Thread(target=cls._scan, daemon=True).start()
        return dict(cls.st)

    @classmethod
    def _scan(cls):
        try:
            key = urllib.parse.quote(cls._key())
            sid = Steam.library().get('steamid')
            if not sid:
                cls.st.update(error='Steam user not found')
                return
            owned = []
            try:
                d = _http_json(f'https://api.steampowered.com/IPlayerService/GetOwnedGames/v1/?key={key}&steamid={sid}&include_appinfo=1&include_played_free_games=1', 20)
                owned = [(str(g['appid']), g.get('name', ''), g.get('playtime_forever', 0)) for g in (d.get('response') or {}).get('games', [])]
            except Exception:
                pass
            if not owned:
                owned = [(g['appid'], g['name'], g.get('minutes', 0)) for g in Steam.library().get('games', [])]
            owned = sorted([o for o in owned if o[2] > 0], key=lambda o: -o[2])[:80]
            cls.st.update(of=len(owned), done=0, error='')
            games = []
            for aid, name, mins in owned:
                try:
                    d = _http_json(f'https://api.steampowered.com/ISteamUserStats/GetPlayerAchievements/v1/?key={key}&steamid={sid}&appid={aid}', 12)
                    a = (d.get('playerstats') or {}).get('achievements') or []
                    if a:
                        got = sum(1 for x in a if x.get('achieved'))
                        last = max([x.get('unlocktime', 0) for x in a] or [0])
                        games.append({'appid': aid, 'name': name, 'minutes': mins, 'got': got, 'total': len(a), 'last': last})
                except urllib.error.HTTPError as e:
                    if e.code == 403:
                        cls.st.update(error='private')
                except Exception:
                    pass
                cls.st['done'] += 1
            games.sort(key=lambda g: (-(g['got'] / g['total']), -g['minutes']))
            cls.st.update(games=games, t=time.time())
            try:
                with open(cls._cache_f(), 'w', encoding='utf-8') as f:
                    json.dump({'games': games, 't': cls.st['t']}, f)
            except Exception:
                pass
        finally:
            cls.st['busy'] = False

    @classmethod
    def game(cls, aid):
        aid = re.sub(r'\D', '', str(aid))
        c = cls.detail.get(aid)
        if c and time.time() - c['t'] < 600:
            return c
        key = urllib.parse.quote(cls._key())
        sid = Steam.library().get('steamid')
        if not key or not sid:
            return {'error': 'nokey'}
        try:
            pl = (_http_json(f'https://api.steampowered.com/ISteamUserStats/GetPlayerAchievements/v1/?key={key}&steamid={sid}&appid={aid}&l=english', 12).get('playerstats') or {})
        except Exception as e:
            return {'error': str(e)[:200]}
        try:
            sc = ((_http_json(f'https://api.steampowered.com/ISteamUserStats/GetSchemaForGame/v2/?key={key}&appid={aid}&l=english', 12).get('game') or {})
                  .get('availableGameStats') or {}).get('achievements') or []
        except Exception:
            sc = []
        try:
            gp = {x['name']: float(x['percent']) for x in (_http_json(f'https://api.steampowered.com/ISteamUserStats/GetGlobalAchievementPercentagesForApp/v2/?gameid={aid}', 12)
                  .get('achievementpercentages') or {}).get('achievements') or []}
        except Exception:
            gp = {}
        schema = {x['name']: x for x in sc}
        out = []
        for a in pl.get('achievements') or []:
            sm = schema.get(a['apiname'], {})
            out.append({'id': a['apiname'], 'name': a.get('name') or sm.get('displayName') or a['apiname'],
                        'desc': a.get('description') or sm.get('description') or ('Hidden achievement' if sm.get('hidden') else ''),
                        'got': bool(a.get('achieved')), 'when': a.get('unlocktime', 0), 'pct': round(gp.get(a['apiname'], 0), 1),
                        'icon': sm.get('icon') if a.get('achieved') else (sm.get('icongray') or sm.get('icon'))})
        r = {'appid': aid, 'name': pl.get('gameName', ''), 'list': out, 't': time.time()}
        cls.detail[aid] = r
        return r


# ============================================================== startup greeting
WMO = {0: 'clear', 1: 'mostly clear', 2: 'partly cloudy', 3: 'cloudy', 45: 'foggy', 48: 'foggy', 51: 'light drizzle', 53: 'drizzle',
       55: 'heavy drizzle', 56: 'freezing drizzle', 57: 'freezing drizzle', 61: 'light rain', 63: 'rain', 65: 'heavy rain',
       66: 'freezing rain', 67: 'freezing rain', 71: 'light snow', 73: 'snow', 75: 'heavy snow', 77: 'snow grains', 80: 'rain showers',
       81: 'rain showers', 82: 'heavy showers', 85: 'snow showers', 86: 'heavy snow showers', 95: 'thunderstorms', 96: 'thunderstorms', 99: 'thunderstorms'}

class Greet:
    last = None

    @staticmethod
    def _f():
        return os.path.join(DATA_DIR, 'greet.json')

    @classmethod
    def cfg(cls):
        try:
            with open(cls._f(), encoding='utf-8') as f:
                c = json.load(f)
        except Exception:
            c = {}
        c.setdefault('on', True)
        c.setdefault('speak', False)
        c.setdefault('city', '')
        c.setdefault('name', '')
        c.setdefault('lastShown', 0)
        return c

    @classmethod
    def save(cls, c):
        try:
            with open(cls._f(), 'w', encoding='utf-8') as f:
                json.dump(c, f)
        except Exception:
            pass

    @staticmethod
    def _place(city):
        if city:
            g = _http_json('https://geocoding-api.open-meteo.com/v1/search?count=1&language=en&name=' + urllib.parse.quote(city), 10)
            r = (g.get('results') or [None])[0]
            if r:
                return r['latitude'], r['longitude'], r.get('name', city)
        g = _http_json('http://ip-api.com/json/?fields=status,city,lat,lon', 8)
        if g.get('status') == 'success':
            return g['lat'], g['lon'], g.get('city', '')
        return None

    @classmethod
    def weather(cls, city):
        p = cls._place(city)
        if not p:
            return None
        w = _http_json(f'https://api.open-meteo.com/v1/forecast?latitude={p[0]}&longitude={p[1]}&current=temperature_2m,weather_code,wind_speed_10m'
                       '&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=1', 10)
        cur, day = w.get('current') or {}, w.get('daily') or {}
        return {'city': p[2], 'temp': round(cur.get('temperature_2m', 0)), 'code': cur.get('weather_code', 0), 'sky': WMO.get(cur.get('weather_code', 0), ''),
                'wind': round((cur.get('wind_speed_10m') or 0) / 3.6), 'hi': round((day.get('temperature_2m_max') or [0])[0]),
                'lo': round((day.get('temperature_2m_min') or [0])[0]), 'rain': (day.get('precipitation_probability_max') or [None])[0]}

    @staticmethod
    def updates(since):
        root = Steam.root()
        out = []
        if not root:
            return out
        lf = vdf_parse(_read(os.path.join(root, 'steamapps', 'libraryfolders.vdf'))).get('libraryfolders', {})
        libs = [os.path.normpath(v['path']) for v in lf.values() if isinstance(v, dict) and v.get('path')] or [root]
        for lib in libs:
            for acf in glob.glob(os.path.join(lib, 'steamapps', 'appmanifest_*.acf')):
                try:
                    m = vdf_parse(_read(acf)).get('appstate', {})
                    lu = int(m.get('LastUpdated', '0') or 0)
                    if lu > since and m.get('appid') != '228980':
                        out.append({'name': m.get('name', ''), 't': lu})
                except Exception:
                    pass
        out.sort(key=lambda u: -u['t'])
        return out

    @classmethod
    def build(cls, boot=False):
        c = cls.cfg()
        now = time.time()
        lt = time.localtime()
        h = lt.tm_hour
        part = 'Good night' if h < 5 else 'Good morning' if h < 12 else 'Good afternoon' if h < 18 else 'Good evening'
        name = c.get('name') or (Steam.library().get('user') or '') or os.environ.get('USERNAME', '')
        since = c.get('lastSeen') or now - 16 * 3600
        since = max(since, now - 3 * 86400)
        w = None
        try:
            w = cls.weather(c.get('city', ''))
        except Exception as e:
            LOG(f'greet weather: {e}')
        ups = []
        try:
            ups = cls.updates(since)
        except Exception:
            pass
        free = len(FreeGames.data.get('epic') or []) + len(FreeGames.data.get('steam') or [])
        t = time.strftime('%H:%M')
        lines = [f'{part}{", " + name if name else ""}. It\'s {t}.']
        if w:
            lines.append(f"It's {w['temp']} degrees and {w['sky']}{' in ' + w['city'] if w['city'] else ''}, with a high of {w['hi']} and a low of {w['lo']}."
                         + (f" {w['rain']}% chance of rain." if w.get('rain') else ''))
        if ups:
            nm = [u['name'] for u in ups[:4]]
            lines.append(('Since last time, ' + (', '.join(nm[:-1]) + ' and ' + nm[-1] if len(nm) > 1 else nm[0]) + ' updated.')
                         + (f' Plus {len(ups) - 4} more.' if len(ups) > 4 else ''))
        else:
            lines.append('No game updates since last time.')
        if free:
            lines.append(f'{free} free game{"s" if free != 1 else ""} to claim right now.')
        r = {'part': part, 'name': name, 'time': t, 'weather': w, 'updates': ups[:12], 'free': free, 'text': ' '.join(lines),
             'on': c['on'], 'speak': c['speak'], 'city': c['city'], 'cfgName': c['name'], 'at': now}
        sh = [t]
        if w:
            sh.append(f"{w['temp']}°C {w['sky']}")
        sh.append(f"{len(ups)} game update{'s' if len(ups) != 1 else ''}" if ups else 'no updates')
        if free:
            sh.append(f'{free} free game{"s" if free != 1 else ""}')
        r['short'] = '  ·  '.join(sh)
        r['speakN'] = 1 if c['speak'] else 0
        r['showN'] = 0
        if boot:
            r['show'] = c['on'] and now - c.get('lastShown', 0) > 3 * 3600     # not on every reload
            r['showN'] = 1 if r['show'] else 0
            if r['show']:
                c['lastShown'] = now
            c['lastSeen'] = now
            cls.save(c)
        cls.last = r
        return r


# ============================================================== code checker (Python / AutoHotkey) + local AI (Ollama)
class Code:
    @staticmethod
    def python(code):
        import ast
        issues, tool = [], 'Python ' + '.'.join(map(str, __import__('sys').version_info[:2]))
        try:
            compile(code, '<code>', 'exec')
        except SyntaxError as e:
            issues.append({'line': e.lineno or 0, 'col': e.offset or 0, 'sev': 'error', 'msg': (e.msg or 'Syntax error') + (f'  ->  {e.text.strip()}' if e.text else '')})
            return {'issues': issues, 'tool': tool}
        try:
            from pyflakes import api as pfapi
            class R:
                def __init__(self):
                    self.items = []
                def unexpectedError(self, fn, msg):
                    self.items.append({'line': 0, 'sev': 'error', 'msg': str(msg)})
                def syntaxError(self, fn, msg, lineno, offset, text):
                    self.items.append({'line': lineno or 0, 'sev': 'error', 'msg': str(msg)})
                def flake(self, m):
                    txt = m.message % m.message_args
                    sev = 'warn'
                    if 'undefined name' in txt:
                        sev = 'error'
                    txt = txt.replace('imported but unused', 'is imported but never used').replace('assigned to but never used', 'is set but never used').replace('undefined name', 'unknown name (typo or missing import?)')
                    self.items.append({'line': m.lineno, 'col': getattr(m, 'col', 0), 'sev': sev, 'msg': txt})
            r = R()
            pfapi.check(code, '<code>', r)
            issues += r.items
            tool += ' + pyflakes'
            return {'issues': issues, 'tool': tool}
        except ImportError:
            pass
        # no pyflakes: a small built-in check for names that are used but never defined
        try:
            import builtins
            tree = ast.parse(code)
            defined = set(dir(builtins)) | {'__name__', '__file__'}
            for n in ast.walk(tree):
                if isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)):
                    defined.add(n.name)
                    for a in n.args.args + n.args.kwonlyargs if hasattr(n, 'args') else []:
                        defined.add(a.arg)
                    if hasattr(n, 'args'):
                        if n.args.vararg: defined.add(n.args.vararg.arg)
                        if n.args.kwarg: defined.add(n.args.kwarg.arg)
                elif isinstance(n, ast.Name) and isinstance(n.ctx, (ast.Store, ast.Del)):
                    defined.add(n.id)
                elif isinstance(n, (ast.Import, ast.ImportFrom)):
                    for a in n.names:
                        defined.add((a.asname or a.name).split('.')[0])
                elif isinstance(n, ast.ExceptHandler) and n.name:
                    defined.add(n.name)
                elif isinstance(n, ast.arg):
                    defined.add(n.arg)
                elif isinstance(n, (ast.Global, ast.Nonlocal)):
                    defined.update(n.names)
            seen = set()
            for n in ast.walk(tree):
                if isinstance(n, ast.Name) and isinstance(n.ctx, ast.Load) and n.id not in defined and n.id not in seen:
                    seen.add(n.id)
                    issues.append({'line': n.lineno, 'sev': 'error', 'msg': f'unknown name "{n.id}" (typo or missing import?)'})
        except Exception:
            pass
        return {'issues': issues, 'tool': tool, 'note': 'For deeper Python checks, install pyflakes: open a terminal and run  pip install pyflakes'}

    @staticmethod
    def ahk(code):
        import subprocess, tempfile
        try:
            with open(os.path.join(DATA_DIR, 'ahk_path.txt'), encoding='utf-8-sig') as f:
                exe = f.read().strip()
        except OSError:
            exe = ''
        if not exe or not os.path.isfile(exe):
            return {'issues': [], 'tool': '', 'note': 'Restart NEXUS once so the checker can find AutoHotkey.'}
        if not re.search(r'^\s*#Requires\s+AutoHotkey', code, re.M | re.I):
            code = '#Requires AutoHotkey v2.0\n' + code
            shift = 1
        else:
            shift = 0
        fd, path = tempfile.mkstemp(suffix='.ahk', prefix='nexus_check_')
        os.close(fd)
        try:
            with open(path, 'w', encoding='utf-8-sig') as f:
                f.write(code)
            r = subprocess.run([exe, '/ErrorStdOut=UTF-8', '/iLib', os.devnull if not IS_WIN else 'NUL', path], capture_output=True, timeout=15)
            out = (r.stdout + r.stderr).decode('utf-8', 'replace')
        except subprocess.TimeoutExpired:
            return {'issues': [{'line': 0, 'sev': 'error', 'msg': 'AutoHotkey took too long to check this.'}], 'tool': 'AutoHotkey'}
        finally:
            try:
                os.remove(path)
            except OSError:
                pass
        issues = []
        for m in re.finditer(r'\((\d+)\)\s*:\s*==>\s*(.+?)(?:\r?\n\s+Specifically:\s*(.+?))?(?:\r?\n|$)', out):
            line = int(m.group(1)) - shift
            msg = m.group(2).strip() + (f'  ({m.group(3).strip()})' if m.group(3) else '')
            issues.append({'line': max(0, line), 'sev': 'warn' if msg.lower().startswith('warning') else 'error', 'msg': msg})
        if not issues and out.strip() and 'error' in out.lower():
            issues.append({'line': 0, 'sev': 'error', 'msg': out.strip()[:400]})
        return {'issues': issues, 'tool': 'AutoHotkey ' + os.path.basename(exe)}

    @staticmethod
    def ollama(path, body=None, timeout=10):
        req = urllib.request.Request('http://127.0.0.1:11434' + path, data=json.dumps(body).encode() if body is not None else None,
                                     headers={'Content-Type': 'application/json'})
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return json.loads(r.read().decode('utf-8', 'replace'))

    @classmethod
    def models(cls):
        try:
            return {'models': [m['name'] for m in cls.ollama('/api/tags').get('models', [])]}
        except Exception:
            return {'models': []}

    @classmethod
    def review(cls, model, lang, code):
        if not model:
            return {'error': 'No AI model picked.'}
        prompt = (f'You are a friendly senior developer reviewing {lang} code for a teenager who is learning. '
                  'Be short and concrete. First list real bugs (with line numbers), then up to 5 ways to write it better or faster '
                  '(for Roblox Luau prefer modern task.* and GetService; for AutoHotkey use v2 syntax). '
                  'Finish with the improved code in one code block. Use simple words.\n\n'
                  f'```\n{code[:12000]}\n```')
        try:
            r = cls.ollama('/api/generate', {'model': model, 'prompt': prompt, 'stream': False, 'options': {'temperature': 0.2}}, timeout=300)
            return {'text': r.get('response', '').strip()}
        except Exception as e:
            return {'error': 'Ollama did not answer: ' + str(e)[:200] + '. Is Ollama running?'}


# ---------------- game tools: Roblox rejoin + cleanup, VR helper, mod manager, BeamMP launcher
def _du(path):
    t = 0
    try:
        if os.path.isfile(path):
            return os.path.getsize(path)
        for r, ds, fs in os.walk(path):
            for f in fs:
                try:
                    t += os.path.getsize(os.path.join(r, f))
                except OSError:
                    pass
    except OSError:
        pass
    return t

def _inside(path, roots):
    try:
        p = os.path.normcase(os.path.realpath(path))
        for r in roots:
            rr = os.path.normcase(os.path.realpath(r))
            if p == rr or p.startswith(rr + os.sep):
                return True
    except (OSError, ValueError):
        pass
    return False

class GameTools:
    names = {}
    ws_titles = {}
    mods_cache = {}
    VR_IDS = {'250820': 'SteamVR', '438100': 'VRChat', '1592190': 'BONELAB', '629730': 'Blade & Sorcery'}

    # ---- Roblox
    @staticmethod
    def rbx_dir():
        return os.path.join(os.environ.get('LOCALAPPDATA', ''), 'Roblox')

    @classmethod
    def place_name(cls, pid):
        if pid in cls.names:
            return cls.names[pid]
        name = ''
        try:
            u = _http_json(f'https://apis.roblox.com/universes/v1/places/{pid}/universe', 6).get('universeId')
            if u:
                d = _http_json(f'https://games.roblox.com/v1/games?universeIds={u}', 6).get('data') or []
                if d:
                    name = d[0].get('name', '')
        except Exception:
            pass
        if name:
            cls.names[pid] = name
        return name

    @classmethod
    def roblox(cls):
        base = os.path.join(cls.rbx_dir(), 'logs')
        tmp = os.path.join(os.environ.get('TEMP', ''), 'Roblox')
        out = {'found': os.path.isdir(base), 'running': 'robloxplayerbeta.exe' in proc_names(), 'last': None,
               'logs': _du(base), 'temp': _du(tmp)}
        out['logsH'], out['tempH'] = human(out['logs']), human(out['temp'])
        if not out['found']:
            return out
        files = sorted(glob.glob(os.path.join(base, '*.log')), key=os.path.getmtime, reverse=True)
        files = [f for f in files if '_Player_' in os.path.basename(f)] or files
        for f in files[:6]:
            try:
                txt = open(f, 'r', encoding='utf-8', errors='ignore').read()
            except OSError:
                continue
            job = place = ''
            ms = re.findall(r"Joining game '([0-9a-fA-F-]{20,})' place (\d+) at", txt)
            if ms:
                job, place = ms[-1]
            else:
                ps = re.findall(r'placeid:(\d+)', txt, re.I)
                if ps:
                    place = ps[-1]
            if place:
                out['last'] = {'place': place, 'job': job, 'when': int(os.path.getmtime(f)), 'name': cls.place_name(place)}
                break
        return out

    @classmethod
    def rbx_rejoin(cls):
        r = cls.roblox().get('last')
        if not r:
            return {'error': 'No earlier Roblox game found in the logs.'}
        url = 'roblox://experiences/start?placeId=' + r['place'] + ('&gameInstanceId=' + r['job'] if r['job'] else '')
        try:
            os.startfile(url)
        except Exception as e:
            return {'error': str(e)[:200]}
        return {'ok': 1, 'sameServer': bool(r['job'])}

    @classmethod
    def rbx_clean(cls):
        freed = 0
        logs = sorted(glob.glob(os.path.join(cls.rbx_dir(), 'logs', '*')), key=os.path.getmtime, reverse=True)
        for f in logs[3:]:                                    # keep the newest few so "rejoin" still works
            try:
                sz = os.path.getsize(f)
                os.remove(f)
                freed += sz
            except OSError:
                pass
        tmp = os.path.join(os.environ.get('TEMP', ''), 'Roblox')
        if os.path.isdir(tmp):
            for r, ds, fs in os.walk(tmp, topdown=False):
                for f in fs:
                    p = os.path.join(r, f)
                    try:
                        sz = os.path.getsize(p)
                        os.remove(p)
                        freed += sz
                    except OSError:
                        pass
        return {'freed': freed, 'freedH': human(freed)}

    # ---- VR
    @classmethod
    def vr(cls):
        n = proc_names()
        lib = Steam.library()
        games = [{'appid': g['appid'], 'name': g['name']} for g in lib.get('games', []) if g['appid'] in cls.VR_IDS]
        return {'steam': 'steam.exe' in n, 'steamvr': bool(n & {'vrserver.exe', 'vrmonitor.exe', 'vrcompositor.exe'}),
                'meta': bool(n & {'ovrserver_x64.exe', 'oculusclient.exe'}), 'vd': 'virtualdesktop.streamer.exe' in n,
                'alvr': 'alvr dashboard.exe' in n, 'vrchat': 'vrchat.exe' in n, 'games': games}

    @classmethod
    def vr_stop(cls):
        import subprocess
        for exe in ('vrmonitor.exe', 'vrdashboard.exe', 'vrcompositor.exe', 'vrserver.exe', 'vrstartup.exe'):
            try:
                subprocess.run(['taskkill', '/F', '/IM', exe], capture_output=True, timeout=8)
            except Exception:
                pass
        return {'ok': 1}

    # ---- mods
    @classmethod
    def _titles(cls, ids):
        need = [i for i in ids if i not in cls.ws_titles]
        for k in range(0, len(need), 100):
            chunk = need[k:k + 100]
            try:
                data = urllib.parse.urlencode([('itemcount', len(chunk))] + [(f'publishedfileids[{j}]', i) for j, i in enumerate(chunk)]).encode()
                rq = urllib.request.Request('https://api.steampowered.com/ISteamRemoteStorage/GetPublishedFileDetails/v1/', data=data)
                with urllib.request.urlopen(rq, timeout=12) as r:
                    for d in json.loads(r.read().decode('utf-8')).get('response', {}).get('publishedfiledetails', []):
                        cls.ws_titles[str(d.get('publishedfileid'))] = d.get('title') or ''
            except Exception:
                break
        return cls.ws_titles

    @classmethod
    def mod_sources(cls):
        """{game id: (label, appid, [(source label, folder, can switch off)])} for the games that are installed."""
        lib = Steam.library()
        gm = {g['appid']: g for g in lib.get('games', [])}
        la, ap, home = os.environ.get('LOCALAPPDATA', ''), os.environ.get('APPDATA', ''), os.path.expanduser('~')
        def common(a):
            g = gm.get(a)
            return os.path.join(g['lib'], 'steamapps', 'common', g['installdir']) if g else None
        def ws(a):
            g = gm.get(a)
            return os.path.join(g['lib'], 'steamapps', 'workshop', 'content', a) if g else None
        out = {}
        if '4000' in gm:
            out['gmod'] = ("Garry's Mod", '4000', [('Addons folder', os.path.join(common('4000'), 'garrysmod', 'addons'), True), ('Workshop', ws('4000'), False)])
        if '1966720' in gm:
            src = [('BepInEx plugins', os.path.join(common('1966720'), 'BepInEx', 'plugins'), True)]
            for prof in glob.glob(os.path.join(ap, 'r2modmanPlus-local', 'LethalCompany', 'profiles', '*')):
                src.append(('r2modman: ' + os.path.basename(prof), os.path.join(prof, 'BepInEx', 'plugins'), True))
            out['lc'] = ('Lethal Company', '1966720', src)
        if '108600' in gm:
            out['pz'] = ('Project Zomboid', '108600', [('Mods folder', os.path.join(home, 'Zomboid', 'mods'), True), ('Workshop', ws('108600'), False)])
        if '284160' in gm:
            bm = [os.path.join(la, 'BeamNG', 'BeamNG.drive', 'current', 'mods'), os.path.join(la, 'BeamNG.drive', 'current', 'mods')]
            out['beamng'] = ('BeamNG.drive', '284160', [('Mods folder', next((b for b in bm if os.path.isdir(b)), bm[0]), True)])
        return out

    @classmethod
    def mods_list(cls, game):
        srcs = cls.mod_sources()
        if not game:
            return {'games': [{'id': k, 'name': v[0], 'appid': v[1]} for k, v in srcs.items()]}
        if game not in srcs:
            return {'error': 'That game is not installed.'}
        label, appid, lst = srcs[game]
        items = []
        for sname, folder, can in lst:
            if not folder or not os.path.isdir(folder):
                continue
            for state, d in (('on', folder), ('off', folder.rstrip('\\/') + '_disabled')):
                if not os.path.isdir(d) or (state == 'off' and not can):
                    continue
                entries = []
                for e in os.scandir(d):
                    if e.name.startswith('.'):
                        continue
                    if game == 'beamng' and e.is_dir():           # BeamNG keeps downloaded mods in mods/repo
                        if e.name.lower() == 'repo':
                            entries += [x for x in os.scandir(e.path) if x.is_file()]
                        continue
                    entries.append(e)
                for e in entries:
                    try:
                        st = e.stat()
                    except OSError:
                        continue
                    nm = e.name
                    wid = nm if (sname == 'Workshop' and nm.isdigit()) else ''
                    if game == 'beamng' and not nm.lower().endswith('.zip'):
                        continue
                    items.append({'path': e.path, 'name': nm, 'src': sname, 'on': state == 'on', 'can': can, 'wid': wid,
                                  'size': _du(e.path) if e.is_dir() else st.st_size, 'mtime': int(st.st_mtime)})
        wids = [i['wid'] for i in items if i['wid']]
        if wids:
            t = cls._titles(wids)
            for i in items:
                if i['wid'] and t.get(i['wid']):
                    i['title'] = t[i['wid']]
        groups = {}
        for i in items:
            base = (i.get('title') or i['name'])
            base = re.sub(r'\.(zip|gma|dll)$', '', base, flags=re.I)
            base = re.sub(r'[\s._-]*v?\d+(\.\d+)*$', '', base.lower())
            k = re.sub(r'[^a-z0-9]', '', base)
            if k:
                groups.setdefault(k, []).append(i)
        for k, g in groups.items():
            if len(g) > 1:
                for i in g:
                    i['dup'] = k
        for i in items:
            i['sizeH'] = human(i['size'])
        items.sort(key=lambda i: -i['size'])
        return {'game': game, 'label': label, 'appid': appid, 'items': items, 'total': human(sum(i['size'] for i in items if i['on'])),
                'dups': len({i['dup'] for i in items if i.get('dup')})}

    @classmethod
    def mod_toggle(cls, path, to):
        roots = []
        for k, (l, a, lst) in cls.mod_sources().items():
            for sname, folder, can in lst:
                if folder and can:
                    roots += [folder, folder.rstrip('\\/') + '_disabled']
        if not _inside(path, roots) or not os.path.exists(path):
            return {'error': 'That item is not in a mod folder NEXUS manages.'}
        parent = os.path.dirname(path)
        for folder in roots:
            if os.path.normcase(os.path.realpath(folder)) == os.path.normcase(os.path.realpath(parent)) or _inside(parent, [folder]):
                top = folder
                break
        else:
            return {'error': 'Unknown folder.'}
        on_dir = top[:-9] if top.endswith('_disabled') else top
        off_dir = on_dir.rstrip('\\/') + '_disabled'
        src_root, dst_root = (on_dir, off_dir) if to == 'off' else (off_dir, on_dir)
        if not _inside(path, [src_root]):
            return {'error': 'Already ' + ('off' if to == 'off' else 'on') + '.'}
        rel = os.path.relpath(path, src_root)
        dst = os.path.join(dst_root, rel)
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        if os.path.exists(dst):
            return {'error': 'Something with that name is already there.'}
        try:
            shutil.move(path, dst)
        except OSError as e:
            return {'error': 'Could not move it (is the game running?): ' + str(e)[:120]}
        return {'ok': 1}

    # ---- BeamMP launcher (not on Steam)
    @classmethod
    def beammp_path(cls, rescan=False):
        cfg = STORE_GET('custom_games', {}) or {}
        p = cfg.get('beammp') or ''
        if p and os.path.isfile(p):
            return p
        if not rescan and time.time() - getattr(cls, 'bm_miss', 0) < 45:
            return ''
        cls.bm_miss = time.time()
        home = os.path.expanduser('~')
        la, ap = os.environ.get('LOCALAPPDATA', ''), os.environ.get('APPDATA', '')
        bases = [os.path.join(home, d) for d in ('Downloads', 'Desktop', 'Documents', 'Documents\\BeamMP', 'Games', 'BeamMP')]
        for od in glob.glob(os.path.join(home, 'OneDrive*')):
            bases += [od, os.path.join(od, 'Desktop'), os.path.join(od, 'Documents'), os.path.join(od, 'Dokument'), os.path.join(od, 'Skrivbord')]
        bases += [os.path.join(ap, 'BeamMP-Launcher'), os.path.join(la, 'Programs', 'BeamMP'), os.path.join(la, 'BeamMP-Launcher'),
                  os.environ.get('ProgramFiles', ''), os.environ.get('ProgramFiles(x86)', ''), 'C:\\BeamMP', 'D:\\BeamMP', 'D:\\Games\\BeamMP']
        for b in bases:
            if not b or not os.path.isdir(b):
                continue
            for pat in ('*BeamMP*Launcher*.exe', '*BeamMP*\\*BeamMP*Launcher*.exe', 'BeamMP*.exe'):
                hits = glob.glob(os.path.join(b, pat))
                hits = [h for h in hits if 'unins' not in h.lower()]
                if hits:
                    hits.sort(key=os.path.getmtime, reverse=True)
                    cfg['beammp'] = hits[0]
                    try:
                        STORE_PUT('custom_games', cfg)
                    except Exception:
                        pass
                    return hits[0]
        return ''

    @classmethod
    def extra_games(cls, games):
        bn = next((g for g in games if g['appid'] == '284160'), None)
        if not bn:
            return []
        p = cls.beammp_path()
        return [{'appid': 'beammp', 'name': 'BeamMP', 'size': 0, 'sizeH': '', 'lastPlayed': bn['lastPlayed'], 'minutes': 0, 'installdir': '',
                 'lib': '', 'updating': False, 'custom': True, 'path': p, 'after': '284160', 'coverApp': '284160'}]

    @classmethod
    def custom_set(cls, gid, path):
        path = str(path or '').strip().strip('"')
        if gid != 'beammp':
            return {'error': 'Unknown entry.'}
        if not (os.path.isfile(path) and path.lower().endswith('.exe')):
            return {'error': 'That is not an .exe file.'}
        cfg = STORE_GET('custom_games', {}) or {}
        cfg['beammp'] = path
        STORE_PUT('custom_games', cfg)
        return {'ok': 1, 'path': path}

    @classmethod
    def custom_launch(cls, gid):
        if gid != 'beammp':
            return {'error': 'Unknown entry.'}
        p = cls.beammp_path()
        if not p:
            return {'error': 'Launcher not found. Paste its path first.'}
        import subprocess
        try:
            subprocess.Popen([p], cwd=os.path.dirname(p))
        except Exception as e:
            return {'error': str(e)[:200]}
        return {'ok': 1}

def handle_get(h, p, q, json_out, send):
    one = lambda k, d='': q.get(k, [d])[0]
    if p == '/api/steam/library':
        lib = dict(Steam.library(one('force') == '1'))
        try:
            lib['extra'] = GameTools.extra_games(lib.get('games', [])) if lib.get('found') else []
        except Exception as e:
            LOG('extra games failed', e)
            lib['extra'] = []
        json_out(lib)
        return True
    if p == '/api/steam/cover':
        a = one('a')
        c = Steam.cover(a)
        if c:
            _send_file(h, c, 'image/jpeg')
            return True
        h.send_response(302)
        h.send_header('Location', f'https://cdn.cloudflare.steamstatic.com/steam/apps/{a}/library_600x900.jpg' if one('k') != 'h' else f'https://cdn.cloudflare.steamstatic.com/steam/apps/{a}/header.jpg')
        h.end_headers()
        return True
    if p == '/api/steam/friends':
        json_out(Steam.friends())
        return True
    if p == '/api/gt/roblox':
        json_out(GameTools.roblox())
        return True
    if p == '/api/gt/vr':
        json_out(GameTools.vr())
        return True
    if p == '/api/gt/mods':
        json_out(GameTools.mods_list(one('game')))
        return True
    if p == '/api/steam/search':
        json_out(Deals.search(one('q')))
        return True
    if p == '/api/steam/deals':
        json_out({'checked': Deals.checked, 'prices': Deals.prices, 'cc': Deals.cc()})
        return True
    if p == '/api/medal/clips':
        r = Medal.clips(one('force') == '1')
        json_out({'found': r['found'], 'store': r['store'], 'folders': r.get('folders', []), 'ffmpeg': bool(Medal.ffmpeg()),
                  'clips': [{k: v for k, v in c.items() if k not in ('thumb',)} | {'hasThumb': bool(c['thumb'])} for c in r['clips']]})
        return True
    if p in ('/api/medal/file', '/api/medal/thumb'):
        Medal.clips()
        c = Medal.by_id.get(one('i'))
        if not c:
            send(404)
            return True
        f = c['file'] if p.endswith('file') else c['thumb']
        if not f or not os.path.isfile(f):
            send(404)
            return True
        _send_file(h, f, 'video/mp4' if p.endswith('file') else ('image/png' if f.lower().endswith('.png') else 'image/jpeg'))
        return True
    if p == '/api/brave/tabs':
        json_out(Brave.open_tabs())
        return True
    if p == '/api/gallery/search':
        json_out(ShotText.search(one('q')))
        return True
    if p == '/api/ai/models':
        json_out(Code.models())
        return True
    if p == '/api/free':
        json_out(FreeGames.data)
        return True
    if p == '/api/achv':
        json_out(Achv.overview(one('force') == '1'))
        return True
    if p == '/api/achv/game':
        json_out(Achv.game(one('a')))
        return True
    if p == '/api/greet':
        boot = one('boot') == '1'
        json_out(Greet.build(True) if boot or not Greet.last or time.time() - Greet.last['at'] > 900 else Greet.last)
        return True
    if p == '/api/downloads':
        json_out(Downloads.state())
        return True
    if p == '/api/recaps':
        json_out({'recaps': Recaps.all()})
        return True
    if p == '/api/tts/voices':
        json_out({'voices': TTS.list(one('force') == '1')})
        return True
    if p == '/api/tts/file':
        f = os.path.join(DATA_DIR, 'tts', os.path.basename(one('n')))
        if not os.path.isfile(f):
            send(404)
            return True
        _send_file(h, f, 'audio/wav')
        return True
    if p == '/api/sounds':
        json_out({'sounds': Sounds.list(), 'dir': Sounds.dir()})
        return True
    if p == '/api/sounds/file':
        f = os.path.join(Sounds.dir(), os.path.basename(one('n')))
        if not os.path.isfile(f):
            send(404)
            return True
        _send_file(h, f, 'audio/mpeg' if f.lower().endswith('.mp3') else 'audio/' + os.path.splitext(f)[1][1:].lower())
        return True
    if p == '/api/ffmpeg/status':
        json_out({'have': bool(Medal.ffmpeg()), 'path': Medal.ffmpeg() or '', 'install': FFInstall.st})
        return True
    if p == '/api/convert/jobs':
        json_out({'jobs': Convert.list(), 'ffmpeg': bool(Medal.ffmpeg()), 'targets': TARGETS, 'kinds': {k: sorted(v) for k, v in KINDS.items()}})
        return True
    if p == '/api/convert/kind':
        json_out({'kinds': [kind_of(f) for f in q.get('f', [])]})
        return True
    return None

def handle_post(h, p, body, json_out):
    if p == '/api/gt/roblox/rejoin':
        json_out(GameTools.rbx_rejoin())
        return True
    if p == '/api/gt/roblox/clean':
        json_out(GameTools.rbx_clean())
        return True
    if p == '/api/gt/vr/stop':
        json_out(GameTools.vr_stop())
        return True
    if p == '/api/gt/mods/toggle':
        json_out(GameTools.mod_toggle(str(body.get('path', '')), 'off' if body.get('to') == 'off' else 'on'))
        return True
    if p == '/api/custom/set':
        json_out(GameTools.custom_set(str(body.get('id', '')), body.get('path', '')))
        return True
    if p == '/api/custom/launch':
        json_out(GameTools.custom_launch(str(body.get('id', ''))))
        return True
    if p == '/api/steam/deals/check':
        Deals.check(False)
        json_out({'checked': Deals.checked, 'prices': Deals.prices})
        return True
    if p == '/api/ffmpeg/install':
        if not FFInstall.st.get('busy'):
            threading.Thread(target=FFInstall.run, daemon=True).start()
        json_out({'ok': 1})
        return True
    if p == '/api/convert':
        json_out({'added': Convert.add(body.get('files') or [], str(body.get('to', '')), body.get('opts') or {})})
        return True
    if p == '/api/convert/clear':
        Convert.clear()
        json_out({'ok': 1})
        return True
    if p == '/api/medal/folders':
        STORE_PUT('medal_settings', {'folders': [f for f in (body.get('folders') or []) if isinstance(f, str) and f.strip()]})
        Medal.cache_t = 0
        json_out({'ok': 1})
        return True
    if p == '/api/medal/edit':
        json_out(Medal.edit(str(body.get('id')), body.get('start', 0), body.get('end', 0), str(body.get('op', 'trim')), bool(body.get('exact'))))
        return True
    if p == '/api/medal/discord':
        Medal.clips()
        c = Medal.by_id.get(str(body.get('id')))
        json_out(Medal.for_discord(c['file']) if c else {'error': 'Clip not found'})
        return True
    if p == '/api/tts/say':
        json_out(TTS.say(body.get('text'), body.get('voice', ''), body.get('rate', 0), body.get('volume', 100)))
        return True
    if p == '/api/tts/keep':
        json_out(TTS.keep(body.get('name', ''), body.get('title', '')))
        return True
    if p == '/api/sounds/rename':
        src = os.path.join(Sounds.dir(), os.path.basename(str(body.get('name', ''))))
        new = re.sub(r'[\\/:*?"<>|]', '_', str(body.get('to', '')).strip())[:80]
        if not os.path.isfile(src) or not new:
            json_out({'error': 'bad name'})
            return True
        dst = _unique(os.path.join(Sounds.dir(), new + os.path.splitext(src)[1]))
        os.replace(src, dst)
        json_out({'ok': 1, 'name': os.path.basename(dst)})
        return True
    if p == '/api/sounds/delete':
        f = os.path.join(Sounds.dir(), os.path.basename(str(body.get('name', ''))))
        if os.path.isfile(f):
            os.remove(f)
        json_out({'ok': 1})
        return True
    if p == '/api/code/check':
        lang, code = str(body.get('lang', '')), str(body.get('code', ''))
        json_out(Code.python(code) if lang == 'python' else Code.ahk(code) if lang == 'ahk' else {'issues': []})
        return True
    if p == '/api/ai/review':
        json_out(Code.review(str(body.get('model', '')), str(body.get('lang', 'code')), str(body.get('code', ''))))
        return True
    if p == '/api/free/check':
        FreeGames.check()
        json_out(FreeGames.data)
        return True
    if p == '/api/greet/settings':
        c = Greet.cfg()
        for k in ('on', 'speak', 'city', 'name'):
            if k in body:
                c[k] = body[k]
        Greet.save(c)
        json_out(Greet.build(False))
        return True
    if p == '/api/downloads/clear':
        Downloads.recent.clear()
        json_out({'ok': 1})
        return True
    if p == '/api/recaps/add':
        json_out({'ok': Recaps.add(body)})
        return True
    if p == '/api/recaps/del':
        Recaps.delete(str(body.get('id', '')))
        json_out({'ok': 1})
        return True
    if p == '/api/recaps/clear':
        Recaps.clear()
        json_out({'ok': 1})
        return True
    if p == '/api/qr/read':
        json_out(qr_read(str(body.get('path', ''))))
        return True
    if p == '/api/medal/trim':
        json_out(Medal.trim(str(body.get('id')), body.get('start', 0), body.get('end', 0), bool(body.get('exact'))))
        return True
    return None

def start(data_dir, store_get, store_put, send_ahk, log, files_getter=None):
    global DATA_DIR, STORE_GET, STORE_PUT, SEND_AHK, LOG
    DATA_DIR, STORE_GET, STORE_PUT, SEND_AHK, LOG = data_dir, store_get, store_put, send_ahk, log
    ShotText.files_getter = files_getter
    threading.Thread(target=ShotText.loop, daemon=True).start()
    threading.Thread(target=Deals.loop, daemon=True).start()
    threading.Thread(target=Convert.loop, daemon=True).start()
    threading.Thread(target=Downloads.loop, daemon=True).start()
    threading.Thread(target=FreeGames.loop, daemon=True).start()
    TTS.warm()
    threading.Thread(target=lambda: (time.sleep(3), Steam.library()), daemon=True).start()
