// Guition deck: the Deck section of the portal, served as /deck.js. The shared
// portal page carries an empty "deck" section and a hidden nav item; when
// /api/config says "deck": true, portal.js loads this script, which fills it.
// IDs and classes are prefixed (dk) so nothing collides with the portal.
(function () {
  "use strict";
  const CSS = `
.dk-row{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
.dk-status{display:flex;align-items:center;gap:8px;font:13px var(--mono);color:var(--mute);margin-top:12px}
.dk-dot{width:9px;height:9px;border-radius:50%;background:var(--faint)}.dk-dot.ok{background:var(--ok)}.dk-dot.err{background:var(--err)}.dk-dot.busy{background:var(--warn)}
.dk-tabs{display:flex;gap:7px;flex-wrap:wrap;margin-bottom:14px}
.dk-tiles{display:flex;flex-direction:column;gap:8px}
.dk-tile{display:grid;grid-template-columns:36px minmax(0,1fr) auto;gap:12px;align-items:center;padding:10px 12px;border:1px solid var(--line);border-radius:var(--r-md);background:var(--card-2)}
.dk-ic{width:36px;height:36px;border-radius:50%;display:grid;place-items:center;font:600 12px var(--mono);color:#111}
.dk-tmain{min-width:0}.dk-tmain input{max-width:none;padding:7px 10px;font-size:14px}
.dk-tsub{font:11px var(--mono);color:var(--dim);margin-top:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dk-tact{display:flex;gap:5px;align-items:center;flex-wrap:wrap;justify-content:flex-end}.dk-tact select{width:auto;padding:6px 8px;font-size:12px}.dk-tact .btn{padding:6px 9px}
.dk-phead .btn{padding:6px 9px}.dk-phead .dk-row{gap:6px}@media (min-width:561px){.dk-phead{grid-template-columns:minmax(160px,1fr) auto}}
.dk-cap{font:12px var(--mono);color:var(--dim);margin:10px 0 0}.dk-cap.over{color:var(--err)}
.dk-tile.sel{border-color:var(--accent)}
.dk-more{grid-column:1/-1;display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:16px 12px;padding-top:10px;border-top:1px solid var(--line)}
.dk-more .field{margin:0}.dk-sec,.dk-grp.flat>.field::before{font:600 11px var(--sans);letter-spacing:.08em;text-transform:uppercase;color:var(--accent)}.dk-sec{grid-column:1/-1}.dk-grp.flat{display:contents}.dk-grp.flat>.field::before{content:"\\a0";display:block;margin-bottom:8px}.dk-grp.flat>.field:first-child::before{content:var(--t)}.dk-grp.wide{grid-column:1/-1;display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:10px 12px;min-width:0}.dk-more .field-label{display:flex;align-items:center;min-height:17px;margin-bottom:6px}.dk-more .field-label .tip-btn{width:15px;height:15px;margin-left:6px;font-size:10px}.dk-warn{margin-left:8px;color:var(--warn);font-weight:600;text-transform:none;letter-spacing:0}.dk-more .field-hint.tip{margin:0 0 6px}.dk-more .wide{grid-column:1/-1}.dk-more select,.dk-more input,.dk-more textarea{max-width:none;padding:7px 10px;font-size:13px}
.dk-sw{gap:6px;flex-wrap:wrap}.dk-sw input[type=color]{width:40px;height:30px;padding:2px;border:1px solid var(--line-2);border-radius:8px;background:var(--card);cursor:pointer}
.dk-swb{width:24px;height:24px;padding:0;border:2px solid transparent;border-radius:50%;cursor:pointer}.dk-swb.on{border-color:var(--ink)}
.dk-more textarea{width:100%;min-height:58px;font:12px var(--mono);background:var(--card);color:var(--ink);border:1px solid var(--line-2);border-radius:var(--r-md);resize:vertical}
.dk-grid{display:grid;gap:6px;padding:6px;width:100%;max-width:560px;margin:12px 0 6px;background:var(--card-2);border:1px solid var(--line);border-radius:var(--r-md);user-select:none}.dk-grid.pt{max-width:300px}
.dk-cell{border:1px dashed var(--line);border-radius:8px}
.dk-gt{position:relative;display:flex;flex-direction:column;justify-content:space-between;gap:4px;min-width:0;min-height:0;overflow:hidden;padding:7px 8px;border:1px solid var(--line);border-radius:8px;background:var(--card);color:var(--ink);cursor:grab;touch-action:none}
.dk-gt.sel{outline:2px solid var(--accent);outline-offset:1px}.dk-gt.row{flex-direction:row;align-items:center;justify-content:flex-start;gap:6px;padding:2px 8px}.dk-gt.ic b{display:none}.dk-gt.drag{z-index:5;opacity:.85;cursor:grabbing;box-shadow:0 8px 20px rgba(0,0,0,.35)}
.dk-gt i{font:20px dkmdi, dkcbi;font-style:normal;line-height:1}.dk-chip{display:grid;place-items:center;flex:none;width:26px;height:26px;border-radius:50%}.dk-chip i{font-size:17px}.dk-chip.pl i{font-size:23px}.dk-gt.row .dk-chip{width:20px;height:20px}.dk-gt.row .dk-chip i{font-size:14px}.dk-gt i.tx{font:600 11px var(--mono)}
.dk-gt b{font-size:12px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dk-rs{position:absolute;right:0;bottom:0;width:18px;height:18px;cursor:nwse-resize;touch-action:none;background:linear-gradient(135deg,transparent 55%,var(--mute) 55%);opacity:.7}
.dk-ghost{z-index:4;border:2px solid var(--ok);border-radius:8px;background:rgba(92,201,167,.15);pointer-events:none}.dk-ghost.bad{border-color:var(--err);background:rgba(229,83,75,.15)}
.dk-tray{display:flex;gap:6px;flex-wrap:wrap;margin:6px 0}.dk-tray .dk-gt{width:120px;height:60px}
.dk-save{position:sticky;bottom:0;display:flex;align-items:center;gap:12px;margin:18px -24px -22px;padding:12px 24px;background:var(--card);border-top:1px solid var(--line);border-radius:0 0 var(--r-lg) var(--r-lg)}
.dk-save .dk-msg{margin-right:auto;font:12px var(--mono);color:var(--dim)}
.dk-modal{position:fixed;inset:0;background:rgba(0,0,0,.55);display:none;align-items:flex-start;justify-content:center;z-index:90;padding:5vh 12px}
.dk-modal.show{display:flex}
.dk-sheet{background:var(--card);border:1px solid var(--line);border-radius:var(--r-lg);width:min(640px,100%);max-height:88vh;display:flex;flex-direction:column;box-shadow:0 20px 50px rgba(0,0,0,.4)}
.dk-head{padding:16px 18px;border-bottom:1px solid var(--line)}.dk-head input{max-width:none}
.dk-empty{padding:22px;text-align:center;color:var(--dim);font-size:13px}
.dk-ic{cursor:pointer;border:0;padding:0}.dk-ic.mdi{font:22px dkmdi, dkcbi;line-height:1}
.dk-igrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(86px,1fr));gap:6px;overflow-y:auto;padding:10px}
.dk-ibtn{display:flex;flex-direction:column;align-items:center;gap:6px;padding:10px 4px;border:1px solid transparent;border-radius:var(--r-md);background:none;color:var(--ink);cursor:pointer;min-width:0}
.dk-ibtn:hover{background:var(--card-2)}.dk-ibtn.on{border-color:var(--accent);background:var(--accent-soft)}
.dk-ibtn i{font:28px dkmdi, dkcbi;font-style:normal;line-height:1}.dk-ibtn small{font:10px var(--mono);color:var(--dim);max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dk-pk{display:grid;gap:8px;margin-top:10px}.dk-pkrow{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:10px 12px;border:1px solid var(--line);border-radius:var(--r-md)}.dk-pkinfo{flex:1;min-width:200px}.dk-pkinfo code{font:12px var(--mono);color:var(--dim)}.dk-pkinfo small{display:block;color:var(--dim);font-size:12px;margin-top:2px}.dk-pkinfo small.ok{color:var(--ok)}.dk-pkinfo small.err{color:var(--err)}.dk-pkbtns{display:flex;gap:6px}
@media(max-width:560px){.dk-tile{grid-template-columns:36px minmax(0,1fr)}.dk-tact{grid-column:1/-1}.dk-save{margin:18px -16px -18px;padding:12px 16px}}
`;
  const st = document.createElement("style");
  st.textContent = CSS;
  document.head.appendChild(st);
  const sec = document.getElementById("deckSection");
  if (!sec) return;
  sec.innerHTML = `<div class="page-header"><h1 class="page-h1">Deck</h1><p class="page-lede">The pages and tiles of the touch deck. Changes apply on Save without a restart.</p></div>
<div class="card"><div class="card-head"><h2 class="card-title">Icons</h2><span class="tag" id="dkIcTag">-</span></div>
<p class="field-hint">Material Design Icons (mdi:...). The font file (about 1.3 MB) is stored on the device; "Install" downloads it in this browser and sends it to the device. Without it the deck shows a few built-in symbols.</p>
<div class="dk-row" style="margin-top:10px"><button type="button" class="btn btn-accent" id="dkIcNet">Install MDI 7.4.47</button><button type="button" class="btn" id="dkIcFile">Upload .ttf file</button><input type="file" id="dkIcInput" accept=".ttf" hidden></div>
<div class="dk-status"><span class="dk-dot" id="dkIcDot"></span><span id="dkIcState">checking...</span></div>
<h3 class="card-title" style="margin-top:18px">Icon packs</h3>
<p class="field-hint">More icon sets on the microSD card, each under its own prefix (si:github, ph:house). "Install" downloads the set in this browser, turns it into a font and sends it to the device; nothing is bundled. Sets drawn with lines (Tabler, Lucide) or in color cannot be converted. Needs a mounted microSD card: enable it in <a href="#" data-page="maintenance">Maintenance &gt; microSD card</a>.</p>
<div class="dk-pk" id="dkPk"></div>
<div class="dk-row" style="margin-top:10px"><input type="text" id="dkPkPrefix" placeholder="Other Iconify set, e.g. fa6-solid, ri, mingcute" autocomplete="off" spellcheck="false" style="flex:1;min-width:0"><button type="button" class="btn" id="dkPkAdd" disabled>Install</button><button type="button" class="btn" id="dkPkFile" disabled>Upload file</button><input type="file" id="dkPkInput" accept=".js,.json" hidden></div>
<p class="field-hint">The prefix is the part before the colon on <a href="https://icon-sets.iconify.design/" target="_blank" rel="noopener">icon-sets.iconify.design</a>. "Upload file" takes an Iconify .json set (its own prefix, or the one typed above) or a Custom Brand Icons .js subset.</p>
<div class="dk-status"><span class="dk-dot" id="dkPkDot"></span><span id="dkPkState">checking...</span></div></div>
<div class="card" id="dkPrnCard"><div class="card-head"><h2 class="card-title">Printers</h2><span class="tag" id="dkPrnTag">Bambu Lab</span></div>
<p class="field-hint"><b>LAN</b>: the deck talks to the printer directly; it must be in LAN mode or have LAN access on, and its serial and access code are stored only on the device. <b>Bambu Cloud</b>: the printer stays in cloud mode (Bambu Handy, the camera and remote printing keep working) and a PC agent signed in to Bambu Cloud sends it, read only, while that PC is on; sign in and pick the printer on the agent's settings page (Printers). Printers and pages apply on "Save to device" below; Save serial and code and Use this printer apply at once.</p>
<div id="dkPrnBody">
<div id="dkPrn"></div><div class="dk-row"><button type="button" class="btn" id="dkPrnAdd">+ Add printer</button></div></div>
<div class="dk-save"><span class="dk-msg" id="dkPrnMsg">No changes</span><button type="button" class="btn btn-accent" id="dkPrnSave">Save to device</button></div></div>
<div class="card"><div class="card-head"><h2 class="card-title">Pages and tiles</h2></div>
<label class="check-row standalone" style="margin-bottom:14px"><input type="checkbox" id="dkHeader"><span class="check-box"></span><span class="check-text"><strong>Show the top bar</strong><span class="ct-hint">Page name, WiFi and clock above the tiles. Also switchable in the quick panel on the device.</span></span></label>
<div class="dk-tabs" id="dkTabs"></div><div id="dkPage"></div>
<div class="dk-save"><span class="dk-msg" id="dkMsg">No changes</span><button type="button" class="btn btn-accent" id="dkSave">Save to device</button></div></div>`;
  document.body.insertAdjacentHTML(
    "beforeend",
    `<div class="dk-modal" id="dkIcPick"><div class="dk-sheet"><div class="dk-head">
<div class="dk-row"><input type="text" id="dkIcQ" placeholder="Search icons, e.g. lamp, fan, thermometer" autocomplete="off" style="flex:1;min-width:0"><select id="dkIcSet" style="width:auto"></select><button type="button" class="btn" id="dkIcAuto">Automatic</button><button type="button" class="btn" id="dkIcNone">None</button><button type="button" class="btn" id="dkIcClose">Close</button></div>
<div class="dk-status"><span id="dkIcInfo">-</span></div></div>
<div class="dk-igrid" id="dkIcGrid"></div></div></div>`,
  );

  const $ = (id) => document.getElementById(id);
  let deck = null,
    cur = 0,
    dirty = false,
    pcm = [],
    ori = null,
    sel = -1,
    more = -1;
  const PAL = ["#3987E5", "#00A35C", "#D55181", "#C98500", "#199E70", "#D95926", "#9085E9", "#E66767"];
  async function loadPc() {
    try {
      const c = await api("/api/config");
      pcm = (c.metrics || []).slice().sort((a, b) => a.id - b.id);
      pcs = c.pcs || [];
      pcMode = c.pc_mode || "";
      apps = c.apps || [];
      widgets = c.widgets || [];
      if (!ori && c.display) ori = c.display.rotation % 2 ? "landscape" : "portrait";
    } catch (e) {
      pcm = [];
      pcs = [];
      apps = [];
      widgets = [];
    }
  }
  /* Known PCs; a tile without "pc" follows the active one (pcMode "" = Auto). */
  let pcs = [],
    pcMode = "";
  /* Apps a tile can open: [{id, name, icon, ready}] from the firmware (app.cpp). */
  let apps = [];
  /* Widgets a tile can show: [{id, name, app, variants: [{id, name}]}] (widget.cpp). */
  let widgets = [];
  const widgetOf = (t) => widgets.find((w) => w.id === t.widget) || null;
  const widgetName = (t) => {
    const w = widgetOf(t),
      v = w && (w.variants.find((x) => x.id === t.variant) || w.variants[0]);
    return w ? w.name + (v ? " · " + v.name : "") : "Widget " + (t.widget || "");
  };
  const activePc = () => pcs.find((x) => x.active) || pcs[0] || null;
  const pcOf = (t) => (t.pc ? pcs.find((x) => x.id === t.pc) || null : activePc());
  const mlist = (t) => {
    const p = pcOf(t);
    return p ? (p.metrics || []).slice().sort((a, b) => a.id - b.id) : pcm;
  };
  function pcSel(t, i) {
    if (pcs.length < 2 && !t.pc) return "";
    const cur = pcOf(t);
    return (
      '<select data-pc="' +
      i +
      '">' +
      '<option value=""' +
      (t.pc ? "" : " selected") +
      ">Active PC" +
      (activePc() ? " (now " + esc(activePc().name) + ")" : "") +
      "</option>" +
      pcs
        .map(
          (x) =>
            '<option value="' +
            esc(x.id) +
            '"' +
            (t.pc && cur === x ? " selected" : "") +
            ">" +
            esc(x.name) +
            (x.online ? "" : " (offline)") +
            "</option>",
        )
        .join("") +
      (cur || !t.pc ? "" : "<option selected>Unknown PC</option>") +
      "</select>"
    );
  }
  function pcList() {
    if (!pcs.length) return "";
    return (
      '<p class="field-hint">PCs (tiles without their own PC follow the active one; ' +
      (pcMode ? "pinned" : "Auto: the one you used last") +
      '): ' +
      pcs
        .map(
          (x) =>
            esc(x.name) +
            (x.active ? " (active)" : "") +
            " - " +
            (x.online ? "online" : "offline") +
            (pcMode === x.id
              ? ' <a href="#" data-apc="">auto</a>'
              : ' <a href="#" data-apc="' + esc(x.id) + '">pin</a>') +
            ' <a href="#" data-fpc="' +
            esc(x.id) +
            '">forget</a>',
        )
        .join(", ") +
      "</p>"
    );
  }
  function metricRow(t, i) {
    const ml = mlist(t),
      m = ml.find((x) => x.id === t.metric);
    const col = t.color || PAL[((t.metric || 1) - 1) % 8];
    const opts =
      ml
        .map(
          (x) =>
            '<option value="' +
            x.id +
            '"' +
            (x.id === t.metric ? " selected" : "") +
            ">" +
            esc(x.name) +
            " (" +
            esc(Math.round(x.value * 10) / 10) +
            " " +
            esc(x.unit) +
            ")</option>",
        )
        .join("") +
      (m
        ? ""
        : '<option value="' + t.metric + '" selected>#' + t.metric + " (not in the last packet)</option>");
    return (
      '<div class="dk-tile' +
      (i === sel ? " sel" : "") +
      '"><div class="dk-ic" style="background:' +
      col +
      '">PC</div><div class="dk-tmain"><input type="text" data-l="' +
      i +
      '" value="' +
      esc(t.label || "") +
      '" placeholder="' +
      esc(m ? m.name : "Metric") +
      '"><div class="dk-tsub">' +
      (pcs.length > 1 && pcOf(t) ? esc(pcOf(t).name) + " " : "PC ") +
      "metric #" +
      t.metric +
      (m ? " - " + esc(Math.round(m.value * 10) / 10) + " " + esc(m.unit) : "") +
      "</div></div>" +
      '<div class="dk-tact">' +
      pcSel(t, i) +
      '<select data-m="' +
      i +
      '">' +
      opts +
      '</select><select data-st="' +
      i +
      '">' +
      [
        ["number", "Number"],
        ["chart", "Chart"],
        ["bar", "Bar"],
      ]
        .map(
          (o) =>
            '<option value="' +
            o[0] +
            '"' +
            ((t.style || "number") === o[0] ? " selected" : "") +
            ">" +
            o[1] +
            "</option>",
        )
        .join("") +
      "</select>" +
      sizeSel(t, i) +
      '<button type="button" class="btn' +
      (i === more ? " on" : "") +
      '" data-mo="' +
      i +
      '" title="More options">&#8943;</button><button type="button" class="btn" data-u="' +
      i +
      '" title="Move up">&#8593;</button><button type="button" class="btn" data-x="' +
      i +
      '" title="Remove">&#215;</button></div>' +
      (i === more ? '<div class="dk-more">' + colorField(t, i) + whenField(t, i) + "</div>" : "") +
      "</div>"
    );
  }
  /* PC volume slider: the companion sets the master volume; a tap mutes. */
  const isPcVol = (t) => t.type === "slider" && t.control === "pc-volume";
  function pcVolRow(t, i) {
    const cp = tileCp(t);
    return (
      '<div class="dk-tile' +
      (i === sel ? " sel" : "") +
      '"><button type="button" class="dk-ic' +
      (cp ? " mdi" : "") +
      '" data-ic="' +
      i +
      '" title="' +
      esc(t.icon || "Choose an icon") +
      '" style="background:' +
      (t.color || "#7DB5FF") +
      '">' +
      (cp ? String.fromCodePoint(cp) : "PC") +
      '</button><div class="dk-tmain"><input type="text" data-l="' +
      i +
      '" value="' +
      esc(t.label || "") +
      '" placeholder="PC volume"><div class="dk-tsub">' +
      (pcs.length > 1 && pcOf(t) ? esc(pcOf(t).name) + " v" : "V") +
      "olume: drag sideways to set it, tap mutes</div></div>" +
      '<div class="dk-tact">' +
      (pcs.length > 1
        ? '<select data-vpc="' +
          i +
          '">' +
          pcs.map((x) => opt(x.id, x.name, pcOf(t) === x)).join("") +
          "</select>"
        : "") +
      sizeSel(t, i) +
      '<button type="button" class="btn' +
      (i === more ? " on" : "") +
      '" data-mo="' +
      i +
      '" title="More options">&#8943;</button><button type="button" class="btn" data-u="' +
      i +
      '" title="Move up">&#8593;</button><button type="button" class="btn" data-x="' +
      i +
      '" title="Remove">&#215;</button></div>' +
      (i === more ? '<div class="dk-more">' + colorField(t, i) + whenField(t, i) + "</div>" : "") +
      "</div>"
    );
  }
  /* The LED strip's effect while the page shows ("led" in deck.json): the
   effect list comes from portal.js (Hardware page). Left out = the Hardware
   page's effect. */
  function pageLedField(p) {
    const fxs = window.LED_FX || [];
    const L = p.led || null;
    const info = L ? fxs.find((f) => f.id === Number(L.fx)) || fxs[0] : null;
    let h =
      '<div class="field"><label class="field-label">Light on this page</label><div class="dk-row"><select id="dkPLed" style="width:auto">' +
      opt("", "As on the Hardware page", !L) +
      fxs.map((f) => opt(String(f.id), f.name, !!L && Number(L.fx) === f.id)).join("") +
      "</select>";
    if (L && info && !info.noC1)
      h +=
        '<input type="color" id="dkPLedC1" class="led-swatch" title="Color" value="' +
        esc((L.color || "#ffffff").toLowerCase()) +
        '">';
    if (L && info && info.c2)
      h +=
        '<input type="color" id="dkPLedC2" class="led-swatch" title="' +
        esc(info.c2) +
        '" value="' +
        esc((L.color2 || "#0040ff").toLowerCase()) +
        '">';
    h += "</div>";
    if (L && info && (info.speed || info.inten)) {
      h += '<div class="grid-2">';
      if (info.speed)
        h +=
          '<div class="field"><label class="field-label">' +
          esc(info.speed) +
          '</label><input type="range" id="dkPLedSp" min="0" max="255" value="' +
          (L.speed == null ? 128 : L.speed) +
          '"></div>';
      if (info.inten)
        h +=
          '<div class="field"><label class="field-label">' +
          esc(info.inten) +
          '</label><input type="range" id="dkPLedIn" min="0" max="255" value="' +
          (L.intensity == null ? 128 : L.intensity) +
          '"></div>';
      h += "</div>";
    }
    h +=
      '<p class="field-hint">The LED strip while this page shows. Brightness, the night level and the events stay as on the Hardware page.</p></div>';
    return h;
  }
  /* A page can follow a condition too; "auto" slides to it when it appears. */
  function pageWhenField(p) {
    const k = typeof p.when === "string" ? p.when : "";
    let h =
      '<div class="grid-2"><div class="field"><label class="field-label">Page shown</label><select id="dkPWh">' +
      [
        ["", "Always"],
        ["pc-on", "Only while the PC is on"],
        ["pc-off", "Only while the PC is off"],
      ]
        .map((o) => opt(o[0], o[1], k === o[0]))
        .join("") +
      "</select></div>";
    // Which PC: one of them (a page for each machine), or whichever is active
    if (k === "pc-on" || k === "pc-off") {
      const act = pcs.find((x) => x.active);
      h +=
        '<div class="field"><label class="field-label">PC</label><select id="dkPPc">' +
        opt("", "Active PC" + (act ? " (" + act.name + ")" : ""), !p.pc) +
        pcs.map((x) => opt(x.id, x.name + (x.online ? "" : " (offline)"), x.id === p.pc)).join("") +
        (p.pc && !pcs.some((x) => x.id === p.pc) ? opt(p.pc, "Unknown PC", true) : "") +
        "</select></div>";
    }
    h += "</div>";
    if (k || p.printer)
      h +=
        '<label class="check-row standalone"><input type="checkbox" id="dkPAuto"' +
        (p.auto ? " checked" : "") +
        '><span class="check-box"></span><span class="check-text"><strong>Switch to it when it appears</strong><span class="ct-hint">The deck slides to this page when the condition starts to hold (the PC counts as on with its first packet), and back to the page shown before when it stops. A page that goes away while shown always hands over to another page first.</span></span></label>';
    return h;
  }
  /* Tile colours: a picker, presets, Auto = the key left out of deck.json. */
  const SW = [
    "#F6C56B",
    "#FFB35C",
    "#FF8A7A",
    "#E66767",
    "#D55181",
    "#B3A6FF",
    "#9085E9",
    "#7DB5FF",
    "#3987E5",
    "#5CC9A7",
    "#00A35C",
    "#C98500",
  ];
  const TXT = ["#FFFFFF", "#E6E8EC", "#1D2129"];
  const autoCol = (t) => (t.type === "metric" ? PAL[((t.metric || 1) - 1) % 8] : "#7DB5FF");
  /* WCAG contrast against a dark tile (Midnight, Glass) and a light one (Daylight). */
  const lum = (h) => {
    const v = [1, 3, 5]
      .map((i) => parseInt(h.substr(i, 2), 16) / 255)
      .map((c) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)));
    return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
  };
  const contrast = (a, b) => {
    const x = lum(a),
      y = lum(b);
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  };
  function readHint(c) {
    if (!c) return "";
    const w = [];
    if (contrast(c, "#1A1D23") < 3) w.push("Midnight and Glass");
    if (contrast(c, "#FFFFFF") < 3) w.push("Daylight");
    return w.length ? "Hard to read on " + w.join(" and ") : "";
  }
  /* A field label with its hint behind "?": hover shows it, a click unfolds it. */
  function lbl(label, hint, warn) {
    return (
      '<label class="field-label">' +
      label +
      (hint ? '<button type="button" class="tip-btn" data-tg title="' + esc(hint) + '">?</button>' : "") +
      (warn ? '<span class="dk-warn">' + esc(warn) + "</span>" : "") +
      "</label>" +
      (hint ? '<p class="field-hint tip">' + esc(hint) + "</p>" : "")
    );
  }
  const secH = (name) => '<div class="dk-sec">' + name + "</div>";
  /* o: sw (swatches, default SW), warn (beside the label), extra (buttons before Auto). */
  function colRow(t, i, k, label, auto, hint, o = {}) {
    const c = (t[k] || auto).toLowerCase(),
      on = (t[k] || "").toLowerCase();
    return (
      '<div class="field wide">' +
      lbl(label, hint, o.warn) +
      '<div class="dk-row dk-sw"><input type="color" data-co="' +
      i +
      '" data-ck="' +
      k +
      '" value="' +
      c +
      '" title="Any colour">' +
      (o.sw || SW)
        .map(
          (s) =>
            '<button type="button" class="dk-swb' +
            (on === s.toLowerCase() ? " on" : "") +
            '" data-cs="' +
            i +
            '" data-ck="' +
            k +
            '" data-v="' +
            s +
            '" style="background:' +
            s +
            '" title="' +
            s +
            '"></button>',
        )
        .join("") +
      (o.extra || "") +
      '<button type="button" class="btn' +
      (t[k] ? "" : " on") +
      '" data-ca="' +
      i +
      '" data-ck="' +
      k +
      '">Auto</button></div></div>'
    );
  }
  /* A titled group of fields. A wide one takes whole rows and lays its fields
   out in columns; a narrow one flows into the panel's grid field by field,
   its title (--t, drawn by CSS) over the first field, a blank line over the rest. */
  function grp(title, inner, wide) {
    if (wide) return '<div class="dk-grp wide">' + secH(title) + inner + "</div>";
    return '<div class="dk-grp flat" style="--t:&quot;' + title + '&quot;">' + inner + "</div>";
  }
  const canOn = (t) => !["metric", "sensor", "clock", "media", "widget"].includes(t.type);
  /* Colours, then the on state; icon colours sit with them, the icon's style in iconFields. */
  function colorField(t, i) {
    const tx = TXT.concat(SW),
      theme = "Auto uses the theme text colour.";
    if (t.type === "clock")
      return grp(
        "Colours",
        colRow(t, i, "color", "Time colour", "#E6E8EC", theme, { sw: tx, warn: readHint(t.color) }) +
          colRow(t, i, "textColor", "Date colour", "#E6E8EC", theme, { sw: tx, warn: readHint(t.textColor) }) +
          lookOff(t, i),
        true,
      );
    const m = t.type === "metric";
    /* "chartColor" colours whichever the tile draws: its chart line or its bar. */
    const viz = m && (t.style === "bar" ? "Bar" : t.style === "chart" ? "Chart" : "");
    const what = m
      ? viz
        ? "the name, and the " + (viz === "Bar" ? "bar" : "chart line") + " unless " + viz + " colour is set"
        : "the name"
      : t.type === "slider"
        ? "the icon and the level fill"
        : "the icon";
    let h = colRow(
      t,
      i,
      "color",
      m ? "Colour" : "Accent colour",
      autoCol(t),
      "Colours " + what + "." + (m ? " Auto picks it from the metric." : ""),
    );
    if (viz)
      h += colRow(
        t,
        i,
        "chartColor",
        viz + " colour",
        t.color || autoCol(t),
        (viz === "Bar" ? "The bar's fill." : "The chart line.") + " Auto follows Colour.",
      );
    if (iconTile(t))
      h += colRow(
        t,
        i,
        "iconColor",
        "Icon colour",
        t.color || autoCol(t),
        "The icon. Auto follows Accent colour.",
      );
    h +=
      colRow(
        t,
        i,
        "textColor",
        "Text colour",
        "#E6E8EC",
        (m ? "The value. " : "") + theme,
        { sw: tx, warn: readHint(t.textColor) },
      ) + lookOff(t, i);
    return grp("Colours", h, true) + (canOn(t) ? grp("When on", lookOn(t, i), true) : "");
  }
  /* Tile look: background, on state and Glass opacity; Auto = the theme and Glass look settings. */
  const glassPct = (id, def) => {
    const e = document.getElementById(id);
    return e && e.value !== "" ? +e.value : def;
  };
  function opRow(t, i, k, label, gid, def, hint) {
    const set = t[k] != null,
      v = set ? t[k] : glassPct(gid, def);
    return (
      '<div class="field wide">' +
      lbl(label, hint) +
      '<div class="dk-row"><div class="range-row" style="flex:1"><input type="range" min="0" max="100" step="5" data-op="' +
      i +
      '" data-ok="' +
      k +
      '" value="' +
      v +
      '"><span class="range-val">' +
      v +
      "%</span></div>" +
      '<button type="button" class="btn' +
      (set ? "" : " on") +
      '" data-oa="' +
      i +
      '" data-ok="' +
      k +
      '">Auto</button></div></div>'
    );
  }
  const themeBg = () => {
    const th = (document.getElementById("theme") || {}).value;
    return th === "1" ? "#FFFFFF" : th === "2" ? "#0B0E13" : "#1A1D23";
  };
  function lookOff(t, i) {
    return (
      colRow(
        t,
        i,
        "bgColor",
        canOn(t) ? "Off background" : "Background",
        themeBg(),
        "The tile background" +
          (canOn(t) ? " while it is off" : "") +
          "; in Glass the tint of its glass. Auto uses the theme.",
        { sw: ["#1A1D23", "#0B0E13", "#FFFFFF"].concat(SW) },
      ) +
      opRow(
        t,
        i,
        "opacity",
        canOn(t) ? "Off opacity" : "Opacity",
        "glassTint",
        10,
        "Glass only: how much of the background colour covers the picture. Auto text may still darken it. Auto = Glass look.",
      )
    );
  }
  function lookOn(t, i) {
    return (
      colRow(
        t,
        i,
        "onColor",
        "On background",
        t.color || autoCol(t),
        "The whole tile while it is on. Auto follows Accent colour.",
      ) +
      colRow(
        t,
        i,
        "onTextColor",
        "On text colour",
        "#221602",
        "Text while the tile is on. Auto picks dark text, or light text in Glass when the fill is faint or dark.",
        { sw: TXT.concat(["#221602"], SW), warn: readHint(t.onTextColor) },
      ) +
      opRow(
        t,
        i,
        "onOpacity",
        "On opacity",
        "glassOn",
        80,
        "Glass only: the On background fill. Below 50% the tile also gets an outline. Auto = Glass look.",
      )
    );
  }
  /* Icon: its style (buttons, sliders, sensors). */
  function iconFields(t, i) {
    const h =
      '<div class="field">' +
      lbl("Icon style", "Without a circle the icon fills its place.") +
      '<select data-is="' +
      i +
      '">' +
      opt("", "In a circle", t.iconStyle !== "plain") +
      opt("plain", "No circle", t.iconStyle === "plain") +
      "</select></div>";
    return grp("Icon", h);
  }
  /* Tiles with an icon chip: icon style and icon colours apply. */
  const iconTile = (t) => ["action", "slider", "sensor"].includes(t.type) && !isPcVol(t);
  /* Bambu printers: deck.printers is saved with the deck; serial and code go
   straight to the device and are never read back. */
  const PSHOW = [
    ["hero", "Progress"],
    ["nozzle", "Nozzle"],
    ["bed", "Bed"],
    ["chamber", "Chamber"],
    ["filament", "Filament"],
    ["layer", "Layer"],
    ["light", "Light"],
    ["ams", "AMS unit"],
    ["slots", "All slots"],
    ["summary", "Summary"],
    ["fans", "Fans"],
  ];
  let prnStat = {};
  let prnAnn = []; /* cloud printers the PC agents push: {serial, name, model, pc, age_s} */
  const prnName = (id) => {
    const d = (deck.printers || []).find((x) => x.id === id);
    return d ? d.name || d.id : id;
  };
  function prnTileName(t) {
    const s = PSHOW.find((x) => x[0] === (t.show || "hero"));
    return (
      prnName(t.printer) + " " + (s ? s[1] : "") + (t.show === "nozzle" && t.nozzle === "left" ? " L" : "")
    );
  }
  function printerRow(t, i) {
    const ps = deck.printers || [];
    return (
      '<div class="dk-tile' +
      (i === sel ? " sel" : "") +
      '"><div class="dk-ic" style="background:#F5B83D">3D</div><div class="dk-tmain"><b>Printer</b><div class="dk-row" style="margin-top:4px"><select data-pt="' +
      i +
      '">' +
      ps.map((d) => opt(d.id, d.name || d.id, d.id === t.printer)).join("") +
      '</select><select data-psh="' +
      i +
      '">' +
      PSHOW.map(([v, l]) => opt(v, l, (t.show || "hero") === v)).join("") +
      "</select>" +
      (t.show === "nozzle"
        ? '<select data-pnz="' +
          i +
          '">' +
          opt("right", "Right / only", t.nozzle !== "left") +
          opt("left", "Left", t.nozzle === "left") +
          "</select>"
        : "") +
      (t.show === "ams"
        ? '<select data-pau="' +
          i +
          '">' +
          [1, 2, 3, 4, 5, 6].map((n) => opt(n, "Unit " + n, (t.unit || 1) === n)).join("") +
          "</select>"
        : "") +
      "</div></div>" +
      '<div class="dk-tact">' +
      sizeSel(t, i) +
      '<button type="button" class="btn" data-u="' +
      i +
      '" title="Move up">&#8593;</button><button type="button" class="btn" data-x="' +
      i +
      '" title="Remove">&#215;</button></div></div>'
    );
  }
  function prnLine(d, s) {
    if (!s.secret) return d.via === "cloud" ? "No printer picked yet" : "Serial and access code not saved";
    if (!s.powered) return "Off";
    return (
      (s.link || "") +
      (s.pc ? " via " + s.pc : "") +
      (s.err ? " - " + s.err : "") +
      (s.state ? " - " + s.state.toLowerCase() : "") +
      (s.state === "RUNNING" ? " " + s.progress + "%" : "")
    );
  }
  async function printersStatus() {
    if (!prnOn()) return;
    try {
      const r = await api("/api/printers");
      prnStat = {};
      (r.printers || []).forEach((s) => (prnStat[s.id] = s));
      prnAnn = r.announced || [];
      renderPrinters();
    } catch (e) {}
  }
  /* The card's tag: printer count and how many are online. */
  function prnTag() {
    const ps = deck.printers || [];
    const on = ps.filter((d) => (prnStat[d.id] || {}).link === "online").length;
    $("dkPrnTag").textContent = ps.length
      ? ps.length + " printer" + (ps.length > 1 ? "s" : "") + ", " + on + " online"
      : "Bambu Lab";
  }
  function renderPrinters() {
    const el = $("dkPrn");
    if (!el) return;
    $("dkPrnCard").classList.toggle("hidden", !prnOn());
    const ps = deck.printers || [];
    prnTag();
    if (
      ps.some(
        (d, i) =>
          document.activeElement &&
          document.activeElement.closest &&
          document.activeElement.closest('[data-prb="' + i + '"]'),
      )
    )
      return;
    el.innerHTML =
      ps
        .map((d, i) => {
          const s = prnStat[d.id] || {};
          const cloud = d.via === "cloud";
          const fields = [
            ["id", "Id (letters, digits, _)", "h2c"],
            ["name", "Name", "H2C"],
          ].concat(cloud ? [] : [["ip", "IP address", "192.168.0.54"]]);
          return (
            '<div class="dk-more" data-prb="' +
            i +
            '" style="margin-bottom:10px">' +
            fields
              .map(
                ([k, l, ph]) =>
                  '<div class="field"><label class="field-label">' +
                  l +
                  '</label><input type="text" data-pr="' +
                  i +
                  '" data-prk="' +
                  k +
                  '" value="' +
                  esc(d[k] || "") +
                  '" placeholder="' +
                  ph +
                  '" spellcheck="false"></div>',
              )
              .join("") +
            '<div class="field"><label class="field-label">Connection</label><select data-prv="' +
            i +
            '">' +
            opt("lan", "LAN (the deck connects)", !cloud) +
            opt("cloud", "Bambu Cloud (through a PC agent)", cloud) +
            "</select></div>" +
            (cloud
              ? '<div class="field wide"><label class="field-label">Printer from a PC agent</label>' +
                (prnAnn.length
                  ? '<select id="dkPrA' +
                    i +
                    '">' +
                    prnAnn
                      .map((a) =>
                        opt(a.serial, a.name + (a.model ? " (" + a.model + ")" : "") + " - from " + a.pc, false),
                      )
                      .join("") +
                    "</select>"
                  : '<p class="field-hint">No PC agent is sending a printer yet: sign in to Bambu Cloud on the agent\'s settings page (Printers) and pick it there.</p>') +
                (s.secret ? '<p class="field-hint">A printer is picked: use another to replace it.</p>' : "") +
                "</div>"
              : '<div class="field"><label class="field-label">Serial</label><input type="text" id="dkPrS' +
                i +
                '" placeholder="' +
                (s.secret ? "saved - leave empty to keep" : "printer serial number") +
                '" autocomplete="off" spellcheck="false"></div>' +
                '<div class="field"><label class="field-label">Access code</label><input type="password" id="dkPrC' +
                i +
                '" placeholder="' +
                (s.secret ? "saved - leave empty to keep" : "LAN access code") +
                '" autocomplete="off"></div>') +
            '<div class="field wide"><div class="dk-row">' +
            (cloud
              ? prnAnn.length
                ? '<button type="button" class="btn" data-pra="' + i + '">Use this printer</button>'
                : ""
              : '<button type="button" class="btn" data-prs="' + i + '">Save serial and code</button>') +
            '<button type="button" class="btn" data-prp="' +
            i +
            '">Create printer page</button><button type="button" class="btn btn-danger" data-prx="' +
            i +
            '">Remove</button></div><div class="dk-status"><span class="dk-dot ' +
            (s.link === "online" ? "ok" : s.link === "failed" ? "err" : s.powered ? "busy" : "") +
            '"></span><span>' +
            esc(prnLine(d, s)) +
            "</span></div></div></div>"
          );
        })
        .join("") || '<p class="dk-empty">No printers yet.</p>';
    el.querySelectorAll("[data-pr]").forEach(
      (x) =>
        (x.onchange = () => {
          const d = ps[+x.dataset.pr],
            k = x.dataset.prk,
            v = x.value.trim();
          if (k === "id" && v !== d.id) {
            deck.pages.forEach((p) => {
              if (p.printer === d.id) p.printer = v;
              p.tiles.forEach((t) => {
                if (t.type === "printer" && t.printer === d.id) t.printer = v;
              });
            });
          }
          if (v || k === "id") d[k] = v;
          else delete d[k];
          setDirty(true);
          renderPage();
        }),
    );
    el.querySelectorAll("[data-prs]").forEach(
      (b) =>
        (b.onclick = async () => {
          const i = +b.dataset.prs,
            d = ps[i],
            q = new URLSearchParams();
          q.set("id", d.id);
          q.set("serial", $("dkPrS" + i).value.trim());
          q.set("code", $("dkPrC" + i).value.trim());
          if (
            dirty &&
            !confirm(
              "Save the deck first, or the device will not know this printer yet. Store the serial and code anyway?",
            )
          )
            return;
          try {
            await api("/api/printers/secret", { method: "POST", body: q });
            $("dkPrS" + i).value = "";
            $("dkPrC" + i).value = "";
            printersStatus();
          } catch (e) {
            alert(e.message);
          }
        }),
    );
    el.querySelectorAll("[data-prv]").forEach(
      (x) =>
        (x.onchange = () => {
          const d = ps[+x.dataset.prv];
          if (x.value === "cloud") {
            d.via = "cloud";
            delete d.ip;
          } else {
            delete d.via;
            d.ip = d.ip || "";
          }
          setDirty(true);
          renderPrinters();
        }),
    );
    el.querySelectorAll("[data-pra]").forEach(
      (b) =>
        (b.onclick = async () => {
          const i = +b.dataset.pra,
            d = ps[i],
            q = new URLSearchParams();
          q.set("id", d.id);
          q.set("serial", $("dkPrA" + i).value);
          if (
            dirty &&
            !confirm("Save the deck first, or the device will not know this printer yet. Use this printer anyway?")
          )
            return;
          try {
            await api("/api/printers/secret", { method: "POST", body: q });
            printersStatus();
          } catch (e) {
            alert(e.message);
          }
        }),
    );
    el.querySelectorAll("[data-prp]").forEach(
      (b) =>
        (b.onclick = () => {
          const d = ps[+b.dataset.prp];
          deck.pages.push(...printerPage(d, prnStat[d.id] || {}));
          cur = pages().length - 2;
          setDirty(true);
          render();
        }),
    );
    el.querySelectorAll("[data-prx]").forEach(
      (b) =>
        (b.onclick = () => {
          const d = ps[+b.dataset.prx];
          if (!confirm("Remove " + (d.name || d.id) + " and its printer tiles?")) return;
          deck.printers = ps.filter((x) => x !== d);
          if (!deck.printers.length) delete deck.printers;
          deck.pages.forEach((p) => {
            if (p.printer === d.id) delete p.printer;
            p.tiles = p.tiles.filter((t) => !(t.type === "printer" && t.printer === d.id));
          });
          setDirty(true);
          render();
        }),
    );
  }
  /* Progress and temperatures, with an AMS page stacked below. */
  function printerPage(d, s) {
    const id = d.id,
      u = Date.now().toString(36).slice(-4);
    const t = (show, x, y, w, ex) =>
      Object.assign(
        {
          id: show + ((ex && (ex.nozzle || ex.unit)) || "") + u,
          type: "printer",
          printer: id,
          show: show,
          pos: { landscape: { x: x, y: y, w: w, h: 1 } },
        },
        ex || {},
      );
    const tiles = [t("hero", 0, 0, 4)];
    if (s.dual)
      tiles.push(
        t("nozzle", 0, 1, 1, { nozzle: "left" }),
        t("nozzle", 1, 1, 1),
        t("bed", 2, 1, 1),
        t("chamber", 3, 1, 1),
        t("filament", 0, 2, 2),
        t("layer", 2, 2, 1),
        t("light", 3, 2, 1),
      );
    else if (s.chamber)
      tiles.push(
        t("nozzle", 0, 1, 1),
        t("bed", 1, 1, 1),
        t("chamber", 2, 1, 1),
        t("layer", 3, 1, 1),
        t("filament", 0, 2, 3),
        t("light", 3, 2, 1),
      );
    else
      tiles.push(
        t("nozzle", 0, 1, 1),
        t("bed", 1, 1, 1),
        t("layer", 2, 1, 1),
        t("light", 3, 1, 1),
        t("filament", 0, 2, 4),
      );
    let pid = "prn_" + id,
      n = 2;
    while (deck.pages.some((p) => p.id === pid || p.id === pid + "_ams")) pid = "prn_" + id + "_" + n++;
    const ams = [],
      count = Math.max(1, Math.min(6, Math.floor(+s.ams) || 2));
    for (let i = 0; i < count; i++) ams.push(t("ams", (i % 2) * 2, Math.floor(i / 2), 2, { unit: i + 1 }));
    const amsRows = Math.ceil(count / 2);
    return [
      { id: pid, name: d.name || id, group: pid, printer: id, tiles: tiles },
      {
        id: pid + "_ams",
        name: (d.name || id) + " AMS",
        group: pid,
        printer: id,
        layouts: { landscape: { cols: 4, rows: amsRows } },
        tiles: ams,
      },
    ];
  }
  /* A PC widget's PC: one of them, or "" = the first one online (the default). */
  function widgetPcSel(t, i) {
    return (
      '<select data-pc="' +
      i +
      '" style="width:auto">' +
      opt("", "First PC online" + (/^batteries/.test(t.variant || "") ? " with batteries" : ""), !t.pc) +
      pcs.map((x) => opt(x.id, x.name + (x.online ? "" : " (offline)"), x.id === t.pc)).join("") +
      "</select>"
    );
  }
  /* A widget tile may drop its box ("box": false): the widget straight on the wallpaper. */
  function boxField(t, i) {
    return (
      '<label class="check-row standalone wide"><input type="checkbox" data-bx="' +
      i +
      '"' +
      (t.box === false ? "" : " checked") +
      '><span class="check-box"></span><span class="check-text"><strong>Tile box</strong><span class="ct-hint">The card behind the widget. Off: no background, glass or outline, the widget sits straight on the wallpaper.</span></span></label>'
    );
  }
  /* Widget tile: which widget and its variant; a tap opens the widget's app. */
  function widgetRow(t, i) {
    const w = widgetOf(t);
    return (
      '<div class="dk-tile' +
      (i === sel ? " sel" : "") +
      '"><div class="dk-ic" style="background:' +
      (t.color || "#34F5A0") +
      '">W</div><div class="dk-tmain"><b>' +
      esc(widgetName(t)) +
      '</b><div class="dk-row" style="margin-top:4px"><select data-wg="' +
      i +
      '" style="width:auto">' +
      widgets.map((x) => opt(x.id, x.name, x.id === t.widget)).join("") +
      '</select><select data-wv="' +
      i +
      '" style="width:auto">' +
      (w ? w.variants.map((v) => opt(v.id, v.name, v.id === t.variant)).join("") : "") +
      "</select>" +
      (w && w.pc ? widgetPcSel(t, i) : "") +
      "</div>" +
      (w && w.app ? '<div class="dk-tsub">Al tocarlo abre la app ' + esc(w.app) + "</div>" : "") +
      '</div><div class="dk-tact">' +
      sizeSel(t, i) +
      '<button type="button" class="btn' +
      (i === more ? " on" : "") +
      '" data-mo="' +
      i +
      '" title="More options">&#8943;</button><button type="button" class="btn" data-u="' +
      i +
      '" title="Move up">&#8593;</button><button type="button" class="btn" data-x="' +
      i +
      '" title="Remove">&#215;</button></div>' +
      (i === more
        ? '<div class="dk-more">' +
          boxField(t, i) +
          (t.box === false ? "" : grp("Colours", lookOff(t, i), true)) +
          whenField(t, i) +
          "</div>"
        : "") +
      "</div>"
    );
  }
  function clockRow(t, i) {
    return (
      '<div class="dk-tile' +
      (i === sel ? " sel" : "") +
      '"><div class="dk-ic" style="background:' +
      (t.color || "#E6E8EC") +
      '">12</div><div class="dk-tmain"><b>Clock</b><div class="dk-tsub">Time and date (24h and time zone from Time settings)</div></div>' +
      '<div class="dk-tact">' +
      sizeSel(t, i) +
      '<button type="button" class="btn' +
      (i === more ? " on" : "") +
      '" data-mo="' +
      i +
      '" title="More options">&#8943;</button><button type="button" class="btn" data-u="' +
      i +
      '" title="Move up">&#8593;</button><button type="button" class="btn" data-x="' +
      i +
      '" title="Remove">&#215;</button></div>' +
      (i === more ? '<div class="dk-more">' + colorField(t, i) + whenField(t, i) + "</div>" : "") +
      "</div>"
    );
  }
  /* Now playing source: the PC (companion) whose media is shown. */
  function mediaSrcSel(t, i) {
    const cur = pcOf(t);
    let o = pcs.length
      ? pcs.map((x) => opt("pc:" + x.id, "PC: " + x.name + (x.online ? "" : " (offline)"), cur === x)).join("")
      : opt("pc:", "PC (companion)", true);
    if (t.pc && !cur) o += opt("pc:" + t.pc, "Unknown PC", true);
    return '<select data-ms="' + i + '">' + o + "</select>";
  }
  function mediaRow(t, i) {
    return (
      '<div class="dk-tile' +
      (i === sel ? " sel" : "") +
      '"><div class="dk-ic" style="background:' +
      (t.color || "#E6E8EC") +
      '">' +
      "PC" +
      '</div><div class="dk-tmain"><b>Now playing</b><div class="dk-tsub">' +
      "Cover, track and playback controls" +
      "</div></div>" +
      '<div class="dk-tact">' +
      mediaSrcSel(t, i) +
      sizeSel(t, i) +
      '<button type="button" class="btn' +
      (i === more ? " on" : "") +
      '" data-mo="' +
      i +
      '" title="More options">&#8943;</button><button type="button" class="btn" data-u="' +
      i +
      '" title="Move up">&#8593;</button><button type="button" class="btn" data-x="' +
      i +
      '" title="Remove">&#215;</button></div>' +
      (i === more ? '<div class="dk-more">' + colorField(t, i) + whenField(t, i) + "</div>" : "") +
      "</div>"
    );
  }
  const opt = (v, l, on) =>
    '<option value="' + esc(v) + '"' + (on ? " selected" : "") + ">" + esc(l) + "</option>";
  const isHttpSensor = (t) => t.type === "sensor" && !!t.http;
  const isHttp = (t) => !!(t.tap && t.tap.action === "http");
  const isPcCmd = (t) => !!(t.tap && t.tap.action === "pc");
  const isApp = (t) => !!(t.tap && t.tap.action === "app");
  /* Open an app; the label and icon follow the app unless they were changed by hand. */
  function appSet(t, id) {
    const a = apps.find((x) => x.id === id) || apps[0];
    if (!a) return;
    const old = apps.find((x) => x.id === (t.tap && t.tap.app));
    t.tap = { action: "app", app: a.id };
    if (!t.label || (old && t.label === old.name)) t.label = a.name;
    if (!t.icon || (old && t.icon === old.icon)) t.icon = a.icon;
  }
  /* PC commands: [cmd, label, icon]; the last three ask on the device by default. */
  const PCCMD = [
    ["media_play_pause", "Play / pause", "play-pause"],
    ["media_next", "Next track", "skip-next"],
    ["media_prev", "Previous track", "skip-previous"],
    ["media_stop", "Stop", "stop"],
    ["volume_up", "Volume up", "volume-plus"],
    ["volume_down", "Volume down", "volume-minus"],
    ["volume_mute", "Mute", "volume-mute"],
    ["lock", "Lock", "lock"],
    ["sleep", "Sleep", "power-sleep"],
    ["restart", "Restart", "restart"],
    ["shutdown", "Shut down", "power"],
    ["hotkey", "Hotkey", "keyboard"],
    ["awake_toggle", "Keep awake", "coffee"],
  ];
  const RISKY = ["sleep", "restart", "shutdown"];
  function pcCmdSet(t, cmd) {
    const c = PCCMD.find((x) => x[0] === cmd) || PCCMD[0];
    const old = PCCMD.find((x) => x[0] === (t.tap && t.tap.cmd));
    t.tap = Object.assign(
      { action: "pc", cmd: c[0] },
      t.tap && t.tap.pc ? { pc: t.tap.pc } : {},
      c[0] === "hotkey" ? { keys: (t.tap && t.tap.keys) || "ctrl+shift+m" } : {},
    );
    if (!t.label || (old && t.label === old[1])) t.label = c[1];
    if (!t.icon || (old && t.icon === "mdi:" + old[2])) t.icon = "mdi:" + c[2];
    if (RISKY.includes(c[0])) t.confirm = "always";
    else if (old && RISKY.includes(old[0]) && t.confirm === "always") delete t.confirm;
  }
  const tapName = (a) =>
    a.action === "page" ? "Open page " + a.page : a.action === "app" ? "Open app " + a.app : a.action;
  const hdrText = (h) =>
    Object.keys(h || {})
      .map((k) => k + ": " + h[k])
      .join("\n");
  /* A tile's "more options": sensor, action, icon, colours, on state, visibility. */
  function moreRow(t, i) {
    let h = "";
    if (t.type === "sensor") {
      h +=
        '<div class="field">' +
        lbl("Style") +
        '<select data-st="' +
        i +
        '">' +
        opt("number", "Number", t.style !== "chart") +
        opt("chart", "Chart", t.style === "chart") +
        "</select></div>" +
        '<div class="field">' +
        lbl("Show as", "Duration turns a number in s, min, h or d into 1h 49m.") +
        '<select data-fm="' +
        i +
        '">' +
        opt("", "Value", t.format !== "duration") +
        opt("duration", "Duration (s, min, h, d)", t.format === "duration") +
        "</select></div>";
      [
        ["warn", "Warn at"],
        ["crit", "Critical at"],
      ].forEach(([k, label]) => {
        h +=
          '<div class="field">' +
          lbl(label) +
          '<input type="number" step="any" data-th="' +
          i +
          '" data-tk="' +
          k +
          '" value="' +
          esc(t[k] == null ? "" : t[k]) +
          '" placeholder="Unset"></div>';
      });
    }
    const sensorPart = h;
    let wideAct = false;
    h = "";
    if (t.type === "action" || isHttpSensor(t)) {
      const tp = t.tap || {},
        k = isHttp(t) ? "http" : t.tap ? "keep" : "";
      const kk = isPcCmd(t) ? "pc" : isApp(t) && apps.length ? "app" : k;
      h +=
        '<div class="field">' +
        lbl("On tap") +
        '<select data-ak="' +
        i +
        '">' +
        opt("", "None", kk === "") +
        opt("http", "HTTP request", kk === "http") +
        opt("pc", "PC command", kk === "pc") +
        (apps.length ? opt("app", "App", kk === "app") : "") +
        (kk === "keep" ? opt("keep", tapName(tp), true) : "") +
        "</select></div>";
      if (kk === "app")
        h +=
          '<div class="field">' +
          lbl("App", "Opens full screen; swipe in from the left edge to close it.") +
          '<select data-app="' +
          i +
          '">' +
          apps.map((a) => opt(a.id, a.name + (a.ready ? "" : " (coming soon)"), tp.app === a.id)).join("") +
          "</select></div>";
      if (kk === "pc") {
        wideAct = true;
        const tg = pcs.find((x) => x.id === (tp.pc || "")) || (!tp.pc && pcs[0]);
        h +=
          '<div class="field">' +
          lbl("Command", "Sleep, Restart and Shut down ask on the device before they run.") +
          '<select data-pcc="' +
          i +
          '">' +
          PCCMD.map((c) => opt(c[0], c[1], tp.cmd === c[0])).join("") +
          "</select></div>";
        if (tp.cmd === "hotkey")
          h +=
            '<div class="field">' +
            lbl(
              "Keys",
              "Joined with +, up to 5: ctrl, shift, alt, win, a-z, 0-9, f1-f24, space, enter, tab, esc, backspace, delete, insert, home, end, pageup, pagedown, up, down, left, right, printscreen. The PC gets them in its focused window.",
            ) +
            '<input type="text" data-pck="' +
            i +
            '" value="' +
            esc(tp.keys || "") +
            '" placeholder="ctrl+shift+m" spellcheck="false"></div>';
        h +=
          '<div class="field">' +
          lbl(
            "PC",
            tg && tg.paired
              ? "Paired with " + tg.name + "."
              : 'Pair the PC first: TouchDeck Companion, Device page, "Pair for control".',
            tg && tg.paired ? "" : "Not paired",
          ) +
          '<select data-pcp="' +
          i +
          '">' +
          opt("", "Active PC" + (activePc() ? " (now " + activePc().name + ")" : ""), !tp.pc) +
          pcs.map((x) => opt(x.id, x.name + (x.paired ? "" : " - not paired"), tp.pc === x.id)).join("") +
          "</select></div>";
      }
      if (k === "http") {
        wideAct = true;
        const body =
          typeof tp.body === "object" && tp.body !== null ? JSON.stringify(tp.body) : tp.body || "";
        h +=
          '<div class="field">' +
          lbl("Method") +
          '<select data-hm="' +
          i +
          '">' +
          ["GET", "POST", "PUT", "PATCH", "DELETE"]
            .map((m) => opt(m, m, (tp.method || "GET") === m))
            .join("") +
          "</select></div>" +
          '<div class="field wide">' +
          lbl("URL") +
          '<input type="text" data-hu="' +
          i +
          '" value="' +
          esc(tp.url || "") +
          '" placeholder="http://192.168.0.50/cm?cmnd=Power%20Toggle" spellcheck="false">' +
          '<p class="field-hint" style="margin:4px 0 0">Plain http on the local network. The request is stored in the deck configuration, which anyone on your network can read through this portal: avoid putting important passwords in it.</p></div>' +
          '<div class="field">' +
          lbl("Body (optional)", "A body that starts with { or [ goes out as application/json, other text as text/plain.") +
          '<textarea data-hb="' +
          i +
          '" spellcheck="false">' +
          esc(body) +
          "</textarea></div>" +
          '<div class="field">' +
          lbl("Headers", "One per line, as Name: value.") +
          '<textarea data-hh="' +
          i +
          '" spellcheck="false" placeholder="Authorization: Bearer ...">' +
          esc(hdrText(tp.headers)) +
          "</textarea></div>" +
          '<div class="field">' +
          lbl("Content type", "Automatic: application/json for a JSON body, else text/plain.") +
          '<input type="text" data-hc="' +
          i +
          '" value="' +
          esc(tp.contentType || "") +
          '" placeholder="automatic" spellcheck="false"></div>' +
          '<div class="field wide"><div class="dk-row"><button type="button" class="btn" data-ht="' +
          i +
          '">Test</button><span class="dk-tsub" id="dkHt' +
          i +
          '" style="margin:0;white-space:normal;flex:1">Sends the request from the device and shows the answer.</span></div></div>';
      }
    }
    const cf = t.confirm || "";
    h +=
      '<div class="field">' +
      lbl("Confirm on the device") +
      '<select data-cf="' +
      i +
      '">' +
      [
        ["", "No"],
        ["off", "Before turning off"],
        ["always", "Before every action"],
      ]
        .map((o) => opt(o[0], o[1], cf === o[0]))
        .join("") +
      "</select></div>";
    return (
      '<div class="dk-more">' +
      (sensorPart ? grp("Sensor", sensorPart, true) : "") +
      grp(t.type === "sensor" ? "Tap" : "Action", h, wideAct) +
      whenField(t, i) +
      iconFields(t, i) +
      colorField(t, i) +
      "</div>"
    );
  }
  function parseHdrs(s) {
    const o = {};
    s.split("\n").forEach((l) => {
      const c = l.indexOf(":");
      if (c > 0) {
        const k = l.slice(0, c).trim(),
          v = l.slice(c + 1).trim();
        if (k) o[k] = v;
      }
    });
    return o;
  }
  function httpSensorFields(t, i) {
    const h = t.http;
    return (
      '<div class="dk-more">' +
      [
        ["url", "URL", "http://192.168.0.10:8080/status"],
        ["path", "JSON path", "ups.load"],
        ["poll", "Poll (s)", "30"],
        ["unit", "Unit", "%"],
        ["detail", "Detail line", "runtime {ups.runtime_min|min}"],
      ]
        .map(
          ([k, label, ph]) =>
            '<div class="field' +
            (k === "url" || k === "detail" ? " wide" : "") +
            '"><label class="field-label">' +
            label +
            "</label><input " +
            (k === "poll" ? 'type="number" min="5" max="3600" step="1"' : 'type="text"') +
            ' data-hs="' +
            i +
            '" data-hsk="' +
            k +
            '" value="' +
            esc(k === "unit" || k === "detail" ? t[k] || "" : h[k] == null ? "" : h[k]) +
            '" placeholder="' +
            ph +
            '" spellcheck="false"></div>',
        )
        .join("") +
      '<p class="field-hint wide" style="margin:0">Detail line: a small line under the name. {path} inserts a value from the same reply, {path|min} shows a number of minutes as 1h 49m (also s, h, d). Test, then + Detail next to a value adds it.</p>' +
      '<div class="field wide"><label class="field-label">Headers (Name: value)</label><textarea data-hsh="' +
      i +
      '" spellcheck="false">' +
      esc(hdrText(h.headers)) +
      "</textarea></div>" +
      '<div class="field wide"><button type="button" class="btn" data-hst="' +
      i +
      '">Test</button><div id="dkHs' +
      i +
      '" style="max-height:260px;overflow:auto;overflow-wrap:anywhere">Fetch JSON from the device, then click a value to select its path.</div></div></div>'
    );
  }
  function sensorTree(out, data, t, i) {
    const tree = document.createElement("div");
    const add = (parent, value, path, label, usable) => {
      if (value !== null && typeof value === "object") {
        const d = document.createElement("details"),
          s = document.createElement("summary");
        d.open = path.length < 2;
        s.textContent = label + (Array.isArray(value) ? " []" : " {}");
        d.appendChild(s);
        const inner = document.createElement("div");
        inner.style.paddingLeft = "14px";
        d.appendChild(inner);
        parent.appendChild(d);
        Object.entries(value).forEach(([k, v]) =>
          add(
            inner,
            v,
            path.concat(k),
            k,
            usable && k !== "" && !k.includes(".") && (Array.isArray(value) || !/^\d+$/.test(k)),
          ),
        );
      } else {
        const row = document.createElement("div"),
          b = document.createElement("button");
        b.type = "button";
        b.className = "btn";
        b.style.whiteSpace = "normal";
        b.textContent = label + ": " + JSON.stringify(value);
        b.disabled = !usable;
        b.onclick = () => {
          t.http.path = path.join(".");
          const input = document.querySelector('[data-hs="' + i + '"][data-hsk="path"]');
          if (input) input.value = t.http.path;
          selected.textContent = (t.http.path || "(whole body)") + " = " + JSON.stringify(value);
          setDirty(true);
        };
        row.appendChild(b);
        if (usable && path.length) {
          const a = document.createElement("button");
          a.type = "button";
          a.className = "btn";
          a.textContent = "+ Detail";
          a.style.marginLeft = "6px";
          a.onclick = () => {
            t.detail = (t.detail ? t.detail + " " : "") + "{" + path.join(".") + "}";
            const input = document.querySelector('[data-hs="' + i + '"][data-hsk="detail"]');
            if (input) input.value = t.detail;
            setDirty(true);
          };
          row.appendChild(a);
        }
        parent.appendChild(row);
      }
    };
    const selected = document.createElement("div");
    out.appendChild(selected);
    add(tree, data, [], "JSON", true);
    out.appendChild(tree);
  }
  async function testHttpSensor(t, i) {
    const out = $("dkHs" + i),
      button = document.querySelector('[data-hst="' + i + '"]');
    out.textContent = "Fetching...";
    button.disabled = true;
    try {
      const r = await api("/api/deck/http-test?sensor=1", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "http", method: "GET", url: t.http.url, headers: t.http.headers }),
      });
      for (let n = 0; n < 90; n++) {
        await new Promise((z) => setTimeout(z, 400));
        if (!out.isConnected) return;
        const s = await api("/api/deck/http-test?ticket=" + r.ticket);
        if (!s.done) continue;
        out.textContent = (s.code ? "HTTP " + s.code : "No answer") + (s.err ? " - " + s.err : "");
        if (s.body) {
          try {
            sensorTree(out, JSON.parse(s.body), t, i);
          } catch (e) {
            const raw = document.createElement("pre");
            raw.style.whiteSpace = "pre-wrap";
            raw.textContent = s.body.slice(0, 8192);
            out.appendChild(raw);
            const hint = document.createElement("div");
            hint.textContent =
              s.body.length >= 8192
                ? "Preview truncated to 8 KB. Enter the path manually."
                : "The reply is not valid JSON.";
            out.appendChild(hint);
          }
        }
        return;
      }
      out.textContent = "No result yet - try again";
    } catch (e) {
      out.textContent = e.message;
    } finally {
      button.disabled = false;
    }
  }
  async function testHttp(t, i) {
    const out = $("dkHt" + i);
    out.textContent = "Sending...";
    try {
      const r = await api("/api/deck/http-test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(t.tap),
      });
      for (let n = 0; n < 30; n++) {
        await new Promise((z) => setTimeout(z, 400));
        const s = await api("/api/deck/http-test?ticket=" + r.ticket);
        if (s.done) {
          out.textContent = s.code
            ? "HTTP " + s.code + (s.body ? " - " + s.body.slice(0, 300) : "")
            : s.err || "No answer";
          return;
        }
      }
      out.textContent = "No result yet - check the URL";
    } catch (e) {
      out.textContent = e.message;
    }
  }
  async function api(p, o) {
    const r = await fetch(p, o);
    const t = await r.text();
    let j = null;
    try {
      j = JSON.parse(t);
    } catch (e) {}
    if (!r.ok) throw new Error((j && (j.message || j.error)) || t || "HTTP " + r.status);
    return j;
  }
  const esc = (s) =>
    String(s == null ? "" : s).replace(
      /[&<>"]/g,
      (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c],
    );
  function setDirty(v) {
    dirty = v;
    $("dkMsg").textContent = $("dkPrnMsg").textContent = v ? "Unsaved changes" : "Saved";
  }
  /* Printers off (Advanced page, window.snPrn from portal.js): printer pages and
   tiles stay in deck.json but are left out here, as the firmware does. */
  const prnOn = () => !!window.snPrn,
    offT = (t) => t.type === "printer" && !prnOn();
  /* "when" tiles: k names the condition (a PC), neg = shown while it is not met.
   pv holds the preview's answer per condition (default met); a tile it hides is laid out like an off one. */
  let pv = {};
  const whenOf = (t) => {
    const w = t.when;
    if (w === "pc-on" || w === "pc-off")
      return { k: "pc:" + ((isPcCmd(t) ? t.tap.pc : t.pc) || ""), neg: w === "pc-off" };
    return null;
  };
  const hidT = (t) => {
    if (offT(t)) return true;
    const c = whenOf(t);
    return !!c && (pv[c.k] !== false) === c.neg;
  };
  function whenBar(p) {
    const ks = [];
    p.tiles.forEach((t) => {
      const c = whenOf(t);
      if (c && !offT(t) && !ks.includes(c.k)) ks.push(c.k);
    });
    if (!ks.length) return "";
    return (
      '<div class="dk-row" style="margin-bottom:12px"><span class="field-label" style="margin:0">Preview</span>' +
      ks
        .map((k) => {
          // A tile without its own "pc" follows the active PC: say so, it is not pcs[0]
          const own = k !== "pc:",
            pc = own ? pcs.find((x) => x.id === k.slice(3)) : pcs.find((x) => x.active);
          const nm = own ? (pc ? pc.name : "PC") : "Active PC" + (pc ? " (" + pc.name + ")" : ""),
            on = pv[k] !== false;
          return (
            '<span class="dk-tsub" style="margin:0 0 0 8px">' +
            esc(nm) +
            "</span>" +
            [
              [1, "On"],
              [0, "Off"],
            ]
              .map(
                (o) =>
                  '<button type="button" class="chip page-tab' +
                  (on === !!o[0] ? " on" : "") +
                  '" data-pv="' +
                  esc(k) +
                  '" data-pvv="' +
                  o[0] +
                  '">' +
                  o[1] +
                  "</button>",
              )
              .join("")
          );
        })
        .join("") +
      "</div>"
    );
  }
  function whenField(t, i) {
    const k = typeof t.when === "string" ? t.when : "";
    const hint = !k
      ? ""
      : "The PC counts as off about a minute after its companion goes quiet." +
        " Its cell is free otherwise: another tile with the opposite condition can take it. Switch the Preview above the grid to place it.";
    const h =
      '<div class="field">' +
      lbl("Show", hint) +
      '<select data-wh="' +
      i +
      '">' +
      [
        ["", "Always"],
        ["pc-on", "Only while the PC is on"],
        ["pc-off", "Only while the PC is off"],
      ]
        .map((o) => opt(o[0], o[1], k === o[0]))
        .join("") +
      "</select></div>";
    return grp("Visibility", h);
  }
  const pages = () => deck.pages.filter((p) => p.type !== "metrics" && (prnOn() || !p.printer));
  const MAX_PAGES = 8; // firmware MAX_DECK_PAGES, counts every page in deck.json
  window.dkPrnSync = () => {
    if (deck) render();
  };
  const visible = () => ["deck", "printers"].includes(document.querySelector(".page.active")?.dataset.page);

  /* pages and tiles */
  /* Grid and positions are per orientation (ori is the one being edited).
   The editor counts positions and spans in half cells (deck.json: 1.5). */
  const DEF = { landscape: [4, 3], portrait: [3, 4] };
  const grid = (p) => {
    const l = (p.layouts && p.layouts[ori]) || {};
    return [gi(l.cols, DEF[ori][0]), gi(l.rows, DEF[ori][1])];
  };
  const tpos = (t) => (t.pos && t.pos[ori]) || {};
  const cl = (v, a, b) => Math.min(b, Math.max(a, v == null ? a : Math.round(v)));
  /* Like the firmware's parser: a non-integer takes the default, an integer is clamped to 1..6. */
  const gi = (v, d) => (Number.isInteger(v) ? Math.min(6, Math.max(1, v)) : d);
  /* Like the firmware: a number rounds to the nearest half cell and is clamped, anything else takes the default. */
  const hv = (v, d, a, b) =>
    typeof v === "number" && isFinite(v) ? Math.min(b, Math.max(a, Math.round(v * 2))) : d;
  const tdim = (t) => {
    const q = tpos(t);
    return [hv(q.w, 2, 1, 12), hv(q.h, 2, 1, 12)];
  };
  const tileSize = (t) =>
    tdim(t)
      .map((v) => String(v / 2))
      .join("x");
  const cell = (x, y, w, h) => {
    const q = { x: x / 2, y: y / 2 };
    if (w !== 2) q.w = w / 2;
    if (h !== 2) q.h = h / 2;
    return q;
  };
  function setPos(t, q) {
    t.pos = t.pos || {};
    if (Object.keys(q).length) t.pos[ori] = q;
    else delete t.pos[ori];
    if (!Object.keys(t.pos).length) delete t.pos;
  }
  function setSize(t, v) {
    const [w, h] = v.split("x").map(Number);
    const q = Object.assign({}, tpos(t));
    delete q.w;
    delete q.h;
    if (w !== 1) q.w = w;
    if (h !== 1) q.h = h;
    setPos(t, q);
  }
  const sizeSel = (t, i) => {
    const s = tileSize(t),
      o = ["1x1", "1.5x1", "2x1", "3x1", "1x1.5", "1.5x1.5", "1x2", "2x2"];
    if (!o.includes(s)) o.push(s);
    return (
      '<select data-s="' +
      i +
      '">' +
      o.map((v) => "<option" + (v === s ? " selected" : "") + ">" + v + "</option>").join("") +
      "</select>"
    );
  };
  /* Where each tile lands, by the firmware's rule: explicit cells first, then
   the rest flow into the first free place that fits. null = not shown. */
  function layout(p) {
    const [gc, gr] = grid(p),
      c = gc * 2,
      r = gr * 2;
    const used = [...Array(r)].map(() => Array(c).fill(false));
    const at = p.tiles.map(() => null);
    const fits = (x, y, w, h) => {
      if (x + w > c || y + h > r) return false;
      for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (used[j][i]) return false;
      return true;
    };
    const put = (k, x, y, w, h) => {
      for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) used[j][i] = true;
      at[k] = { x: x, y: y, w: w, h: h };
    };
    p.tiles.forEach((t, k) => {
      if (hidT(t)) return;
      const q = tpos(t),
        [w, h] = tdim(t);
      if (typeof q.x === "number" && typeof q.y === "number") {
        const x = hv(q.x, 0, 0, 30),
          y = hv(q.y, 0, 0, 30);
        if (fits(x, y, w, h)) put(k, x, y, w, h);
      }
    });
    p.tiles.forEach((t, k) => {
      if (at[k] || hidT(t)) return;
      const [w, h] = tdim(t);
      for (let y = 0; y < r && !at[k]; y++)
        for (let x = 0; x < c && !at[k]; x++) if (fits(x, y, w, h)) put(k, x, y, w, h);
    });
    return at;
  }
  /* Pin every placed tile where it shows, so a drag changes only what moved.
   A hidden tile loses its old cell, or it could claim space before a pinned one. */
  function pinAll(p, at) {
    p.tiles.forEach((t, k) => {
      if (hidT(t)) return;
      const a = at[k];
      if (a) {
        setPos(t, cell(a.x, a.y, a.w, a.h));
        return;
      }
      const q = Object.assign({}, tpos(t));
      delete q.x;
      delete q.y;
      setPos(t, q);
    });
  }
  const free = (at, k, q, c, r) =>
    q.x >= 0 &&
    q.y >= 0 &&
    q.x + q.w <= c &&
    q.y + q.h <= r &&
    at.every(
      (o, j) => j === k || !o || o.x >= q.x + q.w || o.x + o.w <= q.x || o.y >= q.y + q.h || o.y + o.h <= q.y,
    );
  const ovl = (a, b) => {
    const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x),
      h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
    return w > 0 && h > 0 ? w * h : 0;
  };
  const garea = (a) => a.y + 1 + "/" + (a.x + 1) + "/span " + a.h + "/span " + a.w;
  /* Tile k dropped at q onto other tiles: the one it covers takes k's old place
   (anchored at a corner of it, so a bigger tile can grow into free cells). A
   same-size tile covered at least half snaps q onto it. Mirrors edCheck() in deck_ui.cpp. */
  function swapPlan(at, k, q, c, r) {
    const me = at[k];
    let j = -1,
      best = 0,
      hits = 0;
    at.forEach((o, i) => {
      if (i === k || !o) return;
      const v = ovl(o, q);
      if (!v) return;
      hits++;
      if (v > best) {
        best = v;
        j = i;
      }
    });
    if (j < 0) return null;
    const o = at[j];
    if (o.w === me.w && o.h === me.h && best * 2 >= me.w * me.h)
      return { x: o.x, y: o.y, j: j, to: { x: me.x, y: me.y, w: o.w, h: o.h } };
    if (hits > 1) return null;
    const rest = at.map((v, i) => (i === j ? null : v));
    for (const y of [me.y, me.y + me.h - o.h])
      for (const x of [me.x, me.x + me.w - o.w]) {
        const to = { x: x, y: y, w: o.w, h: o.h };
        if (!ovl(to, q) && free(rest, k, to, c, r)) return { x: q.x, y: q.y, j: j, to: to };
      }
    return null;
  }
  const rgba = (h, a) =>
    "rgba(" + [1, 3, 5].map((n) => parseInt(h.substr(n, 2), 16)).join(",") + "," + a + ")";
  /* A button or sensor's icon in the grid: in a circle or plain, in its icon colour. */
  function gchip(t, col, cp) {
    if (t.icon === "none") return "";
    const plain = t.iconStyle === "plain",
      ic = t.iconColor || col;
    return (
      '<span class="dk-chip' +
      (plain ? " pl" : "") +
      '" style="color:' +
      ic +
      (plain ? "" : ";background:" + rgba(ic, 0.18)) +
      '"><i' +
      (cp ? "" : ' class="tx"') +
      ">" +
      (cp ? String.fromCodePoint(cp) : "?") +
      "</i></span>"
    );
  }
  function gtile(t, k, a) {
    const m = t.type === "metric",
      mm = m && mlist(t).find((x) => x.id === t.metric);
    const np = t.type === "media",
      ck = t.type === "clock",
      pr = t.type === "printer",
      col =
        t.color ||
        (m ? PAL[((t.metric || 1) - 1) % 8] : ck ? "#E6E8EC" : pr ? "#F5B83D" : "#7DB5FF"),
      cp = m || ck || pr || np ? 0 : tileCp(t);
    const nm = t.type === "widget"
      ? widgetName(t)
      : np
      ? "Now playing"
      : ck
        ? "Clock"
        : pr
          ? prnTileName(t)
          : t.label || (m ? (mm ? mm.name : "Metric #" + t.metric) : "Tile");
    const chip = iconTile(t) ? gchip(t, col, cp) : null;
    return (
      '<div class="dk-gt' +
      (k === sel ? " sel" : "") +
      (a && a.h < 2 ? " row" : "") +
      (a && a.h < 2 && a.w < 2 ? " ic" : "") +
      '" data-g="' +
      k +
      '"' +
      (a ? ' style="grid-area:' + (a.y + 1) + "/" + (a.x + 1) + "/span " + a.h + "/span " + a.w + '"' : "") +
      ">" +
      (chip !== null
        ? chip
        : '<i style="color:' +
          col +
          '"' +
          (cp ? "" : ' class="tx"') +
          ">" +
          (cp
            ? String.fromCodePoint(cp)
            : m || np
              ? "PC"
              : ck
                ? "12"
                : pr
                  ? "3D"
                  : esc((nm || "?").slice(0, 2).toUpperCase())) +
          "</i>") +
      "<b>" +
      esc(nm) +
      "</b>" +
      (a ? '<span class="dk-rs" data-rs="' + k + '"></span>' : "") +
      "</div>"
    );
  }
  /* Drag a tile to a free place or onto another tile, which moves to the dragged
   tile's old place (swapPlan, shown live); the corner handle resizes. A press without movement selects the tile. */
  function gdrag(e, p, at, k, size) {
    if (e.button > 0) return;
    e.preventDefault();
    e.stopPropagation();
    const n = e.currentTarget,
      tile = size ? n.parentElement : n,
      g = $("dkGrid"),
      gh = $("dkGhost"),
      [gc, gr] = grid(p),
      c = gc * 2,
      r = gr * 2;
    const b = g.getBoundingClientRect(),
      cs = getComputedStyle(g),
      pad = parseFloat(cs.paddingLeft) || 0,
      gap = parseFloat(cs.columnGap) || 0;
    const sx = (b.width - 2 * pad + gap) / c,
      sy = (b.height - 2 * pad + gap) / r;
    const a = at[k],
      [tw, th] = tdim(p.tiles[k]),
      tb = tile.getBoundingClientRect();
    const ox = a ? e.clientX - tb.left : sx / 2,
      oy = a ? e.clientY - tb.top : sy / 2;
    let moved = false,
      tgt = null,
      shown = -1;
    n.setPointerCapture(e.pointerId);
    n.onpointermove = (ev) => {
      const dx = ev.clientX - e.clientX,
        dy = ev.clientY - e.clientY;
      if (!moved && Math.abs(dx) + Math.abs(dy) < 6) return;
      moved = true;
      tile.classList.add("drag");
      if (size)
        tgt = {
          x: a.x,
          y: a.y,
          w: cl(Math.round((ev.clientX - b.left - pad) / sx) - a.x, 1, c - a.x),
          h: cl(Math.round((ev.clientY - b.top - pad) / sy) - a.y, 1, r - a.y),
        };
      else {
        tile.style.transform = "translate(" + dx + "px," + dy + "px)";
        if (tw > c || th > r) {
          tgt = null;
          gh.hidden = true;
          return;
        }
        tgt = {
          x: cl((ev.clientX - ox - b.left - pad) / sx, 0, c - tw),
          y: cl((ev.clientY - oy - b.top - pad) / sy, 0, r - th),
          w: tw,
          h: th,
        };
      }
      tgt.j = -1;
      tgt.ok = free(at, k, tgt, c, r);
      if (!tgt.ok && !size && a) {
        const s = swapPlan(at, k, tgt, c, r);
        if (s) {
          tgt.x = s.x;
          tgt.y = s.y;
          tgt.j = s.j;
          tgt.to = s.to;
          tgt.ok = true;
        }
      }
      if (shown !== tgt.j) {
        const q = shown >= 0 && g.querySelector('[data-g="' + shown + '"]');
        if (q) q.style.gridArea = garea(at[shown]);
        shown = tgt.j;
        const s = shown >= 0 && g.querySelector('[data-g="' + shown + '"]');
        if (s) s.style.gridArea = garea(tgt.to);
      }
      gh.hidden = false;
      gh.className = "dk-ghost" + (tgt.ok ? "" : " bad");
      gh.style.gridArea = tgt.y + 1 + "/" + (tgt.x + 1) + "/span " + tgt.h + "/span " + tgt.w;
    };
    n.onpointerup = n.onpointercancel = (ev) => {
      n.onpointermove = n.onpointerup = n.onpointercancel = null;
      if (!moved) {
        sel = k;
        renderPage();
        const row = document.querySelector(".dk-tile.sel");
        if (row) row.scrollIntoView({ block: "nearest", behavior: "smooth" });
        return;
      }
      if (ev.type === "pointerup" && tgt && tgt.ok) {
        pinAll(p, at);
        if (tgt.j >= 0) setPos(p.tiles[tgt.j], cell(tgt.to.x, tgt.to.y, tgt.to.w, tgt.to.h));
        setPos(p.tiles[k], cell(tgt.x, tgt.y, tgt.w, tgt.h));
        sel = k;
        setDirty(true);
      }
      renderPage();
    };
  }
  function renderTabs() {
    const ps = pages();
    if (cur >= ps.length) cur = Math.max(0, ps.length - 1);
    $("dkTabs").innerHTML =
      ps
        .map(
          (p, i) =>
            '<button type="button" class="chip page-tab' +
            (i === cur ? " on" : "") +
            '" data-i="' +
            i +
            '">' +
            (stackedAt(ps, i) ? "&#8595; " : "") +
            (p.home ? "&#8962; " : "") +
            esc(p.name || p.id) +
            "</button>",
        )
        .join("") + '<button type="button" class="chip page-tab" id="dkAddPage">+ Page</button>';
    $("dkTabs")
      .querySelectorAll("[data-i]")
      .forEach(
        (b) =>
          (b.onclick = () => {
            cur = +b.dataset.i;
            sel = -1;
            more = -1;
            render();
          }),
      );
    $("dkAddPage").onclick = () => {
      deck.pages.push({
        id: "p" + Date.now().toString(36),
        name: "New page",
        layouts: { landscape: { cols: 4, rows: 3 } },
        tiles: [],
      });
      cur = pages().length - 1;
      setDirty(true);
      render();
    };
  }
  /* A page stacked below the one before it (same group) is in its column. */
  const stackedAt = (ps, i) => i > 0 && !!ps[i].group && ps[i].group === ps[i - 1].group;
  const columnRange = (ps, i) => {
    let start = i,
      end = i + 1;
    while (stackedAt(ps, start)) start--;
    while (end < ps.length && stackedAt(ps, end)) end++;
    return [start, end];
  };
  const canMovePage = (ps, i, dir) => {
    const [start, end] = columnRange(ps, i);
    return i > start ? dir < 0 || i + 1 < end : dir < 0 ? start > 0 : end < ps.length;
  };
  function movePage(dir) {
    const ps = pages(),
      p = ps[cur];
    if (!p || !canMovePage(ps, cur, dir)) return;
    let ordered = ps.slice();
    if (stackedAt(ps, cur)) {
      const j = cur + dir;
      [ordered[cur], ordered[j]] = [ordered[j], ordered[cur]];
    } else {
      const runs = [];
      ps.forEach((x, i) => {
        if (!stackedAt(ps, i)) runs.push([]);
        runs[runs.length - 1].push(x);
      });
      const i = runs.findIndex((run) => run[0] === p),
        j = i + dir;
      [runs[i], runs[j]] = [runs[j], runs[i]];
      /* Preserve every column boundary, including the gap left by the moved column. */
      runs.forEach((run, k) => {
        if (!k || !run[0].group || run[0].group !== runs[k - 1][0].group) return;
        if (run.length === 1) {
          delete run[0].group;
          return;
        }
        let g = run[0].id,
          n = 0;
        while (!g || ps.some((x) => x.group === g)) g = (run[0].id || "p") + "_" + ++n;
        run.forEach((x) => (x.group = g));
      });
      ordered = runs.flat();
    }
    const slots = ps.map((x) => deck.pages.indexOf(x));
    ordered.forEach((x, i) => (deck.pages[slots[i]] = x));
    cur = ordered.indexOf(p);
    setDirty(true);
    renderTabs();
    renderPage();
  }
  function renderPage() {
    const ps = pages();
    const el = $("dkPage");
    if (!ps.length) {
      el.innerHTML = '<p class="dk-empty">No deck pages. Add one with "+ Page".</p>';
      return;
    }
    const p = ps[cur];
    const [c, r] = grid(p),
      land = ori === "landscape",
      at = layout(p),
      lost = p.tiles.map((t, k) => k).filter((k) => !at[k] && !hidT(p.tiles[k]));
    let cells = 0;
    at.forEach((a) => {
      if (a) cells += (a.w * a.h) / 4;
    });
    let h =
      '<div class="dk-row" style="margin-bottom:12px"><span class="field-label" style="margin:0">Layout</span>' +
      [
        ["landscape", "Landscape"],
        ["portrait", "Portrait"],
      ]
        .map(
          (o) =>
            '<button type="button" class="chip page-tab' +
            (o[0] === ori ? " on" : "") +
            '" data-o="' +
            o[0] +
            '">' +
            o[1] +
            "</button>",
        )
        .join("") +
      "</div>" +
      whenBar(p);
    h +=
      '<div class="grid-2 dk-phead"><div class="field"><label class="field-label">Page name</label><input type="text" id="dkPName" value="' +
      esc(p.name || "") +
      '"></div><div class="field"><label class="field-label">Grid (columns x rows)</label><div class="dk-row"><select id="dkPCols" style="width:auto">' +
      (land ? [2, 3, 4, 5, 6] : [2, 3, 4])
        .map((n) => "<option" + (n === c ? " selected" : "") + ">" + n + "</option>")
        .join("") +
      '</select><span>x</span><select id="dkPRows" style="width:auto">' +
      (land ? [2, 3, 4] : [2, 3, 4, 5, 6])
        .map((n) => "<option" + (n === r ? " selected" : "") + ">" + n + "</option>")
        .join("") +
      '</select><button type="button" class="btn" id="dkPLeft" style="margin-left:auto">Move left</button><button type="button" class="btn" id="dkPRight">Move right</button><button type="button" class="btn" id="dkPDup">Duplicate</button><button type="button" class="btn btn-danger" id="dkPDel">Delete page</button></div></div></div>';
    if (prnOn() && (deck.printers || []).length && (p.printer || p.tiles.some((t) => t.type === "printer")))
      h +=
        '<div class="field"><label class="field-label">Printer page</label><select id="dkPPrn" style="width:auto">' +
        opt("", "Always shown", !p.printer) +
        (deck.printers || [])
          .map((d) => opt(d.id, "Only while " + (d.name || d.id) + " is on (and reporting)", p.printer === d.id))
          .join("") +
        "</select></div>";
    h += pageWhenField(p);
    h += pageLedField(p);
    h +=
      '<label class="check-row standalone"><input type="checkbox" id="dkPStack"' +
      (stackedAt(ps, cur) ? " checked" : "") +
      (cur === 0 ? " disabled" : "") +
      '><span class="check-box"></span><span class="check-text"><strong>Below the previous page</strong><span class="ct-hint">Stacked pages form one column: swipe up and down between them, left and right to the next column. Move left/right moves a column head with its column, or swaps a stacked page within its column.</span></span></label>' +
      '<label class="check-row standalone"><input type="checkbox" id="dkPHome"' +
      (p.home ? " checked" : "") +
      '><span class="check-box"></span><span class="check-text"><strong>Home page</strong><span class="ct-hint">The deck starts on this page after power-on or a restart, and falls back to it when a shown page goes away. Only one page is home; while it is hidden (a condition or a printer that is off) the first page takes its place.</span></span></label>';
    let g = "";
    for (let y = 0; y < r; y++)
      for (let x = 0; x < c; x++)
        g +=
          '<div class="dk-cell" style="grid-area:' +
          (2 * y + 1) +
          "/" +
          (2 * x + 1) +
          '/span 2/span 2"></div>';
    const hd = $("dkHeader").checked ? 30 : 0;
    h +=
      '<div class="dk-grid' +
      (land ? "" : " pt") +
      '" id="dkGrid" style="grid-template-columns:repeat(' +
      2 * c +
      ",minmax(0,1fr));grid-template-rows:repeat(" +
      2 * r +
      ",minmax(0,1fr));aspect-ratio:" +
      (land ? 480 : 320) +
      "/" +
      ((land ? 320 : 480) - hd) +
      '">' +
      g +
      p.tiles.map((t, k) => (at[k] ? gtile(t, k, at[k]) : "")).join("") +
      '<div class="dk-ghost" id="dkGhost" hidden></div></div>';
    if (lost.length)
      h +=
        '<p class="dk-cap over">No room on the page for these: drag one to a free place, make it smaller or remove it.</p><div class="dk-tray">' +
        lost.map((k) => gtile(p.tiles[k], k, null)).join("") +
        "</div>";
    h +=
      '<p class="field-hint">Drag a tile to move it, or onto another tile, which then moves to where the dragged one was; the corner handle resizes. Both go in half-cell steps. Tap a tile to find it in the list.</p>';
    if (sel >= 0 && p.tiles[sel] && ps.length > 1)
      h +=
        '<div class="dk-row"><span class="dk-tsub" style="margin:0">Move the selected tile to</span><select id="dkMvPg" style="width:auto">' +
        ps.map((q, i) => (i === cur ? "" : opt(String(i), q.name || q.id, false))).join("") +
        '</select><button type="button" class="btn" id="dkMv">Move</button></div>';
    h +=
      '<div class="dk-tiles">' +
      p.tiles
        .map((t, i) => {
          if (t.type === "metric") return metricRow(t, i);
          if (t.type === "clock") return clockRow(t, i);
          if (t.type === "widget") return widgetRow(t, i);
          if (t.type === "media") return mediaRow(t, i);
          if (isPcVol(t)) return pcVolRow(t, i);
          if (t.type === "printer") return offT(t) ? "" : printerRow(t, i);
          const cp = tileCp(t);
          return (
            '<div class="dk-tile' +
            (i === sel ? " sel" : "") +
            '"><button type="button" class="dk-ic' +
            (cp ? " mdi" : "") +
            '" data-ic="' +
            i +
            '" title="' +
            esc(t.icon === "none" ? "No icon" : cp ? t.icon : "Choose an icon") +
            '" style="background:' +
            (t.color || "#7DB5FF") +
            '">' +
            (cp ? String.fromCodePoint(cp) : "?") +
            '</button><div class="dk-tmain"><input type="text" data-l="' +
            i +
            '" value="' +
            esc(t.label || "") +
            '" placeholder="No name"><div class="dk-tsub">' +
            esc(
              isHttpSensor(t)
                ? "HTTP sensor" + (t.http.path ? ": " + t.http.path : "")
                : isHttp(t)
                  ? "HTTP " + (t.tap.method || "GET") + " " + (t.tap.url || "")
                  : isPcCmd(t)
                    ? "PC command: " + (PCCMD.find((c) => c[0] === t.tap.cmd) || [0, t.tap.cmd])[1]
                    : "no action",
            ) +
            "</div></div>" +
            '<div class="dk-tact">' +
            "<span>" +
            (isHttpSensor(t) ? "HTTP sensor" : "Button") +
            "</span>" +
            sizeSel(t, i) +
            '<button type="button" class="btn' +
            (i === more ? " on" : "") +
            '" data-mo="' +
            i +
            '" title="More options">&#8943;</button><button type="button" class="btn" data-u="' +
            i +
            '" title="Move up">&#8593;</button><button type="button" class="btn" data-x="' +
            i +
            '" title="Remove">&#215;</button></div>' +
            (isHttpSensor(t) && i === more ? httpSensorFields(t, i) : "") +
            (i === more ? moreRow(t, i) : "") +
            "</div>"
          );
        })
        .join("") +
      "</div>";
    h +=
      '<p class="dk-cap">' +
      +cells.toFixed(2) +
      " of " +
      c * r +
      ' cells used</p><div class="dk-row" style="margin-top:12px"><button type="button" class="btn" id="dkAddApp">+ Add app</button>' +
      widgets.map((w) => '<button type="button" class="btn" data-aw="' + esc(w.id) + '">+ ' + esc(w.name) + "</button>").join("") +
      '<button type="button" class="btn" id="dkAddPc">+ Add PC metric</button><button type="button" class="btn" id="dkAddHttp">+ Add HTTP button</button><button type="button" class="btn" id="dkAddPcCmd">+ Add PC control</button><button type="button" class="btn" id="dkAddPcVol">+ Add PC volume</button><button type="button" class="btn" id="dkAddMedia">+ Add now playing</button><button type="button" class="btn" id="dkAddClock">+ Add clock</button><button type="button" class="btn" id="dkAddHttpSensor">+ Add HTTP sensor</button>' +
      (prnOn() && (deck.printers || []).length
        ? '<button type="button" class="btn" id="dkAddPrinter">+ Add printer tile</button>'
        : "") +
      "</div>" +
      pcList() +
      '<p class="field-hint">Chart and Bar need a wide tile (2x1 on most grids, a 2x0.5 one fits them in a row between the name and the number, a narrower one shows the number), so picking one makes a 1x1 tile 2x1.</p>';
    el.innerHTML = h;
    $("dkPName").oninput = (e) => {
      p.name = e.target.value;
      setDirty(true);
      renderTabs();
    };
    /* Another page: same size, first free place there (its cells are dropped). */
    if ($("dkMv"))
      $("dkMv").onclick = () => {
        const q = ps[+$("dkMvPg").value];
        if (!q) return;
        const t = p.tiles.splice(sel, 1)[0];
        Object.keys(t.pos || {}).forEach((o) => {
          delete t.pos[o].x;
          delete t.pos[o].y;
          if (!Object.keys(t.pos[o]).length) delete t.pos[o];
        });
        if (t.pos && !Object.keys(t.pos).length) delete t.pos;
        let id = t.id,
          n = 2;
        while (q.tiles.some((x) => x.id === id)) id = t.id + "_" + n++;
        t.id = id;
        q.tiles.push(t);
        sel = -1;
        more = -1;
        setDirty(true);
        renderPage();
      };
    if ($("dkPPrn"))
      $("dkPPrn").onchange = (e) => {
        if (e.target.value) p.printer = e.target.value;
        else delete p.printer;
        if (!p.printer && !p.when) delete p.auto;
        setDirty(true);
        renderPage();
      };
    if ($("dkAddPrinter"))
      $("dkAddPrinter").onclick = () => {
        const t = {
          id: "pr" + Date.now().toString(36),
          type: "printer",
          printer: deck.printers[0].id,
          show: "hero",
        };
        setSize(t, "2x1");
        p.tiles.push(t);
        setDirty(true);
        renderPage();
      };
    el.querySelectorAll("[data-pt]").forEach(
      (x) =>
        (x.onchange = () => {
          p.tiles[+x.dataset.pt].printer = x.value;
          setDirty(true);
          renderPage();
        }),
    );
    el.querySelectorAll("[data-psh]").forEach(
      (x) =>
        (x.onchange = () => {
          const t = p.tiles[+x.dataset.psh];
          t.show = x.value;
          if (x.value !== "nozzle") delete t.nozzle;
          if (x.value === "ams") t.unit = t.unit || 1;
          else delete t.unit;
          setDirty(true);
          renderPage();
        }),
    );
    el.querySelectorAll("[data-pnz]").forEach(
      (x) =>
        (x.onchange = () => {
          const t = p.tiles[+x.dataset.pnz];
          if (x.value === "left") t.nozzle = "left";
          else delete t.nozzle;
          setDirty(true);
          renderPage();
        }),
    );
    el.querySelectorAll("[data-pau]").forEach(
      (x) =>
        (x.onchange = () => {
          p.tiles[+x.dataset.pau].unit = +x.value;
          setDirty(true);
          renderPage();
        }),
    );
    const setGrid = (gc, gr) => {
      p.layouts = p.layouts || {};
      p.layouts[ori] = { cols: gc, rows: gr };
      setDirty(true);
      renderPage();
    };
    $("dkPCols").onchange = (e) => setGrid(+e.target.value, r);
    $("dkPRows").onchange = (e) => setGrid(c, +e.target.value);
    el.querySelectorAll("[data-o]").forEach(
      (b) =>
        (b.onclick = () => {
          ori = b.dataset.o;
          sel = -1;
          renderPage();
        }),
    );
    el.querySelectorAll("[data-g]").forEach(
      (n) => (n.onpointerdown = (e) => gdrag(e, p, at, +n.dataset.g, false)),
    );
    el.querySelectorAll("[data-rs]").forEach(
      (n) => (n.onpointerdown = (e) => gdrag(e, p, at, +n.dataset.rs, true)),
    );
    /* The page and the pages stacked under it move together. */
    $("dkPStack").onchange = (e) => {
      const prev = ps[cur - 1];
      if (!prev) return;
      let end = cur + 1;
      while (end < ps.length && stackedAt(ps, end)) end++;
      const run = ps.slice(cur, end);
      if (e.target.checked) {
        const g = prev.group || prev.id;
        prev.group = g;
        run.forEach((x) => (x.group = g));
      } else if (run.length > 1) run.forEach((x) => (x.group = p.id));
      else delete p.group;
      setDirty(true);
      renderTabs();
      renderPage();
    };
    $("dkPLed").onchange = (e) => {
      const v = e.target.value;
      if (v === "") delete p.led;
      else
        p.led = Object.assign({ color: "#ffffff", color2: "#0040ff", speed: 128, intensity: 128 }, p.led || {}, {
          fx: Number(v),
        });
      setDirty(true);
      renderPage();
    };
    [
      ["dkPLedC1", "color", false],
      ["dkPLedC2", "color2", false],
      ["dkPLedSp", "speed", true],
      ["dkPLedIn", "intensity", true],
    ].forEach(([id, key, num]) => {
      const el = $(id);
      if (el)
        el.oninput = (e) => {
          p.led[key] = num ? Number(e.target.value) : e.target.value;
          setDirty(true);
        };
    });
    $("dkPHome").onchange = (e) => {
      deck.pages.forEach((x) => delete x.home);
      if (e.target.checked) p.home = true;
      setDirty(true);
      renderTabs();
    };
    $("dkPLeft").disabled = !canMovePage(ps, cur, -1);
    $("dkPRight").disabled = !canMovePage(ps, cur, 1);
    $("dkPLeft").onclick = () => movePage(-1);
    $("dkPRight").onclick = () => movePage(1);
    /* The copy is a plain page after this page's column: stacking, conditions and
     the printer link stay with the original. */
    $("dkPDup").disabled = deck.pages.length >= MAX_PAGES;
    $("dkPDup").title = $("dkPDup").disabled ? "The deck holds at most " + MAX_PAGES + " pages" : "";
    $("dkPDup").onclick = () => {
      const copy = JSON.parse(JSON.stringify(p));
      ["group", "when", "pc", "auto", "printer", "home"].forEach((k) => delete copy[k]);
      copy.id = "p" + Date.now().toString(36);
      copy.name = (p.name || p.id) + " copy";
      let end = cur + 1;
      while (end < ps.length && stackedAt(ps, end)) end++;
      deck.pages.splice(deck.pages.indexOf(ps[end - 1]) + 1, 0, copy);
      cur = pages().indexOf(copy);
      sel = -1;
      more = -1;
      setDirty(true);
      render();
    };
    $("dkPDel").onclick = () => {
      if (!confirm('Delete the page "' + (p.name || p.id) + '"?')) return;
      deck.pages.splice(deck.pages.indexOf(p), 1);
      cur = 0;
      setDirty(true);
      render();
    };
    el.querySelectorAll("[data-l]").forEach(
      (x) =>
        (x.oninput = (e) => {
          const t = p.tiles[+x.dataset.l];
          const v = e.target.value.trim();
          /* Blank but not empty (a space): no name on the tile. */
          if (v || e.target.value) t.label = v;
          else delete t.label;
          setDirty(true);
        }),
    );
    el.querySelectorAll("[data-s]").forEach(
      (x) =>
        (x.onchange = (e) => {
          setSize(p.tiles[+x.dataset.s], e.target.value);
          setDirty(true);
          renderPage();
        }),
    );
    el.querySelectorAll("[data-ic]").forEach((x) => (x.onclick = () => openIcons(+x.dataset.ic)));
    el.querySelectorAll("[data-u]").forEach(
      (x) =>
        (x.onclick = () => {
          const i = +x.dataset.u;
          if (i < 1) return;
          const t = p.tiles.splice(i, 1)[0];
          p.tiles.splice(i - 1, 0, t);
          sel = -1;
          more = -1;
          setDirty(true);
          renderPage();
        }),
    );
    el.querySelectorAll("[data-x]").forEach(
      (x) =>
        (x.onclick = () => {
          p.tiles.splice(+x.dataset.x, 1);
          sel = -1;
          more = -1;
          setDirty(true);
          renderPage();
        }),
    );
    el.querySelectorAll("[data-mo]").forEach(
      (x) =>
        (x.onclick = () => {
          const i = +x.dataset.mo;
          more = more === i ? -1 : i;
          renderPage();
        }),
    );
    el.querySelectorAll("[data-pv]").forEach(
      (b) =>
        (b.onclick = () => {
          pv[b.dataset.pv] = b.dataset.pvv === "1";
          sel = -1;
          renderPage();
        }),
    );
    el.querySelectorAll("[data-wh]").forEach(
      (x) =>
        (x.onchange = (e) => {
          const t = p.tiles[+x.dataset.wh],
            v = e.target.value;
          if (!v) delete t.when;
          else t.when = v;
          setDirty(true);
          renderPage();
        }),
    );
    el.querySelectorAll("[data-cf]").forEach(
      (x) =>
        (x.onchange = (e) => {
          const t = p.tiles[+x.dataset.cf];
          if (e.target.value) t.confirm = e.target.value;
          else delete t.confirm;
          setDirty(true);
        }),
    );
    el.querySelectorAll("[data-tg]").forEach(
      (b) =>
        (b.onclick = (e) => {
          e.preventDefault();
          const tip = b.closest(".field").querySelector(".tip");
          if (tip) tip.classList.toggle("tip-open");
        }),
    );
    el.querySelectorAll("[data-is]").forEach(
      (x) =>
        (x.onchange = (e) => {
          const t = p.tiles[+x.dataset.is];
          if (e.target.value) t.iconStyle = e.target.value;
          else delete t.iconStyle;
          setDirty(true);
          renderPage();
        }),
    );
    el.querySelectorAll("[data-fm]").forEach(
      (x) =>
        (x.onchange = (e) => {
          const t = p.tiles[+x.dataset.fm];
          if (e.target.value) t.format = e.target.value;
          else delete t.format;
          setDirty(true);
        }),
    );
    el.querySelectorAll("[data-th]").forEach(
      (x) =>
        (x.oninput = (e) => {
          const t = p.tiles[+x.dataset.th],
            k = x.dataset.tk,
            v = e.target.value.trim();
          if (v && Number.isFinite(+v)) t[k] = +v;
          else delete t[k];
          setDirty(true);
        }),
    );
    el.querySelectorAll("[data-co]").forEach((x) => {
      x.oninput = (e) => {
        p.tiles[+x.dataset.co][x.dataset.ck] = e.target.value.toUpperCase();
        setDirty(true);
      };
      x.onchange = () => renderPage();
    });
    el.querySelectorAll("[data-cs]").forEach(
      (x) =>
        (x.onclick = () => {
          p.tiles[+x.dataset.cs][x.dataset.ck] = x.dataset.v;
          setDirty(true);
          renderPage();
        }),
    );
    el.querySelectorAll("[data-ca]").forEach(
      (x) =>
        (x.onclick = () => {
          delete p.tiles[+x.dataset.ca][x.dataset.ck];
          setDirty(true);
          renderPage();
        }),
    );
    el.querySelectorAll("[data-op]").forEach((x) => {
      x.oninput = (e) => {
        p.tiles[+x.dataset.op][x.dataset.ok] = +e.target.value;
        x.nextElementSibling.textContent = e.target.value + "%";
        setDirty(true);
      };
      x.onchange = () => renderPage();
    });
    el.querySelectorAll("[data-bx]").forEach((x) => {
      x.onchange = (e) => {
        const t = p.tiles[+x.dataset.bx];
        if (e.target.checked) delete t.box;
        else t.box = false;
        setDirty(true);
        renderPage();
      };
    });
    el.querySelectorAll("[data-oa]").forEach(
      (x) =>
        (x.onclick = () => {
          delete p.tiles[+x.dataset.oa][x.dataset.ok];
          setDirty(true);
          renderPage();
        }),
    );
    $("dkAddHttpSensor").onclick = () => {
      p.tiles.push({
        id: "s" + Date.now().toString(36),
        type: "sensor",
        http: { url: "", path: "", poll: 30 },
      });
      more = p.tiles.length - 1;
      setDirty(true);
      renderPage();
    };
    el.querySelectorAll("[data-hs]").forEach((x) => {
      const update = () => {
        const t = p.tiles[+x.dataset.hs],
          k = x.dataset.hsk,
          v = x.value;
        if (k === "unit" || k === "detail") {
          if (v) t[k] = v;
          else delete t[k];
        } else if (k === "poll") {
          t.http.poll = Math.max(5, Math.min(3600, Math.round(+v) || 30));
          x.value = t.http.poll;
        } else t.http[k] = v.trim();
        setDirty(true);
      };
      if (x.dataset.hsk === "poll") x.onchange = update;
      else x.oninput = update;
    });
    el.querySelectorAll("[data-hsh]").forEach(
      (x) =>
        (x.oninput = () => {
          const h = p.tiles[+x.dataset.hsh].http,
            v = parseHdrs(x.value);
          if (Object.keys(v).length) h.headers = v;
          else delete h.headers;
          setDirty(true);
        }),
    );
    el.querySelectorAll("[data-hst]").forEach(
      (x) => (x.onclick = () => testHttpSensor(p.tiles[+x.dataset.hst], +x.dataset.hst)),
    );
    el.querySelectorAll("[data-ms]").forEach(
      (x) =>
        (x.onchange = () => {
          const t = p.tiles[+x.dataset.ms];
          if (x.value.length > 3) t.pc = x.value.slice(3);
          else delete t.pc;
          setDirty(true);
          renderPage();
        }),
    );
    $("dkAddMedia").onclick = () => {
      const t = { id: "np" + Date.now().toString(36), type: "media" };
      setSize(t, "2x2");
      p.tiles.push(t);
      setDirty(true);
      renderPage();
    };
    $("dkAddClock").onclick = () => {
      const t = { id: "k" + Date.now().toString(36), type: "clock" };
      setSize(t, "2x1");
      p.tiles.push(t);
      setDirty(true);
      renderPage();
    };
    $("dkAddPcCmd").onclick = () => {
      const t = { id: "c" + Date.now().toString(36), type: "action" };
      pcCmdSet(t, "media_play_pause");
      p.tiles.push(t);
      more = p.tiles.length - 1;
      setDirty(true);
      renderPage();
    };
    $("dkAddPcVol").onclick = () => {
      const t = {
        id: "v" + Date.now().toString(36),
        type: "slider",
        control: "pc-volume",
        label: "PC volume",
        icon: "mdi:volume-high",
      };
      setSize(t, "2x1");
      p.tiles.push(t);
      setDirty(true);
      renderPage();
    };
    el.querySelectorAll("[data-vpc]").forEach(
      (x) =>
        (x.onchange = (e) => {
          const t = p.tiles[+x.dataset.vpc];
          if (e.target.value === (pcs[0] && pcs[0].id)) delete t.pc;
          else t.pc = e.target.value;
          setDirty(true);
          renderPage();
        }),
    );
    $("dkPWh").onchange = (e) => {
      const v = e.target.value;
      if (!v) {
        delete p.when;
        delete p.pc;
        if (!p.printer) delete p.auto;
      } else p.when = v;
      setDirty(true);
      renderPage();
    };
    if ($("dkPPc"))
      $("dkPPc").onchange = (e) => {
        if (e.target.value) p.pc = e.target.value;
        else delete p.pc;
        setDirty(true);
        renderPage();
      };
    if ($("dkPAuto"))
      $("dkPAuto").onchange = (e) => {
        if (e.target.checked) p.auto = true;
        else delete p.auto;
        setDirty(true);
      };
    el.querySelectorAll("[data-aw]").forEach(
      (b) =>
        (b.onclick = () => {
          const w = widgets.find((y) => y.id === b.dataset.aw);
          if (!w) return;
          p.tiles.push({ id: "w" + Date.now().toString(36), type: "widget", widget: w.id, variant: w.variants[0].id });
          more = -1;
          setDirty(true);
          renderPage();
        }),
    );
    el.querySelectorAll("[data-wg]").forEach(
      (x) =>
        (x.onchange = (e) => {
          const t = p.tiles[+x.dataset.wg],
            w = widgets.find((y) => y.id === e.target.value);
          if (!w) return;
          t.widget = w.id;
          t.variant = w.variants[0].id;
          setDirty(true);
          renderPage();
        }),
    );
    el.querySelectorAll("[data-wv]").forEach(
      (x) =>
        (x.onchange = (e) => {
          p.tiles[+x.dataset.wv].variant = e.target.value;
          setDirty(true);
          renderPage();
        }),
    );
    $("dkAddApp").onclick = () => {
      if (!apps.length) return;
      const t = { id: "a" + Date.now().toString(36), type: "action" };
      appSet(t, apps[0].id);
      p.tiles.push(t);
      more = p.tiles.length - 1;
      setDirty(true);
      renderPage();
    };
    $("dkAddHttp").onclick = () => {
      p.tiles.push({
        id: "h" + Date.now().toString(36),
        type: "action",
        label: "HTTP",
        icon: "mdi:web",
        tap: { action: "http", method: "GET", url: "http://" },
      });
      more = p.tiles.length - 1;
      setDirty(true);
      renderPage();
    };
    const tapOf = (x) =>
      p.tiles[
        +(
          x.dataset.ak ||
          x.dataset.hm ||
          x.dataset.hu ||
          x.dataset.hb ||
          x.dataset.hh ||
          x.dataset.hc ||
          x.dataset.ht
        )
      ];
    el.querySelectorAll("[data-ak]").forEach(
      (x) =>
        (x.onchange = (e) => {
          const t = tapOf(x),
            v = e.target.value;
          if (v === "keep") return;
          if (v === "http") t.tap = { action: "http", method: "GET", url: "http://" };
          else if (v === "pc") {
            delete t.tap;
            pcCmdSet(t, "media_play_pause");
          } else if (v === "app") appSet(t, apps[0] && apps[0].id);
          else delete t.tap;
          setDirty(true);
          renderPage();
        }),
    );
    el.querySelectorAll("[data-app]").forEach(
      (x) =>
        (x.onchange = (e) => {
          appSet(p.tiles[+x.dataset.app], e.target.value);
          setDirty(true);
          renderPage();
        }),
    );
    el.querySelectorAll("[data-pcc]").forEach(
      (x) =>
        (x.onchange = (e) => {
          pcCmdSet(p.tiles[+x.dataset.pcc], e.target.value);
          setDirty(true);
          renderPage();
        }),
    );
    el.querySelectorAll("[data-pck]").forEach(
      (x) =>
        (x.oninput = (e) => {
          p.tiles[+x.dataset.pck].tap.keys = e.target.value
            .trim()
            .toLowerCase()
            .replace(/\s*\+\s*/g, "+");
          setDirty(true);
        }),
    );
    el.querySelectorAll("[data-pcp]").forEach(
      (x) =>
        (x.onchange = (e) => {
          const a = p.tiles[+x.dataset.pcp].tap;
          if (e.target.value) a.pc = e.target.value;
          else delete a.pc;
          setDirty(true);
          renderPage();
        }),
    );
    el.querySelectorAll("[data-hm]").forEach(
      (x) =>
        (x.onchange = (e) => {
          tapOf(x).tap.method = e.target.value;
          setDirty(true);
          renderPage();
        }),
    );
    el.querySelectorAll("[data-hu]").forEach(
      (x) =>
        (x.oninput = (e) => {
          tapOf(x).tap.url = e.target.value.trim();
          setDirty(true);
        }),
    );
    el.querySelectorAll("[data-hb]").forEach(
      (x) =>
        (x.oninput = (e) => {
          const a = tapOf(x).tap;
          if (e.target.value) a.body = e.target.value;
          else delete a.body;
          setDirty(true);
        }),
    );
    el.querySelectorAll("[data-hh]").forEach(
      (x) =>
        (x.oninput = (e) => {
          const a = tapOf(x).tap,
            o = parseHdrs(e.target.value);
          if (Object.keys(o).length) a.headers = o;
          else delete a.headers;
          setDirty(true);
        }),
    );
    el.querySelectorAll("[data-hc]").forEach(
      (x) =>
        (x.oninput = (e) => {
          const a = tapOf(x).tap,
            v = e.target.value.trim();
          if (v) a.contentType = v;
          else delete a.contentType;
          setDirty(true);
        }),
    );
    el.querySelectorAll("[data-ht]").forEach((x) => (x.onclick = () => testHttp(tapOf(x), +x.dataset.ht)));
    $("dkAddPc").onclick = async () => {
      if (!pcs.some((pc) => (pc.metrics || []).length)) await loadPc();
      const pc = pcs.find((pc) => (pc.metrics || []).length);
      if (!pc) {
        alert("No PC metrics yet - start the companion app on the PC.");
        return;
      }
      const metrics = pc.metrics;
      const usedIds = p.tiles
        .filter((t) => t.type === "metric" && (t.pc || pcs[0].id) === pc.id)
        .map((t) => t.metric);
      const m = metrics.find((x) => !usedIds.includes(x.id)) || metrics[0];
      p.tiles.push(
        Object.assign(
          { id: "m" + Date.now().toString(36), type: "metric", metric: m.id, style: "number" },
          pcs.length > 1 ? { pc: pc.id } : {},
        ),
      );
      setDirty(true);
      renderPage();
    };
    el.querySelectorAll("[data-pc]").forEach(
      (x) =>
        (x.onchange = (e) => {
          const t = p.tiles[+x.dataset.pc];
          if (e.target.value) t.pc = e.target.value;
          else delete t.pc;
          const ml = mlist(t);
          if (t.type === "metric" && ml.length && !ml.find((y) => y.id === t.metric)) t.metric = ml[0].id;
          setDirty(true);
          renderPage();
        }),
    );
    el.querySelectorAll("[data-apc]").forEach(
      (x) =>
        (x.onclick = async (e) => {
          e.preventDefault();
          try {
            await api("/api/pc/active?id=" + encodeURIComponent(x.dataset.apc), { method: "POST" });
            await loadPc();
            renderPage();
          } catch (err) {
            alert(err.message);
          }
        }),
    );
    el.querySelectorAll("[data-fpc]").forEach(
      (x) =>
        (x.onclick = async (e) => {
          e.preventDefault();
          const pc = pcs.find((y) => y.id === x.dataset.fpc);
          if (
            !pc ||
            !confirm('Forget the PC "' + pc.name + '"? Its tiles show it as unknown until it sends again.')
          )
            return;
          try {
            await api("/api/pc/forget?id=" + encodeURIComponent(pc.id), { method: "POST" });
            await loadPc();
            renderPage();
          } catch (err) {
            alert(err.message);
          }
        }),
    );
    el.querySelectorAll("[data-m]").forEach(
      (x) =>
        (x.onchange = (e) => {
          p.tiles[+x.dataset.m].metric = +e.target.value;
          setDirty(true);
          renderPage();
        }),
    );
    el.querySelectorAll("[data-st]").forEach(
      (x) =>
        (x.onchange = (e) => {
          const t = p.tiles[+x.dataset.st];
          if (e.target.value === "number") delete t.style;
          else {
            t.style = e.target.value;
            if (tileSize(t) === "1x1") setSize(t, "2x1");
          }
          setDirty(true);
          renderPage();
        }),
    );
  }
  function render() {
    renderTabs();
    renderPage();
    renderPrinters();
  }

  /* icons */
  const MDI_URL = "https://cdn.jsdelivr.net/npm/@mdi/font@7.4.47/fonts/materialdesignicons-webfont.ttf";
  let mdi = null,
    mdiNames = [],
    pkAll = null, // every icon name for the picker, MDI ones bare
    icFor = -1;
  // name -> codepoint from the font's own glyph names (post v2 + cmap format 12).
  function parseMdi(buf) {
    const d = new DataView(buf),
      u = new Uint8Array(buf),
      T = {};
    const n = d.getUint16(4);
    for (let i = 0; i < n; i++) {
      const r = 12 + 16 * i;
      T[String.fromCharCode(u[r], u[r + 1], u[r + 2], u[r + 3])] = [d.getUint32(r + 8), d.getUint32(r + 12)];
    }
    const [po, pl] = T.post,
      co = T.cmap[0],
      g = d.getUint16(po + 32),
      cu = [];
    for (let p = po + 34 + 2 * g; p < po + pl; p += 1 + u[p])
      cu.push(String.fromCharCode.apply(null, u.subarray(p + 1, p + 1 + u[p])));
    const nm = (gi) => {
      if (gi >= g) return "";
      const k = d.getUint16(po + 34 + 2 * gi);
      return k >= 258 ? cu[k - 258] || "" : "";
    };
    const m = new Map();
    for (let i = 0, ns = d.getUint16(co + 2); i < ns; i++) {
      const so = co + d.getUint32(co + 8 + 8 * i);
      if (d.getUint16(so) !== 12) continue;
      for (let k = 0, ng = d.getUint32(so + 12); k < ng; k++) {
        const b = so + 16 + 12 * k,
          s0 = d.getUint32(b),
          e0 = d.getUint32(b + 4),
          g0 = d.getUint32(b + 8);
        for (let c = s0; c <= e0; c++) {
          const x = nm(g0 + c - s0);
          if (x && !m.has(x)) m.set(x, c);
        }
      }
      break;
    }
    return m;
  }
  const iconCp = (n) => {
    if (!n) return 0;
    const colon = n.indexOf(":");
    if (colon >= 0 && !n.startsWith("mdi:")) {
      const p = packs.get(n.slice(0, colon));
      return p ? p.map.get(n.slice(colon + 1)) || 0 : 0;
    }
    if (colon >= 0) n = n.slice(4);
    return mdi ? mdi.get(n) || 0 : 0;
  };
  const tileCp = (t) => iconCp(t.icon);
  async function loadMdi(size) {
    try {
      const r = await fetch("/mdi.ttf?v=" + size);
      if (!r.ok) throw new Error("HTTP " + r.status);
      const buf = await r.arrayBuffer();
      mdi = parseMdi(buf);
      mdiNames = [...mdi.keys()].sort();
      pkAll = null;
      const f = new FontFace("dkmdi", buf);
      await f.load();
      document.fonts.add(f);
      if (deck) renderPage();
    } catch (e) {
      mdi = null;
      $("dkIcState").textContent = "font on the device, but the portal could not read it: " + e.message;
    }
  }
  function icStatus(s) {
    $("dkIcDot").className = "dk-dot " + (s.loaded ? "ok" : "");
    $("dkIcState").textContent = s.loaded
      ? s.count + " icons, " + Math.round(s.size / 1024) + " KB"
      : "not installed";
    $("dkIcTag").textContent = s.loaded ? "installed" : "-";
  }
  async function icRefresh() {
    try {
      const s = await api("/api/deck/icons");
      icStatus(s);
      if (s.loaded && !mdi) loadMdi(s.size);
    } catch (e) {
      $("dkIcState").textContent = "status unavailable";
    }
  }
  async function icInstall(blob) {
    $("dkIcDot").className = "dk-dot busy";
    $("dkIcState").textContent = "Sending to the device and installing (about 20 s)...";
    $("dkIcNet").disabled = $("dkIcFile").disabled = true;
    try {
      const fd = new FormData();
      fd.append("font", blob, "mdi.ttf");
      const s = await api("/api/deck/icons", { method: "POST", body: fd });
      icStatus(s);
      mdi = null;
      if (s.loaded) await loadMdi(s.size);
    } catch (e) {
      $("dkIcDot").className = "dk-dot err";
      $("dkIcState").textContent = "Not installed: " + e.message;
    } finally {
      $("dkIcNet").disabled = $("dkIcFile").disabled = false;
    }
  }
  $("dkIcNet").onclick = async () => {
    $("dkIcState").textContent = "Downloading from jsDelivr...";
    try {
      const r = await fetch(MDI_URL);
      if (!r.ok) throw new Error("HTTP " + r.status);
      await icInstall(await r.blob());
    } catch (e) {
      $("dkIcDot").className = "dk-dot err";
      $("dkIcState").textContent =
        "Download failed (" + e.message + '). Get the file yourself and use "Upload .ttf file".';
    }
  };
  $("dkIcFile").onclick = () => $("dkIcInput").click();
  $("dkIcInput").onchange = (e) => {
    const f = e.target.files[0];
    e.target.value = "";
    if (f) icInstall(f);
  };
  // Icon packs on the device's microSD (deck_icons.h). In the browser every
  // pack gets its own codepoint range too, one after another in prefix order,
  // and all of them draw as the "dkcbi" family.
  const packs = new Map(); // prefix -> {prefix, count, size, version, names, map, base, face, err}
  const pkCache = new Map(); // prefix -> {size, version, buf, names}: skips the download after an install
  let pkState = null, pkBusy = false, pkGen = 0, opentypeLoad = null;
  const brandEncoder = new TextEncoder();
  const validBrandName = (n) => /^[\p{L}\p{N}_.-]+$/u.test(n) && brandEncoder.encode(n).length <= 127;
  const brandOrder = (a, b) => {
    const x = brandEncoder.encode(a), y = brandEncoder.encode(b);
    for (let i = 0; i < Math.min(x.length, y.length); i++) if (x[i] !== y[i]) return x[i] - y[i];
    return x.length - y.length;
  };
  const brandVersion = /^[A-Za-z0-9_.+-]{1,63}$/;
  const pkProgress = (text) => { $("dkPkState").textContent = text; };
  const brYield = () => new Promise((resolve) => setTimeout(resolve, 0));
  const mb = (n) => (n / 1024 / 1024).toFixed(2);
  const pkPrefixOk = (p) => /^[a-z0-9][a-z0-9-]{0,23}$/.test(p) && p !== "mdi" && p !== "cbi";
  const PH_WEIGHT = /-(?:bold|thin|light|duotone)$/;
  // The sets with a button; any other Iconify set goes by its prefix.
  const PACKS = [
    { prefix: "phu", name: "Custom Brand Icons", what: "Brand and device logos by elax46", link: "https://github.com/elax46/custom-brand-icons" },
    { prefix: "si", set: "simple-icons", name: "Simple Icons", what: "Logos of brands and services", link: "https://simpleicons.org" },
    { prefix: "ph", set: "ph", name: "Phosphor", what: "Regular and fill styles", link: "https://phosphoricons.com",
      keep: (n, all) => { const m = PH_WEIGHT.exec(n); return !m || !all[n.slice(0, m.index)]; } },
  ];

  function parseBrandSource(src) {
    if (src.length > 12 * 1024 * 1024) throw new Error("The .js file is too big");
    const start = /\b(?:var|let|const)\s+icons\s*=\s*\{/.exec(src);
    if (!start) throw new Error("No icons object in this file");
    const quoted = '"(?:[^"\\\\\\r\\n]|\\\\.)*"';
    const number = '-?(?:0|[1-9]\\d*)(?:\\.\\d+)?(?:[eE][+-]?\\d+)?';
    const entry = new RegExp('(' + quoted + ')\\s*:\\s*(\\[\\s*' +
      (number + '\\s*,\\s*').repeat(4) + quoted + '\\s*\\])', 'y');
    const icons = new Map();
    let at = start.index + start[0].length;
    const space = () => { while (/\s/.test(src[at] || "") && at < src.length) at++; };
    while (true) {
      space();
      if (src[at] === "}") break;
      entry.lastIndex = at;
      const m = entry.exec(src);
      if (!m) throw new Error("Invalid icon entry near character " + at);
      const name = JSON.parse(m[1]), value = JSON.parse(m[2]);
      if (!validBrandName(name) || icons.has(name)) throw new Error("Invalid or duplicate icon name: " + name);
      if (value[0] !== 0 || value[1] !== 0 || value[2] !== 24 || value[3] !== 24)
        throw new Error("Expected a 0 0 24 24 viewBox: " + name);
      icons.set(name, value[4]);
      if (icons.size > 20000) throw new Error("Too many icons");
      at = entry.lastIndex;
      space();
      if (src[at] === "}") break;
      if (src[at++] !== ",") throw new Error("Expected a comma after " + name);
    }
    if (!icons.size) throw new Error("No icons in this file");
    return icons;
  }

  function parseBrandPath(d) {
    let i = 0, cmd = "", x = 0, y = 0, sx = 0, sy = 0, cx = 0, cy = 0, qx = 0, qy = 0, prev = "";
    const out = [], number = /[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/iy;
    const space = () => { while (i < d.length && /[\s,]/.test(d[i])) i++; };
    const num = () => {
      space();
      number.lastIndex = i;
      const m = number.exec(d);
      if (!m || !Number.isFinite(+m[0]) || Math.abs(+m[0]) > 1e7) throw new Error("Invalid path number at " + i);
      i = number.lastIndex;
      return +m[0];
    };
    const flag = () => {
      space();
      // Consume one character: SVG arc flags can touch each other and the next coordinate.
      if (d[i] !== "0" && d[i] !== "1") throw new Error("Invalid arc flag at " + i);
      return +d[i++];
    };
    while (true) {
      space();
      if (i === d.length) break;
      if (/[a-z]/i.test(d[i])) cmd = d[i++];
      const rel = cmd === cmd.toLowerCase(), C = cmd.toUpperCase();
      if (!prev && C !== "M") throw new Error("Path must start with M");
      const ox = rel ? x : 0, oy = rel ? y : 0;
      if (C === "M") { x = ox + num(); y = oy + num(); sx = x; sy = y; out.push(["M", x, y]); cmd = rel ? "l" : "L"; }
      else if (C === "L") { x = ox + num(); y = oy + num(); out.push(["L", x, y]); }
      else if (C === "H") { x = ox + num(); out.push(["L", x, y]); }
      else if (C === "V") { y = oy + num(); out.push(["L", x, y]); }
      else if (C === "C") {
        const a = [ox + num(), oy + num(), ox + num(), oy + num(), ox + num(), oy + num()];
        out.push(["C", ...a]); cx = a[2]; cy = a[3]; x = a[4]; y = a[5];
      } else if (C === "S") {
        const r1x = /[CS]/.test(prev) ? 2 * x - cx : x, r1y = /[CS]/.test(prev) ? 2 * y - cy : y;
        const a = [ox + num(), oy + num(), ox + num(), oy + num()];
        out.push(["C", r1x, r1y, ...a]); cx = a[0]; cy = a[1]; x = a[2]; y = a[3];
      } else if (C === "Q" || C === "T") {
        let px, py;
        if (C === "Q") { px = ox + num(); py = oy + num(); }
        else { px = /[QT]/.test(prev) ? 2 * x - qx : x; py = /[QT]/.test(prev) ? 2 * y - qy : y; }
        const ex = ox + num(), ey = oy + num();
        out.push(["C", x + 2 / 3 * (px - x), y + 2 / 3 * (py - y), ex + 2 / 3 * (px - ex), ey + 2 / 3 * (py - ey), ex, ey]);
        qx = px; qy = py; x = ex; y = ey;
      } else if (C === "A") {
        const rx = num(), ry = num(), rot = num(), la = flag(), sw = flag(), ex = ox + num(), ey = oy + num();
        for (const c of brandArc(x, y, rx, ry, rot, la, sw, ex, ey)) out.push(["C", ...c]);
        x = ex; y = ey;
      } else if (C === "Z") { out.push(["Z"]); x = sx; y = sy; cmd = ""; }
      else throw new Error("Unsupported path command: " + cmd);
      if (out.length > 100000) throw new Error("Path is too complex");
      prev = C;
    }
    if (!out.length) throw new Error("Empty icon path");
    return out;
  }

  function brandArc(x1, y1, rx, ry, phiDeg, fa, fs, x2, y2) {
    if (x1 === x2 && y1 === y2) return [];
    if (rx === 0 || ry === 0) return [[x1, y1, x2, y2, x2, y2]];
    const phi = (phiDeg % 360) * Math.PI / 180, cp = Math.cos(phi), sp = Math.sin(phi);
    const dx = (x1 - x2) / 2, dy = (y1 - y2) / 2;
    const x1p = cp * dx + sp * dy, y1p = -sp * dx + cp * dy;
    rx = Math.abs(rx); ry = Math.abs(ry);
    const lam = x1p * x1p / (rx * rx) + y1p * y1p / (ry * ry);
    if (lam > 1) { rx *= Math.sqrt(lam); ry *= Math.sqrt(lam); }
    const num = rx * rx * ry * ry - rx * rx * y1p * y1p - ry * ry * x1p * x1p;
    const den = rx * rx * y1p * y1p + ry * ry * x1p * x1p;
    let co = Math.sqrt(Math.max(0, num / den)); if (fa === fs) co = -co;
    const cxp = co * rx * y1p / ry, cyp = -co * ry * x1p / rx;
    const cx = cp * cxp - sp * cyp + (x1 + x2) / 2, cy = sp * cxp + cp * cyp + (y1 + y2) / 2;
    const ang = (ux, uy, vx, vy) => Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
    const t1 = ang(1, 0, (x1p - cxp) / rx, (y1p - cyp) / ry);
    let dt = ang((x1p - cxp) / rx, (y1p - cyp) / ry, (-x1p - cxp) / rx, (-y1p - cyp) / ry);
    if (!fs && dt > 0) dt -= 2 * Math.PI; else if (fs && dt < 0) dt += 2 * Math.PI;
    const segs = Math.ceil(Math.abs(dt) / (Math.PI / 2)), step = dt / segs, k = 4 / 3 * Math.tan(step / 4), res = [];
    const pt = (t) => [cx + rx * Math.cos(t) * cp - ry * Math.sin(t) * sp, cy + rx * Math.cos(t) * sp + ry * Math.sin(t) * cp];
    const dv = (t) => [-rx * Math.sin(t) * cp - ry * Math.cos(t) * sp, -rx * Math.sin(t) * sp + ry * Math.cos(t) * cp];
    for (let s = 0; s < segs; s++) {
      const a = t1 + s * step, b = a + step, p0 = pt(a), p3 = pt(b), d0 = dv(a), d3 = dv(b);
      res.push([p0[0] + k * d0[0], p0[1] + k * d0[1], p3[0] - k * d3[0], p3[1] - k * d3[1], p3[0], p3[1]]);
    }
    return res;
  }

  async function loadOpentype() {
    if (window.opentype) return window.opentype;
    if (!opentypeLoad) opentypeLoad = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://cdn.jsdelivr.net/npm/opentype.js@1.3.4/dist/opentype.min.js";
      script.onload = () => window.opentype ? resolve(window.opentype) : reject(new Error("Font converter unavailable"));
      script.onerror = () => { script.remove(); reject(new Error("Could not download the font converter")); };
      document.head.appendChild(script);
    }).catch((e) => { opentypeLoad = null; throw e; });
    return opentypeLoad;
  }

  // Custom Brand Icons .js entries (one path, 0 0 24 24) as convertPack icons.
  const brandIcons = (map) =>
    new Map([...map].map(([n, d]) => [n, { paths: [d], left: 0, top: 0, width: 24, height: 24, rotate: 0 }]));

  const SVG_NS = "http://www.w3.org/2000/svg";
  // The filled shapes of an Iconify body as path data; null when it needs
  // strokes, transparency, transforms or masks (a font glyph is one solid fill).
  function svgPaths(body, parser) {
    const doc = parser.parseFromString('<svg xmlns="' + SVG_NS + '">' + body + "</svg>", "image/svg+xml");
    if (doc.getElementsByTagName("parsererror").length) return null;
    const out = [];
    const num = (el, a) => parseFloat(el.getAttribute(a)) || 0;
    const walk = (el, fill) => {
      for (const c of el.children) {
        const tag = c.localName;
        if (/^(title|desc|metadata)$/.test(tag)) continue;
        if (c.hasAttribute("transform") || c.hasAttribute("mask") || c.hasAttribute("clip-path") ||
            c.hasAttribute("filter") || /stroke|opacity|fill/.test(c.getAttribute("style") || "")) return false;
        const stroke = c.getAttribute("stroke");
        if (stroke && stroke !== "none") return false;
        for (const a of ["opacity", "fill-opacity"]) if (c.hasAttribute(a) && num(c, a) < 1) return false;
        const f = c.getAttribute("fill") || fill;
        if (tag === "g") {
          if (walk(c, f) === false) return false;
          continue;
        }
        if (f === "none") continue;
        let d = "";
        if (tag === "path") d = c.getAttribute("d") || "";
        else if (tag === "circle" || tag === "ellipse") {
          const cx = num(c, "cx"), cy = num(c, "cy"), rx = num(c, tag === "circle" ? "r" : "rx");
          const ry = tag === "circle" ? rx : num(c, "ry");
          if (rx > 0 && ry > 0)
            d = `M${cx - rx} ${cy}A${rx} ${ry} 0 1 0 ${cx + rx} ${cy}A${rx} ${ry} 0 1 0 ${cx - rx} ${cy}Z`;
        } else if (tag === "rect") {
          const x = num(c, "x"), y = num(c, "y"), w = num(c, "width"), h = num(c, "height");
          let rx = num(c, c.hasAttribute("rx") ? "rx" : "ry"), ry = c.hasAttribute("ry") ? num(c, "ry") : rx;
          rx = Math.min(rx, w / 2);
          ry = Math.min(ry, h / 2);
          if (w > 0 && h > 0)
            d = rx > 0 && ry > 0
              ? `M${x + rx} ${y}H${x + w - rx}A${rx} ${ry} 0 0 1 ${x + w} ${y + ry}V${y + h - ry}` +
                `A${rx} ${ry} 0 0 1 ${x + w - rx} ${y + h}H${x + rx}A${rx} ${ry} 0 0 1 ${x} ${y + h - ry}` +
                `V${y + ry}A${rx} ${ry} 0 0 1 ${x + rx} ${y}Z`
              : `M${x} ${y}H${x + w}V${y + h}H${x}Z`;
        } else if (tag === "polygon" || tag === "polyline") {
          const pts = (c.getAttribute("points") || "").trim().split(/[\s,]+/).map(Number);
          if (pts.length >= 6 && pts.length % 2 === 0 && pts.every(Number.isFinite))
            d = "M" + pts.slice(0, 2).join(" ") + "L" + pts.slice(2).join(" ") + "Z";
        } else return false;
        if (d) out.push(d);
      }
    };
    if (walk(doc.documentElement, null) === false || !out.length) return null;
    return out;
  }

  // An Iconify JSON set -> {icons, skipped}; keep(name, icons) filters names.
  async function iconifyIcons(json, keep) {
    if (!json || typeof json !== "object" || !json.icons || typeof json.icons !== "object")
      throw new Error("Not an Iconify icon set");
    if (json.info && json.info.palette) throw new Error("This set is in color; the deck draws icons in one color");
    const W = json.width || 16, H = json.height || 16, L = json.left || 0, T = json.top || 0;
    const parser = new DOMParser(), icons = new Map(), skipped = [], all = Object.entries(json.icons);
    for (let i = 0; i < all.length; i++) {
      if (i % 200 === 0) {
        pkProgress("Reading the set... " + i + "/" + all.length);
        await brYield();
      }
      const [name, ic] = all[i];
      if (!ic || typeof ic.body !== "string" || ic.hidden || (keep && !keep(name, json.icons))) continue;
      const paths = validBrandName(name) ? svgPaths(ic.body, parser) : null;
      if (!paths) {
        skipped.push(name);
        continue;
      }
      icons.set(name, {
        paths, left: ic.left ?? L, top: ic.top ?? T, width: ic.width ?? W, height: ic.height ?? H,
        hFlip: !!ic.hFlip, vFlip: !!ic.vFlip, rotate: (((ic.rotate || 0) % 4) + 4) % 4,
      });
      if (icons.size > 20000) throw new Error("Too many icons (the limit is 20,000)");
    }
    return { icons, skipped };
  }

  // Icon box -> font units: centred in the 512 em square, y up, with the
  // flips and quarter turns Iconify applies (flips first).
  function packTransform(ic) {
    const w0 = ic.width, h0 = ic.height, odd = ic.rotate % 2 === 1;
    const W = odd ? h0 : w0, H = odd ? w0 : h0, k = 512 / Math.max(W, H);
    const ox = (512 - W * k) / 2, oy = (512 - H * k) / 2;
    return (x, y) => {
      let u = x - ic.left, v = y - ic.top, cw = w0, ch = h0;
      if (ic.hFlip) u = w0 - u;
      if (ic.vFlip) v = h0 - v;
      for (let r = 0; r < ic.rotate; r++) {
        const nu = ch - v;
        v = u;
        u = nu;
        [cw, ch] = [ch, cw];
      }
      return [Math.round(ox + u * k), Math.round(448 - oy - v * k)];
    };
  }

  // icons: name -> {paths, left, top, width, height, hFlip, vFlip, rotate}.
  // Glyph i of the font is U+100000+i, in name order (the device's index).
  async function convertPack(icons, version, family) {
    const names = [...icons.keys()].sort(brandOrder);
    if (!brandVersion.test(version)) throw new Error("Invalid set version");
    pkProgress("Loading the font converter...");
    const ot = await loadOpentype();
    const notdef = () => new ot.Glyph({ name: ".notdef", unicode: 0, advanceWidth: 512, path: new ot.Path() });
    const cffLen = (glyphs) => {
      const d = new DataView(new ot.Font({ familyName: "t", styleName: "Regular", unitsPerEm: 512,
        ascender: 448, descender: -64, glyphs }).toArrayBuffer());
      for (let i = 0, n = d.getUint16(4); i < n; i++)
        if (d.getUint32(12 + 16 * i) === 0x43464620) return d.getUint32(12 + 16 * i + 12);
      return 0;
    };
    const emptyCff = cffLen([notdef()]);
    const glyphs = [notdef()], kept = [], skipped = [];
    for (let i = 0; i < names.length; i++) {
      if (i % 24 === 0) {
        pkProgress("Converting " + names.length + " icons... " + i + "/" + names.length);
        await brYield();
      }
      const ic = icons.get(names[i]), at = packTransform(ic), path = new ot.Path();
      try {
        let n = 0;
        for (const d of ic.paths) {
          const cmds = parseBrandPath(d);
          n += cmds.length;
          for (const c of cmds) {
            if (c.slice(1).some((v) => !Number.isFinite(v) || Math.abs(v) > 1e7)) throw new Error("Invalid path coordinate");
            if (c[0] === "Z") {
              path.close();
              continue;
            }
            const q = [];
            for (let k = 1; k < c.length; k += 2) q.push(...at(c[k], c[k + 1]));
            if (c[0] === "M") path.moveTo(q[0], q[1]);
            else if (c[0] === "L") path.lineTo(q[0], q[1]);
            else path.curveTo(q[0], q[1], q[2], q[3], q[4], q[5]);
          }
        }
        // Browsers reject a font with a charstring over 64 KB (Type 2 limit); only huge paths can reach it.
        if (n > 4000) {
          const g = new ot.Glyph({ name: names[i], unicode: 0x100000, advanceWidth: 512, path });
          if (cffLen([notdef(), g]) - emptyCff > 65535) throw new Error("Too complex");
        }
      } catch (e) {
        skipped.push(names[i]);
        continue;
      }
      glyphs.push(new ot.Glyph({ name: names[i], unicode: 0x100000 + kept.length, advanceWidth: 512, path }));
      kept.push(names[i]);
    }
    if (!kept.length) throw new Error("No icon in this set can be converted");
    pkProgress("Building the font (" + kept.length + " icons)...");
    await brYield();
    const font = new ot.Font({ familyName: family, styleName: "Regular", unitsPerEm: 512,
      ascender: 448, descender: -64, glyphs });
    const data = font.toArrayBuffer(), index = "#" + version + "\n" + kept.join("\n") + "\n";
    if (data.byteLength > 8 * 1024 * 1024)
      throw new Error("The converted set is too big (" + mb(data.byteLength) + " MB, the limit is 8 MB)");
    if (brandEncoder.encode(index).length > 512 * 1024) throw new Error("Too many icon names");
    return { data, index, kept: kept.length, skipped };
  }

  // A copy of a pack font with its glyphs moved from U+100000+i to U+100000+delta+i
  // (checksums fixed), so packs do not collide in the browser.
  function shiftCmap(buf, delta) {
    const out = buf.slice(0), d = new DataView(out), u = new Uint8Array(out);
    const sum = (off, len) => {
      let s = 0;
      for (let p = 0; p < len; p += 4) {
        let w = 0;
        for (let k = 0; k < 4; k++) w = w * 256 + (p + k < len ? u[off + p + k] : 0);
        s = (s + w) % 4294967296;
      }
      return s;
    };
    let cmapRec = -1, head = -1;
    for (let i = 0, n = d.getUint16(4); i < n; i++) {
      const r = 12 + 16 * i, tag = String.fromCharCode(u[r], u[r + 1], u[r + 2], u[r + 3]);
      if (tag === "cmap") cmapRec = r;
      else if (tag === "head") head = d.getUint32(r + 8);
    }
    if (cmapRec < 0 || head < 0) throw new Error("invalid pack font");
    if (!delta) return out;
    const co = d.getUint32(cmapRec + 8), cl = d.getUint32(cmapRec + 12), seen = new Set();
    for (let i = 0, ns = d.getUint16(co + 2); i < ns; i++) {
      const so = co + d.getUint32(co + 8 + 8 * i);
      if (seen.has(so) || d.getUint16(so) !== 12) continue;
      seen.add(so);
      for (let g = 0, ng = d.getUint32(so + 12); g < ng; g++) {
        const b = so + 16 + 12 * g, s0 = d.getUint32(b);
        if (s0 < 0x100000) continue;
        d.setUint32(b, s0 + delta);
        d.setUint32(b + 4, d.getUint32(b + 4) + delta);
      }
    }
    d.setUint32(cmapRec + 4, sum(co, cl));
    d.setUint32(head + 8, 0);
    d.setUint32(head + 8, (0xb1b0afba - sum(0, out.byteLength) + 4294967296) % 4294967296);
    return out;
  }

  function parsePackNames(text) {
    const lines = text.split("\n"), header = lines.shift();
    if (lines[lines.length - 1] === "") lines.pop();
    if (!header.startsWith("#") || !brandVersion.test(header.slice(1)) || !lines.length || lines.length > 20000 ||
        lines.some((n, i) => !validBrandName(n) || (i && brandOrder(lines[i - 1], n) >= 0)))
      throw new Error("invalid names file");
    return lines;
  }

  // The pack fonts this browser has seen, so the editor does not ask the
  // device for them again: a font takes minutes over a weak link, and the deck
  // pauses while it streams.
  let pkDbOpen = null;
  const pkDb = () =>
    pkDbOpen ||
    (pkDbOpen = new Promise((resolve) => {
      try {
        const r = indexedDB.open("touchdeck-packs", 1);
        r.onupgradeneeded = () => r.result.createObjectStore("packs");
        r.onsuccess = () => resolve(r.result);
        r.onerror = () => resolve(null);
      } catch (e) {
        resolve(null);
      }
    }));
  async function pkDbGet(prefix) {
    const db = await pkDb();
    if (!db) return null;
    return new Promise((resolve) => {
      try {
        const q = db.transaction("packs").objectStore("packs").get(prefix);
        q.onsuccess = () => resolve(q.result || null);
        q.onerror = () => resolve(null);
      } catch (e) {
        resolve(null);
      }
    });
  }
  async function pkDbPut(prefix, value) {
    const db = await pkDb();
    if (!db) return;
    try {
      const t = db.transaction("packs", "readwrite").objectStore("packs");
      if (value) t.put(value, prefix);
      else t.delete(prefix);
    } catch (e) {}
  }
  const pkKeep = (prefix, c) => {
    pkCache.set(prefix, c);
    pkDbPut(prefix, c);
  };

  // The font of an installed pack, cheapest source first: this browser, the
  // set it came from (same version: the converter gives the same bytes), the
  // device.
  async function pkFont(p) {
    const fits = (c) => c && c.size === p.size && c.version === p.version && c.names.length === p.count;
    let c = pkCache.get(p.prefix);
    if (fits(c)) return c;
    c = await pkDbGet(p.prefix);
    if (fits(c)) {
      pkCache.set(p.prefix, c);
      return c;
    }
    if (p.version !== "file") {
      try {
        const src = await pkSource(p.prefix, null, p.version);
        const built = await convertPack(src.icons, src.version, "TouchDeck " + p.prefix);
        c = { size: built.data.byteLength, version: p.version, buf: built.data, names: built.index.split("\n").slice(1, -1) };
        if (fits(c)) {
          pkKeep(p.prefix, c);
          return c;
        }
      } catch (e) {}
    }
    pkProgress("Downloading the " + p.prefix + " font from the device (the deck pauses meanwhile)...");
    c = Object.assign({ size: p.size, version: p.version }, await pkFetch(p));
    pkKeep(p.prefix, c);
    return c;
  }

  async function pkFetch(p) {
    const q = "?p=" + encodeURIComponent(p.prefix) + "&v=" + p.size;
    const responses = await Promise.all([fetch("/api/deck/pack.otf" + q), fetch("/api/deck/pack.names" + q)]);
    for (const r of responses) if (!r.ok) throw new Error("HTTP " + r.status);
    const [buf, text] = await Promise.all([responses[0].arrayBuffer(), responses[1].text()]);
    return { buf, names: parsePackNames(text) };
  }

  // Loads the packs of a device status into the browser, one at a time
  // (every download holds up the device while it streams).
  async function pkLoad(list) {
    const gen = ++pkGen;
    for (const p of packs.values()) if (p.face) document.fonts.delete(p.face);
    packs.clear();
    pkAll = null;
    let base = 0x100000;
    for (const s of list) {
      packs.set(s.prefix, { prefix: s.prefix, count: s.count, size: s.size, version: s.version,
        names: [], map: new Map(), base, face: null, err: "" });
      base += s.count;
    }
    pkRender();
    const note = $("dkPkState").textContent;
    for (const p of packs.values()) {
      try {
        const c = await pkFont(p);
        if (gen !== pkGen) return;
        if (c.names.length !== p.count) throw new Error("its names do not match the device");
        if (p.base + p.count > 0x10fffe) throw new Error("too many icons");
        const face = new FontFace("dkcbi", shiftCmap(c.buf, p.base - 0x100000), {
          unicodeRange: "U+" + p.base.toString(16) + "-" + (p.base + p.count - 1).toString(16) });
        await face.load();
        if (gen !== pkGen) return;
        document.fonts.add(face);
        p.face = face;
        p.names = c.names;
        p.map = new Map(c.names.map((n, i) => [n, p.base + i]));
      } catch (e) {
        if (gen !== pkGen) return;
        p.err = e.message;
      }
      pkAll = null;
      pkRender();
      if (deck) renderPage();
    }
    pkProgress(note);
  }

  function pkRender() {
    const on = !!(pkState && pkState.sd) && !pkBusy, dis = on ? "" : " disabled";
    const rows = PACKS.map((d) => Object.assign({ have: packs.get(d.prefix) }, d)).concat(
      [...packs.values()].filter((p) => !PACKS.some((d) => d.prefix === p.prefix)).map((p) => ({
        prefix: p.prefix, name: p.prefix, what: "Iconify set", have: p,
        link: "https://icon-sets.iconify.design/" + p.prefix + "/" })));
    $("dkPk").innerHTML = rows.map((r) => {
      const p = r.have;
      const state = !p ? "not installed"
        : p.count + " icons, " + p.version + ", " + mb(p.size) + " MB" +
          (p.err ? " - the portal could not read it: " + p.err : p.face ? "" : " - loading...");
      return '<div class="dk-pkrow"><div class="dk-pkinfo"><strong>' + esc(r.name) + "</strong> <code>" + esc(r.prefix) +
        ":</code><small>" + esc(r.what) + ' &middot; <a href="' + esc(r.link) + '" target="_blank" rel="noopener">source</a></small>' +
        '<small class="' + (p ? (p.err ? "err" : "ok") : "") + '">' + esc(state) + '</small></div><div class="dk-pkbtns">' +
        '<button type="button" class="btn' + (p ? "" : " btn-accent") + '" data-pk-install="' + esc(r.prefix) + '"' + dis + ">" +
        (p ? "Update" : "Install") + "</button>" +
        (p ? '<button type="button" class="btn" data-pk-remove="' + esc(r.prefix) + '"' + dis + ">Remove</button>" : "") +
        "</div></div>";
    }).join("");
    $("dkPk").querySelectorAll("[data-pk-install]").forEach((b) => (b.onclick = () => pkInstall(b.dataset.pkInstall)));
    $("dkPk").querySelectorAll("[data-pk-remove]").forEach((b) => (b.onclick = () => pkRemove(b.dataset.pkRemove)));
    $("dkPkAdd").disabled = $("dkPkFile").disabled = !on;
  }

  // -> {icons, version, skipped}. given: a Custom Brand Icons .js File, or a
  // parsed Iconify set; nothing = download the latest.
  async function pkSource(prefix, given, pinned) {
    if (given instanceof Blob) {
      if (given.size > 12 * 1024 * 1024) throw new Error("The .js file is too big");
      pkProgress("Reading the .js file...");
      return { icons: brandIcons(parseBrandSource(await given.text())), version: "file", skipped: [] };
    }
    if (given) {
      const v = String((given.info && given.info.version) || "").replace(/[^A-Za-z0-9_.+-]/g, "").slice(0, 63);
      return Object.assign({ version: v || "file" }, await iconifyIcons(given, null));
    }
    if (prefix === "phu") {
      let tags = pinned ? ["v" + pinned, pinned] : null;
      if (!tags) {
        pkProgress("Finding the latest GitHub release...");
        const release = await fetch("https://api.github.com/repos/elax46/custom-brand-icons/releases/latest");
        if (!release.ok) throw new Error("GitHub HTTP " + release.status);
        const tag = (await release.json()).tag_name;
        if (typeof tag !== "string" || !brandVersion.test(tag)) throw new Error("Invalid GitHub release tag");
        tags = [tag];
      }
      const version = tags[0].replace(/^v(?=\d)/, "");
      pkProgress("Downloading Custom Brand Icons " + version + "...");
      for (const tag of tags) {
        const r = await fetch("https://cdn.jsdelivr.net/gh/elax46/custom-brand-icons@" + encodeURIComponent(tag) + "/dist/custom-brand-icons.js");
        if (r.ok) return { icons: brandIcons(parseBrandSource(await r.text())), version, skipped: [] };
        if (tag === tags[tags.length - 1]) throw new Error("Download HTTP " + r.status);
      }
    }
    const def = PACKS.find((d) => d.prefix === prefix), set = def ? def.set : prefix;
    let version = pinned;
    if (!version) {
      pkProgress("Finding the latest " + set + " set...");
      const r = await fetch("https://data.jsdelivr.com/v1/packages/npm/@iconify-json/" + set + "/resolved");
      if (r.status === 404) throw new Error('There is no Iconify set "' + set + '"');
      if (!r.ok) throw new Error("jsDelivr HTTP " + r.status);
      version = (await r.json()).version;
      if (typeof version !== "string" || !brandVersion.test(version)) throw new Error("Invalid set version");
    }
    pkProgress("Downloading " + set + " " + version + "...");
    const j = await fetch("https://cdn.jsdelivr.net/npm/@iconify-json/" + set + "@" + version + "/icons.json");
    if (!j.ok) throw new Error("Download HTTP " + j.status);
    return Object.assign({ version }, await iconifyIcons(await j.json(), def && def.keep));
  }

  async function pkInstall(prefix, given) {
    if (pkBusy || !pkState || !pkState.sd) return;
    if (!pkPrefixOk(prefix)) {
      pkProgress('Not installed: "' + prefix + '" is not a valid prefix (a-z, 0-9 and -, as on icon-sets.iconify.design)');
      return;
    }
    const max = pkState.max || 8;
    if (!packs.has(prefix) && packs.size >= max) {
      pkProgress("Not installed: the device holds " + max + " packs, remove one first");
      return;
    }
    pkBusy = true;
    pkRender();
    $("dkPkDot").className = "dk-dot busy";
    try {
      const src = await pkSource(prefix, given);
      if (!src.icons.size)
        throw new Error("no icon in this set can be converted" + (src.skipped.length ? " (it is drawn with lines or in color)" : ""));
      const { data, index, kept, skipped } = await convertPack(src.icons, src.version, "TouchDeck " + prefix);
      pkProgress("Sending " + mb(data.byteLength) + " MB to the device and installing...");
      const fd = new FormData();
      fd.append("font", new Blob([data], { type: "font/otf" }), prefix + ".otf");
      fd.append("names", new Blob([index], { type: "text/plain" }), prefix + ".names");
      const s = await api("/api/deck/packs?p=" + encodeURIComponent(prefix), { method: "POST", body: fd });
      const info = (s.packs || []).find((p) => p.prefix === prefix);
      if (info) pkKeep(prefix, { size: info.size, version: info.version, buf: data, names: index.split("\n").slice(1, -1) });
      pkState = s;
      const left = src.skipped.concat(skipped);
      $("dkPkDot").className = "dk-dot ok";
      pkProgress("Installed " + prefix + ": " + kept + " icons" + (left.length
        ? ", " + left.length + " skipped (lines, color or too complex: " + left.slice(0, 5).join(", ") + (left.length > 5 ? "..." : "") + ")"
        : ""));
      pkBusy = false;
      await pkLoad(s.packs || []);
    } catch (e) {
      $("dkPkDot").className = "dk-dot err";
      pkProgress("Not installed: " + e.message + (given ? "" : '. You can also download the set yourself and use "Upload file".'));
    } finally {
      pkBusy = false;
      pkRender();
    }
  }

  async function pkRemove(prefix) {
    if (pkBusy || !pkState || !pkState.sd) return;
    pkBusy = true;
    pkRender();
    pkProgress("Removing " + prefix + "...");
    try {
      const s = await api("/api/deck/packs/remove?p=" + encodeURIComponent(prefix), { method: "POST" });
      pkState = s;
      pkCache.delete(prefix);
      pkDbPut(prefix, null);
      pkProgress("Removed " + prefix + ".");
      pkBusy = false;
      await pkLoad(s.packs || []);
    } catch (e) {
      pkProgress("Could not remove " + prefix + ": " + e.message);
    } finally {
      pkBusy = false;
      pkRender();
    }
  }

  async function pkRefresh() {
    try {
      const s = await api("/api/deck/packs");
      pkState = s;
      const n = (s.packs || []).length;
      $("dkPkDot").className = "dk-dot" + (n ? " ok" : "");
      pkProgress(!s.sd ? "Needs a microSD card" : n ? n + " installed" : "None installed");
      await pkLoad(s.packs || []);
    } catch (e) {
      $("dkPkDot").className = "dk-dot err";
      pkProgress("Icon packs unavailable: " + e.message);
    }
  }
  $("dkPkAdd").onclick = () => pkInstall($("dkPkPrefix").value.trim().toLowerCase());
  $("dkPkPrefix").onkeydown = (e) => {
    if (e.key === "Enter") $("dkPkAdd").click();
  };
  $("dkPkFile").onclick = () => $("dkPkInput").click();
  $("dkPkInput").onchange = async (e) => {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    if (/\.js$/i.test(file.name)) return pkInstall("phu", file);
    try {
      if (file.size > 32 * 1024 * 1024) throw new Error("the file is too big");
      const json = JSON.parse(await file.text());
      pkInstall($("dkPkPrefix").value.trim().toLowerCase() || String((json && json.prefix) || ""), json);
    } catch (x) {
      pkProgress("Not installed: " + (x instanceof SyntaxError ? "not a JSON file" : x.message));
    }
  };

  // Every icon name for the picker: MDI bare, packs with their prefix.
  function iconNames(set) {
    if (set === "mdi") return mdiNames;
    if (!pkAll) {
      pkAll = mdiNames.slice();
      for (const p of packs.values()) for (const n of p.names) pkAll.push(p.prefix + ":" + n);
    }
    return set ? pkAll.filter((n) => n.startsWith(set + ":")) : pkAll;
  }

  function renderIcons() {
    const t = pages()[cur].tiles[icFor];
    const q = $("dkIcQ").value.trim().toLowerCase().replace(/^mdi:/, "");
    const cur0 = (t.icon || "").replace(/^mdi:/, "");
    const all = iconNames($("dkIcSet").value);
    const list = q ? all.filter((n) => n.toLowerCase().includes(q)) : all;
    const shown = list.slice(0, 240);
    $("dkIcInfo").textContent =
      (t.icon ? "Chosen: " + t.icon : "Automatic (a default for the tile)") +
      " - " +
      list.length +
      " match" +
      (list.length === 1 ? "" : "es") +
      (list.length > shown.length ? ", showing " + shown.length : "");
    $("dkIcGrid").innerHTML =
      shown
        .map(
          (n) =>
            '<button type="button" class="dk-ibtn' +
            (n === cur0 ? " on" : "") +
            '" data-n="' +
            esc(n) +
            '" title="' +
            esc(n.includes(":") ? n : "mdi:" + n) +
            '"><i>' +
            String.fromCodePoint(iconCp(n)) +
            "</i><small>" +
            esc(n) +
            "</small></button>",
        )
        .join("") || '<p class="dk-empty">Nothing matches.</p>';
    $("dkIcGrid")
      .querySelectorAll("[data-n]")
      .forEach((b) => (b.onclick = () => setIcon(b.dataset.n.includes(":") ? b.dataset.n : "mdi:" + b.dataset.n)));
  }
  function setIcon(v) {
    const t = pages()[cur].tiles[icFor];
    if (v) t.icon = v;
    else delete t.icon;
    setDirty(true);
    $("dkIcPick").classList.remove("show");
    renderPage();
  }
  function openIcons(i) {
    if (!mdi && !packs.size) {
      alert("Install the icon font first (Icons card above).");
      return;
    }
    icFor = i;
    $("dkIcQ").value = "";
    const sel = $("dkIcSet"), was = sel.value;
    sel.innerHTML = '<option value="">All sets</option>' + (mdi ? '<option value="mdi">MDI</option>' : "") +
      [...packs.values()].filter((p) => p.names.length)
        .map((p) => '<option value="' + esc(p.prefix) + '">' + esc(p.prefix) + "</option>").join("");
    sel.value = [...sel.options].some((o) => o.value === was) ? was : "";
    $("dkIcPick").classList.add("show");
    renderIcons();
    $("dkIcQ").focus();
  }
  $("dkIcQ").oninput = renderIcons;
  $("dkIcSet").onchange = renderIcons;
  $("dkIcAuto").onclick = () => setIcon("");
  $("dkIcNone").onclick = () => setIcon("none");
  $("dkIcClose").onclick = () => $("dkIcPick").classList.remove("show");
  $("dkIcPick").onclick = (e) => {
    if (e.target === $("dkIcPick")) $("dkIcPick").classList.remove("show");
  };

  $("dkHeader").onchange = async (e) => {
    const b = new URLSearchParams();
    b.set("header", e.target.checked ? "1" : "0");
    try {
      await api("/api/deck/prefs", { method: "POST", body: b });
    } catch (x) {
      alert(x.message);
    }
    if (deck) renderPage();
  };

  /* Drop what the firmware no longer accepts from an older deck.json, so a save
   does not send it back. Returns how many tiles had to go. */
  function stripRemoved(d) {
    const act = (a) => !a || !["toggle", "call-service"].includes(a.action);
    let dropped = 0;
    delete d.led;
    if (d.printers)
      d.printers = d.printers.map((x) =>
        x.via === "cloud" ? { id: x.id, name: x.name, via: "cloud" } : { id: x.id, name: x.name, ip: x.ip },
      );
    d.pages.forEach((p) => {
      if (p.when && typeof p.when !== "string") {
        delete p.when;
        delete p.auto;
      }
      const n = p.tiles.length;
      p.tiles = p.tiles.filter(
        (t) =>
          t.type !== "toggle" &&
          !(t.type === "sensor" && !t.http) &&
          !(t.type === "slider" && t.control !== "pc-volume"),
      );
      dropped += n - p.tiles.length;
      p.tiles.forEach((t) => {
        delete t.entity;
        delete t.lightIcon;
        delete t.hours;
        if (t.when && typeof t.when !== "string") delete t.when;
        if (!act(t.tap)) delete t.tap;
        if (!act(t.hold)) delete t.hold;
      });
    });
    return dropped;
  }
  /* save; the Printers page has its own button for the same deck */
  $("dkSave").onclick = $("dkPrnSave").onclick = async () => {
    try {
      await api("/api/deck", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(deck),
      });
      setDirty(false);
    } catch (e) {
      alert("Not saved: " + e.message);
    }
  };
  window.addEventListener("beforeunload", (e) => {
    if (dirty) {
      e.preventDefault();
      e.returnValue = "";
    }
  });

  $("dkPrnAdd").onclick = () => {
    deck.printers = deck.printers || [];
    let n = deck.printers.length + 1;
    while (deck.printers.some((d) => d.id === "printer" + n)) n++;
    deck.printers.push({ id: "printer" + n, name: "Printer " + n, ip: "" });
    setDirty(true);
    renderPrinters();
  };
  (async function init() {
    const host = document.getElementById("prnListHost");
    if (host) host.appendChild($("dkPrnCard"));
    icRefresh();
    pkRefresh();
    printersStatus();
    setInterval(() => {
      if (visible()) printersStatus();
    }, 3000);
    await loadPc();
    ori = ori || "landscape";
    try {
      const r = await api("/api/deck");
      deck = r.deck;
      deck.pages = deck.pages.filter((p) => p.type !== "metrics");
      const dropped = stripRemoved(deck);
      $("dkHeader").checked = r.header !== false;
      render();
      if (dropped) {
        setDirty(true);
        $("dkMsg").textContent = $("dkPrnMsg").textContent =
          "Unsaved changes: " + dropped + " tile" + (dropped > 1 ? "s" : "") + " no longer supported removed";
      }
    } catch (e) {
      $("dkPage").innerHTML = '<p class="dk-empty">' + esc(e.message) + "</p>";
    }
  })();
})();
