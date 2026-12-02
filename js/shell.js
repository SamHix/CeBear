/*
 * Shared page behavior: saved data, settings (theme and high contrast),
 * dialogs, toasts, and icons. Used by the home page and every game page.
 */
(function () {
  "use strict";

  var PREFIX = "bb:v1:";

  // ---------- Storage (fails quietly when the browser blocks it) ----------

  var store = {
    get: function (key, fallback) {
      try {
        var raw = window.localStorage.getItem(PREFIX + key);
        return raw === null ? fallback : JSON.parse(raw);
      } catch (e) {
        return fallback;
      }
    },
    set: function (key, value) {
      try {
        window.localStorage.setItem(PREFIX + key, JSON.stringify(value));
      } catch (e) {}
    }
  };

  // ---------- Settings ----------

  var systemDark = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;

  function readSettings() {
    var s = store.get("settings", {});
    return {
      dark: s && typeof s.dark === "boolean" ? s.dark : null,
      highContrast: !!(s && s.highContrast)
    };
  }

  function isDark() {
    var s = readSettings();
    return s.dark === null ? !!(systemDark && systemDark.matches) : s.dark;
  }

  function applySettings() {
    var root = document.documentElement;
    root.setAttribute("data-theme", isDark() ? "dark" : "light");
    root.setAttribute("data-contrast", readSettings().highContrast ? "high" : "normal");
  }

  function saveSetting(key, value) {
    var s = readSettings();
    s[key] = value;
    store.set("settings", s);
    applySettings();
  }

  if (systemDark) {
    var onSystemChange = function () {
      if (readSettings().dark === null) {
        applySettings();
        syncSwitches();
      }
    };
    if (systemDark.addEventListener) systemDark.addEventListener("change", onSystemChange);
    else if (systemDark.addListener) systemDark.addListener(onSystemChange);
  }

  // ---------- Icons ----------

  var ICONS = {
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.6 9.3a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 2.2-2.4 3.6"/><path d="M12 17.2h.01" stroke-width="2.6"/>',
    stats: '<path d="M5 20V12M10 20V5M15 20v-9M20 20v-5"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    back: '<path d="M15 5l-7 7 7 7"/>',
    share: '<path d="M12 15V3M7.5 7.5L12 3l4.5 4.5"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/>',
    backspace: '<path d="M9 5h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-6-7z"/><path d="M12.5 9.5l5 5M17.5 9.5l-5 5"/>'
  };

  function icon(name) {
    return '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + ICONS[name] + "</svg>";
  }

  function injectIcons(scope) {
    Array.prototype.forEach.call((scope || document).querySelectorAll("[data-icon]"), function (el) {
      el.innerHTML = icon(el.getAttribute("data-icon"));
    });
  }

  // ---------- Pointer vs keyboard (decides where focus goes after a dialog) ----------

  var lastInput = "keyboard";
  document.addEventListener("pointerdown", function () { lastInput = "pointer"; }, true);
  document.addEventListener("keydown", function () { lastInput = "keyboard"; }, true);

  // ---------- Dialogs ----------

  var dialogs = [];
  var focusFallback = null; // the game board, on game pages

  function createDialog(id, title) {
    var el = document.createElement("dialog");
    el.className = "modal";
    el.id = id + "-dialog";
    el.setAttribute("aria-labelledby", id + "-title");
    el.innerHTML =
      '<div class="modal__head">' +
      '<h2 class="modal__title" id="' + id + '-title"></h2>' +
      '<button type="button" class="icon-btn" data-close aria-label="Close">' + icon("close") + "</button>" +
      "</div>" +
      '<div class="modal__body"></div>';
    el.querySelector(".modal__title").textContent = title;
    document.body.appendChild(el);

    var api = {
      el: el,
      body: el.querySelector(".modal__body"),
      onOpen: null,
      onClose: null,
      opener: null,
      openedBy: "keyboard",
      open: function () {
        if (el.open) return;
        dialogs.forEach(function (d) { if (d !== api && d.el.open) d.close(); });
        api.opener = document.activeElement;
        api.openedBy = lastInput;
        if (api.onOpen) api.onOpen();
        el.showModal();
        var close = el.querySelector("[data-close]");
        if (close) close.focus();
      },
      close: function () {
        if (el.open) el.close();
      }
    };

    el.querySelector("[data-close]").addEventListener("click", api.close);
    // A click on the dimmed area outside the box closes it.
    el.addEventListener("click", function (event) {
      if (event.target !== el) return;
      var r = el.getBoundingClientRect();
      var inside = event.clientX >= r.left && event.clientX <= r.right && event.clientY >= r.top && event.clientY <= r.bottom;
      if (!inside) api.close();
    });
    el.addEventListener("close", function () {
      if (api.onClose) api.onClose();
      // Keyboard users go back to the button they used. Mouse and touch
      // users go back to the game so typing and Enter keep working.
      var opener = api.opener;
      var back = api.openedBy === "keyboard" && opener && opener !== document.body && document.body.contains(opener);
      if (back) opener.focus();
      else if (focusFallback) focusFallback.focus({ preventScroll: true });
      api.opener = null;
    });

    dialogs.push(api);
    return api;
  }

  function anyDialogOpen() {
    return dialogs.some(function (d) { return d.el.open; });
  }

  // ---------- Settings dialog ----------

  var switches = [];

  function syncSwitches() {
    var s = readSettings();
    switches.forEach(function (sw) {
      var on = sw.key === "dark" ? isDark() : s.highContrast;
      sw.el.setAttribute("aria-checked", String(on));
    });
  }

  function buildSettings() {
    var dialog = createDialog("settings", "Settings");
    var rows = [
      { key: "dark", label: "Dark theme", hint: "" },
      { key: "highContrast", label: "High contrast colors", hint: "Orange and blue tiles instead of green and yellow, for easier reading with color blindness." }
    ];
    rows.forEach(function (row) {
      var wrap = document.createElement("div");
      wrap.className = "setting";
      var text = document.createElement("div");
      var label = document.createElement("div");
      label.className = "setting__label";
      label.id = "setting-" + row.key;
      label.textContent = row.label;
      text.appendChild(label);
      if (row.hint) {
        var hint = document.createElement("div");
        hint.className = "setting__hint";
        hint.id = "setting-" + row.key + "-hint";
        hint.textContent = row.hint;
        text.appendChild(hint);
      }
      var sw = document.createElement("button");
      sw.type = "button";
      sw.className = "switch";
      sw.setAttribute("role", "switch");
      sw.setAttribute("aria-labelledby", label.id);
      if (row.hint) sw.setAttribute("aria-describedby", "setting-" + row.key + "-hint");
      sw.setAttribute("data-setting", row.key);
      sw.addEventListener("click", function () {
        var on = sw.getAttribute("aria-checked") !== "true";
        saveSetting(row.key, on);
        syncSwitches();
        document.dispatchEvent(new CustomEvent("bb:settings"));
      });
      switches.push({ key: row.key, el: sw });
      wrap.appendChild(text);
      wrap.appendChild(sw);
      dialog.body.appendChild(wrap);
    });
    dialog.onOpen = syncSwitches;
    return dialog;
  }

  // ---------- Toasts ----------

  var toastBox = null;

  function toast(message, duration) {
    if (!toastBox) {
      toastBox = document.createElement("div");
      toastBox.className = "toasts";
      toastBox.setAttribute("role", "status");
      toastBox.setAttribute("aria-live", "assertive");
    }
    // An open dialog sits above everything else, so show the toast inside it.
    var host = document.querySelector("dialog[open]") || document.body;
    if (toastBox.parentNode !== host) host.appendChild(toastBox);
    var item = document.createElement("div");
    item.className = "toast";
    item.textContent = message;
    toastBox.insertBefore(item, toastBox.firstChild);
    while (toastBox.children.length > 3) toastBox.removeChild(toastBox.lastChild);
    setTimeout(function () {
      item.classList.add("is-leaving");
      setTimeout(function () { if (item.parentNode) item.parentNode.removeChild(item); }, 260);
    }, duration || 1500);
  }

  function clearToasts() {
    if (toastBox) toastBox.innerHTML = "";
  }

  // ---------- Clipboard ----------

  function copyText(text) {
    function fallback() {
      var field = document.createElement("textarea");
      field.value = text;
      field.setAttribute("readonly", "");
      field.style.position = "fixed";
      field.style.top = "0";
      field.style.opacity = "0";
      (document.querySelector("dialog[open]") || document.body).appendChild(field);
      field.select();
      var ok = false;
      try { ok = document.execCommand("copy"); } catch (e) {}
      field.parentNode.removeChild(field);
      return ok ? Promise.resolve() : Promise.reject(new Error("copy failed"));
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).catch(fallback);
    }
    return fallback();
  }

  // ---------- Start ----------

  applySettings();

  window.BBShell = {
    store: store,
    settings: readSettings,
    isDark: isDark,
    icon: icon,
    injectIcons: injectIcons,
    createDialog: createDialog,
    buildSettings: buildSettings,
    anyDialogOpen: anyDialogOpen,
    setFocusFallback: function (el) { focusFallback = el; },
    toast: toast,
    clearToasts: clearToasts,
    copyText: copyText,
    reducedMotion: function () {
      return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    }
  };
})();
