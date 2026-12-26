/* Comportamento no celular: sensação de botão apertado, sem atualizar ao puxar,
   agenda recolhida e avisos curtos. */
(function () {
  "use strict";
  var doc = document;

  function aviso(texto) {
    var el = doc.getElementById("aviso");
    el.textContent = texto;
    el.classList.add("show");
    clearTimeout(aviso.t);
    aviso.t = setTimeout(function () { el.classList.remove("show"); }, 1600);
  }
  window.aviso = aviso;

  // ---- Apertar: o botão afunda, solta com um pulinho, faz uma onda e vibra ----
  var ALVOS = "button, a.btn-3d, .date-current-wrap";
  doc.addEventListener("pointerdown", function (e) {
    var b = e.target.closest && e.target.closest(ALVOS);
    if (!b || b.disabled) return;
    var inicio = Date.now();
    b.classList.add("apertado");
    var onda = doc.createElement("span");
    onda.className = "onda";
    onda.style.left = e.clientX + "px";
    onda.style.top = e.clientY + "px";
    doc.body.appendChild(onda);
    setTimeout(function () { onda.remove(); }, 450);
    if (navigator.vibrate) navigator.vibrate(12);
    function solta() {
      window.removeEventListener("pointerup", solta, true);
      window.removeEventListener("pointercancel", solta, true);
      // fica afundado tempo suficiente para o olho ver, mesmo num toque rápido
      setTimeout(function () { b.classList.remove("apertado"); }, Math.max(0, 130 - (Date.now() - inicio)));
    }
    window.addEventListener("pointerup", solta, true);
    window.addEventListener("pointercancel", solta, true);
  }, { passive: true });

  // Enquanto um card está sendo arrastado, a página não pode rolar junto
  doc.addEventListener("touchmove", function (e) {
    if (doc.querySelector(".task-card.dragging")) e.preventDefault();
  }, { passive: false });
  doc.addEventListener("contextmenu", function (e) {
    if (e.target.closest(".task-card, button")) e.preventDefault();
  });

  // Iniciar/pausar muda o card de lugar: avisa o que aconteceu
  doc.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest('[data-action="toggle-doing"]');
    if (b) aviso(b.classList.contains("doing-active") ? "⏸ Pausada" : "▶ Em andamento (foi para o topo)");
  }, true);

  // ---- Agenda do Outlook: recolhida num botão pequeno ----
  var shell = doc.getElementById("shell");
  var botao = doc.getElementById("agendaBtn");
  var config = doc.getElementById("calendarSettingsBtn");
  var banner = doc.getElementById("meetingsBanner");
  botao.addEventListener("click", function () {
    if (!config.classList.contains("configured")) { config.click(); return; }
    var aberta = shell.classList.toggle("mostra-agenda");
    botao.setAttribute("aria-expanded", aberta ? "true" : "false");
  });
  doc.getElementById("agendaConfig").addEventListener("click", function () { config.click(); });
  new MutationObserver(function () {
    botao.classList.toggle("tem-reuniao", banner.classList.contains("has-meetings"));
  }).observe(banner, { attributes: true, attributeFilter: ["class"] });
})();
