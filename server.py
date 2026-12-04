"""NEXUS web hub backend.

Started by %Nexus.ahk. Standard library only (nothing to pip install).
  - serves the hub UI (this folder)
  - keeps the latest state that NEXUS (AHK) pushes to POST /api/state
  - forwards button presses from the page (POST /api/cmd) to NEXUS with WM_COPYDATA
  - quits on its own when NEXUS closes
"""
import argparse, ctypes, glob, json, mimetypes, os, re, sys, threading, time, uuid, urllib.request, urllib.error
from ctypes import wintypes
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from urllib.parse import urlparse, parse_qs, unquote

ROOT = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(ROOT, 'data')
MEDIA = os.path.join(DATA, 'media')
STORES = {'soundboard', 'jjs_combos', 'jjs_training', 'jjs_edits', 'jjs_prefs', 'mc_projects', 'mc_prefs', 'mc_custom', 'mc_settings',
          'steam_settings', 'steam_watch', 'brave_sessions', 'discord_prefs', 'medal_settings', 'nexus_extensions'}
sys.path.insert(0, ROOT)
import mc as MCMOD
import integrations as INT
import spotify_now as SPN
import stats as STATSMOD

class MC:
    data = None
    lock = threading.Lock()
    status = {}
    icon_cache = {}

def store_path(name):
    return os.path.join(DATA, name + '.json')

def store_get(name, default=None):
    try:
        with open(store_path(name), encoding='utf-8') as f:
            return json.load(f)
    except (OSError, ValueError):
        return default

def store_put(name, obj):
    os.makedirs(DATA, exist_ok=True)
    tmp = store_path(name) + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as f:
        json.dump(obj, f, ensure_ascii=False)
    os.replace(tmp, store_path(name))

def mc_load(jar=None, instance=None, extra=None):
    with MC.lock:
        d = MCMOD.Data()
        jars = MCMOD.find_jars()
        if not jar:
            st = store_get('mc_settings', {}) or {}
            jar, instance, extra = st.get('jar'), st.get('instance'), st.get('extra', [])
            if jar and not os.path.isfile(jar):
                jar = None
            if not jar and jars:
                jar = jars[0]['path']
        if jar:
            d.load_zip(jar, 'Minecraft ' + os.path.basename(os.path.dirname(jar)))
        if instance and os.path.isdir(instance):
            for m in sorted(glob.glob(os.path.join(instance, 'mods', '*.jar'))):
                d.load_zip(m, 'mod ' + os.path.basename(m))
            for sav in glob.glob(os.path.join(instance, 'saves', '*', 'datapacks')):
                d.load_dir(sav, 'datapacks ' + os.path.basename(os.path.dirname(sav)))
        for e in extra or []:
            if os.path.isdir(e):
                d.load_dir(e)
            elif os.path.isfile(e):
                d.load_zip(e)
        for i, r in enumerate(store_get('mc_custom', []) or []):
            try:
                d.add_recipe({'type': 'custom', 'output': r['output'], 'count': r.get('count', 1),
                              'ingredients': [{'item': x['item'], 'count': x.get('count', 1)} for x in r['ingredients']]},
                             'custom:%d' % i, 'your custom recipe', custom=True)
            except Exception:
                pass
        MC.data = d
        MC.icon_cache = {}
        MC.status = {'jar': jar, 'instance': instance, 'extra': extra or [], 'jars': jars, 'instances': MCMOD.find_instances(),
                     'sources': d.sources, 'recipes': sum(len(v) for v in d.recipes.values()), 'items': len(d.all_items()),
                     'unknownTypes': dict(d.unknown_types)}
        log('minecraft data loaded:', MC.status['recipes'], 'recipes from', jar)

def mc_data():
    if MC.data is None:
        mc_load()
    return MC.data
WM_COPYDATA = 0x4A
NX_MAGIC = 0x4E58          # 'NX'

OP_CANCELLED = set()
OP_CANCEL_LOCK = threading.Lock()

class Hub:
    state = b'{}'
    state_time = 0.0
    seq = 0
    lock = threading.Lock()
    cond = threading.Condition(lock)
    token = ''
    hwnd = 0
    pid = 0
    ev = {'n': 0, 'id': '', 'op': '', 't': 0}   # last soundboard hotkey press
    files = {}             # extra folders the page may read images from: name -> path

def log(*a):
    try:
        with open(os.path.join(ROOT, 'server_log.txt'), 'a', encoding='utf-8') as f:
            f.write(time.strftime('%H:%M:%S ') + ' '.join(str(x) for x in a) + '\n')
    except OSError:
        pass

# ---------------------------------------------------------------- Windows bits
IS_WIN = os.name == 'nt'
if IS_WIN:
    user32 = ctypes.WinDLL('user32', use_last_error=True)
    kernel32 = ctypes.WinDLL('kernel32', use_last_error=True)

    class COPYDATASTRUCT(ctypes.Structure):
        _fields_ = [('dwData', ctypes.c_size_t), ('cbData', wintypes.DWORD), ('lpData', ctypes.c_void_p)]

    user32.SendMessageTimeoutW.argtypes = [wintypes.HWND, wintypes.UINT, wintypes.WPARAM, wintypes.LPARAM,
                                           wintypes.UINT, wintypes.UINT, ctypes.POINTER(ctypes.c_size_t)]
    user32.SendMessageTimeoutW.restype = ctypes.c_size_t

def send_to_ahk(obj):
    """Hand a command to NEXUS. Returns True if NEXUS took it."""
    data = json.dumps(obj, ensure_ascii=False).encode('utf-8')
    if not IS_WIN:
        log('cmd (not windows):', data)
        return True
    buf = ctypes.create_string_buffer(data, len(data) + 1)
    cds = COPYDATASTRUCT(NX_MAGIC, len(data), ctypes.cast(buf, ctypes.c_void_p))
    # NEXUS can be busy for a moment (it then ignores the message): try again for up to ~3 s
    for i in range(120):
        res = ctypes.c_size_t(0)
        ok = user32.SendMessageTimeoutW(Hub.hwnd, WM_COPYDATA, 0, ctypes.addressof(cds), 0x0002, 1500, ctypes.byref(res))
        if ok and res.value == 1:
            if i:
                log('cmd delivered after', i, 'retries')
            return True
        time.sleep(0.025)
    log('cmd NOT delivered:', data[:120])
    return False

def pid_alive(pid):
    if not pid:
        return True
    if IS_WIN:
        h = kernel32.OpenProcess(0x1000, False, pid)      # PROCESS_QUERY_LIMITED_INFORMATION
        if not h:
            return False
        code = wintypes.DWORD()
        kernel32.GetExitCodeProcess(h, ctypes.byref(code))
        kernel32.CloseHandle(h)
        return code.value == 259                          # STILL_ACTIVE
    try:
        os.kill(pid, 0)
        return True
    except OSError:
        return False

def watchdog():
    while True:
        time.sleep(2)
        if not pid_alive(Hub.pid):
            log('NEXUS is gone, stopping')
            os._exit(0)

# ---------------------------------------------------------------- HTTP
IMG_EXT = {'.png', '.jpg', '.jpeg', '.gif', '.webp', '.bmp'}

class Handler(BaseHTTPRequestHandler):
    server_version = 'NEXUS'
    def log_message(self, *a):
        pass

    def _send(self, code, body=b'', ctype='application/json', cache=False):
        self.send_response(code)
        self.send_header('Content-Type', ctype)
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control', 'max-age=3600' if cache else 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.end_headers()
        if self.command != 'HEAD':
            self.wfile.write(body)

    def _authed(self):
        q = parse_qs(urlparse(self.path).query)
        return (self.headers.get('X-Nexus-Token') == Hub.token) or (q.get('t', [''])[0] == Hub.token)

    def _body(self):
        n = int(self.headers.get('Content-Length') or 0)
        if n > 60_000_000:
            raise ValueError('too big')
        return self.rfile.read(n) if n else b''

    def do_GET(self):
        u = urlparse(self.path)
        p = u.path
        if p == '/api/state':                                  # long-poll: ?since=<seq> waits for something new
            if not self._authed():
                return self._send(403, b'{"error":"token"}')
            q = parse_qs(u.query)
            try:
                since = int(q.get('since', ['-1'])[0])
            except ValueError:
                since = -1
            return self._send(200, self._state_after(since, 8.0))
        if p == '/api/ping':
            return self._send(200, b'{"ok":1}')
        if p.startswith('/media/'):
            name = os.path.basename(unquote(p[7:]))
            full = os.path.join(MEDIA, name)
            if not os.path.isfile(full):
                return self._send(404)
            with open(full, 'rb') as f:
                return self._send(200, f.read(), mimetypes.guess_type(full)[0] or 'application/octet-stream', cache=True)
        if p == '/api/mc/icon':
            q = parse_qs(u.query)
            item = q.get('i', [''])[0]
            d = mc_data()
            if item not in MC.icon_cache:
                data = None
                src = d.icons.get(item)
                if src:
                    try:
                        import zipfile
                        with zipfile.ZipFile(src[0]) as z:
                            data = z.read(src[1])
                    except Exception:
                        data = None
                MC.icon_cache[item] = data
            data = MC.icon_cache[item]
            return self._send(200, data, 'image/png', cache=True) if data else self._send(404)
        if p.startswith('/api/') and not self._authed():
            return self._send(403, b'{"error":"token"}')
        if p.startswith('/api/store/'):
            name = p[11:]
            if name not in STORES:
                return self._send(404)
            return self._json(store_get(name, None))
        try:
            if p.startswith('/api/spotify/') and SPN.handle_get(self, p, parse_qs(u.query), self._json, self._send):
                return
            if p.startswith('/api/stats/') and STATSMOD.handle_get(self, p, parse_qs(u.query), self._json, self._send):
                return
            if INT.handle_get(self, p, parse_qs(u.query), self._json, self._send):
                return
        except Exception as e:
            log('integration error', p, e)
            return self._json({'error': str(e)[:300]}, 500)
        if p == '/api/jjs/db':
            try:
                with open(os.path.join(ROOT, 'jjs', 'jjs_db.json'), encoding='utf-8') as f:
                    db = json.load(f)
            except (OSError, ValueError) as e:
                return self._json({'error': str(e)}, 500)
            edits = store_get('jjs_edits', {}) or {}
            chars = []
            for c in db['characters']:
                if c['id'] in edits:
                    c = dict(c, **edits[c['id']], edited=True)
                chars.append(c)
            for cid, c in edits.items():
                if c.get('custom') and cid not in [x['id'] for x in chars]:
                    chars.append(c)
            db['characters'] = chars
            return self._json(db)
        if p == '/api/mc/status':
            mc_data()
            return self._json(MC.status)
        if p == '/api/mc/items':
            q = parse_qs(u.query).get('q', [''])[0].lower().strip()
            d = mc_data()
            out = []
            words = q.split()
            for it in d.all_items():
                nm = d.name(it)
                hay = (nm + ' ' + it).lower()
                if all(w in hay for w in words):
                    score = (0 if nm.lower().startswith(q) else 1, len(nm))
                    out.append((score, {'item': it, 'name': nm, 'recipe': it in d.recipes, 'icon': it in d.icons}))
            out.sort(key=lambda x: x[0])
            return self._json([o[1] for o in out[:60]])
        if p == '/api/file':                                   # images from known folders only
            if not self._authed():
                return self._send(403)
            q = parse_qs(u.query)
            base = Hub.files.get(q.get('d', [''])[0])
            name = os.path.basename(q.get('f', [''])[0])
            if not base or not name or os.path.splitext(name)[1].lower() not in IMG_EXT:
                return self._send(404)
            full = os.path.join(base, name)
            if not os.path.isfile(full):
                return self._send(404)
            with open(full, 'rb') as f:
                data = f.read()
            return self._send(200, data, mimetypes.guess_type(full)[0] or 'application/octet-stream', cache=True)
        # static UI files
        rel = unquote(p).lstrip('/') or 'index.html'
        full = os.path.normpath(os.path.join(ROOT, rel))
        if not full.startswith(ROOT) or full.startswith(DATA) or not os.path.isfile(full) or full.endswith(('.py', '.txt', '.ps1')):
            return self._send(404, b'not found', 'text/plain')
        with open(full, 'rb') as f:
            data = f.read()
        ctype = mimetypes.guess_type(full)[0] or 'application/octet-stream'
        if ctype.startswith('text/') or ctype.endswith('javascript'):
            ctype += '; charset=utf-8'
        return self._send(200, data, ctype)

    do_HEAD = do_GET

    def _json(self, obj, code=200):
        return self._send(code, json.dumps(obj, ensure_ascii=False).encode('utf-8'))

    def _state_after(self, since, wait):
        with Hub.cond:
            if since >= 0 and Hub.seq <= since:
                Hub.cond.wait_for(lambda: Hub.seq > since, timeout=wait)
            body, t, seq = Hub.state, Hub.state_time, Hub.seq
        age = time.time() - t if t else 999
        ev = dict(Hub.ev, age=round(time.time() - Hub.ev['t'], 2))
        return b'{"age":%.1f,"seq":%d,"ev":' % (age, seq) + json.dumps(ev).encode() + b',"s":' + body + b'}'

    def do_POST(self):
        p = urlparse(self.path).path
        if not self._authed():
            return self._send(403, b'{"error":"token"}')
        try:
            raw = self._body()
        except ValueError:
            return self._send(413)
        if p == '/api/state':                                  # from NEXUS
            try:
                obj = json.loads(raw.decode('utf-8'))
            except Exception as e:
                log('bad state json:', e)
                return self._send(400, b'{"error":"json"}')
            files = obj.get('files') if isinstance(obj, dict) else None
            if isinstance(files, dict):
                Hub.files = {k: v for k, v in files.items() if isinstance(v, str) and os.path.isdir(v)}
            with Hub.cond:
                Hub.state = raw
                Hub.state_time = time.time()
                Hub.seq += 1
                Hub.cond.notify_all()
            return self._send(200, b'{"ok":1}')
        if p.startswith('/api/store/'):
            name = p[11:]
            if name not in STORES:
                return self._send(404)
            try:
                store_put(name, json.loads(raw.decode('utf-8')))
            except Exception as e:
                return self._json({'error': str(e)}, 400)
            return self._json({'ok': 1})
        if p == '/api/nexus/operator':
            try:
                o = json.loads(raw.decode('utf-8') or '{}')
                provider = str(o.get('provider') or 'openai').lower()
                base = str(o.get('baseUrl') or ('http://127.0.0.1:11434' if provider == 'ollama' else 'https://api.openai.com/v1')).rstrip('/')
                model = str(o.get('model') or ('qwen3:8b' if provider == 'ollama' else 'gpt-4o-mini'))
                key = str(o.get('apiKey') or '').strip()
                messages = o.get('messages') or []
                if not isinstance(messages, list):
                    return self._json({'error': 'Invalid message history.'}, 400)
                context = o.get('context') or {}
                workspace = str(context.get('workspaceRoot') or '').strip()
                request_id = str(o.get('requestId') or '')[:100]
                system = ('You are the AI Operator inside NEXUS, a Windows desktop control hub. Be concise and practical. '
                    'You have tools to inspect files and propose file changes inside the configured workspace. '
                    'ONLY use write/delete proposal tools when the user explicitly asks you to create, edit, overwrite, or remove files. '
                    'Never make a file change directly: proposals are shown to the user and require their explicit approval. '
                    'Do not claim a file was changed until the approval tool reports success. Do not access paths outside the workspace. '
                    'Ask for the workspace folder to be configured if it is missing. Current NEXUS context: ' + json.dumps(context, ensure_ascii=False)[:5000])
                clean_messages = [{'role': 'system', 'content': system}] + [{'role': m.get('role'), 'content': str(m.get('content', ''))[:8000]} for m in messages[-12:] if isinstance(m, dict) and m.get('role') in ('user', 'assistant')]
                if provider == 'ollama':
                    parsed = urlparse(base)
                    if parsed.scheme != 'http' or parsed.hostname not in ('127.0.0.1', 'localhost', '::1') or parsed.username or parsed.password:
                        return self._json({'error': 'Ollama must use a local URL such as http://127.0.0.1:11434.'}, 400)
                    tools = [
                      {'type':'function','function':{'name':'list_files','description':'List files and folders in a relative workspace directory. Read-only.','parameters':{'type':'object','properties':{'path':{'type':'string','description':'Relative directory; use . for workspace root'}},'required':['path']}}},
                      {'type':'function','function':{'name':'read_file','description':'Read a UTF-8 text file in the workspace. Read-only.','parameters':{'type':'object','properties':{'path':{'type':'string','description':'Relative file path'}},'required':['path']}}},
                      {'type':'function','function':{'name':'propose_write_file','description':'Propose creating or editing a text file. This does not write anything; user approval is required.','parameters':{'type':'object','properties':{'path':{'type':'string'},'content':{'type':'string','description':'Complete new file contents'}},'required':['path','content']}}},
                      {'type':'function','function':{'name':'propose_delete_file','description':'Propose removing a file. This does not delete anything; user approval is required.','parameters':{'type':'object','properties':{'path':{'type':'string'}},'required':['path']}}}
                    ]
                    pending = []
                    def workspace_path(rel, allow_missing=False):
                        if not workspace or not os.path.isdir(workspace):
                            raise ValueError('No valid file workspace is configured. Ask the user to set one in AI Operator > Provider settings.')
                        root = os.path.realpath(workspace)
                        rel = str(rel or '').strip().replace('\\', '/')
                        if rel in ('.', './'):
                            return root, root, '.'
                        if not rel or rel.startswith('/') or re.match(r'^[A-Za-z]:', rel) or any(x == '..' for x in rel.split('/')):
                            raise ValueError('Use a relative path inside the configured workspace.')
                        target = os.path.realpath(os.path.join(root, rel))
                        if os.path.commonpath([root, target]) != root:
                            raise ValueError('Path is outside the configured workspace.')
                        if not allow_missing and not os.path.isfile(target):
                            raise ValueError('File not found: ' + rel)
                        parent = os.path.realpath(os.path.dirname(target))
                        if os.path.commonpath([root, parent]) != root:
                            raise ValueError('Parent directory is outside the workspace.')
                        return root, target, rel
                    for _ in range(5):
                        if request_id in OP_CANCELLED:
                            OP_CANCELLED.discard(request_id)
                            return self._json({'reply':'Generation cancelled.','pendingActions':pending})
                        payload = {'model': model, 'messages': clean_messages, 'tools': tools, 'stream': True, 'options': {'temperature': 0.25}}
                        req = urllib.request.Request(base + '/api/chat', data=json.dumps(payload).encode('utf-8'), headers={'Content-Type': 'application/json'}, method='POST')
                        result = {'message': {'role':'assistant','content':'','tool_calls':[]}}
                        with urllib.request.urlopen(req, timeout=240) as response:
                            while True:
                                if request_id and request_id in OP_CANCELLED:
                                    response.close()
                                    OP_CANCELLED.discard(request_id)
                                    return self._json({'reply':'Generation cancelled.','pendingActions':pending})
                                line = response.readline()
                                if not line: break
                                try: chunk = json.loads(line.decode('utf-8'))
                                except Exception: continue
                                cm = chunk.get('message') or {}
                                result['message']['content'] += str(cm.get('content') or '')
                                if cm.get('tool_calls'): result['message']['tool_calls'] = cm['tool_calls']
                                if chunk.get('done'): break
                        msg = result.get('message') or {}
                        tool_calls = msg.get('tool_calls') or []
                        if not tool_calls:
                            return self._json({'reply': str(msg.get('content') or '')[:16000], 'pendingActions': pending})
                        clean_messages.append(msg)
                        for call in tool_calls:
                            fn = call.get('function') or {}
                            name = fn.get('name')
                            args = fn.get('arguments') or {}
                            if isinstance(args, str):
                                try: args = json.loads(args)
                                except Exception: args = {}
                            try:
                                if name == 'list_files':
                                    root, target, rel = workspace_path(args.get('path', '.'), True)
                                    if rel == '.': target = root
                                    if not os.path.isdir(target): raise ValueError('Not a directory: ' + rel)
                                    items = []
                                    for entry in sorted(os.scandir(target), key=lambda x: (not x.is_dir(follow_symlinks=False), x.name.lower()))[:200]:
                                        if entry.is_symlink(): continue
                                        items.append({'name':entry.name, 'type':'directory' if entry.is_dir(follow_symlinks=False) else 'file', 'size':entry.stat(follow_symlinks=False).st_size if entry.is_file(follow_symlinks=False) else None})
                                    output = json.dumps(items, ensure_ascii=False)
                                elif name == 'read_file':
                                    root, target, rel = workspace_path(args.get('path'))
                                    if os.path.getsize(target) > 1_000_000: raise ValueError('File is larger than 1 MB; not reading it.')
                                    with open(target, 'r', encoding='utf-8') as f: output = f.read(1_000_000)
                                elif name == 'propose_write_file':
                                    root, target, rel = workspace_path(args.get('path'), True)
                                    content = str(args.get('content') or '')
                                    if len(content.encode('utf-8')) > 1_500_000: raise ValueError('Proposed file exceeds 1.5 MB.')
                                    if os.path.isdir(target): raise ValueError('Cannot overwrite a directory.')
                                    pending.append({'type':'write','path':rel,'content':content})
                                    output = 'Proposal queued for user approval. No file has been changed.'
                                elif name == 'propose_delete_file':
                                    root, target, rel = workspace_path(args.get('path'))
                                    if os.path.isdir(target): raise ValueError('Only individual files can be removed, not folders.')
                                    pending.append({'type':'delete','path':rel})
                                    output = 'Deletion proposal queued for user approval. No file has been removed.'
                                else:
                                    output = 'Unknown tool.'
                            except Exception as tool_error:
                                output = 'Tool error: ' + str(tool_error)
                            clean_messages.append({'role':'tool','tool_name':name or 'unknown','content':output})
                        if pending:
                            # Stop before the model can take further steps; the UI must ask the user.
                            return self._json({'reply':'I prepared file change(s) for your review. Nothing has been changed yet.', 'pendingActions':pending})
                    return self._json({'reply':'I reached the tool-call limit for this turn. Please narrow the task or split it into smaller steps.', 'pendingActions':pending})
                elif provider in ('openai', 'openai-compatible'):
                    if not key: return self._json({'error': 'Add an API key for the cloud provider.'}, 400)
                    if not re.match(r'^https://[A-Za-z0-9.-]+(?::[0-9]{1,5})?(?:/[^\s]*)?$', base): return self._json({'error': 'Cloud provider URL must be a valid HTTPS URL.'}, 400)
                    payload = {'model': model, 'messages': clean_messages, 'temperature': 0.4}
                    req = urllib.request.Request(base + '/chat/completions', data=json.dumps(payload).encode('utf-8'), headers={'Authorization': 'Bearer ' + key, 'Content-Type': 'application/json'}, method='POST')
                    with urllib.request.urlopen(req, timeout=90) as response: result = json.loads(response.read(4_000_000).decode('utf-8'))
                    reply = result.get('choices', [{}])[0].get('message', {}).get('content', '')
                    return self._json({'reply': str(reply)[:16000], 'pendingActions': []})
                return self._json({'error': 'Unsupported AI provider.'}, 400)
            except urllib.error.HTTPError as e:
                detail = e.read(2000).decode('utf-8', 'replace')
                return self._json({'error': 'AI provider returned HTTP %s: %s' % (e.code, detail[:500])}, 502)
            except Exception as e:
                return self._json({'error': str(e)[:500]}, 502)
        if p == '/api/nexus/operator/cancel':
            try:
                o = json.loads(raw.decode('utf-8') or '{}')
                rid = str(o.get('requestId') or '')[:100]
                if rid:
                    with OP_CANCEL_LOCK: OP_CANCELLED.add(rid)
                return self._json({'ok':1})
            except Exception as e:
                return self._json({'error':str(e)[:300]}, 400)
        if p == '/api/nexus/file-action':
            try:
                o = json.loads(raw.decode('utf-8') or '{}')
                workspace = str(o.get('workspaceRoot') or '').strip()
                rel = str(o.get('path') or '').strip().replace('\\', '/')
                if not workspace or not os.path.isdir(workspace): return self._json({'error':'Configure a valid workspace folder first.'}, 400)
                root = os.path.realpath(workspace)
                if not rel or rel.startswith('/') or re.match(r'^[A-Za-z]:', rel) or any(x == '..' for x in rel.split('/')): return self._json({'error':'Invalid relative file path.'}, 400)
                target = os.path.realpath(os.path.join(root, rel))
                if os.path.commonpath([root, target]) != root: return self._json({'error':'Path is outside the configured workspace.'}, 400)
                parent = os.path.realpath(os.path.dirname(target))
                if os.path.commonpath([root, parent]) != root: return self._json({'error':'Parent path is outside the configured workspace.'}, 400)
                action = str(o.get('type') or '')
                if action == 'write':
                    content = str(o.get('content') or '')
                    if len(content.encode('utf-8')) > 1_500_000: return self._json({'error':'File is too large (1.5 MB limit).'}, 400)
                    if os.path.isdir(target): return self._json({'error':'Cannot overwrite a directory.'}, 400)
                    os.makedirs(parent, exist_ok=True)
                    if os.path.isfile(target):
                        backup_dir = os.path.join(root, '.nexus-backups'); os.makedirs(backup_dir, exist_ok=True)
                        backup_name = time.strftime('%Y%m%d-%H%M%S-') + os.path.basename(target) + '-' + uuid.uuid4().hex[:6]
                        with open(target, 'rb') as src, open(os.path.join(backup_dir, backup_name), 'wb') as dst: dst.write(src.read())
                    tmp = target + '.nexus-tmp'
                    with open(tmp, 'w', encoding='utf-8', newline='') as f: f.write(content)
                    os.replace(tmp, target)
                    return self._json({'ok':1,'message':'Saved ' + rel + ('. Previous version backed up in .nexus-backups.' if os.path.isdir(os.path.join(root,'.nexus-backups')) else '.')})
                if action == 'delete':
                    if not os.path.isfile(target): return self._json({'error':'File no longer exists.'}, 404)
                    trash = os.path.join(root, '.nexus-trash'); os.makedirs(trash, exist_ok=True)
                    dest = os.path.join(trash, time.strftime('%Y%m%d-%H%M%S-') + os.path.basename(target) + '-' + uuid.uuid4().hex[:6])
                    os.replace(target, dest)
                    return self._json({'ok':1,'message':'Moved ' + rel + ' into .nexus-trash. You can recover it from there.'})
                return self._json({'error':'Unsupported file action.'}, 400)
            except Exception as e:
                return self._json({'error':str(e)[:500]}, 400)
        if p == '/api/sounds/upload':
            q = parse_qs(urlparse(self.path).query)
            name = os.path.basename(q.get('name', ['sound.mp3'])[0])
            if not re.search(r'\.(mp3|wav|ogg|m4a|opus|flac|webm)$', name, re.I):
                return self._json({'error': 'only audio files'}, 400)
            d = os.path.join(DATA, 'sounds')
            os.makedirs(d, exist_ok=True)
            dst = INT._unique(os.path.join(d, re.sub(r'[\\/:*?"<>|]', '_', name)))
            with open(dst, 'wb') as f:
                f.write(raw)
            return self._json({'ok': 1, 'name': os.path.basename(dst)})
        if p == '/api/sb/event':                               # soundboard hotkey from NEXUS
            try:
                o = json.loads(raw.decode('utf-8'))
            except Exception:
                return self._send(400)
            with Hub.cond:
                Hub.ev = {'n': Hub.ev['n'] + 1, 'id': str(o.get('id', '')), 'op': str(o.get('op', 'play')), 't': time.time()}
                Hub.seq += 1
                Hub.cond.notify_all()
            return self._json({'ok': 1})
        if p == '/api/upload':
            q = parse_qs(urlparse(self.path).query)
            ext = os.path.splitext(q.get('name', ['file.png'])[0])[1].lower()
            if ext not in IMG_EXT | {'.mp4', '.webm'}:
                return self._json({'error': 'only images, GIFs and mp4/webm videos'}, 400)
            os.makedirs(MEDIA, exist_ok=True)
            fn = uuid.uuid4().hex[:12] + ext
            with open(os.path.join(MEDIA, fn), 'wb') as f:
                f.write(raw)
            return self._json({'url': '/media/' + fn})
        if p == '/api/mc/load':
            try:
                o = json.loads(raw.decode('utf-8') or '{}')
                store_put('mc_settings', {'jar': o.get('jar'), 'instance': o.get('instance'), 'extra': o.get('extra', [])})
                mc_load(o.get('jar'), o.get('instance'), o.get('extra', []))
            except Exception as e:
                return self._json({'error': str(e)}, 400)
            return self._json(MC.status)
        if p == '/api/mc/calc':
            try:
                o = json.loads(raw.decode('utf-8'))
                d = mc_data()
                c = MCMOD.Calc(d, o.get('prefs') or {})
                wants = {k: int(v) for k, v in (o.get('wants') or {}).items() if int(v) > 0}
                return self._json(c.run(wants, o.get('inventory') or {}))
            except Exception as e:
                log('calc error', e)
                return self._json({'error': str(e)}, 400)
        if p.startswith(('/api/steam/', '/api/medal/', '/api/ffmpeg/', '/api/convert', '/api/sounds/', '/api/qr/', '/api/tts/', '/api/recaps', '/api/downloads', '/api/free', '/api/greet', '/api/code/', '/api/ai/', '/api/gt/', '/api/custom/')):
            try:
                o = json.loads(raw.decode('utf-8') or '{}')
                if INT.handle_post(self, p, o, self._json):
                    return
            except Exception as e:
                log('integration error', p, e)
                return self._json({'error': str(e)[:300]}, 500)
        if p.startswith('/api/stats/'):
            try:
                body = json.loads(raw.decode('utf-8') or '{}')
                if STATSMOD.handle_post(self, p, body if isinstance(body, dict) else {}, self._json):
                    return
            except Exception as e:
                log('stats error', p, e)
                return self._json({'error': str(e)[:300]}, 500)
        if p.startswith('/api/spotify/'):                      # from the page or NEXUS (like hotkey)
            try:
                body = json.loads(raw.decode('utf-8') or '{}')
                if SPN.handle_post(self, p, body if isinstance(body, dict) else {}, self._json):
                    return
            except Exception as e:
                log('spotify error', p, e)
                return self._json({'error': str(e)[:300]}, 500)
        if p == '/api/cmd':                                    # from the page
            try:
                obj = json.loads(raw.decode('utf-8'))
                assert isinstance(obj, dict) and isinstance(obj.get('cmd'), str)
            except Exception:
                return self._send(400, b'{"error":"json"}')
            with Hub.lock:
                before = Hub.seq
            ok = send_to_ahk(obj)
            if not ok:
                return self._send(503, b'{"ok":0}')
            if obj.get('cmd') in ('win_drag', 'win_resize', 'win_crop'):
                return self._send(200, b'{"ok":1}')
            return self._send(200, self._state_after(before, 0.8))     # answer with NEXUS's new state
        return self._send(404)

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--port', type=int, default=47913)
    ap.add_argument('--hwnd', type=int, default=0)
    ap.add_argument('--pid', type=int, default=0)
    ap.add_argument('--token', default='')
    a = ap.parse_args()
    Hub.token, Hub.hwnd, Hub.pid = a.token, a.hwnd, a.pid
    if not Hub.token:
        print('need --token'); sys.exit(2)
    srv = None
    for _ in range(40):                    # an old server may still be shutting down (NEXUS reload)
        try:
            srv = ThreadingHTTPServer(('127.0.0.1', a.port), Handler)
            break
        except OSError as e:
            err = e
            time.sleep(0.25)
    if srv is None:
        log('port busy:', a.port, err)
        sys.exit(3)
    srv.daemon_threads = True
    threading.Thread(target=watchdog, daemon=True).start()
    os.makedirs(DATA, exist_ok=True)
    INT.start(DATA, store_get, store_put, send_to_ahk if Hub.hwnd else None, log, lambda: Hub.files)
    SPN.init(log)
    log('listening on', a.port, 'for NEXUS pid', a.pid)
    srv.serve_forever()

if __name__ == '__main__':
    main()
