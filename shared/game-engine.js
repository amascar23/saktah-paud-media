(function () {
  const STORAGE_MUTE = "saktah_muted_default_v1";
  let muted = localStorage.getItem(STORAGE_MUTE) !== "false";
  let audioCtx = null;

  function unlockAudio() {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === "suspended") audioCtx.resume();
  }

  function playTone(freq, dur = 0.2) {
    if (muted) return;
    try {
      unlockAudio();
      const o = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      o.type = "triangle";
      o.frequency.value = freq;
      g.gain.setValueAtTime(0.08, audioCtx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
      o.connect(g);
      g.connect(audioCtx.destination);
      o.start();
      o.stop(audioCtx.currentTime + dur + 0.02);
    } catch (_) {}
  }

  function speak(text) {
    if (muted || !("speechSynthesis" in window)) return;
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = "id-ID";
      u.rate = 0.92;
      window.speechSynthesis.speak(u);
    } catch (_) {}
  }

  window.SaktahGame = {
    init(config) {
      const root = document.getElementById("app");
      let themeIdx = 0;
      let mech = "drag";
      let storyStep = 0;
      let flipped = [];
      let matched = [];
      let arcadeScore = 0;
      let arcadeTarget = 0;
      let dragSelected = null;

      function render() {
        const theme = config.themes[themeIdx];
        root.innerHTML = `
          <style>
            :root { --cream:#FAF7F2; --card:#FFFDF9; --cloud:#DCEBFA; --sage:#DCEAE2; --butter:#F7EBC9; --ink:#27332D; --muted:#5C6B63; --accent:#2F5D4B; }
            body { margin:0; font-family:system-ui,sans-serif; background:var(--cream); color:var(--ink); padding:18px; }
            .wrap { max-width:960px; margin:0 auto; }
            .top { background:var(--card); border-radius:24px; padding:20px 24px; display:flex; flex-wrap:wrap; justify-content:space-between; gap:12px; align-items:center; border:1px solid rgba(47,93,75,.12); }
            .btn { border:0; border-radius:14px; padding:9px 14px; font-weight:700; cursor:pointer; background:var(--cloud); color:var(--ink); }
            .btn.active, .btn.primary { background:var(--accent); color:#fff; }
            .row { display:flex; flex-wrap:wrap; gap:8px; margin:14px 0; }
            .panel { background:var(--card); border-radius:24px; padding:24px; border:1px solid rgba(47,93,75,.1); box-shadow:0 10px 24px rgba(39,51,45,.05); }
            .grid3 { display:grid; grid-template-columns:repeat(auto-fit,minmax(180px,1fr)); gap:14px; margin-top:14px; }
            .card { border-radius:20px; padding:22px; text-align:center; background:var(--sage); cursor:pointer; user-select:none; border:2px solid transparent; font-weight:700; }
            .card:nth-child(2) { background:var(--cloud); }
            .card:nth-child(3) { background:var(--butter); }
            .card.ok { border-color:var(--accent); }
            .big { font-size:34px; display:block; margin-bottom:6px; }
            .feedback { margin-top:14px; font-weight:700; color:var(--accent); min-height:22px; }
          </style>
          <div class="wrap">
            <div class="top">
              <div>
                <h1 style="margin:0;font-size:22px;">${config.title}</h1>
                <p style="margin:4px 0 0;color:var(--muted);font-size:14px;">${config.subtitle}</p>
              </div>
              <button class="btn ${muted ? "" : "primary"}" id="muteToggle">${muted ? "Suara: OFF (Mute)" : "Suara: ON"}</button>
            </div>

            <div class="row" id="themeTabs"></div>
            <div class="row" id="mechTabs"></div>

            <div class="panel">
              <h2 style="margin:0;">${theme.name}</h2>
              <p style="margin:4px 0 0;color:var(--muted);">${theme.goal}</p>
              <div id="arena"></div>
              <div class="feedback" id="feedback"></div>
            </div>
          </div>
        `;

        document.getElementById("muteToggle").onclick = () => {
          muted = !muted;
          localStorage.setItem(STORAGE_MUTE, String(muted));
          if (!muted) { unlockAudio(); playTone(659.25, 0.16); }
          render();
        };

        const mechs = [
          ["drag", "1. Drag & Drop"],
          ["pick", "2. Tebak Gambar"],
          ["story", "3. Petualangan Cerita"],
          ["memory", "4. Memory Card"],
          ["arcade", "5. Mini-Arcade"]
        ];

        document.getElementById("themeTabs").innerHTML = config.themes.map((t, i) =>
          `<button class="btn ${i === themeIdx ? "active" : ""}" data-t="${i}">${t.name}</button>`
        ).join("");

        document.getElementById("mechTabs").innerHTML = mechs.map(([k, lbl]) =>
          `<button class="btn ${k === mech ? "active" : ""}" data-m="${k}">${lbl}</button>`
        ).join("");

        root.querySelectorAll("[data-t]").forEach(b => b.onclick = () => {
          themeIdx = Number(b.dataset.t);
          storyStep = 0; flipped = []; matched = []; arcadeScore = 0; dragSelected = null;
          render();
        });

        root.querySelectorAll("[data-m]").forEach(b => b.onclick = () => {
          mech = b.dataset.m;
          storyStep = 0; flipped = []; matched = []; arcadeScore = 0; dragSelected = null;
          render();
        });

        renderArena(theme);
      }

      function setFb(msg, speechText) {
        const el = document.getElementById("feedback");
        if (el) el.textContent = msg;
        if (speechText) speak(speechText);
      }

      function renderArena(theme) {
        const arena = document.getElementById("arena");
        const items = theme.items;

        if (mech === "drag") {
          arena.innerHTML = `
            <p style="margin-top:14px;"><b>Klik/seret kartu di atas, lalu klik kotak pasangan di bawah:</b></p>
            <div class="grid3">
              ${items.map((it, i) => `<div class="card" draggable="true" data-drag="${i}"><span class="big">${it.symbol}</span>${it.label}</div>`).join("")}
            </div>
            <div class="grid3" style="margin-top:18px;">
              ${items.map((it, i) => `<div class="card" data-drop="${i}" style="background:#fff;border:2px dashed rgba(47,93,75,.35);">Cocokkan: <b>${it.clue}</b></div>`).join("")}
            </div>
          `;
          arena.querySelectorAll("[data-drag]").forEach(el => {
            const idx = Number(el.dataset.drag);
            el.onclick = () => { dragSelected = idx; playTone(523, 0.12); setFb("Kartu dipilih: " + items[idx].label); };
            el.ondragstart = (e) => e.dataTransfer.setData("text/plain", String(idx));
          });
          arena.querySelectorAll("[data-drop]").forEach(el => {
            const idx = Number(el.dataset.drop);
            el.ondragover = (e) => e.preventDefault();
            const handleMatch = (fromIdx) => {
              if (fromIdx === idx) {
                el.classList.add("ok");
                el.innerHTML = `Pas! <b>${items[idx].symbol} ${items[idx].label}</b>`;
                playTone(784, 0.22);
                setFb("MasyaAllah, cocok!", items[idx].label);
              } else {
                playTone(310, 0.18);
                setFb("Belum pas, coba pasangan lain ya.");
              }
            };
            el.ondrop = (e) => { e.preventDefault(); handleMatch(Number(e.dataTransfer.getData("text/plain"))); };
            el.onclick = () => { if (dragSelected !== null) handleMatch(dragSelected); };
          });
        }

        if (mech === "pick") {
          const target = items[0];
          const choices = [...items].sort(() => Math.random() - 0.5);
          arena.innerHTML = `
            <p style="margin-top:14px;"><b>Tebak gambar untuk:</b> "${target.clue}"</p>
            <div class="grid3">
              ${choices.map(it => `<div class="card" data-pick="${it.label}"><span class="big">${it.symbol}</span>${it.label}</div>`).join("")}
            </div>
          `;
          arena.querySelectorAll("[data-pick]").forEach(el => {
            el.onclick = () => {
              if (el.dataset.pick === target.label) {
                el.classList.add("ok");
                playTone(880, 0.22);
                setFb("Betul! Itu " + target.label, target.label);
              } else {
                playTone(310, 0.18);
                setFb("Coba ketuk gambar yang lain ya.");
              }
            };
          });
        }

        if (mech === "story") {
          const step = theme.story[storyStep % theme.story.length];
          arena.innerHTML = `
            <div class="card" style="margin-top:14px;background:var(--cloud);cursor:default;">
              <span class="big">${step.icon}</span>
              <div style="font-size:18px;">${step.text}</div>
            </div>
            <div class="row">
              <button class="btn primary" id="nextStory">Lanjut Cerita</button>
            </div>
          `;
          document.getElementById("nextStory").onclick = () => {
            storyStep++;
            playTone(659, 0.16);
            renderArena(theme);
            setFb("Cerita berlanjut.", theme.story[storyStep % theme.story.length].text);
          };
        }

        if (mech === "memory") {
          const deck = [...items, ...items].map((it, i) => ({ ...it, uid: i })).sort(() => Math.random() - 0.5);
          arena.innerHTML = `
            <p style="margin-top:14px;"><b>Buka 2 kartu yang sama:</b></p>
            <div class="grid3">
              ${deck.map(c => `<div class="card" data-mem="${c.label}" data-uid="${c.uid}"><span class="big">?</span>Ketuk</div>`).join("")}
            </div>
          `;
          arena.querySelectorAll("[data-mem]").forEach(el => {
            el.onclick = () => {
              const uid = Number(el.dataset.uid);
              if (matched.includes(uid) || flipped.some(f => f.uid === uid)) return;
              el.innerHTML = `<span class="big">${deck.find(x => x.uid === uid).symbol}</span>${el.dataset.mem}`;
              flipped.push({ uid, label: el.dataset.mem, el });
              playTone(587, 0.12);
              if (flipped.length === 2) {
                const [a, b] = flipped;
                if (a.label === b.label) {
                  matched.push(a.uid, b.uid);
                  a.el.classList.add("ok"); b.el.classList.add("ok");
                  playTone(880, 0.2);
                  setFb("Pasangan ketemu!", a.label);
                } else {
                  setTimeout(() => {
                    a.el.innerHTML = `<span class="big">?</span>Ketuk`;
                    b.el.innerHTML = `<span class="big">?</span>Ketuk`;
                  }, 600);
                  setFb("Belum sama, coba lagi.");
                }
                flipped = [];
              }
            };
          });
        }

        if (mech === "arcade") {
          arcadeTarget = arcadeTarget % items.length;
          const target = items[arcadeTarget];
          arena.innerHTML = `
            <p style="margin-top:14px;"><b>Skor: ${arcadeScore}</b> — Ketuk cepat: <b>${target.label}</b></p>
            <div class="grid3">
              ${items.map((it, i) => `<div class="card" data-arc="${i}"><span class="big">${it.symbol}</span>${it.label}</div>`).join("")}
            </div>
          `;
          arena.querySelectorAll("[data-arc]").forEach(el => {
            el.onclick = () => {
              const i = Number(el.dataset.arc);
              if (i === arcadeTarget) {
                arcadeScore++;
                arcadeTarget = (arcadeTarget + 1) % items.length;
                playTone(784 + arcadeScore * 30, 0.16);
                setFb("Keren! Skor bertambah.", items[i].label);
              } else {
                playTone(280, 0.16);
                setFb("Bukan yang itu, fokus ke " + target.label);
              }
              renderArena(theme);
            };
          });
        }
      }

      render();
    }
  };
})();
