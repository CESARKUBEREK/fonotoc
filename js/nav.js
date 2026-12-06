// Menús desplegables de la cabecera (<details class="nav-dd">). Sin este script también funcionan:
// aquí solo se cierra el resto al abrir uno, y se cierran con Escape o al pulsar fuera.
(function () {
  var menus = Array.prototype.slice.call(document.querySelectorAll('.nav-dd'));
  if (!menus.length) return;
  function cerrar(excepto) {
    menus.forEach(function (d) { if (d !== excepto) d.removeAttribute('open'); });
  }
  menus.forEach(function (d) {
    d.addEventListener('toggle', function () { if (d.open) cerrar(d); });
  });
  document.addEventListener('click', function (e) {
    if (!e.target.closest || !e.target.closest('.nav-dd')) cerrar(null);
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    var abierto = menus.filter(function (d) { return d.open; })[0];
    if (abierto) { abierto.removeAttribute('open'); abierto.querySelector('summary').focus(); }
  });
})();
