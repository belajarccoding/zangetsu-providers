// Hanime — custom 18+ anime provider for Zangetsu

var SOURCE_ID = (typeof __SOURCE_ID !== 'undefined' && __SOURCE_ID)
  ? String(__SOURCE_ID) : 'hanime';

var SITE = 'https://hanime.tv';
var API_VIDEO = SITE + '/api/v8/video?id=';
var API_SEARCH = 'https://search.htv-services.com/';
var UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 '
  + '(KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

function getInfo() {
  return {
    name: 'Hanime',
    lang: 'en',
    baseUrl: SITE,
    logo: SITE + '/favicon.ico',
    type: 'anime',
    version: '1.0.0'
  };
}

function _cleanText(s) {
  var raw = String(s || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');
  if (typeof htmlText === 'function') {
    return htmlText(raw).replace(/^\s+|\s+$/g, '');
  }
  return raw.replace(/^\s+|\s+$/g, '');
}

function _year(s) {
  var m = String(s || '').match(/(19|20)\d{2}/);
  return m ? m[0] : null;
}

function _mapCard(item) {
  if (!item || !item.slug) return null;
  var title = _cleanText(item.name || item.slug);
  return {
    id: String(item.slug),
    title: title,
    englishTitle: title,
    cover: item.cover_url || item.poster_url || null,
    url: String(item.slug),
    type: 'anime',
    sourceId: SOURCE_ID,
    subCount: 1,
    dubCount: 0
  };
}

function _searchApi(query, page, orderBy) {
  var payload = JSON.stringify({
    search_text: String(query || ''),
    tags: [],
    tags_mode: 'AND',
    brands: [],
    blacklist: [],
    order_by: orderBy || 'created_at_unix',
    ordering: 'desc',
    page: Math.max(0, (page || 1) - 1)
  });

  return fetch(API_SEARCH, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json;charset=UTF-8',
      'Accept': 'application/json, text/plain, */*',
      'User-Agent': UA,
      'Origin': SITE,
      'Referer': SITE + '/'
    },
    body: payload
  }).then(function (r) {
    var j;
    try { j = JSON.parse(r.body || 'null'); } catch (e) { return []; }
    if (!j || !j.hits) return [];
    var hits = (typeof j.hits === 'string') ? JSON.parse(j.hits) : j.hits;
    if (!hits || !hits.length) return [];
    var out = [];
    for (var i = 0; i < hits.length; i++) {
      var card = _mapCard(hits[i]);
      if (card) out.push(card);
    }
    return out;
  }).catch(function () { return []; });
}

function search(query, page, opts) {
  var q = String(query || '').trim();
  if (q.length < 1) return Promise.resolve([]);
  return _searchApi(q, page || 1, 'views');
}

function getHome(opts) {
  return Promise.all([
    _searchApi('', 1, 'views'),
    _searchApi('', 1, 'created_at_unix'),
    _searchApi('', 1, 'likes')
  ]).then(function (res) {
    var rows = [];
    if (res[0] && res[0].length) rows.push({ title: 'Trending', items: res[0] });
    if (res[1] && res[1].length) rows.push({ title: 'Recent Uploads', items: res[1] });
    if (res[2] && res[2].length) rows.push({ title: 'Most Liked', items: res[2] });
    return rows;
  }).catch(function () { return []; });
}

var _detailCache = {};
var _DETAIL_TTL = 300000;

function getDetail(url, opts) {
  var key = String(url);
  var hit = _detailCache[key];
  if (hit && (Date.now() - hit.at) < _DETAIL_TTL) {
    return Promise.resolve(hit.value);
  }
  return _fetchDetail(key).then(function (d) {
    if (d && d.episodes && d.episodes.length) {
      _detailCache[key] = { at: Date.now(), value: d };
    }
    return d;
  });
}

function _fetchDetail(slug) {
  return fetch(API_VIDEO + encodeURIComponent(slug), {
    headers: {
      'Accept': 'application/json, text/plain, */*',
      'User-Agent': UA,
      'Referer': SITE + '/videos/hentai/' + slug
    }
  }).then(function (r) {
    var j;
    try { j = JSON.parse(r.body || 'null'); } catch (e) { j = null; }
    var hv = (j && j.hentai_video) || {};
    var title = _cleanText(hv.name || slug);

    var genres = [];
    var tags = hv.hentai_tags || [];
    for (var i = 0; i < tags.length; i++) {
      if (tags[i] && tags[i].text) genres.push(_cleanText(tags[i].text));
    }

    var studios = hv.brand ? [_cleanText(hv.brand)] : [];
    var franchise = (j && j.hentai_franchise_hentai_videos) || [];
    var episodes = [];

    if (franchise.length > 0) {
      for (var k = 0; k < franchise.length; k++) {
        var ep = franchise[k];
        if (!ep || !ep.slug) continue;
        episodes.push({
          id: 'sub:' + (k + 1),
          number: k + 1,
          title: _cleanText(ep.name || ('Episode ' + (k + 1))),
          url: 'hanime://' + ep.slug,
          thumbnail: ep.poster_url || ep.cover_url || null
        });
      }
    } else {
      episodes.push({
        id: 'sub:1',
        number: 1,
        title: title,
        url: 'hanime://' + slug,
        thumbnail: hv.poster_url || hv.cover_url || null
      });
    }

    return {
      id: slug,
      title: title,
      englishTitle: title,
      url: slug,
      cover: hv.cover_url || hv.poster_url || null,
      description: _cleanText(hv.description || ''),
      status: 'Completed',
      genres: genres,
      studios: studios,
      type: 'anime',
      sourceId: SOURCE_ID,
      episodes: episodes,
      year: _year(hv.released_at),
      malId: null,
      subCount: episodes.length,
      dubCount: 0
    };
  }).catch(function () {
    return {
      id: slug,
      title: slug,
      englishTitle: slug,
      url: slug,
      cover: null,
      description: '',
      status: 'unknown',
      genres: [],
      studios: [],
      type: 'anime',
      sourceId: SOURCE_ID,
      episodes: [],
      year: null,
      malId: null,
      subCount: 0,
      dubCount: 0
    };
  });
}

function getEpisodes(url, opts) {
  return getDetail(url, opts).then(function (d) { return d.episodes; });
}

function getVideoSources(episodeUrl) {
  var slug = String(episodeUrl || '').replace('hanime://', '').replace(/^\s+|\s+$/g, '');
  if (!slug) return Promise.reject(new Error('Hanime: no video slug'));

  return fetch(API_VIDEO + encodeURIComponent(slug), {
    headers: {
      'Accept': 'application/json, text/plain, */*',
      'User-Agent': UA,
      'Referer': SITE + '/videos/hentai/' + slug
    }
  }).then(function (r) {
    var j;
    try { j = JSON.parse(r.body || 'null'); } catch (e) {
      throw new Error('Hanime: invalid JSON response');
    }

    var servers = (j && j.videos_manifest && j.videos_manifest.servers) || [];
    var rawStreams = [];
    var seen = {};

    for (var i = 0; i < servers.length; i++) {
      var list = (servers[i] && servers[i].streams) || [];
      for (var k = 0; k < list.length; k++) {
        var st = list[k];
        if (!st || !st.url || !/^https?:\/\//i.test(st.url)) continue;
        if (seen[st.url]) continue;
        seen[st.url] = 1;
        rawStreams.push({
          url: st.url,
          h: parseInt(st.height || 0, 10)
        });
      }
    }

    if (!rawStreams.length) {
      throw new Error('Hanime: no playable stream found');
    }

    rawStreams.sort(function (a, b) { return b.h - a.h; });

    var hdrs = {
      'User-Agent': UA,
      'Referer': SITE + '/',
      'Origin': SITE
    };

    var out = [];
    for (var m = 0; m < rawStreams.length; m++) {
      var item = rawStreams[m];
      out.push({
        url: item.url,
        quality: item.h ? (item.h + 'p') : 'auto',
        container: /\.m3u8(\?|$)/i.test(item.url) ? 'hls' : 'mp4',
        headers: hdrs,
        kind: 'sub',
        audioLang: 'ja',
        subtitles: []
      });
    }
    return out;
  });
}
