/* 移动端交互增强：抽屉式侧栏 + 手势，不改变原有业务逻辑 */
(function () {
  'use strict';

  var bar = document.querySelector('.topbar');
  var side = document.querySelector('.sidebar');
  if (!bar || !side) return;

  var btn = document.createElement('button');
  btn.className = 'nav-toggle';
  btn.type = 'button';
  btn.setAttribute('aria-label', '打开菜单');
  btn.innerHTML = '<span></span><span></span><span></span>';
  bar.insertBefore(btn, bar.firstChild);

  var mask = document.createElement('div');
  mask.className = 'nav-mask';
  document.body.appendChild(mask);

  function isOpen() { return document.body.classList.contains('nav-open'); }
  function open() { document.body.classList.add('nav-open'); }
  function close() { document.body.classList.remove('nav-open'); }

  btn.addEventListener('click', function (e) {
    e.preventDefault();
    if (isOpen()) close(); else open();
  });
  mask.addEventListener('click', close);

  /* 点击侧栏里的可导航项后自动收起 */
  side.addEventListener('click', function (e) {
    if (!isOpen()) return;
    var hit = e.target.closest('.side-item, .sec-item, .sec-chip, .mini-btn, .chap-head');
    if (hit && !hit.classList.contains('chap-head')) setTimeout(close, 40);
  });

  /* 答题页侧滑：从左缘右滑打开，向左滑收起 */
  var sx = 0, sy = 0, tracking = false;
  document.addEventListener('touchstart', function (e) {
    if (e.touches.length !== 1) return;
    var t = e.touches[0];
    sx = t.clientX; sy = t.clientY;
    tracking = !isOpen() && sx < 28;
  }, { passive: true });

  document.addEventListener('touchend', function (e) {
    if (!tracking) return;
    tracking = false;
    var t = e.changedTouches[0];
    var dx = t.clientX - sx, dy = t.clientY - sy;
    if (dx > 55 && Math.abs(dy) < 60) open();
  }, { passive: true });

  var ox = 0, oy = 0, dragging = false;
  side.addEventListener('touchstart', function (e) {
    if (!isOpen() || e.touches.length !== 1) return;
    ox = e.touches[0].clientX; oy = e.touches[0].clientY; dragging = true;
  }, { passive: true });
  side.addEventListener('touchend', function (e) {
    if (!dragging) return;
    dragging = false;
    var t = e.changedTouches[0];
    var dx = t.clientX - ox, dy = t.clientY - oy;
    if (dx < -45 && Math.abs(dy) < 60) close();
  }, { passive: true });

})();
