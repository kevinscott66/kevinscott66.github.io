const frame = document.querySelector('iframe');
const info = document.querySelector('dialog');
let snapshot = null;
window.addEventListener('message', event => {
  if (event.source !== frame.contentWindow || event.origin !== 'null') return;
  if (event.data === 'ready') frame.contentWindow.postMessage({snapshot}, '*');
  if (event.data?.type === 'switch' && Array.isArray(event.data.entries)) {
    snapshot = event.data.entries;
    frame.src = 'workspace.html';
  }
});
document.querySelector('#info').onclick = () => info.showModal();
document.querySelector('#reset').onclick = () => {
  if (!confirm('Вернуть обе базы в исходное состояние? Изменения в демо будут потеряны.')) return;
  snapshot = null;
  frame.src = 'workspace.html';
};
frame.src = 'workspace.html';
