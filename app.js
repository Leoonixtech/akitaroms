/* =========================================================
   akita.hub — app logic
   ========================================================= */
(() => {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const ROMS = window.ROMS || [];

  /* ---------------- Theme toggle (Obsidian / Frost glass) ---------------- */
  const THEME_KEY = "akitahub-theme";
  function applyTheme(theme) {
    if (theme === "light") document.documentElement.setAttribute("data-theme", "light");
    else document.documentElement.removeAttribute("data-theme");
    localStorage.setItem(THEME_KEY, theme);
  }
  const urlParams = new URLSearchParams(location.search);
  const savedTheme = urlParams.get("theme") || localStorage.getItem(THEME_KEY);
  if (savedTheme === "light") applyTheme("light");
  $("#theme-toggle").addEventListener("click", () => {
    const next = document.documentElement.getAttribute("data-theme") === "light" ? "dark" : "light";
    applyTheme(next);
    toast(next === "light" ? "Frosted Pearl glass" : "Obsidian glass");
  });

  /* ---------------- Device popover ---------------- */
  const deviceBtn = $("#device-btn");
  const devicePop = $("#device-popover");
  if (deviceBtn && devicePop) {
    deviceBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      const open = devicePop.hidden;
      devicePop.hidden = !open;
      deviceBtn.setAttribute("aria-expanded", String(open));
    });
    document.addEventListener("click", (e) => {
      if (!devicePop.hidden && !e.target.closest(".device-wrap")) {
        devicePop.hidden = true;
        deviceBtn.setAttribute("aria-expanded", "false");
      }
    });
  }

  /* ---------------- Pointer-following sheen on glass ---------------- */
  document.addEventListener("pointermove", (e) => {
    const el = e.target.closest && e.target.closest(".glass");
    if (!el) return;
    const r = el.getBoundingClientRect();
    el.style.setProperty("--mx", `${e.clientX - r.left}px`);
    el.style.setProperty("--my", `${e.clientY - r.top}px`);
  }, { passive: true });

  /* ---------------- Tabs with sliding liquid lens ---------------- */
  const tabs = $$(".tab");
  const lens = $(".tab-lens");
  function moveLens(btn, immediate = false) {
    if (!btn || !lens) return;
    if (immediate) lens.classList.add("no-anim");
    lens.style.width = `${btn.offsetWidth}px`;
    lens.style.transform = `translateX(${btn.offsetLeft}px)`;
    if (immediate) {
      void lens.offsetWidth;
      lens.classList.remove("no-anim");
    }
  }
  function showTab(name, push = true, immediateLens = false) {
    if (!["roms", "guide", "faq"].includes(name)) name = "roms";
    tabs.forEach((t) => {
      const on = t.dataset.tab === name;
      t.classList.toggle("active", on);
      t.setAttribute("aria-selected", on);
      if (on) moveLens(t, immediateLens);
    });
    $$(".tab-panel").forEach((p) => p.classList.toggle("active", p.id === `tab-${name}`));
    if (push) history.replaceState(null, "", `#${name}`);
    window.scrollTo({ top: 0, behavior: push ? "smooth" : "auto" });
  }
  tabs.forEach((t) => t.addEventListener("click", () => showTab(t.dataset.tab)));
  $$("[data-tab-link]").forEach((el) =>
    el.addEventListener("click", (e) => { e.preventDefault(); showTab(el.dataset.tabLink); })
  );
  window.addEventListener("resize", () => moveLens($(".tab.active"), true));

  /* ---------------- Stats ---------------- */
  function setStat(el, to) {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      el.textContent = to;
      return;
    }
    const start = performance.now(), dur = 420;
    const tick = (now) => {
      const p = Math.min(1, (now - start) / dur);
      el.textContent = Math.round(to * (1 - Math.pow(1 - p, 3)));
      if (p < 1) requestAnimationFrame(tick);
      else el.textContent = to;
    };
    requestAnimationFrame(tick);
  }
  setStat($("#stat-total"), ROMS.length);
  setStat($("#stat-a17"), ROMS.filter((r) => r.android >= 17).length);
  setStat($("#stat-active"), ROMS.filter((r) => r.status === "active").length);

  /* ---------------- ROM grid ---------------- */
  const grid = $("#rom-grid");
  const resultsBar = $("#results-bar");
  const resultsCount = $("#results-count");
  const state = { q: "", filter: "all", sort: "featured" };
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function fmtDate(d) {
    if (!d) return "—";
    const parts = d.split("-");
    if (parts.length === 1) return d;
    const m = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][+parts[1] - 1];
    return parts.length === 3 ? `${+parts[2]} ${m} ${parts[0]}` : `${m} ${parts[0]}`;
  }

  function matches(r) {
    const f = state.filter;
    if (f === "a17" && r.android < 17) return false;
    if (f === "a16" && r.android !== 16) return false;
    if (f === "privacy" && !r.categories.includes("privacy")) return false;
    if (f === "custom" && !r.categories.includes("custom")) return false;
    if (f === "relockable" && !r.relockable) return false;
    if (f === "gapps" && !r.categories.includes("gapps")) return false;
    if (f === "active" && r.status !== "active") return false;
    if (state.q) {
      const hay = [r.name, r.tagline, r.description, r.maintainer, r.androidLabel, r.version, r.installMethod, ...r.tags].join(" ").toLowerCase();
      return state.q.split(/\s+/).every((w) => hay.includes(w));
    }
    return true;
  }

  function sorted(list) {
    const l = [...list];
    const statusRank = { active: 0, legacy: 1, eol: 2 };
    switch (state.sort) {
      case "name": return l.sort((a, b) => a.name.localeCompare(b.name));
      case "android": return l.sort((a, b) => b.android - a.android || statusRank[a.status] - statusRank[b.status] || a.featured - b.featured);
      case "updated": return l.sort((a, b) => (b.updated || "").localeCompare(a.updated || ""));
      default: return l.sort((a, b) => a.featured - b.featured);
    }
  }

  function phone(src, cls, rom, i) {
    return `<div class="phone ${cls}">
      <img src="${esc(src)}" alt="${esc(rom.name)} screenshot ${i + 1}" loading="lazy"
           onerror="this.replaceWith(Object.assign(document.createElement('div'),{className:'ph-fallback',textContent:'${esc(rom.name)}'}))" />
    </div>`;
  }

  function card(r) {
    const shots = r.screens || [];
    const phones = shots.length >= 2
      ? phone(shots[0], "p1", r, 0) + phone(shots[1], "p2", r, 1)
      : shots.length === 1 ? phone(shots[0], "solo", r, 0)
      : `<div class="phone solo"><div class="ph-fallback">${esc(r.name)}</div></div>`;
    const statusCls = r.status === "active" ? "" : r.status;
    return `
    <article class="card glass" style="--c1:${r.colors[0]};--c2:${r.colors[1]}" data-id="${r.id}">
      <div class="shots" data-id="${r.id}" role="button" tabindex="0" aria-label="View ${esc(r.name)} screenshots">
        <span class="status ${statusCls}"><i></i>${esc(r.statusLabel)}</span>
        <span class="zoom-hint">⤢ ${shots.length} screenshot${shots.length === 1 ? "" : "s"}</span>
        ${phones}
      </div>
      <div class="card-body">
        <div class="card-head">
          <div class="logo">${esc(r.initials)}</div>
          <div class="card-title">
            <button class="card-title-btn" type="button" data-details="${r.id}" title="Open ${esc(r.name)} details">
              <h3>${esc(r.name)}</h3>
            </button>
            <p>${esc(r.tagline)}</p>
          </div>
          <div class="version" title="Current rolling version">
            <b>${esc(r.version)}</b>
            <span>${esc(r.androidLabel)}</span>
          </div>
        </div>
        <p class="desc">${esc(r.description)}</p>
        <div class="tags">${r.tags.map((t) => `<span class="tag${t.includes("Relockable") ? " ok" : ""}">${esc(t)}</span>`).join("")}</div>
        <div class="meta">
          <div><span>Updated</span><b>${esc(fmtDate(r.updated))}</b></div>
          <div><span>Google</span><b title="${esc(r.gapps)}">${esc(r.gapps)}</b></div>
          <div><span>Maintainer</span><b title="${esc(r.maintainer)}">${esc(r.maintainer)}</b></div>
        </div>
        <div class="card-actions">
          <a class="btn btn-primary" href="${esc(r.download)}" target="_blank" rel="noopener noreferrer">
            <svg viewBox="0 0 24 24" width="17" height="17"><path fill="currentColor" d="M11 3h2v9.17l3.59-3.58L18 10l-6 6-6-6 1.41-1.41L11 12.17V3ZM5 18h14v2H5v-2Z"/></svg>
            Download
          </a>
          <button class="btn btn-glass" type="button" data-details="${r.id}" title="Specs &amp; flashing info">
            Details
          </button>
          <a class="btn btn-glass btn-icon" href="${esc(r.website)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(r.name)} official site" title="Official site">
            <svg viewBox="0 0 24 24" width="17" height="17"><path fill="currentColor" d="M14 3h7v7h-2V6.41l-9.29 9.3-1.42-1.42 9.3-9.29H14V3ZM5 5h6v2H5v12h12v-6h2v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z"/></svg>
          </a>
        </div>
      </div>
    </article>`;
  }

  function render() {
    const list = sorted(ROMS.filter(matches));
    grid.innerHTML = list.map(card).join("");
    $("#empty").hidden = list.length > 0;
    const filtered = state.filter !== "all" || state.q.length > 0;
    resultsBar.hidden = !filtered;
    if (filtered) {
      resultsCount.textContent = `Showing ${list.length} of ${ROMS.length} ROMs`;
    }
  }

  $("#search").addEventListener("input", (e) => { state.q = e.target.value.trim().toLowerCase(); render(); });
  $("#sort").addEventListener("change", (e) => { state.sort = e.target.value; render(); });
  $$("#chips .chip").forEach((c) => c.addEventListener("click", () => {
    $$("#chips .chip").forEach((x) => x.classList.remove("active"));
    c.classList.add("active");
    state.filter = c.dataset.filter;
    render();
  }));
  $("#clear-filters").addEventListener("click", () => {
    state.q = "";
    state.filter = "all";
    $("#search").value = "";
    $$("#chips .chip").forEach((x) => x.classList.toggle("active", x.dataset.filter === "all"));
    render();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "/" && !["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement.tagName)) {
      e.preventDefault(); showTab("roms"); $("#search").focus();
    }
  });

  /* ---------------- ROM Details Modal ---------------- */
  const modal = $("#rom-modal");
  const modalSheet = $("#rm-sheet");
  const modalBody = $("#rm-body");
  let activeModalRom = null;

  function openModal(id) {
    const r = ROMS.find((x) => x.id === id);
    if (!r) return;
    activeModalRom = r;
    modalSheet.style.setProperty("--c1", r.colors[0]);
    modalSheet.style.setProperty("--c2", r.colors[1]);
    const shots = r.screens || [];
    modalBody.innerHTML = `
      <div class="rm-grid">
        <div class="rm-gallery">
          <div class="rm-main-shot" id="rm-main-shot" role="button" tabindex="0" aria-label="Zoom screenshot">
            <img id="rm-main-img" src="${esc(shots[0] || "")}" alt="${esc(r.name)} screenshot 1" />
          </div>
          ${shots.length > 1 ? `
          <div class="rm-thumbs">
            ${shots.map((s, i) => `
              <button class="rm-thumb ${i === 0 ? "active" : ""}" type="button" data-shot-idx="${i}" aria-label="Preview screenshot ${i + 1}">
                <img src="${esc(s)}" alt="" />
              </button>`).join("")}
          </div>` : ""}
        </div>
        <div class="rm-info">
          <div class="rm-title-row">
            <div class="logo">${esc(r.initials)}</div>
            <div>
              <h2 id="rm-title">${esc(r.name)}</h2>
              <p>${esc(r.tagline)}</p>
            </div>
          </div>
          <div class="rm-badges">
            <span class="rm-badge">${esc(r.statusLabel)} · ${esc(r.version)}</span>
            <span class="rm-badge">${esc(r.androidLabel)}</span>
            <span class="rm-badge">${esc(r.installMethod)}</span>
            <span class="rm-badge ${r.relockable ? "good" : "warn"}">${r.relockable ? "🔒 Relockable bootloader" : "🔓 Keep bootloader unlocked"}</span>
          </div>
          <p class="desc">${esc(r.description)}</p>
          ${r.highlights ? `<ul class="rm-highlights">${r.highlights.map((h) => `<li>${esc(h)}</li>`).join("")}</ul>` : ""}
          <div class="rm-specs">
            <div><span>Last updated</span><b>${esc(fmtDate(r.updated))}</b></div>
            <div><span>Release cadence</span><b>${esc(r.cadence)}</b></div>
            <div><span>Google services</span><b>${esc(r.gapps)}</b></div>
            <div><span>Maintainer</span><b>${esc(r.maintainer)}</b></div>
          </div>
          <div class="rm-actions">
            <a class="btn btn-primary" href="${esc(r.download)}" target="_blank" rel="noopener noreferrer">
              <svg viewBox="0 0 24 24" width="17" height="17"><path fill="currentColor" d="M11 3h2v9.17l3.59-3.58L18 10l-6 6-6-6 1.41-1.41L11 12.17V3ZM5 18h14v2H5v-2Z"/></svg>
              Download ${esc(r.name)}
            </a>
            <button class="btn btn-glass" type="button" data-jump-guide="${esc(r.guideStep || "images")}">
              ⚡ Flash guide
            </button>
            <a class="btn btn-glass" href="${esc(r.website)}" target="_blank" rel="noopener noreferrer">
              Official site ↗
            </a>
          </div>
        </div>
      </div>`;
    modal.hidden = false;
    document.body.style.overflow = "hidden";
  }

  function closeModal() {
    modal.hidden = true;
    if (lb.hidden) document.body.style.overflow = "";
  }

  grid.addEventListener("click", (e) => {
    const dBtn = e.target.closest("[data-details]");
    if (dBtn) { openModal(dBtn.dataset.details); return; }
    const s = e.target.closest(".shots");
    if (!s) return;
    const ph = e.target.closest(".phone");
    openLb(s.dataset.id, ph && ph.classList.contains("p2") ? 1 : 0);
  });
  grid.addEventListener("keydown", (e) => {
    const s = e.target.closest(".shots");
    if (s && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); openLb(s.dataset.id); }
  });

  modalBody.addEventListener("click", (e) => {
    const thumb = e.target.closest(".rm-thumb");
    if (thumb && activeModalRom) {
      const idx = Number(thumb.dataset.shotIdx);
      $("#rm-main-img").src = activeModalRom.screens[idx];
      $("#rm-main-shot").dataset.curIdx = String(idx);
      $$(".rm-thumb", modalBody).forEach((t, i) => t.classList.toggle("active", i === idx));
      return;
    }
    if (e.target.closest("#rm-main-shot") && activeModalRom) {
      const idx = Number($("#rm-main-shot").dataset.curIdx || 0);
      openLb(activeModalRom.id, idx);
      return;
    }
    const jump = e.target.closest("[data-jump-guide]");
    if (jump) {
      const stepId = jump.dataset.jumpGuide;
      closeModal();
      showTab("guide");
      setTimeout(() => document.getElementById(stepId)?.scrollIntoView({ behavior: "smooth", block: "start" }), 100);
    }
  });
  $("#rm-close").addEventListener("click", closeModal);
  modal.addEventListener("click", (e) => { if (e.target === modal) closeModal(); });

  /* ---------------- Lightbox ---------------- */
  const lb = $("#lightbox"), lbImg = $("#lb-img"), lbCap = $("#lb-cap");
  let lbRom = null, lbIdx = 0;
  function openLb(id, idx = 0) {
    lbRom = ROMS.find((r) => r.id === id);
    if (!lbRom || !lbRom.screens.length) return;
    lbIdx = idx; updateLb(); lb.hidden = false; document.body.style.overflow = "hidden";
  }
  function updateLb() {
    const n = lbRom.screens.length;
    lbIdx = (lbIdx + n) % n;
    lbImg.src = lbRom.screens[lbIdx];
    lbImg.alt = `${lbRom.name} screenshot ${lbIdx + 1}`;
    lbCap.textContent = `${lbRom.name} · ${lbRom.version} · ${lbIdx + 1}/${n}`;
    lbImg.style.animation = "none"; void lbImg.offsetWidth; lbImg.style.animation = "";
  }
  function closeLb() {
    lb.hidden = true;
    if (modal.hidden) document.body.style.overflow = "";
  }
  $(".lb-close").addEventListener("click", closeLb);
  $(".lb-prev").addEventListener("click", () => { lbIdx--; updateLb(); });
  $(".lb-next").addEventListener("click", () => { lbIdx++; updateLb(); });
  lb.addEventListener("click", (e) => { if (e.target === lb) closeLb(); });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (!lb.hidden) { closeLb(); return; }
      if (!modal.hidden) { closeModal(); return; }
      if (devicePop && !devicePop.hidden) { devicePop.hidden = true; deviceBtn.setAttribute("aria-expanded", "false"); }
    }
    if (lb.hidden) return;
    if (e.key === "ArrowLeft") { lbIdx--; updateLb(); }
    if (e.key === "ArrowRight") { lbIdx++; updateLb(); }
  });

  /* ---------------- Toast ---------------- */
  let toastT;
  function toast(msg) {
    const t = $("#toast"); t.textContent = msg; t.classList.add("show");
    clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("show"), 1800);
  }

  /* ---------------- Flash guide ---------------- */
  const code = (lines, label = "terminal") => {
    const raw = lines.filter((l) => !l.startsWith("#")).join("\n");
    const html = lines.map((l) => l.startsWith("#")
      ? `<span class="c">${esc(l)}</span>`
      : `<span class="p">$ </span>${esc(l)}`).join("\n");
    return `<div class="code"><div class="code-bar"><i></i><i></i><i></i>${label}<button class="copy" type="button" data-copy="${esc(raw)}">Copy</button></div><pre>${html}</pre></div>`;
  };
  const callout = (type, title, body) => {
    const icons = {
      warn: '<path fill="currentColor" d="M1 21 12 2l11 19H1Zm11-3a1.25 1.25 0 1 0 0-2.5A1.25 1.25 0 0 0 12 18Zm-1-4h2V9h-2v5Z"/>',
      info: '<path fill="currentColor" d="M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20Zm-1 8v7h2v-7h-2Zm1-4a1.25 1.25 0 1 0 0 2.5A1.25 1.25 0 0 0 12 6Z"/>',
      tip: '<path fill="currentColor" d="M9 21h6v-1H9v1Zm3-19a7 7 0 0 0-4 12.74V17a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1v-2.26A7 7 0 0 0 12 2Z"/>'
    };
    return `<div class="callout ${type}"><svg viewBox="0 0 24 24" width="20" height="20">${icons[type]}</svg><div><strong>${title}</strong>${body}</div></div>`;
  };

  const STEPS = [
    {
      id: "prep", short: "Prepare everything", title: "Prepare everything", sub: "5 min · before you touch anything",
      html: `
        <ul>
          <li>A <strong>carrier-unlocked</strong> Pixel 8a (codename <code>akita</code>) — check <em>Settings → About phone → Model</em>.</li>
          <li>A computer (Windows, macOS or Linux) and a reliable <strong>USB-C data cable</strong>. Plug directly into the computer (avoid USB hubs).</li>
          <li>Battery charged above <strong>50%</strong>.</li>
          <li>A full <strong>backup</strong>: photos, 2FA authenticator codes, chat backups, and files in <code>/sdcard</code>. Removing your Google account beforehand also avoids Factory Reset Protection prompts.</li>
          <li>The ROM files for <code>akita</code> from the <a href="#roms" data-tab-link="roms">ROMs tab</a> — usually the ROM <code>.zip</code> plus boot images (<code>boot.img</code>, <code>dtbo.img</code>, <code>vendor_kernel_boot.img</code>, <code>vendor_boot.img</code>).</li>
        </ul>
        ${callout("info", "Read your ROM's own notes.", " Every maintainer publishes exact instructions and required firmware. When they differ from this guide, <strong>the maintainer's notes win</strong>.")}`
    },
    {
      id: "tools", short: "Install ADB & Fastboot", title: "Install ADB & Fastboot", sub: "Android SDK Platform-Tools",
      html: `
        <p>Download the official <a href="https://developer.android.com/tools/releases/platform-tools" target="_blank" rel="noopener">SDK Platform-Tools</a> and extract them, or install via a package manager. Always use the <strong>latest</strong> release — older fastboot binaries fail on Tensor Pixels.</p>
        <div class="paths">
          <div class="path"><h5>macOS</h5><p><code>brew install --cask android-platform-tools</code></p></div>
          <div class="path"><h5>Windows</h5><p><code>winget install Google.PlatformTools</code> — and install the <a href="https://developer.android.com/studio/run/win-usb" target="_blank" rel="noopener">Google USB Driver</a>.</p></div>
          <div class="path"><h5>Linux (Debian/Ubuntu)</h5><p><code>sudo apt install android-sdk-platform-tools</code> or extract the official zip (distro packages can lag behind).</p></div>
          <div class="path"><h5>Verify</h5><p>Open a terminal in the tools folder and check the versions below.</p></div>
        </div>
        ${code(["adb version", "fastboot --version"])}`
    },
    {
      id: "firmware", short: "Update stock firmware", title: "Update to the required stock firmware", sub: "Avoid bootloops, broken modem & fingerprint issues",
      html: `
        <p>Custom ROMs ship without full vendor firmware, so your phone must already be running the stock build the ROM targets — usually the <strong>latest</strong> monthly update matching that Android version. Install OTA updates in <em>Settings → System → Software updates</em>, or flash the required factory image via the <a href="https://flash.android.com" target="_blank" rel="noopener">Android Flash Tool</a>.</p>
        ${callout("tip", "Keep both A/B slots in sync.", " The Pixel 8a uses Virtual A/B partitions. Taking the latest OTA <em>twice</em> (or flashing a full factory image) ensures identical firmware on both slots A and B.")}
        ${callout("warn", "Watch for anti-rollback.", " Tensor G3 Pixels enforce anti-rollback on the bootloader. Never try to downgrade below your bootloader's minimum version.")}`
    },
    {
      id: "devopts", short: "Enable OEM unlocking", title: "Enable OEM unlocking & USB debugging", sub: "Developer options",
      html: `
        <ol>
          <li>Go to <em>Settings → About phone</em> and tap <strong>Build number</strong> 7 times.</li>
          <li>Open <em>Settings → System → Developer options</em>.</li>
          <li>Turn on <strong>OEM unlocking</strong> (requires an internet connection; if it stays greyed out, the unit is carrier-locked).</li>
          <li>Turn on <strong>USB debugging</strong>, plug in the phone and accept the RSA fingerprint prompt.</li>
        </ol>
        ${code(["adb devices", "# should list your serial followed by 'device' (not 'unauthorized')"])}`
    },
    {
      id: "unlock", short: "Unlock bootloader", title: "Unlock the bootloader", sub: "⚠ wipes all data",
      html: `
        <p>Reboot into the bootloader (fastboot mode) and send the unlock command. On the phone, use the <strong>volume keys</strong> to select <em>Unlock the bootloader</em> and confirm with <strong>Power</strong>.</p>
        ${code(["adb reboot bootloader", "fastboot devices", "fastboot flashing unlock"])}
        <p>The phone will factory-reset. From now on you'll see an orange <em>"Your device software can't be checked for corruption"</em> screen at boot — completely normal for an unlocked bootloader.</p>
        ${callout("info", "Installing GrapheneOS, CalyxOS or iodéOS?", " Jump straight to the <a href=\"#webinstall\">web-installer path</a> below — their browser installers automate flashing and bootloader re-locking.")}`
    },
    {
      id: "images", short: "Flash boot & recovery", title: "Flash the ROM's boot images & recovery", sub: "boot, dtbo, vendor_kernel_boot, vendor_boot",
      html: `
        <p>On <code>akita</code>, recovery lives inside the <code>vendor_boot</code> partition. Place the image files from your ROM's download page into your platform-tools folder, boot to fastboot and flash them:</p>
        ${code([
          "adb reboot bootloader",
          "fastboot flash boot boot.img",
          "fastboot flash dtbo dtbo.img",
          "fastboot flash vendor_kernel_boot vendor_kernel_boot.img",
          "fastboot flash vendor_boot vendor_boot.img",
          "# some ROMs also provide init_boot.img:",
          "# fastboot flash init_boot init_boot.img",
          "fastboot reboot recovery"
        ])}
        ${callout("info", "Match the exact build.", " Always flash the boot/recovery images from the <strong>same build date and ROM</strong> as the zip you're sideloading. Mixing images is the #1 cause of bootloops.")}`
    },
    {
      id: "format", short: "Format data", title: "Format data in recovery", sub: "Required when switching from stock or another ROM",
      html: `
        <ol>
          <li>In the ROM's recovery, choose <strong>Factory reset</strong>.</li>
          <li>Select <strong>Format data / factory reset</strong> and confirm.</li>
          <li>Return to the main recovery menu.</li>
        </ol>
        <p>Use the <strong>volume keys</strong> to move and <strong>Power</strong> to confirm (most recoveries also support touch).</p>`
    },
    {
      id: "sideload", short: "Sideload the ROM", title: "Sideload the ROM zip", sub: "adb sideload",
      html: `
        <p>In recovery select <strong>Apply update → Apply from ADB</strong>, then run on your computer:</p>
        ${code(["adb sideload rom-akita.zip", "# replace with the actual file name, e.g. lineage-24.0-20261207-nightly-akita-signed.zip"])}
        <ul>
          <li>The terminal often stops at <strong>47%</strong> or prints <code>Total xfer: 1.00x</code> — that's normal; check the phone screen for <em>Install completed</em>.</li>
          <li>Community/test-signed zips may prompt <em>"Signature verification failed"</em> — choosing <strong>Yes</strong> is expected for those builds.</li>
        </ul>
        ${callout("tip", "Vanilla build + want Google Play?", " When recovery asks to <em>reboot to recovery to install additional packages</em>, choose <strong>Yes</strong>, then choose <em>Apply from ADB</em> again and sideload a matching GApps zip (e.g. MindTheGapps arm64) <strong>before the first boot</strong>.")}`
    },
    {
      id: "boot", short: "Reboot & set up", title: "Reboot & set up", sub: "First boot takes 3–10 minutes",
      html: `
        <p>Select <strong>Reboot system now</strong>. First boot rebuilds caches and can take several minutes — let it finish undisturbed. Once on the welcome screen, set up your phone and restore your backups.</p>
        ${callout("info", "Future updates", " Most ROMs include a built-in <strong>Updater</strong> for OTA installs. For manual updates of the <em>same</em> ROM, flash any updated boot images and sideload the new zip <em>without</em> formatting (a dirty flash). Switching to a different ROM always requires formatting data.")}`
    },
    {
      id: "root", short: "Optional: Root", title: "Optional: root with KernelSU or Magisk", sub: "Only if you actually need root",
      html: `
        <p>ROMs with built-in KernelSU-Next (such as crDroid) only need the KernelSU manager app installed. For Magisk, patch the ROM's <code>init_boot.img</code> (extracted from <code>payload.bin</code> using <em>payload-dumper-go</em> if not provided separately) inside the Magisk app, then flash it:</p>
        ${code(["adb pull /sdcard/Download/magisk_patched-XXXX.img", "adb reboot bootloader", "fastboot flash init_boot magisk_patched-XXXX.img", "fastboot reboot"])}
        ${callout("warn", "Rooting affects Play Integrity & banking apps", " and typically needs to be re-applied after manual ROM updates.")}`
    },
    {
      id: "webinstall", short: "Web-installer OSes", title: "Web-installer path: GrapheneOS, CalyxOS & iodéOS", sub: "Browser-based flashing with bootloader re-locking",
      html: `
        <p>Privacy-focused OSes with custom Verified Boot signing keys skip recovery sideloading altogether. Use a Chromium-based browser (Chrome, Brave, Edge) with WebUSB:</p>
        <div class="paths three">
          <div class="path"><h5>GrapheneOS</h5><p>Enable OEM unlocking → open <a href="https://grapheneos.org/install/web" target="_blank" rel="noopener">grapheneos.org/install/web</a> → Unlock, Download, Flash → <strong>Lock bootloader</strong> → disable OEM unlocking after boot.</p></div>
          <div class="path"><h5>CalyxOS</h5><p>Enable OEM unlocking → open the <a href="https://calyxos.org/install/devices/akita/" target="_blank" rel="noopener">CalyxOS akita page</a> → run the official Web Installer → <strong>re-lock</strong> the bootloader when prompted.</p></div>
          <div class="path"><h5>iodéOS</h5><p>Enable OEM unlocking → open <a href="https://iode.tech/iodeos-official-supported-devices/" target="_blank" rel="noopener">iodé Supported Devices</a> → use the automated installer (or official <code>fastboot.zip</code>) → <strong>re-lock</strong> for official builds.</p></div>
        </div>
        ${callout("warn", "Only re-lock on OSes that officially support it.", " Running <code>fastboot flashing lock</code> on LineageOS, crDroid, Evolution X, /e/OS community builds or other ROMs will brick/unboot the phone until wiped.")}`
    },
    {
      id: "stock", short: "Return to stock", title: "Going back to stock Android", sub: "Clean escape hatch",
      html: `
        <p>Want to return to stock Pixel OS or recover from a stubborn bootloop? Open <a href="https://flash.android.com" target="_blank" rel="noopener">flash.android.com</a> in Chrome, pick the latest <code>akita</code> public factory build, enable <strong>Wipe device</strong> and <strong>Lock bootloader</strong>, and let Google's tool restore everything cleanly.</p>
        ${callout("tip", "Verify stock boots first.", " Android Flash Tool verifies the stock image before re-locking the bootloader automatically.")}`
    }
  ];

  const stepsEl = $("#steps"), tocEl = $("#toc");
  const KEY = "akitahub-progress";
  let done = new Set(JSON.parse(localStorage.getItem(KEY) || "[]"));

  stepsEl.innerHTML = STEPS.map((s, i) => `
    <article class="step glass ${done.has(s.id) ? "done" : ""}" id="${s.id}">
      <div class="step-head">
        <div class="step-num">${i + 1}</div>
        <div><h2>${s.title}</h2><div class="sub">${s.sub}</div></div>
        <label class="check"><input type="checkbox" data-step="${s.id}" ${done.has(s.id) ? "checked" : ""}/> <span>Done</span></label>
      </div>
      ${s.html}
    </article>`).join("");

  tocEl.innerHTML = STEPS.map((s, i) => `
    <li><a href="#${s.id}" data-goto="${s.id}" class="${done.has(s.id) ? "done" : ""}"><span class="n">${done.has(s.id) ? "✓" : i + 1}</span>${s.short}</a></li>`).join("");

  function updateProgress() {
    $("#toc-bar").style.width = `${(done.size / STEPS.length) * 100}%`;
    STEPS.forEach((s, i) => {
      const a = $(`[data-goto="${s.id}"]`);
      a.classList.toggle("done", done.has(s.id));
      $(".n", a).textContent = done.has(s.id) ? "✓" : i + 1;
      $(`#${s.id}`).classList.toggle("done", done.has(s.id));
    });
    localStorage.setItem(KEY, JSON.stringify([...done]));
  }
  stepsEl.addEventListener("change", (e) => {
    const id = e.target.dataset.step; if (!id) return;
    e.target.checked ? done.add(id) : done.delete(id);
    updateProgress();
    if (e.target.checked) toast(done.size === STEPS.length ? "🎉 All steps complete — welcome to custom ROMs!" : "Step completed ✓");
  });
  $("#reset-progress").addEventListener("click", () => {
    done.clear(); $$("input[data-step]").forEach((c) => (c.checked = false)); updateProgress(); toast("Progress reset");
  });
  updateProgress();

  // in-guide anchor navigation without breaking tab hash
  document.addEventListener("click", (e) => {
    const a = e.target.closest("a[href^='#']");
    if (!a) return;
    const id = a.getAttribute("href").slice(1);
    if (["roms", "guide", "faq"].includes(id)) { e.preventDefault(); showTab(id); return; }
    const target = document.getElementById(id);
    if (target && target.classList.contains("step")) {
      e.preventDefault();
      if (!$("#tab-guide").classList.contains("active")) showTab("guide");
      setTimeout(() => target.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
    }
  });

  // scroll-spy
  const spy = new IntersectionObserver((entries) => {
    entries.forEach((en) => {
      if (en.isIntersecting) {
        $$(".toc a").forEach((a) => a.classList.toggle("current", a.dataset.goto === en.target.id));
      }
    });
  }, { rootMargin: "-40% 0px -55% 0px" });
  $$(".step").forEach((s) => spy.observe(s));

  // copy buttons
  document.addEventListener("click", async (e) => {
    const b = e.target.closest(".copy"); if (!b) return;
    const prev = b.textContent;
    try { await navigator.clipboard.writeText(b.dataset.copy); b.textContent = "Copied ✓"; toast("Copied to clipboard"); }
    catch { b.textContent = "Select & copy"; }
    setTimeout(() => (b.textContent = prev), 1500);
  });

  /* ---------------- FAQ ---------------- */
  const FAQ = [
    ["“OEM unlocking” is greyed out — what now?", "Connect to Wi-Fi or mobile data and wait a few minutes after setup; the toggle needs to check in with Google. If it stays grey, your Pixel 8a is a carrier-locked unit (common with Verizon) and the bootloader cannot be unlocked."],
    ["The phone bootloops after flashing.", "Boot to recovery (hold <strong>Power + Volume Down</strong> to reach fastboot, then choose <em>Recovery mode</em>) and <strong>Format data</strong>. If it still loops, verify your stock firmware matches what the maintainer requires and that you flashed <code>boot</code>/<code>dtbo</code>/<code>vendor_boot</code> images from the <em>same build</em> as the zip. Escape hatch: <a href='https://flash.android.com' target='_blank' rel='noopener'>flash.android.com</a>."],
    ["<code>adb sideload</code> says “no devices/emulators found”.", "Make sure the phone is on the <em>Apply from ADB</em> screen in recovery. Update Platform-Tools, try another cable/port (USB-A to C often helps), and on Windows reinstall the Google USB Driver. <code>adb devices</code> should report <code>sideload</code>."],
    ["Is the orange/yellow boot warning a problem?", "No. Orange means the bootloader is unlocked (normal for most ROMs). Yellow appears with GrapheneOS, CalyxOS or official iodéOS on a <em>locked</em> bootloader with a custom Verified Boot key — also normal, and shows the key fingerprint for verification."],
    ["Will banking apps and Google Wallet work?", "It varies. Feature ROMs often offer Play Integrity helpers, though Strong integrity generally cannot pass on an unlocked bootloader. GrapheneOS runs many banking apps via Sandboxed Google Play, while tap-to-pay with Google Wallet does not work there. Always check each ROM's community thread first if banking/NFC payments are critical."],
    ["Vanilla vs GApps builds — which should I pick?", "<strong>GApps</strong> builds include the Play Store and Google services pre-installed. <strong>Vanilla</strong> builds ship without Google apps — ideal if you want to stay de-Googled, use microG, or pick your own GApps package before first boot."],
    ["Do I keep Pixel features like Pixel Camera and Call Screen?", "Pixel Camera installs cleanly on most GApps ROMs and takes great photos, though a few HDR+/video modes can vary. Server-side Pixel exclusives (Call Screen, certain Gemini/AI features) frequently do not work on aftermarket ROMs."],
    ["Can I re-lock the bootloader on LineageOS or crDroid?", "<strong>No.</strong> Only operating systems built for Verified Boot with custom signing keys (GrapheneOS, CalyxOS, official iodéOS) allow re-locking. Locking on any other ROM will leave the phone unbootable."],
    ["How do I update my ROM?", "Use the ROM's built-in Updater for OTA updates. For manual updates of the <em>same</em> ROM, flash any new boot images if requested by the maintainer and sideload the new zip <em>without</em> formatting data. Re-sideload GApps/Magisk if your ROM requires it."],
    ["Where do these versions come from?", "Versions and official links were researched across each project's official site, download portals, SourceForge mirrors, and documentation on 10 Dec 2026. Custom ROMs move fast — always check the exact build date on the download page before flashing."]
  ];
  $("#faq").innerHTML = FAQ.map(([q, a], i) => `
    <details class="qa glass" ${i === 0 ? "open" : ""}>
      <summary>${q}</summary>
      <div class="ans">${a}</div>
    </details>`).join("");

  /* ---------------- Init ---------------- */
  render();
  const initial = (location.hash || "#roms").slice(1);
  if (initial.startsWith("rom=")) {
    showTab("roms", false, true);
    openModal(initial.slice(4));
  } else if (STEPS.some((s) => s.id === initial)) {
    showTab("guide", false, true);
    setTimeout(() => document.getElementById(initial)?.scrollIntoView({ behavior: "smooth" }), 180);
  } else {
    showTab(initial, false, true);
  }
  requestAnimationFrame(() => moveLens($(".tab.active"), true));
  document.fonts && document.fonts.ready.then(() => moveLens($(".tab.active"), true));
})();
