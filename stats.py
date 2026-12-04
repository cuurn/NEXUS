"""Listening and keyboard/mouse stats for the NEXUS hub.

NEXUS writes one file per day into data/stats (see the STATS section in %Nexus.ahk):
  listen-YYYY-MM-DD.tsv   S <artist> <song> <seconds> <plays>   and   H <hour> <seconds>
  input-YYYY-MM-DD.tsv    T <keys> <clicks> <mouse px>   D <dpi>   A <app> <keys> <clicks> <mouse px>
This module only reads them and adds them up. Standard library only.
"""
import datetime as dt
import json, os

ROOT = os.path.dirname(os.path.abspath(__file__))
STATS = os.path.join(ROOT, 'data', 'stats')


def _days(n, end=None):
    end = end or dt.date.today()
    return [end - dt.timedelta(days=i) for i in range(n - 1, -1, -1)]


def _lines(kind, day):
    try:
        with open(os.path.join(STATS, '%s-%s.tsv' % (kind, day.isoformat())), encoding='utf-8') as f:
            return [l.rstrip('\r\n').split('\t') for l in f if l.strip()]
    except OSError:
        return []          # no file = nothing recorded that day


def _num(s, default=0.0):
    try:
        return float(s)
    except (TypeError, ValueError):
        return default


def _listen_day(day):
    songs, hours = {}, [0.0] * 24
    for p in _lines('listen', day):
        if p[0] == 'S' and len(p) >= 5:
            songs[(p[1], p[2])] = [_num(p[3]), int(_num(p[4]))]
        elif p[0] == 'H' and len(p) >= 3:
            h = int(_num(p[1], -1))
            if 0 <= h < 24:
                hours[h] += _num(p[2])
    return songs, hours


def _sum_songs(days):
    songs, hours, per_day = {}, [0.0] * 24, []
    for d in days:
        s, h = _listen_day(d)
        tot = 0.0
        for k, (secs, plays) in s.items():
            cur = songs.setdefault(k, [0.0, 0])
            cur[0] += secs
            cur[1] += plays
            tot += secs
        hours = [a + b for a, b in zip(hours, h)]
        per_day.append({'date': d.isoformat(), 'label': d.strftime('%a'), 'secs': round(tot)})
    return songs, hours, per_day


def _top(songs, n=10):
    top_songs = sorted(({'artist': a, 'song': s, 'secs': round(v[0]), 'plays': v[1]} for (a, s), v in songs.items()),
                       key=lambda x: (-x['secs'], -x['plays']))[:n]
    arts = {}
    for (a, s), v in songs.items():
        cur = arts.setdefault(a, {'artist': a, 'secs': 0.0, 'plays': 0, 'songs': 0})
        cur['secs'] += v[0]
        cur['plays'] += v[1]
        cur['songs'] += 1
    top_arts = sorted(arts.values(), key=lambda x: -x['secs'])[:n]
    for x in top_arts:
        x['secs'] = round(x['secs'])
    return top_songs, top_arts, len(arts)


def _tops(songs, n=25):
    """Top songs and artists in both orders, so the page can switch between time played and plays."""
    arts = {}
    for (a, s), v in songs.items():
        cur = arts.setdefault(a, {'artist': a, 'secs': 0.0, 'plays': 0, 'songs': 0})
        cur['secs'] += v[0]
        cur['plays'] += v[1]
        cur['songs'] += 1
    song_rows = [{'artist': a, 'song': s, 'secs': round(v[0]), 'plays': v[1]} for (a, s), v in songs.items()]
    art_rows = [dict(x, secs=round(x['secs'])) for x in arts.values()]
    by_time = lambda x: (-x['secs'], -x['plays'])
    by_plays = lambda x: (-x['plays'], -x['secs'])
    return {'time': {'songs': sorted(song_rows, key=by_time)[:n], 'artists': sorted(art_rows, key=by_time)[:n]},
            'plays': {'songs': sorted(song_rows, key=by_plays)[:n], 'artists': sorted(art_rows, key=by_plays)[:n]}}


SKIP_SECS = 30        # a song you listened to for less than this counts as skipped


def _skips(days, n=25):
    """Songs you skipped most: [{artist, song, skips, plays, rate}], from the per-play lines of the daily files."""
    tally = {}
    now = dt.datetime.now()
    for d in days:
        plays = [p for p in _lines('listen', d) if p[0] == 'P' and len(p) >= 5]
        for i, p in enumerate(plays):
            secs = _num(p[2])
            if d == dt.date.today() and i == len(plays) - 1:       # the song playing right now isn't finished yet
                try:
                    start = dt.datetime.combine(d, dt.datetime.strptime(p[1], '%H:%M:%S').time())
                    if (now - start).total_seconds() < SKIP_SECS + 60:
                        continue
                except ValueError:
                    pass                                          # odd time text: count it like any other play
            cur = tally.setdefault((p[3], p[4]), [0, 0])
            cur[1] += 1
            if secs < SKIP_SECS:
                cur[0] += 1
    rows = [{'artist': a, 'song': s, 'skips': v[0], 'plays': v[1], 'rate': round(v[0] / v[1], 3)}
            for (a, s), v in tally.items() if v[0] > 0]
    rows.sort(key=lambda x: (-x['skips'], -x['rate'], -x['plays']))
    return rows[:n]


def listening():
    today = dt.date.today()
    t_songs, _ = _listen_day(today)
    week_days = _days(7, today)
    songs, hours, per_day = _sum_songs(week_days)
    prev, _, _ = _sum_songs(_days(7, today - dt.timedelta(days=7)))
    top_songs, top_arts, n_arts = _top(songs)
    week_secs = sum(d['secs'] for d in per_day)
    best = max(per_day, key=lambda d: d['secs']) if per_day else None
    peak = max(range(24), key=lambda h: hours[h]) if any(hours) else -1
    all_songs, all_days = {}, []
    try:                                              # all-time totals, from every file there is
        for fn in os.listdir(STATS):
            if fn.startswith('listen-') and fn.endswith('.tsv'):
                day = dt.date.fromisoformat(fn[7:17])
                all_days.append(day)
                for k, (secs, plays) in _listen_day(day)[0].items():
                    cur = all_songs.setdefault(k, [0.0, 0])
                    cur[0] += secs
                    cur[1] += plays
    except (OSError, ValueError):
        pass                                          # no stats folder yet: all-time stays empty
    all_secs = sum(v[0] for v in all_songs.values())
    a_songs, a_arts, a_n_arts = _top(all_songs, 25)
    return {
        'today': {'secs': round(sum(v[0] for v in t_songs.values())), 'songs': len(t_songs),
                  'plays': sum(v[1] for v in t_songs.values())},
        'week': {'secs': week_secs, 'prevSecs': round(sum(v[0] for v in prev.values())), 'days': per_day,
                 'topSongs': top_songs, 'topArtists': top_arts, 'uniqSongs': len(songs), 'uniqArtists': n_arts,
                 'plays': sum(v[1] for v in songs.values()), 'peakHour': peak,
                 'hours': [round(h) for h in hours], 'bestDay': best,
                 'tops': _tops(songs, 25), 'skips': _skips(week_days, 25)},
        'allSecs': round(all_secs),
        'all': {'topSongs': a_songs, 'topArtists': a_arts, 'uniqSongs': len(all_songs), 'uniqArtists': a_n_arts,
                'plays': sum(v[1] for v in all_songs.values()),
                'tops': _tops(all_songs, 25), 'skips': _skips(sorted(all_days), 25)},
    }


def _input_day(day):
    tot, apps, dpi = [0, 0, 0.0], {}, 96
    for p in _lines('input', day):
        if p[0] == 'T' and len(p) >= 4:
            tot = [int(_num(p[1])), int(_num(p[2])), _num(p[3])]
        elif p[0] == 'D' and len(p) >= 2:
            dpi = int(_num(p[1], 96)) or 96
        elif p[0] == 'A' and len(p) >= 5:
            apps[p[1]] = [int(_num(p[2])), int(_num(p[3])), _num(p[4])]
    return tot, apps, dpi


def _apps_list(apps):
    return sorted(({'app': k, 'keys': v[0], 'clicks': v[1], 'px': round(v[2])} for k, v in apps.items()),
                  key=lambda x: -(x['keys'] + x['clicks'] * 2 + x['px'] / 2000))


def input_stats():
    today = dt.date.today()
    t, t_apps, dpi = _input_day(today)
    per_day, w_apps = [], {}
    for d in _days(7, today):
        tot, apps, _ = _input_day(d)
        per_day.append({'date': d.isoformat(), 'label': d.strftime('%a'), 'keys': tot[0], 'clicks': tot[1], 'px': round(tot[2])})
        for k, v in apps.items():
            cur = w_apps.setdefault(k, [0, 0, 0.0])
            cur[0] += v[0]
            cur[1] += v[1]
            cur[2] += v[2]
    return {'dpi': dpi,
            'today': {'keys': t[0], 'clicks': t[1], 'px': round(t[2]), 'apps': _apps_list(t_apps)[:25]},
            'week': {'days': per_day, 'keys': sum(d['keys'] for d in per_day), 'clicks': sum(d['clicks'] for d in per_day),
                     'px': sum(d['px'] for d in per_day), 'apps': _apps_list(w_apps)[:25]}}


def history(days=30, query=''):
    """Every song play (newest first): date, start time, seconds listened, artist, song."""
    out = []
    ql = query.lower().strip()
    for d in reversed(_days(days)):
        plays = [p for p in _lines('listen', d) if p[0] == 'P' and len(p) >= 5]
        for p in reversed(plays):
            if ql and ql not in p[3].lower() and ql not in p[4].lower():
                continue
            out.append({'date': d.isoformat(), 'time': p[1], 'secs': round(_num(p[2])), 'artist': p[3], 'song': p[4]})
            if len(out) >= 600:
                return out
    return out


SESS_INI = os.path.join(os.path.dirname(ROOT), 'nexus_sessions.ini')


def _sessions():
    """{'YYYY-MM-DD': {'app.exe': seconds}} from NEXUS's playtime log."""
    try:
        with open(SESS_INI, 'rb') as f:
            raw = f.read()
    except OSError:
        return {}                              # no playtime log yet: screen time stays 0
    # AutoHotkey's IniWrite makes UTF-16 files; older ones may be UTF-8
    text = raw.decode('utf-16') if raw[:2] in (b'\xff\xfe', b'\xfe\xff') else raw.decode('utf-8-sig', errors='replace')
    out, day = {}, None
    for line in text.splitlines():
        line = line.strip()
        if line.startswith('[') and line.endswith(']'):
            day = out.setdefault(line[1:-1], {})
        elif day is not None and '=' in line:
            k, v = line.split('=', 1)
            day[k.strip().lower()] = int(_num(v))
    return out


_NAMES = {'robloxplayerbeta': 'Roblox', 'robloxstudiobeta': 'Roblox Studio', 'steamwebhelper': 'Steam', 'javaw': 'Minecraft (Java)',
          'beamng.drive.x64': 'BeamNG', 'chrome': 'Chrome', 'brave': 'Brave', 'msedge': 'Edge', 'firefox': 'Firefox', 'discord': 'Discord',
          'spotify': 'Spotify', 'code': 'VS Code', 'steam': 'Steam', 'brawlhalla': 'Brawlhalla', 'projectzomboid64': 'Project Zomboid',
          'unity': 'Unity', 'blender': 'Blender', 'claude': 'Claude', 'medal': 'Medal', 'vlc': 'VLC'}


def _pretty_exe(exe):
    n = exe[:-4] if exe.endswith('.exe') else exe
    return _NAMES.get(n, n[:1].upper() + n[1:])


_CAL = {'t': 0.0, 'v': None}


def calendar():
    """Last 53 weeks, one entry per day: screen time (+ top app), music, key presses."""
    import time
    if _CAL['v'] and time.time() - _CAL['t'] < 60:
        return _CAL['v']
    today = dt.date.today()
    start = today - dt.timedelta(days=today.weekday() + 52 * 7)        # a Monday, 53 weeks back
    sess = _sessions()
    days = []
    d = start
    while d <= today:
        iso = d.isoformat()
        apps = sess.get(iso, {})
        top = max(apps.items(), key=lambda kv: kv[1]) if apps else None
        songs, _ = _listen_day(d)
        tot, _, _ = _input_day(d)
        days.append({'date': iso, 'screen': sum(apps.values()), 'top': _pretty_exe(top[0]) if top else '',
                     'topSecs': top[1] if top else 0, 'music': round(sum(v[0] for v in songs.values())), 'keys': tot[0]})
        d += dt.timedelta(days=1)
    _CAL['v'], _CAL['t'] = {'start': start.isoformat(), 'days': days}, time.time()
    return _CAL['v']


def _month_back(d, n):
    m = d.month - n
    y = d.year + (m - 1) // 12
    m = (m - 1) % 12 + 1
    for day in (d.day, 30, 29, 28):                   # 31 March -> 28/29 Feb etc.
        try:
            return dt.date(y, m, day)
        except ValueError:
            continue


def on_this_day():
    """What you played and did a week, a month and a year ago."""
    today = dt.date.today()
    sess = _sessions()
    out = []
    for label, d in (('A week ago', today - dt.timedelta(days=7)), ('A month ago', _month_back(today, 1)), ('A year ago', _month_back(today, 12))):
        songs, _ = _listen_day(d)
        top = max(songs.items(), key=lambda kv: kv[1][0]) if songs else None
        apps = sess.get(d.isoformat(), {})
        app = max(apps.items(), key=lambda kv: kv[1]) if apps else None
        keys = _input_day(d)[0][0]
        out.append({'label': label, 'date': d.isoformat(), 'music': round(sum(v[0] for v in songs.values())),
                    'song': {'artist': top[0][0], 'song': top[0][1], 'secs': round(top[1][0])} if top else None,
                    'screen': sum(apps.values()), 'app': _pretty_exe(app[0]) if app else '', 'appSecs': app[1] if app else 0,
                    'keys': keys})
    return out


def _hours_day(day):
    """{(hour, exe): seconds}: hours-YYYY-MM-DD.tsv, lines  H <hour> <app> <seconds>  (written by the playtime log in NEXUS)."""
    out = {}
    for p in _lines('hours', day):
        if p[0] == 'H' and len(p) >= 4:
            h = int(_num(p[1], -1))
            if 0 <= h < 24:
                out[(h, p[2])] = out.get((h, p[2]), 0.0) + _num(p[3])
    return out


def _first_day(kind):
    best = None
    try:
        for fn in os.listdir(STATS):
            if fn.startswith(kind + '-') and fn.endswith('.tsv'):
                try:
                    d = dt.date.fromisoformat(fn[len(kind) + 1:len(kind) + 11])
                except ValueError:
                    continue
                best = d if best is None or d < best else best
    except OSError:
        pass
    return best


def heatmap(metric='screen', app='', days=90):
    """Seconds per weekday (Mon=0) and hour of the day over the last N days (0 = every day on record).
    metric 'screen' = time in apps (hours files, from the day hour logging started), 'music' = listening."""
    today = dt.date.today()
    kind = 'listen' if metric == 'music' else 'hours'
    if days <= 0:
        first = _first_day(kind) or today
        days = (today - first).days + 1
    days = max(1, min(days, 3660))
    grid = [[0.0] * 24 for _ in range(7)]
    occ = [0] * 7
    apps = {}
    first_data = None
    for d in _days(days, today):
        wd = d.weekday()
        occ[wd] += 1
        if metric == 'music':
            hours = _listen_day(d)[1]
            if any(hours) and first_data is None:
                first_data = d
            for h in range(24):
                grid[wd][h] += hours[h]
        else:
            day = _hours_day(d)
            if day and first_data is None:
                first_data = d
            for (h, exe), secs in day.items():
                apps[exe] = apps.get(exe, 0.0) + secs
                if not app or exe == app:
                    grid[wd][h] += secs
    app_rows = sorted(({'exe': k, 'app': _pretty_exe(k), 'secs': round(v)} for k, v in apps.items()), key=lambda x: -x['secs'])[:30]
    return {'metric': metric, 'app': app, 'days': days, 'occ': occ, 'grid': [[round(x) for x in row] for row in grid],
            'apps': app_rows, 'has': any(any(row) for row in grid), 'since': first_data.isoformat() if first_data else ''}



# ---------------------------------------------------------------- manual Spotify Wrapped counter
SPOTIFY_YEAR_FILE = os.path.join(ROOT, 'data', 'spotify_yearly.json')

def _spotify_year_load():
    try:
        with open(SPOTIFY_YEAR_FILE, encoding='utf-8') as f:
            d = json.load(f)
        if isinstance(d, dict) and isinstance(d.get('baselineSecs'), (int, float)):
            d.setdefault('startedAt', dt.datetime.now().astimezone().isoformat(timespec='seconds'))
            d.setdefault('undo', [])
            return d
    except (OSError, ValueError):
        pass
    # Start at the current all-time total so this counter begins now, not retroactively.
    current = listening()['allSecs']
    d = {'baselineSecs': current, 'startedAt': dt.datetime.now().astimezone().isoformat(timespec='seconds'), 'undo': []}
    _spotify_year_save(d)
    return d

def _spotify_year_save(d):
    os.makedirs(os.path.dirname(SPOTIFY_YEAR_FILE), exist_ok=True)
    tmp = SPOTIFY_YEAR_FILE + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as f:
        json.dump(d, f, ensure_ascii=False)
    os.replace(tmp, SPOTIFY_YEAR_FILE)

def spotify_yearly():
    d = _spotify_year_load()
    current = listening()['allSecs']
    secs = max(0, current - int(d.get('baselineSecs') or 0))
    return {'secs': secs, 'hours': round(secs / 3600, 2), 'startedAt': d.get('startedAt'),
            'undoAvailable': bool(d.get('undo')), 'source': 'NEXUS Spotify playback tracker'}

def spotify_yearly_action(action):
    d = _spotify_year_load()
    current = listening()['allSecs']
    if action == 'reset':
        d.setdefault('undo', []).append({'baselineSecs': int(d.get('baselineSecs') or 0), 'startedAt': d.get('startedAt')})
        d['undo'] = d['undo'][-20:]
        d['baselineSecs'] = current
        d['startedAt'] = dt.datetime.now().astimezone().isoformat(timespec='seconds')
        _spotify_year_save(d)
        return spotify_yearly()
    if action == 'undo':
        stack = d.get('undo') or []
        if not stack:
            return spotify_yearly()
        prev = stack.pop()
        d['baselineSecs'] = int(prev.get('baselineSecs') or 0)
        d['startedAt'] = prev.get('startedAt') or d.get('startedAt')
        d['undo'] = stack
        _spotify_year_save(d)
        return spotify_yearly()
    raise ValueError('Unknown counter action')

def handle_get(h, p, q, json_out, send):
    if p == '/api/stats/spotify-yearly':
        json_out(spotify_yearly())
        return True
    if p == '/api/stats/heatmap':
        g = lambda k, d='': (q.get(k) or [d])[0]
        try:
            days = int(g('days', '90'))
        except ValueError:
            days = 90
        json_out(heatmap('music' if g('metric') == 'music' else 'screen', g('app').lower()[:80], days))
        return True
    if p == '/api/stats/onthisday':
        json_out(on_this_day())
        return True
    if p == '/api/stats/listening':
        json_out(listening())
        return True
    if p == '/api/stats/input':
        json_out(input_stats())
        return True
    if p == '/api/stats/history':
        try:
            days = max(1, min(366, int((q.get('days') or ['30'])[0])))
        except ValueError:
            days = 30
        json_out(history(days, (q.get('q') or [''])[0]))
        return True
    if p == '/api/stats/calendar':
        json_out(calendar())
        return True
    return False


def handle_post(h, p, body, json_out):
    if p == '/api/stats/spotify-yearly':
        try:
            json_out(spotify_yearly_action(str(body.get('action') or '')))
        except Exception as e:
            json_out({'error': str(e)[:300]}, 400)
        return True
    return False
