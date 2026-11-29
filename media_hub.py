"""NEXUS Personal Media Universe - backend (standard library only).

One library for anime, manga / manhwa / manhua, movies and TV (music, podcasts and audiobooks as manual
entries), plus the connections to AniList (two-way sync, anime and manga), TMDB (search + metadata)
and IMDb (CSV import and link lookup only: IMDb has no API for personal accounts).

Everything is served through spotify_now.py under /api/spotify/media/... so server.py needs no change.
Files (all in the data folder):
  media_library.json   your library (+ .bak copy of the previous save)
  media_config.json    non-secret settings (client IDs, auto-sync, last sync report)
  media_secrets.json   API keys and tokens, encrypted with Windows DPAPI (only this Windows user can read them)
  media_img/           cached covers
"""
import base64, csv, hashlib, html, io, json, os, random, re, shutil, sys, threading, time
import urllib.error, urllib.parse, urllib.request, uuid

ROOT = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(ROOT, 'data')
UA = 'NEXUS-hub/1.0 (personal media library)'
AL_PACE = 0.7          # seconds between AniList writes (their limit is 90 requests a minute)
_ANIME_TIME_CACHE = {}       # AniList episode counts and per-episode runtime, cached for 24 hours
_ANIME_TIME_TTL = 24 * 60 * 60


def LOG(*a):
    m = sys.modules.get('spotify_now')
    f = getattr(m, 'LOG', print) if m else print
    try:
        f(*a)
    except Exception:
        pass


def _path(name):
    return os.path.join(DATA, name)


# ================================================================== model
TYPES = ['anime', 'manga', 'manhwa', 'manhua', 'movie', 'tv', 'music', 'podcast', 'audiobook']  # legacy audio types retained for backup compatibility
VISIBLE_TYPES = ('anime', 'manga', 'manhwa', 'manhua', 'movie', 'tv')
AL_TYPES = ('anime', 'manga', 'manhwa', 'manhua')      # the types that sync with AniList
_WATCH = ['Plan to Watch', 'Watching', 'Completed', 'On Hold', 'Dropped']
_LISTEN = ['Want to Listen', 'Listening', 'Finished']
_READ = ['Plan to Read', 'Reading', 'Completed', 'On Hold', 'Dropped']
STATUS = {'anime': _WATCH, 'tv': _WATCH, 'manga': _READ, 'manhwa': _READ, 'manhua': _READ, 'movie': ['Plan to Watch', 'Watched'],
          'music': _LISTEN, 'podcast': _LISTEN, 'audiobook': _LISTEN}
DONE = {'Completed', 'Watched', 'Finished'}
SYNC_FIELDS = ['status', 'progress', 'score', 'notes']


class ApiError(Exception):
    def __init__(self, status, msg):
        super().__init__(msg)
        self.status = status


def now_iso():
    return time.strftime('%Y-%m-%dT%H:%M:%S', time.localtime())


def _clip(s, n):
    return str(s if s is not None else '')[:n]


def _year(y):
    try:
        y = int(str(y)[:4])
        return y if 1850 <= y <= 2200 else None
    except (TypeError, ValueError):
        return None


def _num(x, lo=0, hi=None):
    try:
        v = float(x)
    except (TypeError, ValueError):
        return None
    v = max(lo, v)
    return min(hi, v) if hi is not None else v


def norm(s):
    return re.sub(r'\W+', '', (s or '').casefold())


# ================================================================== storage
LOCK = threading.RLock()
_LIB = None
_CFG = None


def _load_json(path, default):
    for p in (path, path + '.bak'):
        try:
            with open(p, encoding='utf-8') as f:
                return json.load(f)
        except FileNotFoundError:
            continue
        except (ValueError, OSError) as e:
            LOG('media: could not read', p, e)
    return default


def _save_json(path, obj):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = path + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as f:
        json.dump(obj, f, ensure_ascii=False, indent=1)
        f.flush()
        os.fsync(f.fileno())
    if os.path.exists(path):
        try:
            shutil.copyfile(path, path + '.bak')
        except OSError:
            pass
    os.replace(tmp, path)


def reset_cache():
    global _LIB, _CFG, _ANIME_TIME_CACHE
    with LOCK:
        _LIB = None
        _CFG = None
        _ANIME_TIME_CACHE = {}


def lib():
    global _LIB
    with LOCK:
        if _LIB is None:
            d = _load_json(_path('media_library.json'), None)
            if not isinstance(d, dict) or not isinstance(d.get('items'), list):
                d = {'v': 1, 'items': [], 'log': []}
            d.setdefault('log', [])
            d.setdefault('custom_lists', [])
            d.setdefault('activity', [])
            _LIB = d
        return _LIB


def save_lib():
    with LOCK:
        _save_json(_path('media_library.json'), lib())


CFG_DEFAULT = {'anilist_client_id': '', 'anilist_auth': 'none', 'anilist_token_at': 0, 'anilist_user': None,
               'anilist_score_format': 'POINT_10_DECIMAL', 'autosync': False, 'interval': 15, 'last_sync': None, 'last_report': None}


def config():
    global _CFG
    with LOCK:
        if _CFG is None:
            d = _load_json(_path('media_config.json'), {})
            _CFG = dict(CFG_DEFAULT)
            if isinstance(d, dict):
                _CFG.update(d)
        return _CFG


def save_config():
    with LOCK:
        _save_json(_path('media_config.json'), config())


# ---- secrets: Windows DPAPI (tied to your Windows login); elsewhere only base64 + file permissions
def _dpapi(data, protect):
    import ctypes
    from ctypes import wintypes

    class BLOB(ctypes.Structure):
        _fields_ = [('cbData', wintypes.DWORD), ('pbData', ctypes.POINTER(ctypes.c_char))]
    buf = ctypes.create_string_buffer(data, len(data))
    inb = BLOB(len(data), ctypes.cast(buf, ctypes.POINTER(ctypes.c_char)))
    out = BLOB()
    fn = ctypes.windll.crypt32.CryptProtectData if protect else ctypes.windll.crypt32.CryptUnprotectData
    if not fn(ctypes.byref(inb), None, None, None, None, 0, ctypes.byref(out)):
        raise OSError('DPAPI failed')
    try:
        return ctypes.string_at(out.pbData, out.cbData)
    finally:
        ctypes.windll.kernel32.LocalFree(out.pbData)


def secret_set(name, value):
    with LOCK:
        d = _load_json(_path('media_secrets.json'), {})
        if value:
            raw = value.encode('utf-8')
            scheme = 'b64'
            if os.name == 'nt':
                try:
                    raw, scheme = _dpapi(raw, True), 'dpapi'
                except Exception as e:
                    LOG('media: DPAPI unavailable, storing the key unencrypted:', e)
            d[name] = {'s': scheme, 'v': base64.b64encode(raw).decode()}
        else:
            d.pop(name, None)
        _save_json(_path('media_secrets.json'), d)
        try:
            os.chmod(_path('media_secrets.json'), 0o600)
        except OSError:
            pass


def secret_get(name):
    d = _load_json(_path('media_secrets.json'), {})
    e = d.get(name)
    if not e:
        return ''
    try:
        raw = base64.b64decode(e['v'])
        if e.get('s') == 'dpapi':
            raw = _dpapi(raw, False)
        return raw.decode('utf-8')
    except Exception as ex:
        LOG('media: could not read secret', name, ex)
        return ''


# ================================================================== http
def _errtext(raw):
    try:
        j = json.loads(raw)
        if isinstance(j, dict):
            e = j.get('error')
            if isinstance(e, dict):
                return e.get('message') or ''
            return j.get('error_description') or j.get('status_message') or j.get('message') or (e if isinstance(e, str) else '') or \
                ((j.get('errors') or [{}])[0].get('message') if j.get('errors') else '')
    except ValueError:
        pass
    return (raw or '')[:160]


def _http(method, url, headers=None, body=None, form=None, timeout=20, retries=2, raw=False):
    data = None
    hd = {'User-Agent': UA, 'Accept': 'application/json'}
    hd.update(headers or {})
    if form is not None:
        data = urllib.parse.urlencode(form).encode()
        hd['Content-Type'] = 'application/x-www-form-urlencoded'
    elif body is not None:
        data = json.dumps(body).encode()
        hd['Content-Type'] = 'application/json'
    for attempt in range(retries + 1):
        req = urllib.request.Request(url, data=data, method=method, headers=hd)
        try:
            with urllib.request.urlopen(req, timeout=timeout) as r:
                content = r.read()
                if raw:
                    return content, r.headers.get('Content-Type', '')
                txt = content.decode('utf-8', 'replace')
                return json.loads(txt) if txt.strip() else {}
        except urllib.error.HTTPError as e:
            body_txt = e.read().decode('utf-8', 'replace')
            if e.code == 429 and attempt < retries:
                try:
                    wait = min(int(e.headers.get('Retry-After') or 5), 30)
                except ValueError:
                    wait = 5
                time.sleep(wait)
                continue
            raise ApiError(e.code, _errtext(body_txt) or str(e.reason))
        except (urllib.error.URLError, TimeoutError, OSError) as e:
            if attempt < retries:
                time.sleep(1 + attempt)
                continue
            raise ApiError(0, 'No connection (%s)' % getattr(e, 'reason', e))
        except ValueError:
            raise ApiError(0, 'Unexpected reply from the service')


def _strip_html(s):
    s = re.sub(r'<br\s*/?>', '\n', s or '', flags=re.I)
    s = re.sub(r'<[^>]+>', '', s)
    return html.unescape(s).strip()


# ================================================================== library operations
def _prog_unit(t, kind):
    if t in ('anime', 'tv'):
        return 'episodes'
    if t in ('manga', 'manhwa', 'manhua'):
        return 'chapters'
    if t == 'podcast' and kind in ('show', ''):
        return 'episodes'
    if t == 'music' and kind == 'album':
        return 'tracks'
    if t == 'audiobook':
        return 'chapters'
    return ''


def clean_item(d, keep_id=False):
    """Build a complete, valid library entry from a search result, a manual form or a backup."""
    t = d.get('type')
    if t not in TYPES:
        raise ValueError('Unknown media type')
    title = _clip(d.get('title'), 300).strip()
    if not title:
        raise ValueError('A title is needed')
    kind = _clip(d.get('kind'), 20)
    st = d.get('status') if d.get('status') in STATUS[t] else STATUS[t][0]
    unit = _prog_unit(t, kind)
    pr = d.get('progress') if isinstance(d.get('progress'), dict) else {}
    total = int(_num(pr.get('total'), 0, 100000) or 0) if unit else 0
    cur = int(_num(pr.get('cur'), 0, 100000) or 0) if unit else 0
    if total:
        cur = min(cur, total)
    ids = {k: _clip(v, 60) for k, v in (d.get('ids') or {}).items() if v and k in ('anilist', 'tmdb_movie', 'tmdb_tv', 'imdb')}
    rating = _num(d.get('rating'), 0, 10)
    it = {
        'id': _clip(d.get('id'), 24) if (keep_id and d.get('id')) else uuid.uuid4().hex[:12],
        'type': t, 'kind': kind, 'title': title, 'cover': _clip(d.get('cover'), 600),
        'creator': _clip(d.get('creator'), 200), 'year': _year(d.get('year')),
        'description': _clip(d.get('description'), 3000),
        'genres': [_clip(g, 40) for g in (d.get('genres') or [])][:8],
        'aliases': list(dict.fromkeys(_clip(x, 160).strip() for x in (d.get('aliases') or []) if _clip(x, 160).strip()))[:20],
        'franchise': _clip(d.get('franchise'), 120).strip(),
        'time_spent_minutes': int(_num(d.get('time_spent_minutes'), 0, 10000000) or 0),
        'tier': d.get('tier') if d.get('tier') in ('S','A','B','C','D','F') else '',
        'characters': list(dict.fromkeys(_clip(x, 100).strip() for x in (d.get('characters') or []) if _clip(x, 100).strip()))[:100],
        'source': _clip(d.get('source') or 'manual', 20), 'url': _clip(d.get('url'), 600),
        'status': st, 'progress': {'cur': cur, 'total': total, 'unit': unit},
        'favorite': bool(d.get('favorite', False)),
        'rewatches': int(_num(d.get('rewatches'), 0, 9999) or 0),
        'rank': int(_num(d.get('rank'), 1, 9999) or 0) or None,
        'rating': round(rating, 1) if rating else None, 'notes': _clip(d.get('notes'), 5000),
        'added': _clip(d.get('added'), 25) or now_iso(), 'updated': _clip(d.get('updated'), 25) or now_iso(),
        'ids': ids, 'sync': d.get('sync') if (keep_id and isinstance(d.get('sync'), dict)) else {},
        'extra': {k: v for k, v in (d.get('extra') or {}).items() if isinstance(v, (str, int, float))} if isinstance(d.get('extra'), dict) else {},
    }
    return it


def find_dup(d, items=None):
    """Same service ID, or the same title + year + type (a missing year matches any year)."""
    items = lib()['items'] if items is None else items
    ids = d.get('ids') or {}
    nt = norm(d.get('title'))
    y = _year(d.get('year'))
    for it in items:
        for k, v in ids.items():
            if v and str(it['ids'].get(k, '')) == str(v):
                return it
    for it in items:
        if it['type'] == d.get('type') and nt and norm(it['title']) == nt and (not y or not it['year'] or it['year'] == y):
            return it
    return None


def _touch(it, sync_changed=False):
    it['updated'] = now_iso()
    if sync_changed:
        s = it['sync'].setdefault('anilist', {}) if it['ids'].get('anilist') else None
        if s is not None:
            s['local_updated'] = time.time()
            s['dirty'] = True


def _record_activity(action, it, detail=''):
    """Append a compact, private activity event to the library file."""
    entry = {'id': uuid.uuid4().hex[:12], 'at': now_iso(), 'date': now_iso()[:10],
             'action': action, 'item_id': it.get('id'), 'title': it.get('title', ''),
             'type': it.get('type', ''), 'detail': _clip(detail, 120)}
    events = lib().setdefault('activity', [])
    events.append(entry)
    if len(events) > 5000:
        del events[:-5000]
    return entry


def add_item(d, force=False):
    """-> (item, duplicate_of). Completes TMDB entries with director/IMDb ID when a key is set."""
    d = dict(d)
    if d.get('source') == 'tmdb' and secret_get('tmdb_key'):
        try:
            d = tm_enrich(d)
        except ApiError as e:
            LOG('media: TMDB details failed', e)
    it = clean_item(d)
    with LOCK:
        dup = find_dup(it)
        if dup and not force:
            return dup, True
        lib()['items'].append(it)
        _record_activity('added', it)
        save_lib()
    if it['type'] in AL_TYPES and it['ids'].get('anilist'):
        on_local_edit(it)
    return it, False


UPDATABLE = ('title', 'creator', 'year', 'description', 'cover', 'url', 'status', 'rating', 'notes', 'genres', 'aliases', 'franchise', 'time_spent_minutes', 'tier', 'characters')


def update_item(iid, f):
    with LOCK:
        it = next((x for x in lib()['items'] if x['id'] == iid), None)
        if not it:
            raise ValueError('That entry no longer exists')
        sync_changed = False
        old_status, old_progress = it['status'], it['progress']['cur']
        old_favorite, old_rating, old_rank = bool(it.get('favorite')), it.get('rating'), it.get('rank')
        old_time = int(it.get('time_spent_minutes') or 0)
        old_tier = it.get('tier', '')
        if 'rank' in f:
            it['rank'] = int(_num(f['rank'], 1, 9999) or 0) or None
        if 'title' in f:
            t = _clip(f['title'], 300).strip()
            if not t:
                raise ValueError('A title is needed')
            it['title'] = t
        for k in ('creator', 'description', 'cover', 'url'):
            if k in f:
                it[k] = _clip(f[k], 3000 if k == 'description' else 600 if k in ('cover', 'url') else 200)
        if 'year' in f:
            it['year'] = _year(f['year'])
        if 'genres' in f and isinstance(f['genres'], list):
            it['genres'] = [_clip(g, 40) for g in f['genres']][:8]
        if 'aliases' in f and isinstance(f['aliases'], list):
            it['aliases'] = list(dict.fromkeys(_clip(x, 160).strip() for x in f['aliases'] if _clip(x, 160).strip()))[:20]
        if 'franchise' in f:
            it['franchise'] = _clip(f['franchise'], 120).strip()
        if 'time_spent_minutes' in f:
            it['time_spent_minutes'] = int(_num(f['time_spent_minutes'], 0, 10000000) or 0)
        if 'tier' in f:
            tier = _clip(f['tier'], 1).upper()
            if tier not in ('', 'S', 'A', 'B', 'C', 'D', 'F'):
                raise ValueError('Tier must be S, A, B, C, D, F or blank')
            it['tier'] = tier
        if 'characters' in f and isinstance(f['characters'], list):
            it['characters'] = list(dict.fromkeys(_clip(x, 100).strip() for x in f['characters'] if _clip(x, 100).strip()))[:100]
        if 'favorite' in f:
            it['favorite'] = bool(f['favorite'])
        if 'status' in f and f['status'] != it['status']:
            if f['status'] not in STATUS[it['type']]:
                raise ValueError('"%s" is not a status for %s' % (f['status'], it['type']))
            it['status'] = f['status']
            sync_changed = True
        pr = it['progress']
        if 'progress_total' in f and pr['unit']:
            pr['total'] = int(_num(f['progress_total'], 0, 100000) or 0)
        if 'progress_cur' in f and pr['unit']:
            cur = int(_num(f['progress_cur'], 0, 100000) or 0)
            if pr['total']:
                cur = min(cur, pr['total'])
            if cur != pr['cur']:
                pr['cur'] = cur
                sync_changed = True
        if 'rating' in f:
            r = _num(f['rating'], 0, 10) if f['rating'] not in (None, '') else None
            r = round(r, 1) if r else None
            if r != it['rating']:
                it['rating'] = r
                sync_changed = True
        if 'notes' in f and _clip(f['notes'], 5000) != it['notes']:
            it['notes'] = _clip(f['notes'], 5000)
            sync_changed = True
        # finishing something that has a known length fills the progress bar
        if it['status'] in DONE and pr['unit'] and pr['total'] and pr['cur'] < pr['total']:
            pr['cur'] = pr['total']
        _touch(it, sync_changed)
        if it['status'] != old_status:
            _record_activity('status', it, '%s → %s' % (old_status, it['status']))
        if it['progress']['cur'] != old_progress:
            _record_activity('progress', it, '%s %s' % (it['progress']['cur'], it['progress']['unit']))
        if bool(it.get('favorite')) != old_favorite:
            _record_activity('favorite' if it.get('favorite') else 'unfavorite', it)
        if it.get('rating') != old_rating:
            _record_activity('rated', it, 'Rating: %s' % (it.get('rating') if it.get('rating') is not None else 'cleared'))
        if it.get('rank') != old_rank:
            _record_activity('ranked', it, 'Rank: %s' % (it.get('rank') or 'cleared'))
        if it.get('tier', '') != old_tier:
            _record_activity('tier', it, 'Tier: %s' % (it.get('tier') or 'cleared'))
        time_delta = int(it.get('time_spent_minutes') or 0) - old_time
        if time_delta > 0:
            event = _record_activity('time', it, '+%d min' % time_delta)
            event['minutes'] = time_delta
        save_lib()
    if sync_changed and it['type'] in AL_TYPES and it['ids'].get('anilist'):
        on_local_edit(it)
    return it


def remove_item(iid, delete_remote=False):
    with LOCK:
        it = next((x for x in lib()['items'] if x['id'] == iid), None)
        if not it:
            raise ValueError('That entry no longer exists')
        _record_activity('removed', it)
        lib()['items'].remove(it)
        save_lib()
    msg = ''
    s = (it.get('sync') or {}).get('anilist') or {}
    if delete_remote and s.get('entry') and secret_get('anilist_token'):
        try:
            _al('mutation($id:Int){DeleteMediaListEntry(id:$id){deleted}}', {'id': int(s['entry'])})
            msg = 'Also removed from your AniList list.'
        except ApiError as e:
            msg = 'Removed here, but AniList said: %s' % e
    return msg


def query(q='', typ='all', status='all', sort='recent', filters=None):
    # Keep old Spotify-era audio entries in the data file, but not in this UI or Favorites.
    items = [i for i in lib()['items'] if i.get('type') in VISIBLE_TYPES]
    counts = {t: 0 for t in VISIBLE_TYPES}
    counts['favorites'] = 0
    for it in items:
        counts[it['type']] += 1
        if it.get('favorite', False):
            counts['favorites'] += 1
    q = (q or '').casefold().strip()
    if typ == 'favorites':
        items = [i for i in items if i.get('favorite', False)]
    elif typ and typ != 'all':
        items = [i for i in items if i['type'] == typ]
    if status and status != 'all':
        grouped = {
            'Completed': ('Completed', 'Watched'),
            'Watching': ('Watching', 'Reading'),
            'Planning': ('Plan to Watch', 'Plan to Read'),
            'Paused': ('On Hold',),
            'Dropped': ('Dropped',),
        }
        accepted = grouped.get(status, (status,))
        items = [i for i in items if i['status'] in accepted]
    if q:
        items = [i for i in items if q in ' '.join([i['title'], i['creator'], i['notes'], i['description'], i.get('franchise',''), ' '.join(i.get('aliases', [])), ' '.join(i.get('characters', [])), ' '.join(i['genres'])]).casefold()]
    filters = filters or {}
    genre = str(filters.get('genre') or '').casefold().strip()
    if genre:
        items = [i for i in items if any(genre in g.casefold() for g in i.get('genres', []))]
    try:
        year_from = int(filters.get('year_from') or 0)
        year_to = int(filters.get('year_to') or 9999)
    except (TypeError, ValueError):
        year_from, year_to = 0, 9999
    if year_from:
        items = [i for i in items if i.get('year') and i['year'] >= year_from]
    if year_to < 9999:
        items = [i for i in items if i.get('year') and i['year'] <= year_to]
    try:
        rating_min = float(filters.get('rating_min') or 0)
    except (TypeError, ValueError):
        rating_min = 0
    if rating_min:
        items = [i for i in items if i.get('rating') is not None and i['rating'] >= rating_min]
    if str(filters.get('favorites') or '').lower() in ('1', 'true', 'yes'):
        items = [i for i in items if i.get('favorite')]
    if sort == 'rank':
        items.sort(key=lambda i: (i.get('rank') is None, i.get('rank') or 9999, i['title'].casefold()))
    elif sort == 'title':
        items.sort(key=lambda i: i['title'].casefold())
    elif sort == 'rating':
        items.sort(key=lambda i: (i['rating'] is None, -(i['rating'] or 0), i['title'].casefold()))
    elif sort == 'release':
        items.sort(key=lambda i: (i['year'] is None, -(i['year'] or 0), i['title'].casefold()))
    else:
        items.sort(key=lambda i: i['added'], reverse=True)
    return {'items': items, 'counts': counts, 'total': sum(counts[t] for t in VISIBLE_TYPES)}


def custom_lists_get():
    return lib().setdefault('custom_lists', [])


def custom_list_create(name):
    name = _clip(name, 60).strip()
    if not name:
        raise ValueError('Give the list a name')
    with LOCK:
        lists = custom_lists_get()
        if any(x['name'].casefold() == name.casefold() for x in lists):
            raise ValueError('A list with that name already exists')
        row = {'id': uuid.uuid4().hex[:10], 'name': name, 'items': [], 'created': now_iso()}
        lists.append(row)
        save_lib()
        return row


def custom_list_update(list_id, name=None, item_id=None, remove=False, delete=False):
    with LOCK:
        lists = custom_lists_get()
        row = next((x for x in lists if x.get('id') == list_id), None)
        if not row:
            raise ValueError('Custom list not found')
        if delete:
            lists.remove(row)
            save_lib()
            return {'deleted': True, 'id': list_id}
        if name is not None:
            name = _clip(name, 60).strip()
            if not name:
                raise ValueError('Give the list a name')
            if any(x is not row and x['name'].casefold() == name.casefold() for x in lists):
                raise ValueError('A list with that name already exists')
            row['name'] = name
        if item_id:
            if not any(i.get('id') == item_id for i in lib()['items']):
                raise ValueError('Library item not found')
            ids = row.setdefault('items', [])
            if remove:
                row['items'] = [x for x in ids if x != item_id]
            elif item_id not in ids:
                ids.append(item_id)
        save_lib()
        return row


def rewatch_item(iid):
    with LOCK:
        it = next((x for x in lib()['items'] if x['id'] == iid), None)
        if not it:
            raise ValueError('That entry no longer exists')
        it['rewatches'] = int(it.get('rewatches') or 0) + 1
        if it['type'] in ('anime', 'tv'):
            it['status'] = 'Watching'
        elif it['type'] in ('manga', 'manhwa', 'manhua'):
            it['status'] = 'Reading'
        if it.get('progress', {}).get('unit'):
            it['progress']['cur'] = 0
        _touch(it, it['type'] in AL_TYPES and bool(it.get('ids', {}).get('anilist')))
        _record_activity('rewatch', it, 'Rewatch #%d' % it['rewatches'])
        save_lib()
    if it['type'] in AL_TYPES and it['ids'].get('anilist'):
        on_local_edit(it)
    return it


def random_pick(group='all', typ='all', genre=''):
    groups = {'watching': ('Watching', 'Reading'), 'paused': ('On Hold',),
              'planning': ('Plan to Watch', 'Plan to Read'), 'completed': ('Completed', 'Watched')}
    items = [i for i in lib()['items'] if i.get('type') in VISIBLE_TYPES]
    if typ and typ not in ('all', 'favorites'):
        items = [i for i in items if i['type'] == typ]
    if typ == 'favorites':
        items = [i for i in items if i.get('favorite')]
    if group in groups:
        items = [i for i in items if i['status'] in groups[group]]
    if genre:
        items = [i for i in items if any(str(genre).casefold() == str(g).casefold() for g in i.get('genres', []))]
    return random.choice(items) if items else None


def _anime_runtime_estimate(items):
    """Estimate watched anime minutes from AniList's episode count and per-episode duration."""
    ids = sorted({str((it.get('ids') or {}).get('anilist')) for it in items
                  if it.get('type') == 'anime' and (it.get('ids') or {}).get('anilist')})
    now = time.time()
    missing = []
    for mid in ids:
        cached = _ANIME_TIME_CACHE.get(mid)
        if not cached or now - cached.get('at', 0) >= _ANIME_TIME_TTL:
            missing.append(mid)
    # AniList accepts up to 50 IDs per Page request. No sign-in is needed for public media metadata.
    for offset in range(0, len(missing), 50):
        batch = missing[offset:offset + 50]
        try:
            data = _al('query($ids:[Int]){Page(page:1,perPage:50){media(id_in:$ids,type:ANIME){id episodes duration}}}',
                       {'ids': [int(x) for x in batch]}, auth=False)
            found = {}
            for row in ((data.get('Page') or {}).get('media') or []):
                mid = str(row.get('id'))
                found[mid] = {'episodes': int(row.get('episodes') or 0),
                              'duration': float(row.get('duration') or 0), 'at': now}
            for mid in batch:
                if mid in found:
                    _ANIME_TIME_CACHE[mid] = found[mid]
        except Exception as e:
            LOG('media: AniList runtime lookup failed', e)
    total = 0
    known = 0
    for it in items:
        if it.get('type') != 'anime':
            continue
        mid = str((it.get('ids') or {}).get('anilist') or '')
        meta = _ANIME_TIME_CACHE.get(mid)
        if not meta or not meta.get('duration'):
            continue
        episodes = int(meta.get('episodes') or 0)
        watched = int((it.get('progress') or {}).get('cur') or 0)
        if it.get('status') == 'Completed' and watched <= 0:
            watched = episodes
        # A rewatch is an additional full viewing; the current progress is the active run.
        watched += int(it.get('rewatches') or 0) * episodes
        total += round(watched * meta['duration'])
        known += 1
    return {'minutes': total, 'titles': known}


def statistics():
    items = [i for i in lib()['items'] if i.get('type') in VISIBLE_TYPES]
    rated = [i['rating'] for i in items if i['rating'] is not None]
    genres = {}
    for it in items:
        for g in it.get('genres') or []:
            genres[g] = genres.get(g, 0) + 1
    status_counts = {g['label']: sum(1 for i in items if i['status'] in g['statuses']) for g in (
        {'label': 'Completed', 'statuses': ('Completed', 'Watched')},
        {'label': 'Watching', 'statuses': ('Watching', 'Reading')},
        {'label': 'Planning', 'statuses': ('Plan to Watch', 'Plan to Read')},
        {'label': 'Paused', 'statuses': ('On Hold',)}, {'label': 'Dropped', 'statuses': ('Dropped',)})}
    score_bins = {'0–2': 0, '2–4': 0, '4–6': 0, '6–8': 0, '8–10': 0}
    for score in rated:
        key = '8–10' if score >= 8 else '6–8' if score >= 6 else '4–6' if score >= 4 else '2–4' if score >= 2 else '0–2'
        score_bins[key] += 1
    anime_time = _anime_runtime_estimate(items)
    manual_time = sum(int(i.get('time_spent_minutes') or 0) for i in items if i.get('type') != 'anime')
    # For AniList-linked anime, calculated runtime replaces the old manually-entered estimate.
    manual_time += sum(int(i.get('time_spent_minutes') or 0) for i in items
                       if i.get('type') == 'anime' and not (i.get('ids') or {}).get('anilist'))
    total_time = manual_time + anime_time['minutes']
    return {'total': len(items), 'by_type': {t: sum(1 for i in items if i['type'] == t) for t in VISIBLE_TYPES},
            'by_status': status_counts, 'favorites': sum(1 for i in items if i.get('favorite')),
            'rated': len(rated), 'average_rating': round(sum(rated) / len(rated), 2) if rated else None,
            'score_distribution': score_bins, 'time_spent_minutes': total_time,
            'estimated_anime_minutes': anime_time['minutes'], 'estimated_anime_titles': anime_time['titles'],
            'tier_counts': {t: sum(1 for i in items if i.get('tier') == t) for t in ('S','A','B','C','D','F')},
            'rewatches': sum(int(i.get('rewatches') or 0) for i in items),
            'progress': {'episodes': sum(i['progress']['cur'] for i in items if i['progress']['unit'] == 'episodes'),
                         'chapters': sum(i['progress']['cur'] for i in items if i['progress']['unit'] == 'chapters')},
            'top_genres': sorted([{'name': k, 'count': v} for k, v in genres.items()], key=lambda x: (-x['count'], x['name']))[:10]}


def activity_calendar(month=None):
    month = month or time.strftime('%Y-%m')
    events = [e for e in lib().setdefault('activity', []) if str(e.get('date', '')).startswith(month)]
    counts = {}
    for e in events:
        day = e.get('date', '')[-2:]
        if day.isdigit(): counts[day] = counts.get(day, 0) + 1
    return {'month': month, 'days': counts, 'events': sorted(events, key=lambda e: e.get('at', ''), reverse=True)}


def seasonal_anime(year=None, season=None):
    year = int(year or time.localtime().tm_year)
    if season not in ('WINTER', 'SPRING', 'SUMMER', 'FALL'):
        m = time.localtime().tm_mon
        season = 'WINTER' if m in (1, 2, 3) else 'SPRING' if m in (4, 5, 6) else 'SUMMER' if m in (7, 8, 9) else 'FALL'
    q = 'query($season:MediaSeason,$year:Int){Page(page:1,perPage:50){media(type:ANIME,season:$season,seasonYear:$year,format_in:[TV,TV_SHORT],sort:POPULARITY_DESC){%s}}}' % _AL_ANIME
    data = _al(q, {'season': season, 'year': year}, auth=False)
    items = [_al_media_item(x) for x in ((data.get('Page') or {}).get('media') or [])]
    return {'year': year, 'season': season, 'items': items,
            'livechart_url': 'https://www.livechart.me/%s-%s/tv' % (season.lower(), year)}


def recommendations():
    items = [i for i in lib()['items'] if i.get('type') in AL_TYPES and i.get('ids', {}).get('anilist')]
    if not items:
        return {'items': [], 'note': 'Add or sync an anime or manga with AniList first.'}
    owned = {str(i.get('ids', {}).get('anilist')) for i in lib()['items']}
    seeds = sorted(items, key=lambda i: (not i.get('favorite'), -(i.get('rating') or 0)))[:4]
    found = {}
    for seed in seeds:
        is_manga = seed['type'] != 'anime'
        frag = _AL_MANGA if is_manga else _AL_ANIME
        q = 'query($id:Int){Media(id:$id){recommendations(perPage:12,sort:RATING_DESC){nodes{mediaRecommendation{%s}}}}}' % frag
        data = _al(q, {'id': int(seed['ids']['anilist'])}, auth=False)
        recs = (((data.get('Media') or {}).get('recommendations') or {}).get('nodes') or [])
        for node in recs:
            media = node.get('mediaRecommendation') or {}
            if not media.get('id') or str(media['id']) in owned:
                continue
            item = _al_media_item(media)
            found[str(media['id'])] = item
    return {'items': list(found.values())[:30], 'note': 'Based on recommendations for titles in your library.'}


def bulk_update(ids, fields):
    if not isinstance(ids, list) or not ids:
        raise ValueError('Select at least one title')
    if not isinstance(fields, dict) or not fields:
        raise ValueError('Choose at least one change')
    allowed = {'status', 'rating', 'favorite', 'tier', 'franchise'}
    clean = {k: v for k, v in fields.items() if k in allowed}
    if not clean:
        raise ValueError('No supported bulk fields were provided')
    results = []
    for iid in list(dict.fromkeys(_clip(x, 24) for x in ids))[:500]:
        try:
            it = next((x for x in lib()['items'] if x.get('id') == iid), None)
            if not it:
                continue
            fields_for_item = dict(clean)
            # Shared status labels are translated to the wording used by each media type.
            requested = fields_for_item.get('status')
            if requested:
                if requested == 'Completed':
                    fields_for_item['status'] = 'Watched' if it['type'] == 'movie' else 'Completed'
                elif requested == 'Watching':
                    fields_for_item['status'] = 'Reading' if it['type'] in ('manga', 'manhwa', 'manhua') else 'Watching'
                elif requested == 'Planning':
                    fields_for_item['status'] = 'Plan to Read' if it['type'] in ('manga', 'manhwa', 'manhua') else 'Plan to Watch'
                elif requested == 'Paused' and 'On Hold' not in STATUS[it['type']]:
                    fields_for_item.pop('status', None)
                elif requested == 'Dropped' and 'Dropped' not in STATUS[it['type']]:
                    fields_for_item.pop('status', None)
            if fields_for_item:
                results.append(update_item(iid, fields_for_item))
        except ValueError:
            continue
    return {'updated': len(results), 'items': results}


def similar_items(iid):
    items = [i for i in lib()['items'] if i.get('type') in VISIBLE_TYPES]
    source = next((i for i in items if i.get('id') == iid), None)
    if not source:
        raise ValueError('That title no longer exists')
    source_genres = {str(g).casefold() for g in source.get('genres', [])}
    out = []
    for it in items:
        if it['id'] == iid:
            continue
        shared = source_genres & {str(g).casefold() for g in it.get('genres', [])}
        same_creator = bool(source.get('creator') and norm(source['creator']) == norm(it.get('creator', '')))
        same_franchise = bool(source.get('franchise') and norm(source['franchise']) == norm(it.get('franchise', '')))
        compatible = it['type'] == source['type'] or (it['type'] in ('anime','manga','manhwa','manhua') and source['type'] in ('anime','manga','manhwa','manhua'))
        score = len(shared) * 3 + (4 if same_creator else 0) + (8 if same_franchise else 0) + (1 if compatible else 0)
        if score:
            out.append((score, it))
    out.sort(key=lambda x: (-x[0], -(x[1].get('rating') or 0), x[1]['title'].casefold()))
    return {'source': source, 'items': [dict(it, similarity=score) for score, it in out[:20]]}


def franchise_items(franchise):
    key = norm(franchise)
    if not key:
        raise ValueError('This title has no franchise name yet')
    items = [i for i in lib()['items'] if i.get('type') in VISIBLE_TYPES and norm(i.get('franchise', '')) == key]
    items.sort(key=lambda i: (i.get('year') is None, i.get('year') or 9999, i['title'].casefold()))
    return {'franchise': franchise, 'items': items}


def tier_list():
    items = [i for i in lib()['items'] if i.get('type') in VISIBLE_TYPES and i.get('tier') in ('S','A','B','C','D','F')]
    items.sort(key=lambda i: (('S','A','B','C','D','F').index(i['tier']), i['title'].casefold()))
    return {'tiers': {t: [i for i in items if i['tier'] == t] for t in ('S','A','B','C','D','F')}}


def yearly_recap(year=None):
    year = int(year or time.localtime().tm_year)
    if year < 2000 or year > 2200:
        raise ValueError('Choose a valid year')
    events = [e for e in lib().setdefault('activity', []) if str(e.get('date', '')).startswith(str(year) + '-')]
    counts, titles, months, types = {}, {}, {}, {}
    for e in events:
        action = e.get('action', 'other')
        counts[action] = counts.get(action, 0) + 1
        title = e.get('title') or 'Unknown'
        titles[title] = titles.get(title, 0) + 1
        month = str(e.get('date', ''))[5:7]
        if month.isdigit():
            months[month] = months.get(month, 0) + 1
        typ = e.get('type') or 'other'
        types[typ] = types.get(typ, 0) + 1
    return {'year': year, 'events': len(events), 'actions': counts,
            'added': counts.get('added', 0), 'completed': sum(1 for e in events if e.get('action') == 'status' and ('Completed' in e.get('detail','') or 'Watched' in e.get('detail',''))),
            'rewatches': counts.get('rewatch', 0), 'rated': counts.get('rated', 0),
            'minutes': sum(int(e.get('minutes') or 0) for e in events), 'by_month': months, 'by_type': types,
            'most_active_titles': sorted([{'title': k, 'events': v} for k,v in titles.items()], key=lambda x: (-x['events'], x['title']))[:10]}


def character_database():
    out = []
    for it in lib()['items']:
        if it.get('type') not in VISIBLE_TYPES:
            continue
        for name in it.get('characters', []):
            out.append({'name': name, 'item_id': it['id'], 'title': it['title'], 'type': it['type'], 'cover': it.get('cover', '')})
    out.sort(key=lambda x: (x['name'].casefold(), x['title'].casefold()))
    return {'characters': out}


# ================================================================== backup / restore
def export_backup():
    return {'app': 'nexus-media', 'v': 2, 'exported': now_iso(),
            'items': [dict(i, sync={}) for i in lib()['items']],
            'custom_lists': lib().get('custom_lists', []), 'activity': lib().get('activity', [])}  # sync links are rebuilt on the next sync


def import_backup(data, mode='merge'):
    if not isinstance(data, dict) or not isinstance(data.get('items'), list):
        raise ValueError('That is not a NEXUS media backup file')
    rep = {'added': 0, 'updated': 0, 'skipped': 0, 'invalid': 0}
    with LOCK:
        if lib()['items']:
            try:
                shutil.copyfile(_path('media_library.json'), _path('media_library.before-import.json'))
            except OSError:
                pass
        if mode == 'replace':
            lib()['items'] = []
            lib()['custom_lists'] = list(data.get('custom_lists') or [])
            lib()['activity'] = list(data.get('activity') or [])
        for d in data['items']:
            try:
                new = clean_item(d, keep_id=True)
            except (ValueError, AttributeError, TypeError):
                rep['invalid'] += 1
                continue
            cur = find_dup(new)
            if not cur:
                if any(x['id'] == new['id'] for x in lib()['items']):
                    new['id'] = uuid.uuid4().hex[:12]
                lib()['items'].append(new)
                rep['added'] += 1
            elif new['updated'] > cur['updated']:       # same item in both: the newer edit wins
                keep = {'id': cur['id'], 'added': cur['added'], 'sync': cur['sync']}
                cur.update(new)
                cur.update(keep)
                rep['updated'] += 1
            else:
                rep['skipped'] += 1
        if mode != 'replace':
            known_lists = {x.get('id') for x in lib().setdefault('custom_lists', [])}
            lib()['custom_lists'].extend(x for x in (data.get('custom_lists') or []) if x.get('id') not in known_lists)
            known_events = {x.get('id') for x in lib().setdefault('activity', [])}
            lib()['activity'].extend(x for x in (data.get('activity') or []) if x.get('id') not in known_events)
            lib()['activity'] = lib()['activity'][-5000:]
        save_lib()
    return rep


# ================================================================== jobs (long work runs in the background)
JOBS = {}


def start_job(kind, fn):
    jid = uuid.uuid4().hex[:8]
    job = {'id': jid, 'kind': kind, 'state': 'running', 'done': 0, 'total': 0, 'report': None, 'error': None}
    JOBS[jid] = job
    for k in list(JOBS):                      # keep the list short
        if len(JOBS) > 12 and JOBS[k]['state'] != 'running' and k != jid:
            JOBS.pop(k, None)

    def run():
        try:
            job['report'] = fn(job)
            job['state'] = 'done'
        except ApiError as e:
            job['error'], job['state'] = str(e), 'error'
        except Exception as e:
            LOG('media job failed', kind, repr(e))
            job['error'], job['state'] = 'Something went wrong: %s' % e, 'error'
    threading.Thread(target=run, daemon=True).start()
    return job


# ================================================================== AniList
AL_URL = 'https://graphql.anilist.co'
AL_ORDER = ['PLANNING', 'CURRENT', 'COMPLETED', 'PAUSED', 'DROPPED']      # same order as every AniList-synced status list above


def al_status_local(t, s):
    s = 'CURRENT' if s == 'REPEATING' else s
    return STATUS[t][AL_ORDER.index(s)] if s in AL_ORDER else STATUS[t][0]


def al_status_remote(t, label):
    lst = STATUS[t]
    return AL_ORDER[lst.index(label)] if label in lst else 'PLANNING'


SYNC_LOCK = threading.Lock()


def _al(query_, variables=None, auth=True):
    h = {}
    tok = secret_get('anilist_token') if auth else ''
    if tok:
        h['Authorization'] = 'Bearer ' + tok
    try:
        res = _http('POST', AL_URL, h, body={'query': query_, 'variables': variables or {}})
    except ApiError as e:
        if e.status == 401 and auth:
            _al_expired()
        raise
    if res.get('errors'):
        e = res['errors'][0]
        st = e.get('status') or 400
        if st == 401 and auth:
            _al_expired()
        raise ApiError(st, e.get('message') or 'AniList error')
    return res.get('data') or {}


def _al_expired():
    c = config()
    if c['anilist_auth'] != 'expired':
        c['anilist_auth'] = 'expired'
        save_config()


_AL_BASE = 'id type title{romaji english native} description(asHtml:false) genres countryOfOrigin siteUrl format coverImage{large} startDate{year}'
_AL_ANIME = _AL_BASE + ' episodes seasonYear studios(isMain:true){nodes{name}}'
_AL_MANGA = _AL_BASE + ' chapters volumes staff(perPage:3,sort:RELEVANCE){edges{node{name{full}}}}'


def _al_media_item(m):
    """AniList media -> library entry. Manga is split by country: Korea = manhwa, China/Taiwan = manhua, else manga."""
    t = m.get('title') or {}
    title = t.get('english') or t.get('romaji') or t.get('native') or '?'
    if m.get('type') == 'MANGA':
        c = (m.get('countryOfOrigin') or 'JP').upper()
        typ = 'manhwa' if c == 'KR' else 'manhua' if c in ('CN', 'TW') else 'manga'
        names = [e['node']['name']['full'] for e in ((m.get('staff') or {}).get('edges') or []) if e.get('node')]
        creator, total, year = ', '.join(names[:2]), m.get('chapters') or 0, (m.get('startDate') or {}).get('year')
        url = m.get('siteUrl') or 'https://anilist.co/manga/%s' % m.get('id')
    else:
        typ = 'anime'
        studios = ((m.get('studios') or {}).get('nodes') or [])
        creator, total = studios[0]['name'] if studios else '', m.get('episodes') or 0
        year = m.get('seasonYear') or (m.get('startDate') or {}).get('year')
        url = m.get('siteUrl') or 'https://anilist.co/anime/%s' % m.get('id')
    return {'type': typ, 'kind': (m.get('format') or '').lower(), 'title': title, 'cover': (m.get('coverImage') or {}).get('large') or '',
            'creator': creator, 'year': year, 'description': _strip_html(m.get('description')), 'genres': m.get('genres') or [],
            'source': 'anilist', 'url': url, 'ids': {'anilist': m.get('id')}, 'progress': {'cur': 0, 'total': total}}


def al_search(q, kind='anime'):
    mt, frag = ('MANGA', _AL_MANGA) if kind == 'manga' else ('ANIME', _AL_ANIME)
    d = _al('query($q:String){Page(page:1,perPage:12){media(search:$q,type:%s,sort:SEARCH_MATCH){%s}}}' % (mt, frag), {'q': q}, auth=False)
    return [_al_media_item(m) for m in (d.get('Page') or {}).get('media') or []]


def al_viewer():
    d = _al('query{Viewer{id name siteUrl avatar{medium} mediaListOptions{scoreFormat}}}')
    v = d.get('Viewer') or {}
    if not v.get('id'):
        raise ApiError(401, 'AniList did not accept that token')
    return v


def score_to_remote(r, fmt):
    if not r:
        return 0
    if fmt == 'POINT_100':
        return int(round(r * 10))
    if fmt == 'POINT_10':
        return int(round(r))
    if fmt == 'POINT_5':
        return int(round(r / 2))
    if fmt == 'POINT_3':
        return 3 if r >= 7 else 2 if r >= 4 else 1
    return round(r, 1)


def score_from_remote(s, fmt):
    if not s:
        return None
    if fmt == 'POINT_100':
        return round(s / 10, 1)
    if fmt == 'POINT_5':
        return float(s * 2)
    if fmt == 'POINT_3':
        return {1: 3.0, 2: 6.0, 3: 9.0}.get(int(s), 6.0)
    return round(float(s), 1)


def _l_vals(it, fmt):
    return {'status': al_status_remote(it['type'], it['status']), 'progress': int(it['progress']['cur']),
            'score': score_to_remote(it['rating'], fmt), 'notes': it['notes'] or ''}


def _r_vals(e):
    st = 'CURRENT' if e.get('status') == 'REPEATING' else e.get('status') or 'PLANNING'
    return {'status': st, 'progress': int(e.get('progress') or 0), 'score': e.get('score') or 0, 'notes': e.get('notes') or ''}


def _apply_remote(it, rv, fmt, fields=SYNC_FIELDS):
    if 'status' in fields:
        it['status'] = al_status_local(it['type'], rv['status'])
    if 'progress' in fields:
        it['progress']['cur'] = rv['progress'] if not it['progress']['total'] else min(rv['progress'], it['progress']['total'])
    if 'score' in fields:
        it['rating'] = score_from_remote(rv['score'], fmt)
    if 'notes' in fields:
        it['notes'] = rv['notes']


def _log_conflict(rep, it, f, lv, rv, winner):
    rep['conflicts'].append({'title': it['title'], 'field': f, 'here': lv, 'anilist': rv, 'kept': winner})


def _al_push(it, final):
    d = _al('mutation($m:Int,$st:MediaListStatus,$pr:Int,$sc:Float,$nt:String){SaveMediaListEntry(mediaId:$m,status:$st,progress:$pr,score:$sc,notes:$nt){id status progress score notes updatedAt}}',
            {'m': int(it['ids']['anilist']), 'st': final['status'], 'pr': final['progress'], 'sc': final['score'], 'nt': final['notes']})
    return d.get('SaveMediaListEntry') or {}


def _al_merge(it, e, fmt, rep):
    """Three-way merge of one anime (local value, AniList value, value at the last sync).
    A field changed on only one side follows that side; changed on both, the newer edit wins and the
    clash is reported. Returns True when something was written to AniList."""
    s = it['sync'].setdefault('anilist', {})
    base = s.get('base')
    lv = _l_vals(it, fmt)
    pulled = []
    if e is None:
        if base:                                   # it used to be on AniList and is gone now
            s.pop('entry', None)
            s.pop('base', None)
            s['dirty'] = False
            s['note'] = 'Removed on AniList; kept here (edit it to put it back)'
            rep['unlinked'] += 1
            return False
        final, push = dict(lv), True
    else:
        rv = _r_vals(e)
        s['entry'] = e.get('id')
        r_time, l_time = e.get('updatedAt') or 0, s.get('local_updated') or 0
        final, push = dict(lv), False
        for f in SYNC_FIELDS:
            if lv[f] == rv[f]:
                continue
            b = base.get(f) if base else object()          # no base yet (first link): treat as changed on both sides
            lc, rc = lv[f] != b, rv[f] != b
            if lc and not rc:
                push = True
            elif rc and not lc:
                final[f] = rv[f]
                pulled.append(f)
            else:
                winner = 'here' if l_time > r_time else 'AniList'
                _log_conflict(rep, it, f, lv[f], rv[f], winner)
                if winner == 'here':
                    push = True
                else:
                    final[f] = rv[f]
                    pulled.append(f)
        if not push:
            _apply_remote(it, rv, fmt, pulled)
            s.update({'base': rv, 'dirty': False, 'error': None, 'note': '', 'last': time.time(), 'remote_updated': r_time})
            if pulled:
                it['updated'] = now_iso()
                rep['pulled'] += 1
            return False
        _apply_remote(it, rv, fmt, pulled)
    r = _al_push(it, final)
    rv2 = _r_vals(r)
    adjusted = [f for f in SYNC_FIELDS if rv2[f] != final[f]]      # AniList may tweak things (finishing sets progress)
    _apply_remote(it, rv2, fmt, adjusted)
    s.update({'entry': r.get('id'), 'base': rv2, 'dirty': False, 'error': None, 'note': '', 'last': time.time(),
              'remote_updated': r.get('updatedAt') or 0})
    it['updated'] = now_iso()
    rep['pushed'] += 1
    time.sleep(AL_PACE)
    return True


def _al_collection(uid):
    out = {}
    for mt, frag in (('ANIME', _AL_ANIME), ('MANGA', _AL_MANGA)):
        d = _al('query($u:Int){MediaListCollection(userId:$u,type:%s){lists{entries{id status progress score notes updatedAt media{%s}}}}}' % (mt, frag), {'u': uid})
        for lst in ((d.get('MediaListCollection') or {}).get('lists') or []):
            for e in lst.get('entries') or []:
                out.setdefault((e.get('media') or {}).get('id'), e)
    return out


def anilist_sync(only=None, job=None):
    """Two-way sync of every linked anime (or just one). Returns a report."""
    if not secret_get('anilist_token'):
        raise ApiError(0, 'AniList is not connected yet (Connections tab)')
    c = config()
    if c['anilist_auth'] == 'expired':
        raise ApiError(401, 'Your AniList sign-in expired. Paste a new token in Connections.')
    if not SYNC_LOCK.acquire(blocking=False):
        raise ApiError(0, 'A sync is already running')
    rep = {'pulled': 0, 'pushed': 0, 'added': 0, 'unlinked': 0, 'conflicts': [], 'errors': [], 'at': now_iso(), 'full': not only}
    try:
        v = al_viewer()
        fmt = v['mediaListOptions']['scoreFormat'] if v.get('mediaListOptions') else c['anilist_score_format']
        c['anilist_score_format'] = fmt
        c['anilist_user'] = {'id': v['id'], 'name': v.get('name'), 'url': v.get('siteUrl'), 'avatar': (v.get('avatar') or {}).get('medium')}
        c['anilist_auth'] = 'ok'
        with LOCK:
            anime = [i for i in lib()['items'] if i['type'] in AL_TYPES and i['ids'].get('anilist')]
        if only:
            anime = [i for i in anime if i['id'] == only]
            coll = {}
            for i in anime:
                try:
                    d = _al('query($u:Int,$m:Int){MediaList(userId:$u,mediaId:$m){id status progress score notes updatedAt}}', {'u': v['id'], 'm': int(i['ids']['anilist'])})
                    coll[int(i['ids']['anilist'])] = d.get('MediaList')
                except ApiError as e:
                    if e.status != 404:
                        raise
        else:
            coll = _al_collection(v['id'])
        if job:
            job['total'] = len(anime) + (0 if only else len(coll))
        for i in anime:
            try:
                _al_merge(i, coll.get(int(i['ids']['anilist'])), fmt, rep)
                save_lib()
            except ApiError as e:
                if e.status == 401:
                    raise
                i['sync'].setdefault('anilist', {}).update({'error': str(e), 'dirty': True})
                rep['errors'].append('%s: %s' % (i['title'], e))
            if job:
                job['done'] += 1
        if not only:                               # things that exist on AniList but not here yet
            have = {int(i['ids']['anilist']) for i in anime}
            for mid, e in coll.items():
                if job:
                    job['done'] += 1
                if mid in have or not e:
                    continue
                d = _al_media_item(e['media'])
                rv = _r_vals(e)
                with LOCK:
                    dup = find_dup(d)
                    if dup and dup['type'] in AL_TYPES and not dup['ids'].get('anilist'):
                        dup['ids']['anilist'] = str(mid)     # a manual entry for the same show: link it
                        _al_merge(dup, e, fmt, rep)
                    elif not dup:
                        it = clean_item(d)
                        _apply_remote(it, rv, fmt)
                        it['sync']['anilist'] = {'entry': e['id'], 'base': rv, 'dirty': False, 'last': time.time(), 'remote_updated': e.get('updatedAt') or 0}
                        lib()['items'].append(it)
                        rep['added'] += 1
                    save_lib()
        if not only:
            c['last_sync'] = rep['at']
            c['last_report'] = rep
        save_config()
        if rep['conflicts'] or rep['errors']:
            with LOCK:
                lib()['log'] = ([{'t': rep['at'], 'conflicts': rep['conflicts'][:20], 'errors': rep['errors'][:20]}] + lib()['log'])[:30]
                save_lib()
        return rep
    except ApiError as e:
        if e.status == 401:
            _al_expired()
            raise ApiError(401, 'Your AniList sign-in expired. Paste a new token in Connections.')
        raise
    finally:
        SYNC_LOCK.release()


def on_local_edit(it):
    """Push an edited anime straight away. If AniList can't be reached the entry stays marked 'pending'."""
    c = config()
    if not secret_get('anilist_token') or c['anilist_auth'] == 'expired':
        return
    try:
        anilist_sync(only=it['id'])
    except ApiError as e:
        s = it['sync'].setdefault('anilist', {})
        s.update({'dirty': True, 'error': str(e)})
        with LOCK:
            save_lib()


def anilist_connect(token):
    token = (token or '').strip()
    if len(token) < 20:
        raise ValueError('That does not look like an AniList token')
    secret_set('anilist_token', token)
    c = config()
    try:
        v = al_viewer()
    except ApiError as e:
        secret_set('anilist_token', '')
        raise ApiError(e.status, 'AniList rejected that token (%s)' % e)
    c.update({'anilist_auth': 'ok', 'anilist_token_at': time.time(),
              'anilist_score_format': (v.get('mediaListOptions') or {}).get('scoreFormat') or 'POINT_10_DECIMAL',
              'anilist_user': {'id': v['id'], 'name': v.get('name'), 'url': v.get('siteUrl'), 'avatar': (v.get('avatar') or {}).get('medium')}})
    save_config()
    return c['anilist_user']


# ================================================================== TMDB
TM = 'https://api.themoviedb.org/3'
TM_IMG = 'https://image.tmdb.org/t/p/w342'
_GENRES = {}


def tm_get(path, params=None):
    key = secret_get('tmdb_key')
    if not key:
        raise ApiError(0, 'Add your TMDB key first (Connections tab)')
    params = dict(params or {})
    h = {}
    if len(key) > 40:                              # the long "API Read Access Token"
        h['Authorization'] = 'Bearer ' + key
    else:
        params['api_key'] = key
    return _http('GET', TM + path + ('?' + urllib.parse.urlencode(params) if params else ''), h)


def _tm_genres(mt):
    if mt not in _GENRES:
        try:
            _GENRES[mt] = {g['id']: g['name'] for g in tm_get('/genre/%s/list' % mt).get('genres', [])}
        except ApiError:
            return {}
    return _GENRES[mt]


def _tm_norm(r, mt):
    date = r.get('release_date') or r.get('first_air_date') or ''
    gm = _tm_genres(mt)
    return {'type': mt, 'kind': mt, 'title': r.get('title') or r.get('name') or '?', 'year': _year(date),
            'cover': (TM_IMG + r['poster_path']) if r.get('poster_path') else '', 'description': r.get('overview') or '',
            'genres': [gm[g] for g in r.get('genre_ids') or [] if g in gm] or [g.get('name') for g in r.get('genres') or []],
            'source': 'tmdb', 'url': 'https://www.themoviedb.org/%s/%s' % (mt, r.get('id')),
            'ids': {('tmdb_movie' if mt == 'movie' else 'tmdb_tv'): r.get('id')},
            'extra': {'tmdb_rating': round(r.get('vote_average') or 0, 1)}}


def tm_search(q):
    d = tm_get('/search/multi', {'query': q, 'include_adult': 'false', 'page': 1})
    return [_tm_norm(r, r['media_type']) for r in d.get('results', []) if r.get('media_type') in ('movie', 'tv')][:20]


def tm_enrich(d):
    """Add director/creator, IMDb ID, episode count and genre names to a search result."""
    mt = d['type']
    tid = (d.get('ids') or {}).get('tmdb_movie' if mt == 'movie' else 'tmdb_tv')
    if not tid:
        return d
    r = tm_get('/%s/%s' % (mt, tid), {'append_to_response': 'external_ids,credits'})
    d = dict(d)
    ids = dict(d.get('ids') or {})
    imdb = r.get('imdb_id') or (r.get('external_ids') or {}).get('imdb_id')
    if imdb:
        ids['imdb'] = imdb
    d['ids'] = ids
    if mt == 'movie':
        crew = [p['name'] for p in (r.get('credits') or {}).get('crew', []) if p.get('job') == 'Director']
        d['creator'] = ', '.join(crew[:3])
    else:
        d['creator'] = ', '.join(p['name'] for p in (r.get('created_by') or [])[:3])
        d['progress'] = {'cur': 0, 'total': r.get('number_of_episodes') or 0}
    if r.get('genres'):
        d['genres'] = [g['name'] for g in r['genres']]
    if r.get('overview'):
        d['description'] = r['overview']
    return d


def tm_find_imdb(tt):
    d = tm_get('/find/%s' % tt, {'external_source': 'imdb_id'})
    for mt, key in (('movie', 'movie_results'), ('tv', 'tv_results')):
        if d.get(key):
            return _tm_norm(d[key][0], mt)
    return None


# ================================================================== IMDb (no account API exists: CSV import only)
def _imdb_type(s):
    s = re.sub(r'[^a-z]', '', (s or '').lower())
    if s in ('movie', 'tvmovie', 'short', 'tvshort', 'video', 'documentary', 'tvspecial', 'shortfilm'):
        return 'movie'
    if s in ('tvseries', 'tvminiseries'):
        return 'tv'
    return None                                  # episodes, games, podcasts ... are not handled


def parse_imdb_csv(text):
    text = (text or '').lstrip('\ufeff')
    rd = csv.DictReader(io.StringIO(text))
    rows = []
    for raw in rd:
        r = {(k or '').strip().lower(): (v or '').strip() for k, v in raw.items()}
        const = r.get('const') or ''
        if not re.match(r'^tt\d+$', const):
            m = re.search(r'/title/(tt\d+)', r.get('url', ''))
            const = m.group(1) if m else ''
        if not const:
            continue
        rows.append({'const': const, 'title': r.get('title') or r.get('original title') or const, 'year': _year(r.get('year')),
                     'type': _imdb_type(r.get('title type')), 'rating': _num(r.get('your rating'), 0, 10) if r.get('your rating') else None,
                     'directors': r.get('directors', ''), 'genres': [g.strip() for g in r.get('genres', '').split(',') if g.strip()],
                     'imdb_rating': r.get('imdb rating', ''), 'rated_on': r.get('date rated', '')})
    return rows


def imdb_import(text, mode='auto', overwrite=False, tv_status='Completed', job=None):
    rows = parse_imdb_csv(text)
    if not rows:
        raise ValueError('No IMDb titles found. Use the CSV from IMDb: "Your ratings" or your Watchlist, then Export.')

    rated = any(r['rating'] is not None for r in rows)
    unrated = any(r['rating'] is None for r in rows)

    if mode == 'auto':
        mode = 'mixed' if rated and unrated else ('ratings' if rated else 'watchlist')

    have_tmdb = bool(secret_get('tmdb_key'))
    rep = {
        'mode': mode, 'rows': len(rows), 'added': 0, 'updated': 0,
        'skipped': 0, 'unsupported': 0, 'not_enriched': 0, 'tmdb': have_tmdb
    }

    if job:
        job['total'] = len(rows)

    for r in rows:
        if job:
            job['done'] += 1

        if not r['type']:
            rep['unsupported'] += 1
            continue

        has_rating = r['rating'] is not None
        row_status = (
            'Watched' if r['type'] == 'movie'
            else (tv_status if tv_status in STATUS['tv'] else 'Completed')
        ) if has_rating else 'Plan to Watch'

        d = None

        if have_tmdb:
            try:
                d = tm_find_imdb(r['const'])
            except ApiError as e:
                if e.status == 401:
                    have_tmdb = False
                LOG('media: TMDB lookup failed for', r['const'], e)

        if d and d['type'] == 'tv':
            try:
                d = tm_enrich(d)
            except ApiError as e:
                LOG('media: TMDB details failed for', r['const'], e)

        if not d:
            rep['not_enriched'] += 1
            d = {
                'type': r['type'],
                'title': r['title'],
                'year': r['year'],
                'genres': r['genres'],
                'creator': r['directors'],
                'ids': {}
            }

        d = dict(d)
        d['type'] = r['type'] if not d.get('ids') else d['type']
        d['ids'] = dict(d.get('ids') or {}, imdb=r['const'])
        d['url'] = d.get('url') or 'https://www.imdb.com/title/%s/' % r['const']
        d['source'] = d.get('source') or 'imdb'

        if not d.get('creator'):
            d['creator'] = r['directors']

        d['status'] = row_status
        d['rating'] = r['rating']

        d['extra'] = dict(
            d.get('extra') or {},
            **({'imdb_rating': r['imdb_rating']} if r['imdb_rating'] else {})
        )

        if r['rated_on']:
            d['extra']['rated_on'] = r['rated_on']

        pr = d.get('progress') or {}

        if d['type'] == 'tv' and d['status'] == 'Completed' and pr.get('total'):
            d['progress'] = {'cur': pr['total'], 'total': pr['total']}

        with LOCK:
            cur = find_dup(d)

            if cur:
                changed = False

                # Fill missing metadata from TMDB.
                for field in ('cover', 'description', 'creator', 'year'):
                    if not cur.get(field) and d.get(field):
                        cur[field] = d[field]
                        changed = True

                if not cur.get('genres') and d.get('genres'):
                    cur['genres'] = d['genres']
                    changed = True

                # Preserve existing IDs while adding missing ones.
                cur.setdefault('ids', {})
                for key, value in (d.get('ids') or {}).items():
                    if value and not cur['ids'].get(key):
                        cur['ids'][key] = value
                        changed = True

                # Update IMDb rating only when appropriate.
                if has_rating and d.get('rating') is not None:
                    if (overwrite or cur['rating'] is None) and cur['rating'] != d['rating']:
                        cur['rating'] = d['rating']
                        changed = True

                # Only update status when appropriate.
                if (overwrite or cur['status'] == STATUS[cur['type']][0]):
                    if cur['status'] != d['status'] and d['status'] in STATUS[cur['type']]:
                        cur['status'] = d['status']
                        changed = True

                if changed:
                    cur['updated'] = now_iso()
                    rep['updated'] += 1
                else:
                    rep['skipped'] += 1

            else:
                lib()['items'].append(clean_item(d))
                rep['added'] += 1

        if job and job['done'] % 25 == 0:
            with LOCK:
                save_lib()

    with LOCK:
        save_lib()

    return rep

def imdb_lookup(q):
    """IMDb cannot be searched (no API), but any IMDb link or tt-ID can be resolved through TMDB."""
    m = re.search(r'tt\d{6,10}', q or '')
    if not m:
        raise ValueError('Paste an IMDb link or an ID like tt0903747')
    d = tm_find_imdb(m.group(0))
    if not d:
        raise ApiError(0, 'TMDB does not know %s (yet)' % m.group(0))
    d['ids']['imdb'] = m.group(0)
    return [d]


def imdb_export_csv():
    out = io.StringIO()
    w = csv.writer(out)
    w.writerow(['Const', 'Your Rating', 'Status', 'Title', 'Title Type', 'Year', 'Directors', 'Genres', 'URL'])
    for i in lib()['items']:
        if i['type'] in ('movie', 'tv'):
            tt = i['ids'].get('imdb', '')
            w.writerow([tt, i['rating'] or '', i['status'], i['title'], 'Movie' if i['type'] == 'movie' else 'TV Series', i['year'] or '',
                        i['creator'], ', '.join(i['genres']), 'https://www.imdb.com/title/%s/' % tt if tt else i['url']])
    return out.getvalue()


# ================================================================== cover cache (the page can't always load remote images)
IMG_HOSTS = ('tmdb.org', 'anilist.co', 'imdb.com', 'media-amazon.com')


def cover(url):
    u = urllib.parse.urlparse(url or '')
    if u.scheme != 'https' or not any(u.hostname == h or (u.hostname or '').endswith('.' + h) for h in IMG_HOSTS):
        return None
    key = hashlib.sha1(url.encode()).hexdigest()
    p = os.path.join(DATA, 'media_img', key)
    try:
        with open(p, 'rb') as f:
            data = f.read()
        ctype = 'image/jpeg'
        if os.path.exists(p + '.type'):
            with open(p + '.type') as f:
                ctype = f.read().strip() or ctype
        return data, ctype
    except OSError:
        pass
    data, ctype = _http('GET', url, {'Accept': 'image/*'}, raw=True, timeout=15, retries=1)
    if len(data) > 6_000_000 or not ctype.startswith('image/'):
        return None
    os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p, 'wb') as f:
        f.write(data)
    with open(p + '.type', 'w') as f:
        f.write(ctype)
    return data, ctype


# ================================================================== status / capabilities / tests
def _caps():
    c = config()
    al_ok = bool(secret_get('anilist_token')) and c['anilist_auth'] == 'ok'
    return {
        'anilist': [
            ['Search anime, manga, manhwa and manhua (covers, genres, chapters or episodes, year)', 'works', 'No account needed'],
            ['Sign in', 'setup' if not al_ok else 'works', 'Create an AniList API client, then paste the token it gives you (tokens last 1 year, no auto-renewal)'],
            ['Sync status, episode / chapter progress, score and notes both ways', 'setup' if not al_ok else 'works', 'Needs the sign-in above. Scores are converted to your AniList score format. Volumes are not synced'],
            ['Pull your whole anime and manga lists into NEXUS', 'setup' if not al_ok else 'works', 'Needs the sign-in above'],
        ],
        'tmdb': [
            ['Search movies and TV, posters, genres, ratings', 'setup' if not secret_get('tmdb_key') else 'works', 'Needs a free TMDB API key'],
            ['IMDb link and ID for saved titles', 'setup' if not secret_get('tmdb_key') else 'works', 'Looked up through TMDB when you save a title'],
        ],
        'imdb': [
            ['Add any movie or series from an IMDb link or ID', 'works', 'Looked up through TMDB (needs a TMDB key). IMDb itself cannot be searched'],
            ['Links to IMDb pages and IMDb IDs', 'works', 'Comes from TMDB (needs a TMDB key)'],
            ['Import your movie and series ratings and watchlist (IMDb CSV export)', 'works', 'IMDb lets you export both as CSV from the website; series also get their episode counts through TMDB'],
            ['Sign in with your IMDb account', 'no', 'IMDb has no sign-in API for personal accounts'],
            ['Send ratings, watchlist or watched status back to IMDb', 'no', 'No official way exists. Scraping with your cookies would break IMDb\'s terms and stop working without notice, so it is not built'],
            ['Official IMDb API', 'no', 'A paid business data licence (AWS Data Exchange) for title data only, nothing about your account'],
        ],
    }


def status():
    c = config()
    u = c.get('anilist_user') or {}
    age = (time.time() - c['anilist_token_at']) / 86400 if c.get('anilist_token_at') else 0
    return {
        'anilist': {'client_id': c['anilist_client_id'], 'connected': bool(secret_get('anilist_token')) and c['anilist_auth'] != 'none',
                    'auth': c['anilist_auth'], 'user': u.get('name'), 'url': u.get('url'), 'token_age_days': int(age),
                    'token_warn': age > 330, 'score_format': c['anilist_score_format']},
        'tmdb': {'configured': bool(secret_get('tmdb_key'))},
        'autosync': c['autosync'], 'interval': c['interval'], 'last_sync': c['last_sync'], 'last_report': c['last_report'],
        'log': lib()['log'][:5], 'caps': _caps(),
        'pending': sum(1 for i in lib()['items'] if (i['sync'].get('anilist') or {}).get('dirty')),
        'secure_store': 'Windows DPAPI' if os.name == 'nt' else 'file permissions only (not Windows)',
    }


def test_service(name):
    """A real call, so you can see whether a connection works."""
    if name == 'anilist':
        r, rm = al_search('Cowboy Bebop'), al_search('Solo Leveling', 'manga')
        if not r or not rm:
            raise ApiError(0, 'AniList answered but found nothing')
        out = 'Anime and manga search work (%d + %d results).' % (len(r), len(rm))
        if secret_get('anilist_token'):
            v = al_viewer()
            out += ' Signed in as %s, score format %s.' % (v.get('name'), (v.get('mediaListOptions') or {}).get('scoreFormat'))
        else:
            out += ' Not signed in yet.'
        return out
    if name == 'tmdb':
        r = tm_search('Spirited Away')
        return 'Works (%d results, first: %s).' % (len(r), r[0]['title'] if r else '-')
    raise ValueError('Unknown service')


# ================================================================== background auto-sync
_BG = {'started': False}


def start_background():
    if _BG['started']:
        return
    _BG['started'] = True

    def loop():
        last = time.time()
        while True:
            time.sleep(30)
            try:
                c = config()
                if c['autosync'] and c['anilist_auth'] == 'ok' and time.time() - last >= max(5, int(c['interval'])) * 60:
                    last = time.time()
                    anilist_sync()
            except Exception as e:
                LOG('media auto-sync:', e)
    threading.Thread(target=loop, daemon=True).start()


# ================================================================== HTTP routes (called from spotify_now.py)
def handle(method, p, q, body, json_out, send):
    r = p[len('/api/spotify/media/'):].strip('/')
    g = lambda k, d='': (q.get(k) or [d])[0] if isinstance(q, dict) else d
    body = body if isinstance(body, dict) else {}
    try:
        if method == 'GET':
            if r == 'status':
                return json_out(status())
            if r == 'library':
                filters = {k: g(k) for k in ('genre', 'year_from', 'year_to', 'rating_min', 'favorites')}
                return json_out(query(g('q'), g('type', 'all'), g('status', 'all'), g('sort', 'recent'), filters))
            if r == 'stats':
                return json_out(statistics())
            if r == 'activity':
                return json_out(activity_calendar(g('month')))
            if r == 'custom_lists':
                return json_out({'lists': custom_lists_get()})
            if r == 'custom_list':
                row = next((x for x in custom_lists_get() if x.get('id') == g('id')), None)
                if not row: return json_out({'error': 'Custom list not found'}, 404)
                ids = set(row.get('items') or [])
                return json_out({'list': row, 'items': [i for i in query()['items'] if i['id'] in ids]})
            if r == 'random':
                it = random_pick(g('group', 'all'), g('type', 'all'), g('genre'))
                return json_out({'item': it})
            if r == 'similar':
                return json_out(similar_items(g('id')))
            if r == 'franchise':
                it = next((x for x in query()['items'] if x.get('id') == g('id')), None)
                if not it or not it.get('franchise'): return json_out({'franchise': '', 'items': []})
                return json_out(franchise_items(it['franchise']))
            if r == 'watch_order':
                return json_out(franchise_items(g('franchise')))
            if r == 'tiers':
                return json_out(tier_list())
            if r == 'characters':
                return json_out(character_database())
            if r == 'yearly_recap':
                return json_out(yearly_recap(g('year')))
            if r == 'recommendations':
                return json_out(recommendations())
            if r == 'seasonal':
                return json_out(seasonal_anime(g('year'), g('season', '').upper()))
            if r == 'rankings':
                ranked = [i for i in query()['items'] if i.get('rank')]
                ranked.sort(key=lambda i: (i['rank'], i['title'].casefold()))
                return json_out({'items': ranked})
            if r == 'export':
                return json_out(export_backup())
            if r == 'job':
                j = JOBS.get(g('id'))
                return json_out(j) if j else json_out({'error': 'Unknown job'}, 404)
            if r == 'img':
                c = cover(g('u'))
                return send(200, c[0], c[1], cache=True) if c else send(404)
            if r == 'imdb_csv':
                return send(200, imdb_export_csv().encode('utf-8'), 'text/csv; charset=utf-8')
            return False
        # ---- POST
        if r == 'search':
            src, qq = body.get('src'), _clip(body.get('q'), 120).strip()
            if len(qq) < 2:
                return json_out({'items': []})
            if src == 'anilist':
                res = al_search(qq, 'manga' if body.get('kind') == 'manga' else 'anime')
            elif src == 'tmdb':
                res = tm_search(qq)
            elif src == 'imdb':
                res = imdb_lookup(qq)
            else:
                raise ValueError('Unknown source')
            for d in res:
                dup = find_dup(d)
                d['in_library'] = dup['id'] if dup else None
            return json_out({'items': res})
        if r == 'bulk_update':
            return json_out(bulk_update(body.get('ids'), body.get('fields')))
        if r == 'custom_list/create':
            return json_out({'list': custom_list_create(body.get('name'))})
        if r == 'custom_list/update':
            return json_out({'list': custom_list_update(body.get('id'), body.get('name'), body.get('item_id'), bool(body.get('remove')), bool(body.get('delete')))})
        if r == 'rewatch':
            return json_out({'item': rewatch_item(body.get('id'))})
        if r == 'add':
            d = body.get('item') or {}
            it, dup = add_item(d, bool(body.get('force')))
            return json_out({'item': it, 'duplicate': dup})
        if r == 'update':
            return json_out({'item': update_item(body.get('id'), body.get('fields') or {})})
        if r == 'remove':
            return json_out({'done': 'ok', 'message': remove_item(body.get('id'), bool(body.get('delete_remote')))})
        if r == 'import':
            return json_out(import_backup(body.get('data'), 'replace' if body.get('mode') == 'replace' else 'merge'))
        if r == 'settings':
            c = config()
            if 'tmdb_key' in body:
                secret_set('tmdb_key', _clip(body['tmdb_key'], 400).strip())
            if 'anilist_client_id' in body:
                c['anilist_client_id'] = _clip(body['anilist_client_id'], 20).strip()
            if 'autosync' in body:
                c['autosync'] = bool(body['autosync'])
            if 'interval' in body:
                c['interval'] = int(_num(body['interval'], 5, 1440) or 15)
            save_config()
            return json_out(status())
        if r == 'anilist/token':
            anilist_connect(body.get('token'))
            return json_out(status())
        if r == 'anilist/disconnect':
            secret_set('anilist_token', '')
            c = config()
            c.update(anilist_auth='none', anilist_user=None, anilist_token_at=0)
            save_config()
            return json_out(status())
        if r == 'sync/anilist':
            return json_out(start_job('sync', lambda job: anilist_sync(None, job)))

        if r == 'imdb/import':
            txt = body.get('csv') or ''
            mode = body.get('mode') or 'auto'
            ow = bool(body.get('overwrite'))
            tvs = body.get('tv_status') or 'Completed'

            if not txt.strip():
                raise ValueError('The file is empty')

            return json_out(start_job(
                'imdb',
                lambda job: imdb_import(txt, mode, ow, tvs, job)
            ))

        if r == 'imdb/import_path':
            path = str(body.get('path') or '').strip().strip('"')

            if not path:
                raise ValueError('No file path provided')

            if not path.lower().endswith('.csv'):
                raise ValueError('The file must be a CSV')

            try:
                with open(path, 'r', encoding='utf-8-sig', newline='') as f:
                    txt = f.read()
            except FileNotFoundError:
                raise ValueError('File not found: ' + path)
            except PermissionError:
                raise ValueError('Permission denied: ' + path)
            except UnicodeDecodeError:
                with open(path, 'r', encoding='cp1252', newline='') as f:
                    txt = f.read()

            if not txt.strip():
                raise ValueError('The CSV file is empty')

            mode = 'auto'
            ow = bool(body.get('overwrite'))
            tvs = body.get('tv_status') or 'Completed'

            return json_out(start_job(
                'imdb',
                lambda job: imdb_import(txt, mode, ow, tvs, job)
            ))
        if r == 'test':
            return json_out({'ok': True, 'detail': test_service(body.get('service'))})
        return False
    except ApiError as e:
        return json_out({'error': str(e), 'status': e.status}, 400)
    except ValueError as e:
        return json_out({'error': str(e)}, 400)
    except Exception as e:
        LOG('media route failed', p, repr(e))
        return json_out({'error': 'Something went wrong: %s' % e}, 500)
