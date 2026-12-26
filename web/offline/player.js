'use strict';
const statusLabel = document.querySelector('#status');
const note = document.querySelector('#note');
const picker = document.querySelector('input');
const button = document.querySelector('button');
const video = document.querySelector('video');
const illustration = document.querySelector('figure');

async function installShell() {
  try {
    await navigator.serviceWorker.register('./sw.js');
    await Promise.race([
      navigator.serviceWorker.ready,
      new Promise((_, reject) => setTimeout(reject, 15000))
    ]);
    if (!(await caches.match(new URL('./player.js', location.href)))) throw Error();
    statusLabel.textContent = 'Плеер готов к офлайну';
    statusLabel.classList.add('ok');
  } catch {
    statusLabel.textContent = 'Запуск без сети не подтверждён';
  }
}
installShell();

let progressKey = null;
let lastSaved = 0;
let selection = 0;
function save() {
  if (!progressKey || !video.readyState || video.seeking || video.error) return;
  try {
    if (video.ended || video.currentTime < 1) localStorage.removeItem(progressKey);
    else localStorage.setItem(progressKey, String(Math.floor(video.currentTime)));
  } catch {
    note.textContent = 'Плеер работает, но сохранить позицию не удалось.';
  }
}
video.ontimeupdate = () => {
  if (Date.now() - lastSaved >= 5000) { save(); lastSaved = Date.now(); }
};
video.onpause = video.onended = video.onseeked = save;
window.addEventListener('pagehide', save);
document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
button.onclick = () => picker.click();

picker.onchange = async () => {
  const file = picker.files[0];
  if (!file) return;
  picker.value = '';
  const current = ++selection;
  save();
  progressKey = null;
  const previousURL = video.src;
  video.pause();
  video.removeAttribute('src');
  video.load();
  if (previousURL) URL.revokeObjectURL(previousURL);
  note.textContent = file.name;
  button.textContent = 'Выбрать другое видео';
  video.hidden = false;
  illustration.hidden = true;
  let key = null;
  let position = 0;
  try {
    const id = new TextEncoder().encode(JSON.stringify([file.name, file.size, file.lastModified]));
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', id));
    key = 'frame-local:' + Array.from(digest, n => n.toString(16).padStart(2,'0')).join('');
    position = Number(localStorage.getItem(key));
  } catch {
    note.textContent = 'Видео откроется без сохранения позиции.';
  }
  if (current !== selection) return;
  video.onloadedmetadata = () => {
    if (position > 0 && position < video.duration - 1) video.currentTime = position;
    progressKey = key;
  };
  video.onerror = () => {
    note.textContent = 'Не удалось прочитать видео. Проверьте, что файл сохранён на устройстве. Попробуйте MP4 с видео H.264 и звуком AAC.';
    video.hidden = true;
    illustration.hidden = false;
  };
  video.src = URL.createObjectURL(file);
};
