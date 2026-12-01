(function () {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const TARE = 1.2;
  const LO = 17.4;
  const HI = 19.0;
  const BAND_MIN = 17.7;
  const BAND_MAX = 18.3;
  const months = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

  const scale = {
    net: 18.24,
    noise: 0,
    hunting: false,
    zeroing: false,
    mode: "liquido",
    next: 18.24,
  };

  let count = 36;
  let pkg = 652.4;
  let selected = 36;
  let last = { n: 36, net: 18.24 };
  let transient = null;
  let transientTimer = 0;
  let labelKind = "caixa";
  let labelCopy = false;

  const readout = document.getElementById("readout");
  const subline = document.getElementById("subline");
  const headerWeight = document.getElementById("headerWeight");
  const modeLamp = document.getElementById("modeLamp");
  const tolMark = document.getElementById("tolMark");
  const scaleMsg = document.getElementById("scaleMsg");
  const clock = document.getElementById("clock");
  const tape = document.getElementById("tape");
  const slipSlot = document.getElementById("slipSlot");
  const slipBox = document.getElementById("slipBox");
  const slipWeight = document.getElementById("slipWeight");
  const slipKind = document.getElementById("slipKind");
  const slipTime = document.getElementById("slipTime");
  const stack = document.getElementById("stack");
  const detail = document.getElementById("boxDetail");
  const label = document.getElementById("label");
  const bars = document.getElementById("bars");
  const stamp = document.getElementById("copyStamp");
  const hrCode = document.getElementById("hrCode");
  const confirmKey = document.querySelector('[data-key="confirm"]');

  function fmtTime(d) {
    return d.toLocaleTimeString("pt-BR", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    });
  }

  function fmtDay(d) {
    return d.getDate() + " " + months[d.getMonth()] + " " + d.getFullYear();
  }

  function fmt2(n) {
    return (Math.round(n * 100) / 100).toFixed(2).replace(".", ",");
  }

  function fmt1(n) {
    return (Math.round(n * 10) / 10).toFixed(1).replace(".", ",");
  }

  function round2(n) {
    return Math.round(n * 100) / 100;
  }

  const weighed = { 36: 18.24 };

  function weightFor(n) {
    if (weighed[n] != null) return weighed[n];
    const sample = [18.24, 18.11, 18.02, 17.96, 18.3, 18.18, 18.08, 18.22, 17.88, 18.15, 18.05, 17.91, 18.27, 18.0, 18.19, 18.13];
    return sample[(n * 3) % sample.length];
  }

  function shownNet() {
    if (scale.zeroing) return 0;
    return scale.hunting ? scale.net + scale.noise : scale.net;
  }

  function inBand(net) {
    return net >= BAND_MIN && net <= BAND_MAX;
  }

  function setAnn(name, on, kind) {
    const el = document.querySelector('[data-ann="' + name + '"]');
    if (!el) return;
    el.classList.toggle("on", !!on);
    el.classList.toggle("bad", !!(on && kind === "bad"));
  }

  function renderScale() {
    const net = shownNet();
    const value = scale.zeroing ? 0 : scale.mode === "bruto" ? net + TARE : net;
    const text = fmt2(Math.abs(value) < 0.005 ? 0 : value);
    readout.textContent = text;
    headerWeight.textContent = text;
    modeLamp.textContent = scale.zeroing ? "zerando" : scale.mode === "bruto" ? "com caixa" : "banana";

    if (scale.zeroing) {
      subline.textContent = "espera";
    } else if (scale.mode === "bruto") {
      subline.textContent = "só a banana " + fmt2(net) + " · caixa vazia " + fmt2(TARE);
    } else {
      subline.textContent = "caixa vazia " + fmt2(TARE) + " kg";
    }

    const pct = Math.max(0, Math.min(1, (net - LO) / (HI - LO)));
    tolMark.style.left = pct * 100 + "%";
    tolMark.classList.toggle("bad", !scale.zeroing && !inBand(net));

    const moving = scale.hunting || scale.zeroing;
    const bad = !moving && !inBand(scale.net);
    const full = count >= 48;
    setAnn("estavel", !moving && !bad, "");
    setAnn("fora", bad, "bad");
    confirmKey.disabled = moving || bad || full;

    if (transient) {
      scaleMsg.textContent = transient.text;
      scaleMsg.className = "scale-msg " + (transient.kind || "");
      return;
    }
    if (moving && !scale.zeroing) {
      scaleMsg.textContent = "Espera. A balança ainda mexe.";
      scaleMsg.className = "scale-msg";
    } else if (scale.zeroing) {
      scaleMsg.textContent = "Zerando.";
      scaleMsg.className = "scale-msg";
    } else if (bad) {
      scaleMsg.textContent = "Peso errado. Tira da balança.";
      scaleMsg.className = "scale-msg bad";
    } else if (full) {
      scaleMsg.textContent = "Palete cheio. Abre outro.";
      scaleMsg.className = "scale-msg ok";
    } else {
      scaleMsg.textContent = "Pode passar.";
      scaleMsg.className = "scale-msg ok";
    }
  }

  function bindAll() {
    const map = {
      ratio: count + " de 48",
      pkg: fmt1(pkg),
      count: String(count),
      remain: count >= 48 ? "palete cheio" : "faltam " + (48 - count) + " para fechar",
    };
    Object.keys(map).forEach(function (key) {
      document.querySelectorAll('[data-bind="' + key + '"]').forEach(function (el) {
        el.textContent = map[key];
      });
    });
  }

  function slotButton(n) {
    const btn = document.createElement("button");
    btn.type = "button";
    const next = count < 48 ? count + 1 : 0;
    if (n <= count) {
      btn.className = "on";
      btn.textContent = String(n);
    } else if (n === next) {
      btn.className = "now";
      btn.textContent = String(n);
    }
    if (n === selected) btn.classList.add("is-sel");
    const layer = Math.ceil(n / 8);
    const pos = ((n - 1) % 8) + 1;
    btn.setAttribute("aria-label", n <= count ? "caixa " + n : "lugar vazio, andar " + layer);
    btn.addEventListener("click", function () {
      selected = n;
      renderPallets();
    });
    return btn;
  }

  function renderPallets() {
    stack.replaceChildren();

    for (let layer = 6; layer >= 1; layer--) {
      const row = document.createElement("div");
      row.className = "layer";
      const lab = document.createElement("span");
      lab.textContent = "andar " + layer;
      const slots = document.createElement("div");
      slots.className = "slots";
      for (let pos = 1; pos <= 8; pos++) slots.appendChild(slotButton((layer - 1) * 8 + pos));
      row.append(lab, slots);
      stack.appendChild(row);
    }

    const base = document.createElement("div");
    base.className = "base";
    base.setAttribute("aria-hidden", "true");
    stack.appendChild(base);
    renderDetail();
  }

  function renderDetail() {
    const layer = Math.ceil(selected / 8);
    const pos = ((selected - 1) % 8) + 1;
    if (selected <= count) {
      const w = weightFor(selected);
      detail.innerHTML =
        '<p class="eyebrow">Caixa ' + String(selected).padStart(3, "0") + "</p>" +
        '<p class="detail-peso">' + fmt2(w) + " <small>kg</small></p>" +
        "<p>Andar " + layer + ", lugar " + pos + "</p>";
      return;
    }
    detail.innerHTML =
      '<p class="eyebrow">' + (count < 48 && selected === count + 1 ? "Próxima" : "Vazia") + "</p>" +
      "<p>Andar " + layer + ", lugar " + pos + "</p>";
  }

  function syncLabel() {
    document.getElementById("labelBoxWeight").textContent = fmt2(last.net);
    document.getElementById("labelBoxNo").textContent = String(last.n).padStart(3, "0");
    document.getElementById("labelPalWeight").textContent = fmt1(pkg);
    applyLabelMode();
  }

  function prependTape(n, net, status) {
    const row = document.createElement("div");
    row.className = "tape-row";
    const cells = [String(n).padStart(3, "0"), fmt2(net), fmtTime(new Date()).slice(0, 5), status];
    cells.forEach(function (value, index) {
      const span = document.createElement("span");
      span.textContent = value;
      if (index === 3) span.className = status === "no limite" ? "lim" : "ok";
      row.appendChild(span);
    });
    tape.prepend(row);
    while (tape.children.length > 4) tape.lastElementChild.remove();
  }

  function printSlip(kind, n, net) {
    slipBox.textContent = String(n).padStart(3, "0");
    slipWeight.textContent = fmt2(net) + " kg";
    slipKind.textContent = kind;
    slipTime.textContent = fmtTime(new Date()).slice(0, 5);
    slipSlot.classList.remove("is-out");
    void slipSlot.offsetWidth;
    slipSlot.classList.add("is-out");
  }

  function say(text, kind) {
    transient = { text: text, kind: kind || "" };
    renderScale();
    clearTimeout(transientTimer);
    transientTimer = setTimeout(function () {
      transient = null;
      renderScale();
    }, 2600);
  }

  function drawBars(seed) {
    let x = 0;
    let s = seed;
    let html = "";
    while (x < 300) {
      s = (Math.imul(s, 48271) + 13) >>> 0;
      const bw = 1 + (s % 3);
      const gap = 1 + ((s >>> 3) % 3);
      html += '<rect x="' + x + '" y="0" width="' + bw + '" height="64" fill="#1b1714"/>';
      x += bw + gap;
    }
    bars.setAttribute("viewBox", "0 0 300 64");
    bars.innerHTML = html;
  }

  function applyLabelMode() {
    const pallet = labelKind === "palete";
    label.classList.toggle("as-pallet", pallet);
    document.querySelectorAll(".only-box").forEach(function (el) { el.hidden = pallet; });
    document.querySelectorAll(".only-pallet").forEach(function (el) { el.hidden = !pallet; });
    document.querySelectorAll("[data-label]").forEach(function (btn) {
      btn.classList.toggle("is-down", btn.dataset.label === labelKind);
    });
    document.querySelectorAll("[data-copy]").forEach(function (btn) {
      btn.classList.toggle("is-down", (btn.dataset.copy === "copia") === labelCopy);
    });

    const preview = pallet && count < 48;
    const copy = !pallet && labelCopy;
    stamp.hidden = !(preview || copy);
    stamp.textContent = preview ? "Aberto" : "Cópia";

    if (pallet) {
      hrCode.textContent = "palete 14 · " + count + " caixas · " + fmt1(pkg) + " kg";
    } else {
      hrCode.textContent = "lote 1847 · caixa " + String(last.n).padStart(3, "0") + " · " + fmt2(last.net) + " kg";
    }
  }

  function show() {
    document.querySelectorAll("section[data-view]").forEach(function (section) {
      section.hidden = false;
    });
    document.title = "Banana · Franca";
  }

  document.querySelector('[data-key="mode"]').addEventListener("click", function () {
    scale.mode = scale.mode === "bruto" ? "liquido" : "bruto";
    renderScale();
  });

  document.querySelector('[data-key="tare"]').addEventListener("click", function () {
    say("Caixa vazia: 1,20 kg.", "ok");
  });

  document.querySelector('[data-key="zero"]').addEventListener("click", function () {
    scale.zeroing = true;
    renderScale();
    setTimeout(function () {
      scale.zeroing = false;
      say("Balança zerada.", "ok");
    }, 800);
  });

  confirmKey.addEventListener("click", function () {
    if (confirmKey.disabled || count >= 48) return;
    count += 1;
    const net = scale.net;
    weighed[count] = net;
    pkg = Math.round((pkg + net) * 10) / 10;
    prependTape(count, net, net >= 18.25 ? "no limite" : "entrou");
    last = { n: count, net: net };
    selected = count;
    bindAll();
    renderPallets();
    syncLabel();
    printSlip("original", count, net);
    say("Caixa " + String(count).padStart(3, "0") + " entrou no palete.", "ok");
  });

  document.querySelectorAll("[data-label]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      labelKind = btn.dataset.label;
      applyLabelMode();
    });
  });

  document.querySelectorAll("[data-copy]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      labelCopy = btn.dataset.copy === "copia";
      applyLabelMode();
    });
  });

  function stampTimes() {
    const now = new Date();
    document.querySelectorAll("[data-ago]").forEach(function (row) {
      const cell = row.querySelector("[data-time]");
      if (!cell) return;
      const when = new Date(now.getTime() - Number(row.dataset.ago) * 60000);
      cell.textContent = fmtTime(when).slice(0, 5);
    });
    document.querySelectorAll("[data-day]").forEach(function (el) {
      const when = new Date(now.getFullYear(), now.getMonth(), now.getDate() + Number(el.dataset.day));
      el.textContent = fmtDay(when);
    });
    document.querySelectorAll("[data-ahead]").forEach(function (el) {
      const when = new Date(now.getTime() + Number(el.dataset.ahead) * 60000);
      el.textContent = fmtTime(when).slice(0, 5);
    });
  }

  function renderShift() {
    const hour = new Date().getHours();
    let name = "turno C";
    let windowText = "14:00–22:00";
    if (hour >= 5 && hour < 14) {
      name = "turno B";
      windowText = "05:00–14:00";
    } else if (hour >= 22 || hour < 5) {
      name = "turno A";
      windowText = "22:00–05:00";
    }
    document.getElementById("shiftLabel").textContent = name;
    document.getElementById("shiftWindow").textContent = windowText;
  }

  function cycle() {
    scale.hunting = true;
    scale.next = round2(17.62 + Math.random() * 0.86);
    renderScale();
    setTimeout(function () {
      scale.hunting = false;
      scale.net = scale.next;
      renderScale();
      setTimeout(cycle, 4200);
    }, 1600);
  }

  drawBars(1847);
  bindAll();
  renderPallets();
  applyLabelMode();
  stampTimes();
  renderShift();
  renderScale();
  show();
  clock.textContent = fmtTime(new Date());
  setInterval(function () { clock.textContent = fmtTime(new Date()); }, 1000);

  if (!reduced) {
    setInterval(function () {
      if (!scale.hunting) return;
      scale.noise = (Math.random() - 0.5) * 0.46;
      renderScale();
    }, 90);
    setTimeout(cycle, 4500);
  }
})();
