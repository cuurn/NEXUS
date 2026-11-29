"""Offline tests for media_hub.py. The sandbox has no internet, so AniList, TMDB and Spotify are faked
by replacing media_hub._http. Run:  python test_media_hub.py"""
import json, os, shutil, sys, tempfile, time, unittest, urllib.parse

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import media_hub as M

M.AL_PACE = 0
M.LOG = lambda *a: None


class FakeAniList:
    """Just enough of AniList's GraphQL API, with a real-looking list that can change behind NEXUS's back."""
    def __init__(self):
        self.entries = {}          # mediaId -> entry
        self.next_id = 1000
        self.fmt = 'POINT_10_DECIMAL'
        self.valid_token = 'good-token-good-token-123'
        self.t = 1_700_000_000
        self.calls = []
        self.fail = None
        self.countries = {50: 'KR', 51: 'CN'}

    def media(self, mid, title='Show %d', manga=False, country='JP'):
        m = {'id': mid, 'type': 'ANIME', 'title': {'romaji': title % mid if '%' in title else title, 'english': None, 'native': None},
             'description': 'Desc <br> line', 'genres': ['Action'], 'countryOfOrigin': 'JP', 'startDate': {'year': 2020},
             'coverImage': {'large': 'https://s4.anilist.co/x.jpg'}, 'siteUrl': 'https://anilist.co/anime/%d' % mid, 'format': 'TV'}
        if manga:
            m.update(type='MANGA', chapters=50, volumes=5, countryOfOrigin=country, format='MANGA', siteUrl='https://anilist.co/manga/%d' % mid,
                     staff={'edges': [{'node': {'name': {'full': 'Author A'}}}, {'node': {'name': {'full': 'Artist B'}}}, {'node': {'name': {'full': 'Third'}}}]})
        else:
            m.update(episodes=12, duration=24, seasonYear=2020, studios={'nodes': [{'name': 'Studio X'}]})
        return m

    def put(self, mid, status='CURRENT', progress=0, score=0, notes='', manga=False, country='JP'):
        self.t += 10
        eid = self.entries.get(mid, {}).get('id') or self.next_id
        self.next_id += 1 if mid not in self.entries else 0
        self.entries[mid] = {'id': eid, 'status': status, 'progress': progress, 'score': score, 'notes': notes, 'updatedAt': self.t,
                             'media': self.media(mid, manga=manga, country=country)}

    def __call__(self, method, url, headers=None, body=None, form=None, **k):
        assert url == M.AL_URL, url
        if self.fail:
            raise M.ApiError(*self.fail)
        q, v = body['query'], body['variables']
        self.calls.append(q.split('(')[0].split('{')[0].strip() + ':' + q[:40])
        auth = (headers or {}).get('Authorization', '')
        needs_auth = 'Viewer' in q or 'MediaList' in q or 'SaveMedia' in q or 'DeleteMedia' in q
        if needs_auth and auth != 'Bearer ' + self.valid_token:
            raise M.ApiError(401, 'Invalid token')
        if 'Viewer' in q:
            return {'data': {'Viewer': {'id': 7, 'name': 'tester', 'siteUrl': 'https://anilist.co/user/tester', 'avatar': {'medium': ''},
                                        'mediaListOptions': {'scoreFormat': self.fmt}}}}
        if 'MediaListCollection' in q:
            want = 'MANGA' if 'type:MANGA' in q else 'ANIME'
            return {'data': {'MediaListCollection': {'lists': [{'entries': [e for e in self.entries.values() if e['media']['type'] == want]}]}}}
        if 'MediaList(userId' in q:
            e = self.entries.get(v['m'])
            if not e:
                raise M.ApiError(404, 'Not Found.')
            return {'data': {'MediaList': {k2: e[k2] for k2 in ('id', 'status', 'progress', 'score', 'notes', 'updatedAt')}}}
        if 'SaveMediaListEntry' in q:
            old = self.entries.get(v['m'])
            mm = old['media'] if old else self.media(v['m'], manga=v['m'] >= 50, country=self.countries.get(v['m'], 'JP'))
            self.put(v['m'], v['st'] or 'PLANNING', v['pr'] or 0, v['sc'] or 0, v['nt'] or '', manga=mm['type'] == 'MANGA', country=mm['countryOfOrigin'])
            e = self.entries[v['m']]
            total = e['media'].get('episodes') or e['media'].get('chapters') or 0
            if e['status'] == 'COMPLETED' and e['progress'] < total:     # AniList fills the progress bar when you complete
                e['progress'] = total
            return {'data': {'SaveMediaListEntry': {k2: e[k2] for k2 in ('id', 'status', 'progress', 'score', 'notes', 'updatedAt')}}}
        if 'DeleteMediaListEntry' in q:
            for mid, e in list(self.entries.items()):
                if e['id'] == v['id']:
                    del self.entries[mid]
            return {'data': {'DeleteMediaListEntry': {'deleted': True}}}
        if 'id_in:$ids' in q:
            return {'data': {'Page': {'media': [self.media(int(mid)) for mid in v.get('ids', [])]}}}
        if 'Page(' in q:
            if 'type:MANGA' in q:
                return {'data': {'Page': {'media': [self.media(50, 'Solo Leveling', True, 'KR'), self.media(51, 'Some Manhua', True, 'CN'), self.media(52, 'Berserk', True, 'JP')]}}}
            return {'data': {'Page': {'media': [self.media(30, 'Cowboy Bebop'), self.media(31, 'Bebop 2')]}}}
        raise AssertionError('unexpected query ' + q[:60])


class Base(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp()
        M.DATA = self.tmp
        M.reset_cache()
        self.al = FakeAniList()
        M._http = self.al
        M.JOBS.clear()

    def tearDown(self):
        shutil.rmtree(self.tmp, ignore_errors=True)

    def connect(self):
        M.anilist_connect(self.al.valid_token)

    def anime(self, mid=30, title='Cowboy Bebop', **kw):
        d = M._al_media_item(self.al.media(mid, title))
        d.update(kw)
        return M.add_item(d)[0]

    def manga(self, mid=50, title='Solo Leveling', country='KR'):
        return M.add_item(M._al_media_item(self.al.media(mid, title, True, country)))[0]


class Library(Base):
    def test_persist_and_restart(self):
        it, dup = M.add_item({'type': 'movie', 'title': 'Spirited Away', 'year': 2001})
        self.assertFalse(dup)
        M.update_item(it['id'], {'status': 'Watched', 'rating': 9.5, 'notes': 'great'})
        M.reset_cache()                                     # same as restarting NEXUS
        got = M.query()['items']
        self.assertEqual(len(got), 1)
        self.assertEqual((got[0]['status'], got[0]['rating'], got[0]['notes']), ('Watched', 9.5, 'great'))
        self.assertEqual(got[0]['source'], 'manual')

    def test_corrupt_file_falls_back_to_backup(self):
        M.add_item({'type': 'movie', 'title': 'A'})
        M.add_item({'type': 'movie', 'title': 'B'})
        with open(os.path.join(self.tmp, 'media_library.json'), 'w') as f:
            f.write('{ this is not json')
        M.reset_cache()
        self.assertEqual(len(M.query()['items']), 1)         # the .bak copy from before the last save

    def test_statuses_depend_on_type(self):
        m = M.add_item({'type': 'movie', 'title': 'M'})[0]
        with self.assertRaises(ValueError):
            M.update_item(m['id'], {'status': 'Watching'})
        mu = M.add_item({'type': 'music', 'title': 'Song', 'kind': 'track'})[0]
        self.assertEqual(mu['status'], 'Want to Listen')
        M.update_item(mu['id'], {'status': 'Finished'})
        a = M.add_item({'type': 'tv', 'title': 'T', 'progress': {'cur': 0, 'total': 10}})[0]
        M.update_item(a['id'], {'status': 'Completed'})
        self.assertEqual(a['progress']['cur'], 10)           # finishing fills the bar

    def test_duplicates(self):
        a, d1 = M.add_item({'type': 'movie', 'title': 'Heat', 'year': 1995, 'ids': {'tmdb_movie': 949}})
        b, d2 = M.add_item({'type': 'movie', 'title': 'Different title', 'ids': {'tmdb_movie': 949}})
        self.assertTrue(d2)
        self.assertEqual(a['id'], b['id'])
        c, d3 = M.add_item({'type': 'movie', 'title': 'HEAT!', 'year': 1995})
        self.assertTrue(d3)                                  # same title + year
        d, d4 = M.add_item({'type': 'tv', 'title': 'Heat', 'year': 1995})
        self.assertFalse(d4)                                 # another media type is fine
        e, d5 = M.add_item({'type': 'movie', 'title': 'Heat', 'year': 1995}, force=True)
        self.assertFalse(d5)
        self.assertEqual(len(M.query()['items']), 3)

    def test_query_filter_sort(self):
        M.add_item({'type': 'movie', 'title': 'Bravo', 'year': 2010, 'rating': 5, 'notes': 'rainy night'})
        time.sleep(1.01)
        M.add_item({'type': 'anime', 'title': 'alpha', 'year': 2020, 'rating': 9, 'genres': ['Action']})
        time.sleep(1.01)
        M.add_item({'type': 'movie', 'title': 'Charlie', 'status': 'Watched'})
        q = lambda **k: [i['title'] for i in M.query(**k)['items']]
        self.assertEqual(q(), ['Charlie', 'alpha', 'Bravo'])
        self.assertEqual(q(sort='title'), ['alpha', 'Bravo', 'Charlie'])
        self.assertEqual(q(sort='rating'), ['alpha', 'Bravo', 'Charlie'])
        self.assertEqual(q(sort='release'), ['alpha', 'Bravo', 'Charlie'])
        self.assertEqual(q(typ='movie'), ['Charlie', 'Bravo'])
        self.assertEqual(q(status='Watched'), ['Charlie'])
        self.assertEqual(q(q='rainy'), ['Bravo'])
        self.assertEqual(q(q='action'), ['alpha'])
        self.assertEqual(M.query()['counts']['movie'], 2)

    def test_favorites_across_types_and_statuses(self):
        anime = M.add_item({'type': 'anime', 'title': 'Fav anime', 'favorite': True})[0]
        movie = M.add_item({'type': 'movie', 'title': 'Fav movie', 'favorite': True, 'status': 'Watched'})[0]
        M.add_item({'type': 'manga', 'title': 'Not a favorite'})
        fav = M.query(typ='favorites')
        self.assertEqual({x['title'] for x in fav['items']}, {'Fav anime', 'Fav movie'})
        self.assertEqual(fav['counts']['favorites'], 2)
        self.assertEqual(M.query(typ='favorites', status='Watched')['items'][0]['id'], movie['id'])
        M.update_item(anime['id'], {'favorite': False})
        self.assertEqual([x['title'] for x in M.query(typ='favorites')['items']], ['Fav movie'])

    def test_status_group_aliases_and_legacy_audio_hidden(self):
        M.add_item({'type': 'anime', 'title': 'Watching anime', 'status': 'Watching'})
        M.add_item({'type': 'manga', 'title': 'Reading manga', 'status': 'Reading'})
        M.add_item({'type': 'movie', 'title': 'Completed movie', 'status': 'Watched'})
        M.add_item({'type': 'anime', 'title': 'Planned anime', 'status': 'Plan to Watch'})
        M.add_item({'type': 'music', 'title': 'Legacy track', 'status': 'Listening', 'favorite': True})
        self.assertEqual({x['title'] for x in M.query(status='Watching')['items']}, {'Watching anime', 'Reading manga'})
        self.assertEqual([x['title'] for x in M.query(status='Completed')['items']], ['Completed movie'])
        self.assertEqual([x['title'] for x in M.query(status='Planning')['items']], ['Planned anime'])
        self.assertEqual({x['title'] for x in M.query()['items']}, {'Watching anime', 'Reading manga', 'Completed movie', 'Planned anime'})
        self.assertEqual(M.query()['counts']['favorites'], 0)

    def test_custom_lists_stats_calendar_random_and_rewatch(self):
        anime = M.add_item({'type': 'anime', 'title': 'Active anime', 'status': 'Watching',
                            'progress': {'cur': 7, 'total': 12}, 'genres': ['Action'], 'rating': 8.5})[0]
        movie = M.add_item({'type': 'movie', 'title': 'Paused movie', 'status': 'Plan to Watch'})[0]
        row = M.custom_list_create('Weekend picks')
        M.custom_list_update(row['id'], item_id=anime['id'])
        self.assertEqual(M.custom_list_update(row['id'])['items'], [anime['id']])
        self.assertEqual(M.random_pick('watching')['id'], anime['id'])
        self.assertIsNone(M.random_pick('paused'))
        filtered = M.query(filters={'genre': 'action', 'year_from': 2020, 'rating_min': 8})
        self.assertEqual([x['id'] for x in filtered['items']], [])
        M.rewatch_item(anime['id'])
        self.assertEqual((anime['rewatches'], anime['status'], anime['progress']['cur']), (1, 'Watching', 0))
        stats = M.statistics()
        self.assertEqual((stats['total'], stats['rewatches'], stats['favorites']), (2, 1, 0))
        self.assertTrue(any(x['action'] == 'rewatch' for x in M.lib()['activity']))
        M.custom_list_update(row['id'], item_id=anime['id'], remove=True)
        self.assertEqual(M.custom_list_update(row['id'])['items'], [])

    def test_anime_watch_time_uses_anilist_episode_duration(self):
        anime = self.anime(30)
        M.update_item(anime['id'], {'progress_cur': 5})
        stats = M.statistics()
        self.assertEqual(stats['estimated_anime_minutes'], 120)
        self.assertEqual(stats['estimated_anime_titles'], 1)
        self.assertEqual(stats['time_spent_minutes'], 120)
        M.rewatch_item(anime['id'])
        M.update_item(anime['id'], {'progress_cur': 2})
        stats = M.statistics()
        self.assertEqual(stats['estimated_anime_minutes'], 12 * 24 + 2 * 24)

    def test_activity_calendar_groups_events_by_day(self):
        it = M.add_item({'type': 'movie', 'title': 'Calendar title'})[0]
        M.update_item(it['id'], {'favorite': True, 'rating': 9})
        month = M.now_iso()[:7]
        activity = M.activity_calendar(month)
        self.assertEqual(activity['month'], month)
        self.assertTrue(activity['events'])
        self.assertIn('favorite', [e['action'] for e in activity['events']])

    def test_backup_roundtrip(self):
        M.add_item({'type': 'movie', 'title': 'Keep me', 'rating': 8, 'notes': 'n', 'favorite': True})
        data = json.loads(json.dumps(M.export_backup()))
        M.reset_cache()
        shutil.rmtree(self.tmp)
        os.makedirs(self.tmp)
        M.reset_cache()
        rep = M.import_backup(data)
        self.assertEqual(rep['added'], 1)
        self.assertEqual(M.import_backup(data)['added'], 0)       # importing twice does not duplicate
        self.assertEqual(len(M.query()['items']), 1)
        self.assertTrue(M.query()['items'][0]['favorite'])
        with self.assertRaises(ValueError):
            M.import_backup({'nope': 1})
        M.add_item({'type': 'movie', 'title': 'Extra'})
        M.import_backup(data, 'replace')
        self.assertEqual([i['title'] for i in M.query()['items']], ['Keep me'])
        self.assertTrue(os.path.exists(os.path.join(self.tmp, 'media_library.before-import.json')))

    def test_secrets_not_in_plain_text(self):
        M.secret_set('tmdb_key', 'SUPERSECRETKEY123')
        self.assertEqual(M.secret_get('tmdb_key'), 'SUPERSECRETKEY123')
        M.secret_set('tmdb_key', '')
        self.assertEqual(M.secret_get('tmdb_key'), '')
        self.assertNotIn('tmdb_key', M.status() and json.dumps(M.status()))      # never sent to the page


class AniListSync(Base):
    def test_connect_and_bad_token(self):
        with self.assertRaises(M.ApiError):
            M.anilist_connect('x' * 30)
        self.assertEqual(M.secret_get('anilist_token'), '')
        self.connect()
        s = M.status()['anilist']
        self.assertTrue(s['connected'])
        self.assertEqual(s['user'], 'tester')
        self.assertNotIn(self.al.valid_token, json.dumps(M.status()))

    def test_pull_whole_list(self):
        self.connect()
        self.al.fmt = 'POINT_100'
        self.al.put(1, 'COMPLETED', 12, 85, 'loved it')
        self.al.put(2, 'PAUSED', 3, 0, '')
        self.al.put(3, 'REPEATING', 5, 60, '')
        rep = M.anilist_sync()
        self.assertEqual(rep['added'], 3)
        by = {i['ids']['anilist']: i for i in M.query()['items']}
        self.assertEqual((by['1']['status'], by['1']['rating'], by['1']['notes']), ('Completed', 8.5, 'loved it'))
        self.assertEqual(by['2']['status'], 'On Hold')
        self.assertEqual(by['3']['status'], 'Watching')
        self.assertEqual(by['1']['progress'], {'cur': 12, 'total': 12, 'unit': 'episodes'})
        self.assertEqual(M.anilist_sync()['pushed'] + M.anilist_sync()['pulled'], 0)   # second sync: nothing changes

    def test_local_edit_pushes_immediately(self):
        self.connect()
        it = self.anime(30)                                   # adding creates the entry on AniList
        self.assertEqual(self.al.entries[30]['status'], 'PLANNING')
        M.update_item(it['id'], {'status': 'Watching', 'progress_cur': 4, 'rating': 7.5, 'notes': 'ep 4 was great'})
        e = self.al.entries[30]
        self.assertEqual((e['status'], e['progress'], e['score'], e['notes']), ('CURRENT', 4, 7.5, 'ep 4 was great'))
        self.assertFalse(it['sync']['anilist']['dirty'])

    def test_completing_pulls_back_anilists_adjustment(self):
        self.connect()
        it = self.anime(30)
        M.update_item(it['id'], {'status': 'Completed'})
        self.assertEqual(self.al.entries[30]['progress'], 12)
        self.assertEqual(it['progress']['cur'], 12)

    def test_remote_change_comes_back(self):
        self.connect()
        it = self.anime(30)
        self.al.put(30, 'COMPLETED', 12, 9, 'changed on the website')
        rep = M.anilist_sync()
        self.assertEqual(rep['pulled'], 1)
        self.assertEqual((it['status'], it['rating'], it['notes']), ('Completed', 9.0, 'changed on the website'))

    def test_conflict_newer_wins_and_is_reported(self):
        self.connect()
        it = self.anime(30)
        # both sides change the same field after the last sync; AniList's edit is newer
        it['sync']['anilist']['local_updated'] = 100
        it['progress']['cur'] = 5
        self.al.put(30, 'PLANNING', 8)
        rep = M.anilist_sync()
        self.assertEqual(len(rep['conflicts']), 1)
        self.assertEqual(rep['conflicts'][0]['field'], 'progress')
        self.assertEqual((rep['conflicts'][0]['kept'], it['progress']['cur']), ('AniList', 8))
        # and the other way round: local edit is newer
        it['sync']['anilist']['local_updated'] = time.time() + 1000
        it['progress']['cur'] = 2
        self.al.put(30, 'PLANNING', 11)
        rep = M.anilist_sync()
        self.assertEqual(rep['conflicts'][0]['kept'], 'here')
        self.assertEqual(self.al.entries[30]['progress'], 2)
        self.assertTrue(M.lib()['log'])                        # conflicts are kept in the log

    def test_first_link_existing_remote_entry_is_not_overwritten(self):
        self.connect()
        self.al.put(30, 'COMPLETED', 12, 9, 'already mine')
        it = self.anime(30)                                   # added from search with default values
        self.assertEqual((it['status'], it['rating']), ('Completed', 9.0))
        self.assertEqual(self.al.entries[30]['notes'], 'already mine')

    def test_removed_on_anilist_is_kept_locally(self):
        self.connect()
        it = self.anime(30)
        del self.al.entries[30]
        rep = M.anilist_sync()
        self.assertEqual(rep['unlinked'], 1)
        self.assertEqual(len(M.query()['items']), 1)
        self.assertIn('Removed on AniList', it['sync']['anilist']['note'])
        M.update_item(it['id'], {'status': 'Watching'})        # editing puts it back
        self.assertIn(30, self.al.entries)

    def test_remove_can_delete_remote(self):
        self.connect()
        it = self.anime(30)
        msg = M.remove_item(it['id'], delete_remote=True)
        self.assertNotIn(30, self.al.entries)
        self.assertIn('removed', msg.lower())
        it2 = self.anime(31, 'Other')
        M.remove_item(it2['id'])
        self.assertIn(31, self.al.entries)                      # default: AniList is left alone

    def test_expired_token(self):
        self.connect()
        it = self.anime(30)
        self.al.valid_token = 'something-else-entirely-1234'
        M.update_item(it['id'], {'status': 'Watching'})          # push fails with 401, edit is kept and marked pending
        self.assertEqual(M.status()['anilist']['auth'], 'expired')
        self.assertTrue(it['sync']['anilist']['dirty'])
        with self.assertRaises(M.ApiError) as c:
            M.anilist_sync()
        self.assertIn('expired', str(c.exception))
        self.assertEqual(M.status()['pending'], 1)
        # new token -> pending edit goes out
        self.al.valid_token = 'brand-new-token-brand-new-1'
        M.anilist_connect(self.al.valid_token)
        M.anilist_sync()
        self.assertEqual(self.al.entries[30]['status'], 'CURRENT')

    def test_network_error_marks_pending_not_lost(self):
        self.connect()
        it = self.anime(30)
        self.al.fail = (0, 'No connection (offline)')
        M.update_item(it['id'], {'status': 'Watching', 'progress_cur': 3})
        self.assertEqual((it['status'], it['progress']['cur']), ('Watching', 3))
        self.assertTrue(it['sync']['anilist']['dirty'])
        self.al.fail = None
        M.anilist_sync()
        self.assertEqual(self.al.entries[30]['progress'], 3)
        self.assertFalse(it['sync']['anilist']['dirty'])

    def test_manual_entry_gets_linked_to_the_same_show(self):
        self.connect()
        manual = M.add_item({'type': 'anime', 'title': 'Show 40', 'year': 2020})[0]
        self.al.put(40, 'CURRENT', 6, 0, '')
        M.anilist_sync()
        self.assertEqual(len(M.query()['items']), 1)
        self.assertEqual((manual['ids'].get('anilist'), manual['progress']['cur']), ('40', 6))

    def test_score_formats(self):
        for fmt, local, remote in [('POINT_100', 7.5, 75), ('POINT_10', 7.4, 7), ('POINT_5', 8, 4), ('POINT_3', 8, 3), ('POINT_10_DECIMAL', 7.5, 7.5)]:
            self.assertEqual(M.score_to_remote(local, fmt), remote, fmt)
        self.assertEqual(M.score_from_remote(75, 'POINT_100'), 7.5)
        self.assertEqual(M.score_from_remote(4, 'POINT_5'), 8.0)
        self.assertEqual(M.score_from_remote(2, 'POINT_3'), 6.0)
        self.assertIsNone(M.score_from_remote(0, 'POINT_10'))

    def test_unchanged_local_rating_is_not_rewritten_by_rounding(self):
        self.connect()
        self.al.fmt = 'POINT_10'
        it = self.anime(30)
        M.update_item(it['id'], {'rating': 7.4})
        it['rating'] = 7.4                                      # user typed a precise value
        M.anilist_sync()
        self.assertEqual(it['rating'], 7.4)

    def test_manga_search_splits_by_country(self):
        r = M.al_search('leveling', 'manga')
        self.assertEqual([x['type'] for x in r], ['manhwa', 'manhua', 'manga'])
        self.assertEqual((r[0]['creator'], r[0]['progress']['total'], r[0]['kind']), ('Author A, Artist B', 50, 'manga'))
        self.assertTrue(r[0]['url'].endswith('/manga/50'))
        it = M.clean_item(r[0])
        self.assertEqual((it['status'], it['progress']['unit']), ('Plan to Read', 'chapters'))
        self.assertEqual(M.al_search('bebop')[0]['type'], 'anime')

    def test_manga_two_way_sync(self):
        self.connect()
        it = self.manga(50)
        self.assertEqual(self.al.entries[50]['status'], 'PLANNING')
        with self.assertRaises(ValueError):
            M.update_item(it['id'], {'status': 'Watching'})                # anime wording is not a manga status
        M.update_item(it['id'], {'status': 'Reading', 'progress_cur': 17, 'rating': 8, 'notes': 'ch 17 slaps'})
        e = self.al.entries[50]
        self.assertEqual((e['status'], e['progress'], e['score'], e['notes']), ('CURRENT', 17, 8, 'ch 17 slaps'))
        self.al.put(50, 'PAUSED', 20, 8, 'ch 17 slaps', manga=True, country='KR')       # changed on the AniList site
        rep = M.anilist_sync()
        self.assertEqual((it['status'], it['progress']['cur'], rep['pulled']), ('On Hold', 20, 1))
        M.update_item(it['id'], {'status': 'Completed'})
        self.assertEqual((self.al.entries[50]['status'], self.al.entries[50]['progress'], it['progress']['cur']), ('COMPLETED', 50, 50))

    def test_full_sync_pulls_anime_and_manga_lists(self):
        self.connect()
        self.al.put(1, 'COMPLETED', 12, 9)
        self.al.put(50, 'CURRENT', 33, 7, manga=True, country='KR')
        self.al.put(51, 'PLANNING', 0, 0, manga=True, country='CN')
        self.al.put(53, 'DROPPED', 4, 0, manga=True, country='JP')
        rep = M.anilist_sync()
        self.assertEqual(rep['added'], 4)
        by = {i['ids']['anilist']: i for i in M.query()['items']}
        self.assertEqual([(by[k]['type'], by[k]['status']) for k in ('1', '50', '51', '53')],
                         [('anime', 'Completed'), ('manhwa', 'Reading'), ('manhua', 'Plan to Read'), ('manga', 'Dropped')])
        self.assertEqual(by['50']['progress']['cur'], 33)
        self.assertEqual(M.query(typ='manhwa')['total'], 4)
        self.assertEqual(M.anilist_sync()['added'], 0)
        del self.al.entries[50]
        self.assertEqual(M.anilist_sync()['unlinked'], 1)
        self.assertEqual(len(M.query()['items']), 4)                        # nothing is deleted here

    def test_manga_and_anime_with_same_title_are_not_duplicates(self):
        self.anime(30, 'Berserk')
        self.assertFalse(M.add_item(M._al_media_item(self.al.media(52, 'Berserk', True)))[1])

    def test_search_and_annotate(self):
        r = M.al_search('bebop')
        self.assertEqual(r[0]['title'], 'Cowboy Bebop')
        self.assertEqual((r[0]['creator'], r[0]['year'], r[0]['progress']['total']), ('Studio X', 2020, 12))
        self.assertNotIn('<br>', r[0]['description'])


class FakeTMDB:
    def __init__(self):
        self.calls = []

    def __call__(self, method, url, headers=None, body=None, form=None, **k):
        self.calls.append(url)
        u = urllib.parse.urlparse(url)
        q = urllib.parse.parse_qs(u.query)
        assert u.path.startswith('/3'), url
        has_auth = bool((headers or {}).get('Authorization')) or 'api_key' in q
        if not has_auth:
            raise M.ApiError(401, 'Invalid API key')
        p = u.path[2:]
        if p == '/search/multi':
            return {'results': [{'media_type': 'movie', 'id': 129, 'title': 'Spirited Away', 'release_date': '2001-07-20', 'poster_path': '/p.jpg',
                                 'overview': 'Chihiro...', 'genre_ids': [16], 'vote_average': 8.5},
                                {'media_type': 'person', 'id': 5, 'name': 'Someone'},
                                {'media_type': 'tv', 'id': 1396, 'name': 'Breaking Bad', 'first_air_date': '2008-01-20', 'poster_path': None,
                                 'overview': 'x', 'genre_ids': [18], 'vote_average': 8.9}]}
        if p.startswith('/genre/'):
            return {'genres': [{'id': 16, 'name': 'Animation'}, {'id': 18, 'name': 'Drama'}]}
        if p == '/movie/129':
            return {'id': 129, 'imdb_id': 'tt0245429', 'overview': 'Full overview', 'genres': [{'name': 'Animation'}],
                    'credits': {'crew': [{'job': 'Director', 'name': 'Hayao Miyazaki'}, {'job': 'Writer', 'name': 'x'}]}}
        if p == '/tv/1396':
            return {'id': 1396, 'created_by': [{'name': 'Vince Gilligan'}], 'number_of_episodes': 62, 'external_ids': {'imdb_id': 'tt0903747'}, 'genres': [{'name': 'Drama'}]}
        if p.startswith('/find/'):
            tt = p.split('/')[-1]
            if tt == 'tt0245429':
                return {'movie_results': [{'id': 129, 'title': 'Spirited Away', 'release_date': '2001-07-20', 'poster_path': '/p.jpg', 'genre_ids': [16], 'overview': 'o'}], 'tv_results': []}
            if tt == 'tt0903747':
                return {'movie_results': [], 'tv_results': [{'id': 1396, 'name': 'Breaking Bad', 'first_air_date': '2008-01-20', 'genre_ids': [18]}]}
            return {'movie_results': [], 'tv_results': []}
        raise AssertionError(url)


class TmdbImdb(Base):
    def setUp(self):
        super().setUp()
        self.tm = FakeTMDB()
        M._http = self.tm
        M._GENRES.clear()

    def test_needs_key(self):
        with self.assertRaises(M.ApiError) as c:
            M.tm_search('x')
        self.assertIn('TMDB key', str(c.exception))

    def test_search_add_enriches_with_imdb_id(self):
        M.secret_set('tmdb_key', 'a' * 32)
        res = M.tm_search('spirited')
        self.assertEqual([r['type'] for r in res], ['movie', 'tv'])
        self.assertEqual(res[0]['genres'], ['Animation'])
        self.assertTrue(res[0]['cover'].endswith('/p.jpg'))
        it, dup = M.add_item(res[0])
        self.assertEqual((it['creator'], it['ids']['imdb']), ('Hayao Miyazaki', 'tt0245429'))
        tv, _ = M.add_item(res[1])
        self.assertEqual((tv['creator'], tv['progress']['total']), ('Vince Gilligan', 62))
        self.assertTrue(any('api_key=' in u for u in self.tm.calls))
        M.secret_set('tmdb_key', 'x.' * 40)                          # the long read-access token goes in a header
        self.tm.calls.clear()
        M.tm_search('again')
        self.assertFalse(any('api_key=' in u for u in self.tm.calls))

    def test_imdb_ratings_csv(self):
        M.secret_set('tmdb_key', 'a' * 32)
        csv_text = ('\ufeffConst,Your Rating,Date Rated,Title,Original Title,URL,Title Type,IMDb Rating,Runtime (mins),Year,Genres,Num Votes,Release Date,Directors\n'
                    'tt0245429,10,2024-01-02,Spirited Away,Sen to Chihiro,https://www.imdb.com/title/tt0245429/,Movie,8.6,125,2001,"Animation, Family",900000,2001-07-20,Hayao Miyazaki\n'
                    'tt0903747,9,2024-02-03,Breaking Bad,Breaking Bad,https://www.imdb.com/title/tt0903747/,TV Series,9.5,49,2008,Drama,2000000,2008-01-20,\n'
                    'tt9999999,7,2024-03-03,Some Episode,x,https://www.imdb.com/title/tt9999999/,TV Episode,8,40,2010,Drama,10,2010-01-01,\n'
                    'tt0000001,6,2024-03-03,Unknown to TMDB,x,https://www.imdb.com/title/tt0000001/,Movie,6,90,1999,Comedy,10,1999-01-01,Nobody\n')
        job = {'done': 0, 'total': 0}
        rep = M.imdb_import(csv_text, 'auto', False, 'Completed', job)
        self.assertEqual((rep['mode'], rep['added'], rep['unsupported'], rep['not_enriched']), ('ratings', 3, 1, 1))
        items = {i['title']: i for i in M.query()['items']}
        self.assertEqual((items['Spirited Away']['status'], items['Spirited Away']['rating']), ('Watched', 10.0))
        self.assertEqual((items['Breaking Bad']['status'], items['Breaking Bad']['rating']), ('Completed', 9.0))
        self.assertEqual(items['Unknown to TMDB']['ids']['imdb'], 'tt0000001')
        self.assertEqual(job['done'], 4)
        rep2 = M.imdb_import(csv_text, 'auto', False, 'Completed')
        self.assertEqual((rep2['added'], rep2['skipped']), (0, 3))          # re-import changes nothing
        M.update_item(items['Spirited Away']['id'], {'rating': 6})
        rep3 = M.imdb_import(csv_text, 'auto', False, 'Completed')
        self.assertEqual(M.query(q='spirited')['items'][0]['rating'], 6.0)  # your edit is kept ...
        M.imdb_import(csv_text, 'auto', True, 'Completed')
        self.assertEqual(M.query(q='spirited')['items'][0]['rating'], 10.0)  # ... unless you choose overwrite

    def test_imdb_watchlist_csv_without_tmdb_key(self):
        csv_text = ('Position,Const,Created,Modified,Description,Title,Original Title,URL,Title Type,IMDb Rating,Runtime (mins),Year,Genres,Num Votes,Release Date,Directors\n'
                    '1,tt0111161,2024-01-01,2024-01-01,,The Shawshank Redemption,,https://www.imdb.com/title/tt0111161/,Movie,9.3,142,1994,Drama,3000000,1994-10-14,Frank Darabont\n')
        rep = M.imdb_import(csv_text)
        self.assertEqual((rep['mode'], rep['added'], rep['tmdb']), ('watchlist', 1, False))
        it = M.query()['items'][0]
        self.assertEqual((it['status'], it['creator'], it['year'], it['source']), ('Plan to Watch', 'Frank Darabont', 1994, 'imdb'))
        with self.assertRaises(ValueError):
            M.imdb_import('not,a,imdb,file\n1,2,3,4')

    def test_imdb_link_lookup_for_series_and_movies(self):
        with self.assertRaises(M.ApiError):
            M.imdb_lookup('https://www.imdb.com/title/tt0903747/')           # no TMDB key yet
        M.secret_set('tmdb_key', 'a' * 32)
        r = M.imdb_lookup('https://www.imdb.com/title/tt0903747/?ref_=nv_sr_srsg_0')
        self.assertEqual((r[0]['type'], r[0]['title'], r[0]['ids']['imdb']), ('tv', 'Breaking Bad', 'tt0903747'))
        self.assertEqual(M.imdb_lookup('tt0245429')[0]['type'], 'movie')
        with self.assertRaises(ValueError):
            M.imdb_lookup('breaking bad')
        with self.assertRaises(M.ApiError):
            M.imdb_lookup('tt7777777')                                       # TMDB doesn't have it
        it, dup = M.add_item(r[0])
        self.assertEqual((it['type'], it['creator'], it['progress']['total'], it['ids']['imdb']), ('tv', 'Vince Gilligan', 62, 'tt0903747'))

    def test_imdb_series_get_episode_totals(self):
        M.secret_set('tmdb_key', 'a' * 32)
        csv_text = ('Const,Your Rating,Date Rated,Title,Original Title,URL,Title Type,IMDb Rating,Runtime (mins),Year,Genres,Num Votes,Release Date,Directors\n'
                    'tt0903747,9,2024-02-03,Breaking Bad,Breaking Bad,https://www.imdb.com/title/tt0903747/,TV Series,9.5,49,2008,Drama,2000000,2008-01-20,\n'
                    'tt0000002,8,2024-02-03,Mini,Mini,https://www.imdb.com/title/tt0000002/,TV Mini Series,8,49,2008,Drama,2,2008-01-20,\n')
        rep = M.imdb_import(csv_text, 'ratings', False, 'Completed')
        bb = M.query(q='breaking')['items'][0]
        self.assertEqual((bb['type'], bb['status'], bb['creator'], bb['progress']), ('tv', 'Completed', 'Vince Gilligan', {'cur': 62, 'total': 62, 'unit': 'episodes'}))
        self.assertEqual(M.query(q='mini')['items'][0]['type'], 'tv')       # unknown to TMDB: still imported as a series
        rep = M.imdb_import(csv_text, 'ratings', False, 'Watching', None)
        self.assertEqual(rep['added'], 0)

    def test_imdb_export(self):
        M.add_item({'type': 'movie', 'title': 'A', 'ids': {'imdb': 'tt1'}, 'rating': 7})
        M.add_item({'type': 'music', 'title': 'Song', 'kind': 'track'})
        out = M.imdb_export_csv().splitlines()
        self.assertEqual(len(out), 2)
        self.assertIn('tt1', out[1])


class Routes(Base):
    def call(self, method, path, body=None, q=None):
        out = {}
        sent = {}
        M.handle(method, '/api/spotify/media/' + path, q or {}, body or {}, lambda o, code=200: out.update(o=o, code=code),
                 lambda code, data=None, ct=None, **k: sent.update(code=code, data=data, ct=ct))
        return out, sent

    def test_full_flow_over_routes(self):
        o, _ = self.call('POST', 'add', {'item': {'type': 'movie', 'title': 'Heat', 'year': 1995}})
        iid = o['o']['item']['id']
        o, _ = self.call('POST', 'add', {'item': {'type': 'movie', 'title': 'Heat', 'year': 1995}})
        self.assertTrue(o['o']['duplicate'])
        o, _ = self.call('POST', 'update', {'id': iid, 'fields': {'status': 'Watching'}})
        self.assertEqual(o['code'], 400)                                   # not a movie status
        self.assertIn('not a status', o['o']['error'])
        o, _ = self.call('POST', 'update', {'id': iid, 'fields': {'status': 'Watched', 'rating': 8}})
        self.assertEqual(o['o']['item']['rating'], 8.0)
        o, _ = self.call('GET', 'library', q={'q': ['heat'], 'type': ['movie']})
        self.assertEqual(o['o']['total'], 1)
        o, s = self.call('GET', 'imdb_csv')
        self.assertEqual(s['code'], 200)
        o, _ = self.call('POST', 'remove', {'id': iid})
        self.assertEqual(M.query()['total'], 0)

    def test_errors_are_readable(self):
        o, _ = self.call('POST', 'search', {'src': 'tmdb', 'q': 'matrix'})
        self.assertEqual(o['code'], 400)
        self.assertIn('TMDB key', o['o']['error'])
        o, _ = self.call('POST', 'sync/anilist')
        self.assertEqual(o['code'], 200)                                    # runs as a job
        time.sleep(0.3)
        j = M.JOBS[o['o']['id']]
        self.assertEqual(j['state'], 'error')
        self.assertIn('not connected', j['error'])
        o, _ = self.call('POST', 'settings', {'tmdb_key': 'k' * 32, 'autosync': True, 'interval': 1})
        self.assertTrue(o['o']['tmdb']['configured'])
        self.assertEqual(o['o']['interval'], 5)                             # floor of 5 minutes
        self.assertNotIn('k' * 32, json.dumps(o['o']))

    def test_spotify_is_gone(self):
        o, _ = self.call('POST', 'search', {'src': 'spotify', 'q': 'daft punk'})
        self.assertEqual(o['code'], 400)
        self.assertNotIn('spotify', M.status())
        self.assertNotIn('spotify', json.dumps(M.status()['caps']).lower())
        self.assertFalse(self.call('POST', 'spotify/connect')[0])           # no such route any more
        o, _ = self.call('POST', 'search', {'src': 'anilist', 'kind': 'manga', 'q': 'solo'})
        self.assertEqual(o['o']['items'][0]['type'], 'manhwa')

    def test_cover_only_from_known_hosts(self):
        self.assertIsNone(M.cover('https://evil.example.com/x.jpg'))
        self.assertIsNone(M.cover('http://image.tmdb.org/x.jpg'))
        M._http = lambda *a, **k: (b'\xff\xd8jpegdata', 'image/jpeg')
        data, ct = M.cover('https://image.tmdb.org/t/p/w342/p.jpg')
        self.assertEqual((data[:2], ct), (b'\xff\xd8', 'image/jpeg'))
        M._http = lambda *a, **k: (_ for _ in ()).throw(AssertionError('second read must come from the cache'))
        self.assertEqual(M.cover('https://image.tmdb.org/t/p/w342/p.jpg')[0][:2], b'\xff\xd8')


if __name__ == '__main__':
    unittest.main(verbosity=1)
