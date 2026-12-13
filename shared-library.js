(() => {
'use strict';
const cfg = window.NIGHTMANGA_SUPABASE;
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let sb, user = null, isAdmin = false;

function mount() {
  const section = document.createElement('section');
  section.id = 'sharedLibrary';
  section.innerHTML = `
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
    <h3>Опубликованные манхвы</h3><div id="nmPublic" class="grid"><div class="empty">Загрузка…</div></div>
    <h3 style="margin-top:26px">Мои отправки</h3><div id="nmMine" class="grid"><div class="muted">Войди, чтобы увидеть свои публикации.</div></div>`;
  const main = document.querySelector('main.wrap');
  const foot = main?.querySelector('.foot');
  if (main) main.insertBefore(section, foot || null);
}
function say(id, text) { const el = $(id); if (el) el.textContent = text || ''; }
function busy(v) { ['nmLogin','nmSignup','nmSubmit'].forEach(id => { if ($(id)) $(id).disabled = v; }); }
async function imageUrl(path) {
  const { data, error } = await sb.storage.from('manga-pages').createSignedUrl(path, 1800);
  if (error) throw error;
  return data.signedUrl;
}
async function renderCards(rows, target, mine = false) {
  const el = $(target); el.replaceChildren();
  if (!rows?.length) { el.innerHTML = '<div class="empty">Пока здесь пусто.</div>'; return; }
  for (const row of rows) {
    const card = document.createElement('article'); card.className = 'card';
    const cover = document.createElement('div'); cover.className = 'cover'; cover.textContent = '✦';
    const body = document.createElement('div'); body.className = 'cardbody';
    const state = mine ? (row.status === 'approved' ? 'Опубликована' : row.status === 'rejected' ? 'Отклонена' : 'Ожидает проверки') : '';
    body.innerHTML = `<div class="cardtitle">${esc(row.title)}</div><div class="small">${esc(row.description)}</div><div class="small">${state}</div>`;
    const { data: pages } = await sb.from('manga_pages').select('storage_path').eq('manga_id', row.id).order('page_order').limit(1);
    if (pages?.[0]) {
      try { const img = document.createElement('img'); img.src = await imageUrl(pages[0].storage_path); cover.replaceChildren(img); } catch {}
    }
    card.append(cover, body); el.append(card);
  }
}
async function refresh() {
  const { data: pub, error } = await sb.from('manga').select('id,title,description,status').eq('status','approved').order('created_at',{ascending:false});
  if (error) say('nmAuthMsg', 'Ошибка загрузки: ' + error.message); else await renderCards(pub, 'nmPublic');
  if (user) {
    const { data, error: e } = await sb.from('manga').select('id,title,description,status').eq('owner_id',user.id).order('created_at',{ascending:false});
    if (e) say('nmSubmitMsg', e.message); else await renderCards(data,'nmMine',true);
  }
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
  sb.auth.onAuthStateChange(()=>setTimeout(()=>syncAuth(),0));
  await syncAuth();
}
mount();
start().catch(e=>say('nmAuthMsg','Ошибка Supabase: '+e.message));
})();