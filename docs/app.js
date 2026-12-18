const $ = id => document.getElementById(id);
const player = document.querySelector('video');
const upcoming = document.createElement('video');
upcoming.preload = 'auto';
const demo = [
  {name:'Pulse', file:'pulse.mp3'},
  {name:'Low Tide', file:'tide.mp4', video:true},
  {name:'Shimmer', file:'shimmer.mp3'}
];
const api = 'https://www.googleapis.com/drive/v3/files';
const storage = 'sync-util-pwa.v1';
let library = {roots:[], tracks:[]};
let state = {drive:false, index:0, position:0};
try {
  library = JSON.parse(localStorage.getItem(storage)) || library;
  state = JSON.parse(localStorage.getItem(storage + '.player')) || state;
  if (state.drive && !library.tracks[state.index]) state = {drive:false,index:0,position:0};
} catch {
  $('warning').textContent = 'Saved data unavailable.';
}

function save(indexChanged = false) {
  try {
    if (indexChanged) localStorage.setItem(storage, JSON.stringify(library));
    localStorage.setItem(storage + '.player', JSON.stringify(state));
  } catch {
    $('warning').textContent = 'Device storage unavailable or full. Changes may be lost.';
  }
}

const queue = () => state.drive ? library.tracks : demo;
const current = () => queue()[state.index];
const clock = seconds => Math.floor(seconds/60) + ':' + String(Math.floor(seconds%60)).padStart(2,'0');
function timeline() {
  const length = player.duration || (state.drive ? 0 : 15);
  $('elapsed').textContent = clock(state.position);
  $('duration').textContent = length ? clock(length) : '–:––';
  $('seek').max = length || state.position;
  $('seek').value = state.position;
  $('seek').disabled = !player.readyState;
}

function render() {
  $('source').textContent = state.drive ? 'Drive' : 'Demo';
  $('count').textContent = 'Now playing · ' + (state.index+1) + ' / ' + queue().length;
  $('title').textContent = current().name;
  $('library').textContent = library.tracks.length ? library.tracks.length + ' indexed' : 'Set up';
  $('use').disabled = !library.tracks.length || state.drive;
  $('prev').disabled = state.index === 0;
  $('next').disabled = state.index === queue().length-1;
  $('queue').replaceChildren(...queue().map((track,i) => {
    const row = document.createElement('button');
    row.innerHTML = '<small></small><span></span><small></small>';
    row.firstChild.textContent = String(i+1).padStart(2,'0');
    row.children[1].textContent = track.name;
    row.lastChild.textContent = track.video ? 'MP4' : 'MP3';
    if (i === state.index) row.setAttribute('aria-current','true');
    row.onclick = () => select(state.drive,i,true);
    return row;
  }));
  const active = $('queue').querySelector('[aria-current]');
  $('queue').scrollTop = active.offsetTop - $('queue').firstChild.offsetTop;
}

let sessionKey = '';
function url(track) {
  return track.file || api + '/' + encodeURIComponent(track.id) + '?' +
    new URLSearchParams({alt:'media',supportsAllDrives:true,key:sessionKey});
}
function release(element) {
  element.removeAttribute('src');
  element.load();
}
function load() {
  release(player);
  release(upcoming);
  player.hidden = !current().video;
  $('notice').textContent = '';
  if (state.drive && !sessionKey) {
    $('notice').textContent = 'Enter your Drive key below, then tap Play.';
  } else {
    player.src = url(current());
    const next = queue()[state.index+1];
    if (next) upcoming.src = url(next);
  }
  if (navigator.mediaSession && window.MediaMetadata) {
    navigator.mediaSession.metadata = new MediaMetadata({title:current().name, artist:'Sync Util',
      artwork:[{src:'512.png',sizes:'512x512',type:'image/png'}]});
  }
  timeline();
}

function play() {
  if (state.drive && !player.hasAttribute('src')) {
    sessionKey = $('key').value.trim();
    if (!sessionKey) {
      document.querySelector('details').open = true;
      $('key').focus();
      return;
    }
    load();
  }
  $('notice').textContent = '';
  player.play().catch(error => {
    if (error.name !== 'AbortError') $('notice').textContent = 'Playback blocked or unavailable. Check access and tap Play.';
  });
}
function select(drive,index,start=false,position=0) {
  state = {drive,index,position};
  save();
  render();
  load();
  if (start) play();
}
function step(delta) {
  const i = state.index + delta;
  if (queue()[i]) select(state.drive,i,true);
}
player.onloadedmetadata = () => {
  if (state.position) player.currentTime = Math.min(state.position,player.duration);
  timeline();
};
function checkpoint() {
  if (!player.readyState) return;
  state.position = player.currentTime;
  save();
  timeline();
}
player.ontimeupdate = checkpoint;
document.addEventListener('visibilitychange',checkpoint);
window.addEventListener('pagehide',checkpoint);
player.onended = () => step(1);
player.onplay = () => $('play').textContent = 'Pause';
player.onpause = () => $('play').textContent = 'Play';
player.onerror = () => $('notice').textContent = 'Media unavailable. Check connection, key and file access.';
$('seek').oninput = () => player.currentTime = Number($('seek').value);
$('play').onclick = () => player.paused ? play() : player.pause();
$('prev').onclick = () => step(-1);
$('next').onclick = () => step(1);
$('demo').onclick = () => select(false,0,true);
$('use').onclick = () => select(true,0);
if (navigator.mediaSession) {
  const actions = {play, pause:()=>player.pause(), previoustrack:()=>step(-1), nexttrack:()=>step(1)};
  for (const [action,handler] of Object.entries(actions)) {
    try { navigator.mediaSession.setActionHandler(action,handler); } catch { /* Platform dependent */ }
  }
}

const folderType = 'application/vnd.google-apps.folder';
function rootId(value) {
  const id = value.match(/\/folders\/([\w-]+)/)?.[1] || value.match(/[?&]id=([\w-]+)/)?.[1] || value;
  if (!/^[\w-]+$/.test(id)) throw Error();
  return id;
}
async function scan(roots,key,signal) {
  const seen = new Set();
  const tracks = new Map();
  async function request(path,params) {
    const query = new URLSearchParams({...params,key,supportsAllDrives:true});
    const result = await fetch(api + path + '?' + query,{signal,cache:'no-store',credentials:'omit'});
    if (!result.ok) throw Error();
    return result.json();
  }
  async function visit(id) {
    if (seen.has(id)) return;
    seen.add(id);
    let pageToken;
    do {
      const params = {q:"'" + id + "' in parents and trashed = false",
        fields:'nextPageToken,incompleteSearch,files(id,name,mimeType)',
        pageSize:1000,includeItemsFromAllDrives:true,orderBy:'name'};
      if (pageToken) params.pageToken = pageToken;
      const data = await request('',params);
      if (data.incompleteSearch) throw Error();
      for (const file of data.files) {
        if (file.mimeType === folderType) await visit(file.id);
        else if (/\.mp[34]$/i.test(file.name) || ['audio/mpeg','video/mp4'].includes(file.mimeType)) {
          tracks.set(file.id,{id:file.id,name:file.name,video:/\.mp4$/i.test(file.name) || file.mimeType==='video/mp4'});
        }
      }
      pageToken = data.nextPageToken;
    } while (pageToken);
  }
  for (const root of roots) {
    const meta = await request('/'+root,{fields:'mimeType'});
    if (meta.mimeType !== folderType) throw Error();
    await visit(root);
  }
  return Array.from(tracks.values());
}

let pending;
async function refresh(manual) {
  const key = $('key').value.trim() || sessionKey;
  if (!key) {
    $('message').textContent = 'Enter a test key first.';
    return;
  }
  pending?.abort();
  const controller = pending = new AbortController();
  $('message').textContent = 'Reading folders…';
  try {
    const roots = manual ? $('folders').value.split(/[,\s]+/).filter(Boolean).map(rootId) : library.roots;
    const tracks = await scan(roots,key,controller.signal);
    if (controller.signal.aborted) return;
    if (!tracks.length) {
      $('message').textContent = 'No playable tracks found. Index unchanged.';
      return;
    }
    const active = current().id;
    const index = tracks.findIndex(track => track.id === active);
    if (state.drive && index < 0 && !player.paused) {
      $('message').textContent = 'Current track missing. Pause before replacing the queue.';
      return;
    }
    library = {roots,tracks};
    sessionKey = key;
    if (state.drive && index >= 0) {
      state.index = index;
      if (!player.hasAttribute('src') || player.error || player.paused && manual) load();
      else if (tracks[index+1]) upcoming.src = url(tracks[index+1]);
      else release(upcoming);
    } else if (state.drive || (manual && player.paused)) select(true,0);
    save(true);
    render();
    $('message').textContent = tracks.length + ' tracks indexed. Media streams on demand.';
  } catch {
    if (!controller.signal.aborted) $('message').textContent = 'Refresh failed. Check folders, key and network. Index unchanged.';
  }
}
$('refresh').onclick = () => refresh(true);
$('clear').onclick = () => {
  pending?.abort();
  library = {roots:[],tracks:[]};
  sessionKey = $('key').value = $('folders').value = $('message').textContent = '';
  if (state.drive) select(false,0);
  try { localStorage.removeItem(storage); } catch { $("warning").textContent = "Could not erase storage."; }
  save();
  render();
};
$('folders').value = library.roots.join('\n');
$('key').onchange = () => {
  pending?.abort();
  sessionKey = $('key').value.trim();
  if (state.drive && (player.paused || !sessionKey)) load();
  if (sessionKey && library.roots.length) refresh(false);
};
render();
load();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js')
  .catch(() => $('warning').textContent = 'Offline shell unavailable.');
