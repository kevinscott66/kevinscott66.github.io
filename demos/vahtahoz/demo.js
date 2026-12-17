const frame = document.querySelector('iframe');
const info = document.querySelector('dialog');
let snapshot = null;
let bootTimer;
const problem = document.querySelector('#problem');
function launch() {
  clearTimeout(bootTimer);
  problem.hidden = true;
  bootTimer = setTimeout(() => { problem.hidden = false; }, 15000);
  frame.src = 'workspace.html?v=0b00c3448c7b';
}
document.querySelector('#retry').onclick = launch;
window.addEventListener('message', event => {
  if (event.source !== frame.contentWindow || event.origin !== 'null') return;
  if (event.data === 'rendered') {
    clearTimeout(bootTimer);
    problem.hidden = true;
  }
  if (event.data === 'ready') frame.contentWindow.postMessage({snapshot}, '*');
  if (event.data?.type === 'switch' && Array.isArray(event.data.entries)) {
    snapshot = event.data.entries;
    launch();
  }
});
document.querySelector('#info').onclick = () => info.showModal();
document.querySelector('#reset').onclick = () => {
  if (!confirm('Вернуть обе базы в исходное состояние? Изменения в демо будут потеряны.')) return;
  snapshot = null;
  launch();
};
launch();
