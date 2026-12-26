/* Ponte com a Órbita e recompensas. Mesmo endereço (github.io) e mesmo projeto
   Firebase: quem já entrou na Órbita neste navegador entra aqui automaticamente.
   Só LÊ os itens da Órbita; a única coisa que grava é o XP ganho aqui. */
(function () {
  "use strict";
  var R = window.Regras;
  var VISTOS = "kanban-orbita-vistos-v1", FILA = "kanban-orbita-fila-v1", SOM = "kanban-orbita-som-v1";
  var BASE = "orbita-hoje-base-v1";
  var tarefasRef = null, nuvem = null, enviandoTarefas = 0, aplicandoNuvem = false, semPermissao = false;
  var CONFIG = {
    apiKey: "AIzaSyA6VoDm816XTTNiMW_hsuEI3QHezdg8q7s",
    authDomain: "dashboard-2026-19660.firebaseapp.com",
    databaseURL: "https://dashboard-2026-19660-default-rtdb.firebaseio.com",
    projectId: "dashboard-2026-19660",
    appId: "1:1080362311212:web:c8a71d4cc2d8c3d5a6bb89"
  };
  var app = null;           // ligado pelo kanban: { tasks(), date(), addTask(titulo) }
  var appData = read("dashboard2026_data_v6", {});
  var game = read("dashboard2026_jogo_v1", {});
  var gameRef = null, logado = false, enviando = false;
  var ultimoNivel = null;

  function $(id) { return document.getElementById(id); }
  // "false" é um valor válido (som desligado); só o que não existe usa o padrão
  function read(k, fallback) { try { var v = JSON.parse(localStorage.getItem(k)); return v === null ? fallback : v; } catch (e) { return fallback; } }
  function write(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function hoje() { var d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
  var calmo = function () { return window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches; };

  // ---- HUD ----
  function render() {
    var copia = JSON.parse(JSON.stringify(game || {}));
    if (read(FILA, []).length) R.aplicar(copia, read(FILA, [])); // mostra também o que ainda não subiu
    var L = R.levelInfo(R.totalXP(appData, copia));
    var tasks = app ? app.tasks().filter(function (t) { return t.date === app.date(); }) : [];
    var feitas = tasks.filter(function (t) { return t.column === "feito"; }).length;
    var pct = tasks.length ? feitas / tasks.length : 0;
    var volta = 2 * Math.PI * 34;
    $("orbitArc").style.strokeDasharray = volta;
    $("orbitArc").style.strokeDashoffset = volta * (1 - pct);
    $("orbitMoon").style.transform = "rotate(" + pct * 360 + "deg)";
    $("orbitCount").textContent = feitas + "/" + tasks.length;
    $("hudLevel").textContent = "Nível " + L.lv;
    $("hudXp").style.width = L.pct + "%";
    var seq = R.streak(copia, hoje());
    $("hudFire").textContent = "🔥 " + seq + (seq === 1 ? " dia" : " dias");
    $("hudSub").textContent = logado && semPermissao ? L.cur + " / " + L.need + " XP · atividades só neste aparelho (falta a regra no Firebase)" : logado ? L.cur + " / " + L.need + " XP · conectado à Órbita" : L.cur + " / " + L.need + " XP · ";
    if (!logado) {
      var b = document.createElement("button");
      b.className = "hud-link"; b.type = "button"; b.textContent = "Entrar na Órbita";
      b.addEventListener("click", function () { abrir("loginSheetOverlay"); });
      $("hudSub").appendChild(b);
    }
    if (ultimoNivel !== null && L.lv > ultimoNivel) premio("🚀", "Nível " + L.lv + "!", "Você subiu de nível na Órbita.");
    ultimoNivel = L.lv;
  }

  // ---- Envio do XP ----
  function enviar() {
    if (!gameRef || !logado || enviando) return;
    var ops = read(FILA, []);
    if (!ops.length) return;
    enviando = true;
    gameRef.transaction(function (atual) {
      // Sem cópia local ainda: devolve null e o Firebase repete com o valor do servidor.
      return atual === null ? atual : R.aplicar(atual, ops);
    }, function (erro, ok, snap) {
      enviando = false;
      if (erro || !ok || !snap.val()) return;
      write(FILA, read(FILA, []).slice(ops.length));
      game = snap.val();
      render();
      enviar();
    }, false);
  }

  // ---- Chamado pelo kanban sempre que as atividades mudam ----
  function atualizar() {
    var tasks = app.tasks();
    var vistos = read(VISTOS, null);
    if (vistos === null) { // primeira vez: o que já estava feito não dá XP retroativo
      write(VISTOS, R.diferencas(tasks, {}, hoje()).vistos);
      render();
      return;
    }
    var d = R.diferencas(tasks, vistos, hoje());
    write(VISTOS, d.vistos);
    if (d.ops.length) {
      write(FILA, read(FILA, []).concat(d.ops));
      var ganhos = d.ops.filter(function (o) { return o.tipo === "dar"; });
      if (ganhos.length) festejar(ganhos);
    }
    render();
    enviar();
    if (!aplicandoNuvem) sincronizar();
  }

  // ---- Atividades na nuvem (o mesmo lugar que a API lê e escreve) ----
  function sincronizar() {
    if (!tarefasRef || nuvem === null) return;
    var base = read(BASE, {});
    var m = R.mesclar(app.tasks(), nuvem, base);
    if (!enviandoTarefas) { // só confirma o que não está em voo
      Object.keys(base).forEach(function (id) { if (!m.tasks.some(function (t) { return t.id === id; }) && !(id in m.enviar)) delete base[id]; });
      Object.keys(m.confirmados).forEach(function (id) { base[id] = m.confirmados[id]; });
      write(BASE, base);
    }
    if (m.mudou) {
      // O que chega pronto da nuvem já teve o XP lançado por quem concluiu.
      var antes = read(VISTOS, {}), d = R.diferencas(m.tasks, antes, hoje());
      write(VISTOS, d.vistos);
      aplicandoNuvem = true;
      app.setTasks(m.tasks);
      aplicandoNuvem = false;
      var novos = d.ops.filter(function (o) { return o.tipo === "dar"; });
      if (novos.length) festejar(novos);
    }
    var ids = Object.keys(m.enviar);
    if (!ids.length) return;
    enviandoTarefas++;
    tarefasRef.update(m.enviar, function (erro) {
      enviandoTarefas--;
      if (erro) { semPermissao = true; render(); return; }
      var b = read(BASE, {});
      ids.forEach(function (id) { if (m.enviar[id]) b[id] = m.enviar[id]; else delete b[id]; });
      write(BASE, b);
    });
  }

  // ---- Recompensas ----
  var audio = null;
  function tocar(notas) {
    if (read(SOM, true) === false) return;
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state === "suspended") audio.resume();
      notas.forEach(function (f, i) {
        var o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + i * 0.09;
        o.type = "triangle"; o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.12, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
        o.connect(g); g.connect(audio.destination);
        o.start(t); o.stop(t + 0.3);
      });
    } catch (e) {}
  }
  function confete(n, y) {
    if (typeof window.confetti === "function") {
      window.confetti({ particleCount: n, spread: 80, startVelocity: 38, origin: { y: y }, colors: ["#6C5CE7", "#16A34A", "#F59E0B", "#DB2777"], disableForReducedMotion: true, zIndex: 90 });
    }
  }
  function festejar(ganhos) {
    var xp = ganhos.reduce(function (s, o) { return s + o.xp; }, 0);
    var zona = $("doneZone").getBoundingClientRect();
    var fly = document.createElement("div");
    fly.className = "xp-fly";
    fly.textContent = "+" + xp + " XP";
    fly.style.left = "50%";
    fly.style.top = (zona.top - 20) + "px";
    document.body.appendChild(fly);
    var alvo = $("hudXp").parentNode.getBoundingClientRect();
    if (fly.animate && !calmo()) {
      var dy = alvo.top - (zona.top - 20);
      fly.animate([
        { transform: "translate(-50%,-50%) scale(.4)", opacity: 0 },
        { transform: "translate(-50%,-130%) scale(1.35)", opacity: 1, offset: 0.3 },
        { transform: "translate(-50%,-160%) scale(1.1)", opacity: 1, offset: 0.55 },
        { transform: "translate(-50%," + dy + "px) scale(.5)", opacity: 0.2 }
      ], { duration: 1100, easing: "ease-in-out" });
    }
    setTimeout(function () {
      fly.remove();
      var hud = document.querySelector(".hud");
      hud.classList.remove("bump"); void hud.offsetWidth; hud.classList.add("bump");
    }, 1100);
    confete(90, 0.8);
    tocar([523, 659, 784]);
    if (navigator.vibrate) navigator.vibrate([18, 40, 30]);
    if (ganhos.some(function (o) { return o.bau; })) {
      setTimeout(function () {
        premio("🎁", "Baú do dia aberto!", "Você concluiu tudo e ganhou +" + R.XP_DIA_COMPLETO + " XP extra.");
      }, 700);
    }
  }
  function premio(emoji, titulo, texto) {
    $("rewardEmoji").textContent = emoji;
    $("rewardTitle").textContent = titulo;
    $("rewardText").textContent = texto;
    $("reward").classList.remove("hidden");
    confete(180, 0.6);
    tocar([523, 659, 784, 1047]);
    $("rewardOk").focus();
  }

  // ---- Trazer itens da Órbita (somente leitura) ----
  function itensOrbita() {
    var out = [];
    Object.keys(appData || {}).forEach(function (key) {
      var tab = appData[key];
      if (!tab || !tab.columns) return;
      var c = R.cols(tab);
      R.list(tab.rows).forEach(function (r) {
        if (!r) return;
        var st = c.status ? R.normStatus(r[c.status]) : "";
        if (st === "CONCLUIDO") return;
        if (key !== "metas" && st !== "ABERTO") return; // metas pendentes + o que está em jogo
        var titulo = String(r[c.item] || "").trim();
        if (titulo) out.push({ titulo: titulo, mundo: String(tab.title || key), ordem: st === "ABERTO" ? 0 : 1 });
      });
    });
    return out.sort(function (a, b) { return a.ordem - b.ordem; });
  }
  function renderImport() {
    var box = $("importList");
    box.textContent = "";
    var itens = itensOrbita();
    var ja = {};
    app.tasks().forEach(function (t) { if (t.date === app.date()) ja[t.title] = true; });
    if (!itens.length) {
      box.textContent = logado ? "Nenhuma meta pendente ou item em jogo na Órbita." : "Entre na Órbita para ver seus itens aqui.";
      return;
    }
    itens.forEach(function (it) {
      var b = document.createElement("button");
      b.type = "button"; b.className = "pick-item";
      var span = document.createElement("span");
      span.textContent = it.titulo;
      var small = document.createElement("small");
      small.textContent = it.mundo;
      span.appendChild(small);
      var mais = document.createElement("b");
      var titulo = it.titulo.slice(0, 80);
      mais.textContent = ja[titulo] ? "✓" : "+";
      b.disabled = !!ja[titulo];
      b.appendChild(span); b.appendChild(mais);
      b.addEventListener("click", function () {
        app.addTask(titulo);
        b.disabled = true; mais.textContent = "✓";
        tocar([784]);
      });
      box.appendChild(b);
    });
  }

  // ---- Telas ----
  function abrir(id) { if (id === "importSheetOverlay") renderImport(); $(id).classList.add("open"); }
  function fechar(id) { $(id).classList.remove("open"); }

  function somBotao() {
    var on = read(SOM, true) !== false;
    var alto = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9z"/>';
    $("soundToggle").innerHTML = alto + (on ? '<path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>' : '<path d="M16.5 9.5l5 5M21.5 9.5l-5 5"/>') + "</svg>";
    $("soundToggle").classList.toggle("ligado", on);
    $("soundToggle").setAttribute("aria-pressed", on ? "true" : "false");
    $("soundToggle").setAttribute("aria-label", on ? "Desligar som" : "Ligar som");
  }

  function conectar() {
    if (typeof firebase === "undefined") return;
    firebase.initializeApp(CONFIG);
    var db = firebase.database(), dados = db.ref("dashboard2026");
    gameRef = db.ref("dashboard2026_jogo");
    firebase.auth().onAuthStateChanged(function (user) {
      logado = !!user && !user.isAnonymous;
      if (!logado) { if (tarefasRef) tarefasRef.off(); tarefasRef = null; nuvem = null; render(); return; }
      fechar("loginSheetOverlay");
      tarefasRef = db.ref("orbita_hoje/tarefas");
      tarefasRef.on("value", function (s) { semPermissao = false; nuvem = s.val() || {}; sincronizar(); },
        function () { semPermissao = true; nuvem = null; render(); });
      dados.on("value", function (s) { if (s.val()) { appData = s.val(); ultimoNivel = null; render(); } });
      gameRef.on("value", function (s) { if (s.val()) { game = s.val(); ultimoNivel = null; render(); enviar(); } });
      render();
    });
    $("loginForm").addEventListener("submit", function (e) {
      e.preventDefault();
      $("loginError").textContent = "";
      firebase.auth().signInWithEmailAndPassword($("loginEmail").value.trim(), $("loginPassword").value)
        .then(function () { $("loginPassword").value = ""; })
        .catch(function () { $("loginError").textContent = "E-mail ou senha incorretos, ou sem conexão."; });
    });
  }

  window.Jogo = {
    ligar: function (ponte) {
      app = ponte;
      somBotao();
      $("soundToggle").addEventListener("click", function () {
        write(SOM, read(SOM, true) === false);
        somBotao();
        tocar([659, 988]);
        if (window.aviso) window.aviso(read(SOM, true) === false ? "🔇 Som desligado" : "🔊 Som ligado");
      });
      $("importBtn").addEventListener("click", function () { abrir("importSheetOverlay"); });
      $("rewardOk").addEventListener("click", function () { $("reward").classList.add("hidden"); });
      ["importSheetOverlay", "loginSheetOverlay"].forEach(function (id) {
        $(id).addEventListener("click", function (e) { if (e.target.id === id || e.target.hasAttribute("data-close")) fechar(id); });
      });
      window.addEventListener("online", enviar);
      conectar();
      atualizar();
    },
    atualizar: function () { if (app) atualizar(); }
  };
})();
