(() => {
'use strict';
const cfg = window.NIGHTMANGA_SUPABASE;
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let sb, user = null, isAdmin = false;
let currentBook = null, currentPages = [], currentIndex = 0, readerMode = 'long';
let readerUrls = [], imageScale = 100, pageWidth = 100, readerTheme = 'dark';
let libraryRows = [];

function readerSettingsKey() { return `nightmanga-reader-settings:${user?.id || 'guest'}`; }
function loadReaderSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(readerSettingsKey()) || 'null');
    if (!saved || typeof saved !== 'object') throw new Error('No saved settings');
    pageWidth = Math.min(100, Math.max(45, Number(saved.pageWidth) || 100));
    imageScale = Math.min(125, Math.max(75, Number(saved.imageScale) || 100));
    readerTheme = ['black','dark','light'].includes(saved.readerTheme) ? saved.readerTheme : 'black';
  } catch {
    pageWidth = 100; imageScale = 100; readerTheme = 'black';
  }
}
function saveReaderSettings() {
  try { localStorage.setItem(readerSettingsKey(), JSON.stringify({pageWidth,imageScale,readerTheme})); } catch {}
}

function mount() {
  const section = document.createElement('section');
  section.id = 'sharedLibrary';
  section.innerHTML = `
    <style>
      #sharedLibrary .nm-card{cursor:pointer;transition:transform .18s,border-color .18s}
      #sharedLibrary .nm-card:hover{transform:translateY(-3px);border-color:#8064ad}
      #sharedLibrary .nm-card:focus-visible,#sharedLibrary button:focus-visible{outline:2px solid #c5a5ff;outline-offset:3px}
      #sharedLibrary .nm-reader{background:#05060a;max-width:980px;margin:0 auto;border-radius:12px;overflow:hidden;min-height:180px;transition:background .2s}
      #sharedLibrary .nm-reader.theme-dark{background:#111522}
      #sharedLibrary .nm-reader.theme-black{background:#000}
      #sharedLibrary .nm-reader.theme-light{background:#e8e8ed}
      #sharedLibrary .nm-page{display:block;width:var(--nm-page-width,100%);max-width:100%;height:auto;margin:0 auto 5px;transform:scale(var(--nm-image-scale,1));transform-origin:top center}
      #sharedLibrary .nm-reader.theme-light .nm-page{box-shadow:0 0 0 1px #bbb}
      #sharedLibrary .nm-thumbs{display:flex;gap:8px;overflow-x:auto;padding:3px 2px 10px}
      #sharedLibrary .nm-thumb{width:62px;height:84px;flex:none;object-fit:cover;border:2px solid transparent;border-radius:7px;cursor:pointer;background:#252a3b}
      #sharedLibrary .nm-thumb.active{border-color:#b991ff;box-shadow:0 0 0 2px #b991ff33}
      #sharedLibrary .nm-progress{height:5px;background:#30364c;border-radius:9px;overflow:hidden}
      #sharedLibrary .nm-progress>i{display:block;height:100%;width:0;background:#b991ff;transition:width .15s}
      #sharedLibrary .nm-reader-toolbar{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
      #sharedLibrary .nm-reader-toolbar select,#sharedLibrary .nm-reader-toolbar input{background:#0d1120;color:#f4f1fb;border:1px solid #424963;border-radius:8px;padding:8px}
      #sharedLibrary .nm-reader-toolbar input[type=range]{padding:0;max-width:120px}
      #sharedLibrary .nm-reader-toolbar label{font-size:12px;color:#a6abc0;display:flex;align-items:center;gap:6px}
      #sharedLibrary .nm-reader-nav{display:flex;justify-content:space-between;align-items:center;gap:10px;max-width:980px;margin:14px auto}
      #sharedLibrary .nm-reader-nav span{color:#a6abc0;font-size:13px}
      #sharedLibrary .nm-reader-head{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:15px}
      #sharedLibrary .nm-reader-head h2{margin:8px 0 3px}
      #sharedLibrary .nm-reader-panel{background:linear-gradient(145deg,#171b2b,#111522);border:1px solid #30364c;border-radius:13px;padding:13px;margin:12px 0}
      #sharedLibrary .nm-search{max-width:330px;min-width:190px;background:#0d1120;border:1px solid #424963;border-radius:9px;padding:10px 12px;color:white}
      #sharedLibrary .nm-card .cover{position:relative}
      #sharedLibrary .nm-card .nm-card-progress{height:3px;background:#30364c}
      #sharedLibrary .nm-card .nm-card-progress i{display:block;height:100%;background:#b991ff}
      #sharedLibrary .nm-reader:fullscreen{max-width:none;width:100vw;height:100vh;overflow:auto;border-radius:0;padding:12px}
      @media(max-width:600px){#sharedLibrary .nm-search{max-width:none;width:100%}#sharedLibrary .nm-page{width:var(--nm-page-width,100%);max-width:100%}#sharedLibrary .nm-reader-toolbar{gap:6px}}
    </style>
    <div class="toolbar" style="margin-top:34px">
      <div><div class="eyebrow">СООБЩЕСТВО NIGHTMANGA</div><h2 class="heading">Общая библиотека</h2>
      <div class="muted">Публикации видны всем только после одобрения.</div></div>
    </div>
    <div id="nmAuth" class="panel">
      <h3 style="margin-top:0">Вход или регистрация</h3>
      <label class="fieldlabel" for="nmEmail">Электронная почта</label>
      <input id="nmEmail" type="email" autocomplete="email" placeholder="name@example.com" style="width:100%">
      <label class="fieldlabel" for="nmPassword">Пароль</label>
      <input id="nmPassword" type="password" autocomplete="current-password" placeholder="Не менее 6 символов" style="width:100%">
      <div class="formrow" style="margin-top:12px;flex-wrap:wrap">
        <button class="btn" id="nmLogin">Войти</button><button class="btn secondary" id="nmSignup">Создать аккаунт</button>
      </div><div id="nmAuthMsg" class="small" role="status"></div>
    </div>
    <div id="nmAccount" class="panel hidden">
      <div class="formrow" style="justify-content:space-between;flex-wrap:wrap"><span id="nmUser" class="muted"></span><button class="btn secondary" id="nmLogout">Выйти</button></div>
      <h3>Отправить манхву на модерацию</h3>
      <label class="fieldlabel" for="nmTitle">Название</label><input id="nmTitle" type="text" maxlength="120" style="width:100%">
      <label class="fieldlabel" for="nmDesc">Описание</label><input id="nmDesc" type="text" maxlength="2000" style="width:100%">
      <label class="fieldlabel" for="nmFiles">Страницы (JPG, PNG, WEBP, GIF; до 12 МБ каждая)</label>
      <input id="nmFiles" type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple style="width:100%">
      <button class="btn" id="nmSubmit" style="margin-top:12px">Отправить на проверку</button><div id="nmSubmitMsg" class="small" role="status"></div>
    </div>
    <div id="nmAdmin" class="panel hidden"><h3 style="margin-top:0">Модерация</h3><div id="nmQueue"></div></div>
    <div id="nmLibrary">
      <div class="formrow" style="justify-content:space-between;flex-wrap:wrap;margin:20px 0 12px">
        <h3 style="margin:0">Опубликованные манхвы</h3>
        <div class="formrow" style="flex-wrap:wrap">
          <input id="nmSearch" class="nm-search" type="search" placeholder="Поиск по названию…" aria-label="Поиск по названию">
          <select id="nmSort" class="nm-search" style="max-width:190px;min-width:150px" aria-label="Сортировка">
            <option value="new">Сначала новые</option><option value="old">Сначала старые</option><option value="az">По названию А–Я</option>
          </select>
        </div>
      </div>
      <div id="nmPublic" class="grid"><div class="empty">Загрузка…</div></div>
    </div>
    <div id="nmReaderView" class="hidden">
      <div class="nm-reader-head">
        <div><button class="btn secondary" id="nmBack">← К библиотеке</button><div class="eyebrow" style="margin-top:15px">ЧИТАЛЬНАЯ КОМНАТА</div><h2 class="heading" id="nmReaderTitle"></h2><div class="muted" id="nmReaderInfo"></div></div>
        <button class="btn secondary" id="nmFullscreen">⛶ На весь экран</button>
      </div>
      <div class="nm-progress" aria-label="Прогресс чтения"><i id="nmProgressBar"></i></div>
      <div class="nm-reader-panel">
        <div class="formrow" style="justify-content:space-between;flex-wrap:wrap;margin-bottom:10px">
          <strong>Настройки чтения</strong><span id="nmSavedInfo" class="small">Прогресс сохраняется автоматически</span>
        </div>
        <div class="nm-reader-toolbar">
          <label>Режим <select id="nmMode"><option value="long">Длинная лента</option><option value="single">По одной странице</option></select></label>
          <label>Фон <select id="nmTheme"><option value="black">Чёрный</option><option value="dark">Тёмный</option><option value="light">Светлый</option></select></label>
          <label>Ширина <input id="nmWidth" type="range" min="45" max="100" step="5" value="100"><span id="nmWidthVal">100%</span></label>
          <label>Масштаб <input id="nmScale" type="range" min="75" max="125" step="5" value="100"><span id="nmScaleVal">100%</span></label>
          <button class="btn secondary" id="nmResetView" type="button">Сбросить вид</button>
        </div>
      </div>
      <div class="nm-reader-panel">
        <div class="formrow" style="justify-content:space-between;flex-wrap:wrap;margin-bottom:8px">
          <strong>Страницы</strong><span class="small">Нажми на миниатюру, чтобы перейти</span>
        </div>
        <div id="nmThumbs" class="nm-thumbs"></div>
      </div>
      <div id="nmReader" class="nm-reader theme-black"></div>
      <div class="nm-reader-nav">
        <button class="btn secondary" id="nmPrev">← Назад</button>
        <span id="nmPosition">0 / 0</span>
        <button class="btn secondary" id="nmNext">Вперёд →</button>
      </div>
      <div class="small" style="text-align:center;margin:10px 0 28px">Клавиши ← и → — листать в режиме одной страницы · Home — к началу · End — к последней странице</div>
    </div>
    <h3 style="margin-top:26px">Мои отправки</h3><div id="nmMine" class="grid"><div class="muted">Войди, чтобы увидеть свои публикации.</div></div>`;
  const main = document.querySelector('main.wrap');
  const foot = main?.querySelector('.foot');
  if (main) main.insertBefore(section, foot || null);
}
function say(id, text) { const el = $(id); if (el) el.textContent = text || ''; }
function busy(v) { ['nmLogin','nmSignup','nmSubmit'].forEach(id => { if ($(id)) $(id).disabled = v; }); }
function progressKey(id) { return `nightmanga-progress:${user?.id || 'guest'}:${id}`; }
function getProgress(id) { try { return JSON.parse(localStorage.getItem(progressKey(id)) || '{}'); } catch { return {}; } }
function saveProgress() {
  if (!currentBook || !user) return;
  try { localStorage.setItem(progressKey(currentBook.id), JSON.stringify({index:currentIndex,updated:Date.now()})); } catch {}
  const p = $('nmProgressBar'); if (p) p.style.width = `${currentPages.length ? ((currentIndex+1)/currentPages.length)*100 : 0}%`;
}
function releaseReaderUrls() { readerUrls.forEach(u => URL.revokeObjectURL(u)); readerUrls = []; }
async function imageUrl(path) {
  const { data, error } = await sb.storage.from('manga-pages').createSignedUrl(path, 1800);
  if (error) throw error;
  return data.signedUrl;
}
async function renderCards(rows, target, mine = false) {
  const el = $(target); el.replaceChildren();
  if (!rows?.length) { el.innerHTML = '<div class="empty">Пока здесь пусто.</div>'; return; }
  for (const row of rows) {
    const card = document.createElement('article'); card.className = 'card nm-card';
    card.tabIndex = mine ? -1 : 0;
    if (!mine) card.setAttribute('role','button');
    const cover = document.createElement('div'); cover.className = 'cover'; cover.textContent = '✦';
    const body = document.createElement('div'); body.className = 'cardbody';
    const state = mine ? (row.status === 'approved' ? 'Опубликована' : row.status === 'rejected' ? 'Отклонена' : 'Ожидает проверки') : '';
    body.innerHTML = `<div class="cardtitle">${esc(row.title)}</div><div class="small">${esc(row.description)}</div><div class="small">${state}</div>`;
    if (!mine) {
      const hint = document.createElement('div'); hint.className = 'small'; hint.style.color = 'var(--accent)'; hint.textContent = 'Открыть для чтения →'; body.append(hint);
      const open = () => openReader(row);
      card.addEventListener('click',open);
      card.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();open();}});
    }
    // Render the card immediately; load its cover independently so a slow Storage
    // request cannot leave the public library looking empty.
    card.append(cover, body);
    el.append(card);
    sb.from('manga_pages').select('storage_path').eq('manga_id', row.id).order('page_order').limit(1)
      .then(async ({data: pages}) => {
        if (!pages?.[0] || !cover.isConnected) return;
        try {
          const img = document.createElement('img');
          img.src = await imageUrl(pages[0].storage_path);
          img.alt = `Обложка: ${row.title}`;
          if (cover.isConnected) cover.replaceChildren(img);
        } catch {}
      });
  }
}
function filterLibrary() {
  const q = ($('nmSearch')?.value || '').trim().toLocaleLowerCase('ru');
  const sort = $('nmSort')?.value || 'new';
  let rows = libraryRows.filter(x => `${x.title} ${x.description||''}`.toLocaleLowerCase('ru').includes(q));
  rows.sort(sort==='az' ? (a,b)=>a.title.localeCompare(b.title,'ru') : sort==='old' ? (a,b)=>new Date(a.created_at)-new Date(b.created_at) : (a,b)=>new Date(b.created_at)-new Date(a.created_at));
  renderCards(rows,'nmPublic');
}
async function refresh() {
  const { data: pub, error } = await sb.from('manga').select('id,title,description,status,created_at').eq('status','approved').order('created_at',{ascending:false});
  if (error) say('nmAuthMsg', 'Ошибка загрузки: ' + error.message);
  else { libraryRows = pub || []; filterLibrary(); }
  if (user) {
    const { data, error: e } = await sb.from('manga').select('id,title,description,status,created_at').eq('owner_id',user.id).order('created_at',{ascending:false});
    if (e) say('nmSubmitMsg', e.message); else await renderCards(data,'nmMine',true);
  } else { $('nmMine').innerHTML = '<div class="muted">Войди, чтобы увидеть свои публикации.</div>'; }
  if (isAdmin) await renderQueue();
}
async function renderQueue() {
  const el = $('nmQueue'); el.replaceChildren();
  const { data, error } = await sb.from('manga').select('id,title,description').eq('status','pending').order('created_at');
  if (error) { el.textContent = error.message; return; }
  if (!data.length) { el.textContent = 'Новых публикаций нет.'; return; }
  for (const item of data) {
    const box = document.createElement('div'); box.className = 'panel';
    const title = document.createElement('strong'); title.textContent = item.title;
    const desc = document.createElement('p'); desc.className = 'small'; desc.textContent = item.description || 'Без описания';
    const approve = document.createElement('button'); approve.className = 'btn'; approve.textContent = 'Одобрить';
    const reject = document.createElement('button'); reject.className = 'btn danger'; reject.textContent = 'Отклонить';
    const decide = async status => {
      approve.disabled = reject.disabled = true;
      const { error: e } = await sb.from('manga').update({status,reviewed_at:new Date().toISOString()}).eq('id',item.id);
      if (e) { say('nmAuthMsg','Ошибка модерации: '+e.message); approve.disabled = reject.disabled = false; }
      else await refresh();
    };
    approve.onclick = () => decide('approved'); reject.onclick = () => decide('rejected');
    box.append(title,desc,approve,reject); el.append(box);
  }
}
async function syncAuth() {
  const { data: { session } } = await sb.auth.getSession(); user = session?.user || null;
  loadReaderSettings();
  $('nmAuth').classList.toggle('hidden',!!user); $('nmAccount').classList.toggle('hidden',!user);
  isAdmin = user?.app_metadata?.role === 'admin';
  $('nmAdmin').classList.toggle('hidden',!isAdmin);
  if (user) $('nmUser').textContent = 'Вошёл как ' + user.email;
  await refresh();
}
async function submitManga() {
  if (!user) return say('nmSubmitMsg','Сначала войди в аккаунт.');
  const title = $('nmTitle').value.trim(), files = [...$('nmFiles').files];
  if (!title || !files.length) return say('nmSubmitMsg','Укажи название и выбери изображения.');
  if (files.some(f => !/^image\/(jpeg|png|webp|gif)$/.test(f.type) || f.size > 12*1024*1024))
    return say('nmSubmitMsg','Проверь формат и размер файлов: до 12 МБ каждый.');
  busy(true); say('nmSubmitMsg','Создаю публикацию…');
  const { data: book, error } = await sb.from('manga').insert({owner_id:user.id,title,description:$('nmDesc').value.trim()}).select().single();
  if (error) { say('nmSubmitMsg','Не удалось создать публикацию: '+error.message); busy(false); return; }
  try {
    for (let i=0;i<files.length;i++) {
      const file=files[i], ext=(file.name.split('.').pop()||'jpg').toLowerCase();
      const path=`${user.id}/${book.id}/${String(i).padStart(5,'0')}-${crypto.randomUUID()}.${ext}`;
      const { error: uploadError } = await sb.storage.from('manga-pages').upload(path,file,{contentType:file.type,upsert:false});
      if (uploadError) throw uploadError;
      const { error: rowError } = await sb.from('manga_pages').insert({manga_id:book.id,owner_id:user.id,storage_path:path,page_order:i});
      if (rowError) throw rowError;
    }
    say('nmSubmitMsg','Отправлено на проверку! После одобрения появится в общей библиотеке.');
    $('nmTitle').value=''; $('nmDesc').value=''; $('nmFiles').value=''; await refresh();
  } catch (e) { say('nmSubmitMsg','Загрузка прервалась: '+e.message+'. Не отправляй эту публикацию повторно, пока не проверишь её в «Моих отправках».'); }
  busy(false);
}
async function loadBookPages(bookId) {
  const { data, error } = await sb.from('manga_pages').select('id,storage_path,page_order').eq('manga_id',bookId).order('page_order',{ascending:true});
  if (error) throw error;
  const result = [];
  for (const p of (data || [])) result.push({...p,url:await imageUrl(p.storage_path)});
  return result;
}
async function openReader(book) {
  currentBook = book; currentPages = []; currentIndex = 0; readerMode = 'long';
  $('nmLibrary').classList.add('hidden'); $('nmReaderView').classList.remove('hidden');
  $('nmReaderTitle').textContent = book.title;
  $('nmReaderInfo').textContent = book.description || '';
  $('nmReader').innerHTML = '<div class="reader-empty">Загружаю страницы…</div>';
  window.scrollTo({top:0,behavior:'smooth'});
  try {
    currentPages = await loadBookPages(book.id);
    const saved = getProgress(book.id);
    currentIndex = Math.min(Math.max(0,Number(saved.index)||0),Math.max(0,currentPages.length-1));
    $('nmSavedInfo').textContent = saved.updated ? 'Продолжение с сохранённой страницы' : 'Приятного чтения!';
    $('nmMode').value = 'long'; $('nmTheme').value = readerTheme;
    $('nmWidth').value = pageWidth; $('nmScale').value = imageScale;
    $('nmWidthVal').textContent = pageWidth+'%'; $('nmScaleVal').textContent = imageScale+'%';
    renderReader();
    if (saved.updated && currentPages.length) setTimeout(()=>scrollToCurrent(false),100);
  } catch(e) { $('nmReader').textContent = 'Не удалось загрузить страницы: '+e.message; }
}
function applyReaderStyle() {
  const el = $('nmReader');
  el.className = 'nm-reader theme-'+readerTheme;
  el.style.setProperty('--nm-page-width',pageWidth+'%');
  el.style.setProperty('--nm-image-scale',imageScale/100);
}
function renderReader() {
  releaseReaderUrls();
  const reader = $('nmReader'), thumbs = $('nmThumbs');
  reader.replaceChildren(); thumbs.replaceChildren();
  applyReaderStyle();
  if (!currentPages.length) {
    reader.innerHTML = '<div class="reader-empty">У этой публикации пока нет страниц.</div>';
    $('nmReaderInfo').textContent = 'Страницы не найдены';
    $('nmPosition').textContent = '0 / 0'; $('nmPrev').disabled = $('nmNext').disabled = true;
    $('nmProgressBar').style.width='0%'; return;
  }
  currentPages.forEach((p,i)=>{
    const t=document.createElement('img'); t.className='nm-thumb'+(i===currentIndex?' active':'');
    t.src=p.url; t.alt='Страница '+(i+1); t.title='Страница '+(i+1);
    t.onclick=()=>{currentIndex=i;renderReader();scrollToCurrent(true);}; thumbs.append(t);
  });
  if (readerMode==='long') {
    currentPages.forEach((p,i)=>{
      const img=document.createElement('img'); img.className='nm-page'; img.src=p.url;
      img.alt='Страница '+(i+1); img.loading=i<3?'eager':'lazy'; img.dataset.pageIndex=i;
      reader.append(img);
    });
  } else {
    const img=document.createElement('img'); img.className='nm-page'; img.src=currentPages[currentIndex].url;
    img.alt='Страница '+(currentIndex+1); img.dataset.pageIndex=currentIndex; reader.append(img);
  }
  $('nmPosition').textContent=(currentIndex+1)+' / '+currentPages.length;
  $('nmPrev').disabled=currentIndex===0; $('nmNext').disabled=currentIndex===currentPages.length-1;
  $('nmProgressBar').style.width=((currentIndex+1)/currentPages.length*100)+'%';
  const activeThumb=thumbs.children[currentIndex]; if(activeThumb) activeThumb.scrollIntoView({block:'nearest',inline:'center',behavior:'smooth'});
  saveProgress();
}
function scrollToCurrent(smooth=true) {
  const target=$('nmReader').querySelector(`[data-page-index="${currentIndex}"]`);
  if(target) target.scrollIntoView({behavior:smooth?'smooth':'auto',block:'start'});
}
function changePage(delta) {
  if(!currentPages.length)return;
  currentIndex=Math.max(0,Math.min(currentPages.length-1,currentIndex+delta));
  if(readerMode==='single') renderReader();
  else {
    const target=$('nmReader').querySelector(`[data-page-index="${currentIndex}"]`);
    if(target) target.scrollIntoView({behavior:'smooth',block:'start'});
    updateProgressFromScroll();
  }
  saveProgress();
}
let scrollTick=false;
function updateProgressFromScroll() {
  if(readerMode!=='long'||!currentPages.length||scrollTick)return;
  scrollTick=true;
  requestAnimationFrame(()=>{
    scrollTick=false;
    const imgs=[...$('nmReader').querySelectorAll('.nm-page')];
    const marker=window.innerHeight*0.35;
    let best=0;
    for(let i=0;i<imgs.length;i++){const r=imgs[i].getBoundingClientRect();if(r.top<=marker)best=i;else if(i===0)best=0;}
    currentIndex=best;
    $('nmPosition').textContent=(currentIndex+1)+' / '+currentPages.length;
    $('nmProgressBar').style.width=((currentIndex+1)/currentPages.length*100)+'%';
    [...$('nmThumbs').children].forEach((t,i)=>t.classList.toggle('active',i===currentIndex));
    saveProgress();
  });
}
function closeReader() {
  releaseReaderUrls(); currentBook=null; currentPages=[];
  $('nmReaderView').classList.add('hidden'); $('nmLibrary').classList.remove('hidden');
  window.scrollTo({top:0,behavior:'smooth'});
}
function bindReaderControls() {
  $('nmBack').onclick=closeReader;
  $('nmMode').onchange=()=>{readerMode=$('nmMode').value;renderReader();if(readerMode==='long')scrollToCurrent(false);};
  $('nmTheme').onchange=()=>{readerTheme=$('nmTheme').value;applyReaderStyle();saveReaderSettings();};
  $('nmWidth').oninput=()=>{pageWidth=Number($('nmWidth').value);$('nmWidthVal').textContent=pageWidth+'%';applyReaderStyle();saveReaderSettings();};
  $('nmScale').oninput=()=>{imageScale=Number($('nmScale').value);$('nmScaleVal').textContent=imageScale+'%';applyReaderStyle();saveReaderSettings();};
  $('nmResetView').onclick=()=>{pageWidth=100;imageScale=100;readerTheme='black';$('nmWidth').value=100;$('nmScale').value=100;$('nmTheme').value='black';$('nmWidthVal').textContent='100%';$('nmScaleVal').textContent='100%';applyReaderStyle();saveReaderSettings();};
  $('nmPrev').onclick=()=>changePage(-1); $('nmNext').onclick=()=>changePage(1);
  $('nmFullscreen').onclick=async()=>{try{const el=$('nmReaderView');if(!document.fullscreenElement)await el.requestFullscreen();else await document.exitFullscreen();}catch{say('nmReaderInfo','Полноэкранный режим недоступен в этом браузере.');}};
  window.addEventListener('scroll',updateProgressFromScroll,{passive:true});
  window.addEventListener('keydown',e=>{
    if($('nmReaderView').classList.contains('hidden')||/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName||''))return;
    if(e.key==='ArrowRight'){e.preventDefault();changePage(1);}
    if(e.key==='ArrowLeft'){e.preventDefault();changePage(-1);}
    if(e.key==='Home'){e.preventDefault();currentIndex=0;if(readerMode==='single')renderReader();else scrollToCurrent();}
    if(e.key==='End'){e.preventDefault();currentIndex=Math.max(0,currentPages.length-1);if(readerMode==='single')renderReader();else scrollToCurrent();}
  });
}
async function start() {
  if (!cfg?.url || cfg.url.includes('PASTE_') || !cfg?.publishableKey || cfg.publishableKey.includes('PASTE_')) {
    say('nmAuthMsg','Сначала заполни supabase-config.js данными своего проекта.'); return;
  }
  if (!window.supabase?.createClient) { say('nmAuthMsg','Не загрузилась библиотека Supabase JS. Проверь подключение к интернету.'); return; }
  sb=window.supabase.createClient(cfg.url,cfg.publishableKey);
  $('nmLogin').onclick=async()=>{busy(true);const {error}=await sb.auth.signInWithPassword({email:$('nmEmail').value.trim(),password:$('nmPassword').value});say('nmAuthMsg',error?.message||'Вход выполнен.');if(!error)await syncAuth();busy(false);};
  $('nmSignup').onclick=async()=>{busy(true);const {data,error}=await sb.auth.signUp({email:$('nmEmail').value.trim(),password:$('nmPassword').value});say('nmAuthMsg',error?.message||(data.session?'Аккаунт создан.':'Проверь почту для подтверждения регистрации.'));if(data.session)await syncAuth();busy(false);};
  $('nmLogout').onclick=async()=>{await sb.auth.signOut();await syncAuth();};
  $('nmSubmit').onclick=submitManga;
  $('nmSearch').oninput=filterLibrary; $('nmSort').onchange=filterLibrary;
  bindReaderControls();
  sb.auth.onAuthStateChange(()=>setTimeout(()=>syncAuth(),0));
  await syncAuth();
}
mount();
start().catch(e=>say('nmAuthMsg','Ошибка Supabase: '+e.message));
})();