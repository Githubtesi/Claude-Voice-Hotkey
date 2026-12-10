// claude.ai の入力欄を監視し、全角の英数字・記号を半角に変換する。
// mode: "width" = 全角→半角のみ / "code" = さらに「エービー」「ハイフン」等を変換 / "off" = 何もしない
(() => {
  let mode = "width";
  let composing = false;
  const LABELS = { width: "半角変換: オン（英数字・ハイフンのみ）", code: "半角変換: コードモード（読み→英数字も変換）", off: "半角変換: オフ" };

  // 対象は 数字・アルファベット・ハイフン のみ。他の全角記号や日本語には触らない。
  const AN = "A-Za-z0-9\\uFF10-\\uFF19\\uFF21-\\uFF3A\\uFF41-\\uFF5A";
  const FW_ALNUM = /[\uFF10-\uFF19\uFF21-\uFF3A\uFF41-\uFF5A]/g;
  const HYPHEN = /[\uFF0D\u2010\u2011\u2212]/g; // －‐‑− は常にハイフン
  // 長音「ー」やダッシュは、英数字にはさまれている時だけハイフン扱い（日本語の文章を壊さない）
  const DASH_BETWEEN = new RegExp("(?<=[" + AN + "])[\\u2012-\\u2015\\u30FC\\uFF70](?=[" + AN + "])", "g");
  const toHalf = (s) =>
    s.replace(DASH_BETWEEN, "-")
      .replace(HYPHEN, "-")
      .replace(FW_ALNUM, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));

  const RULES = [
    [/ダブリュー|ダブリュ/g, "W"], [/エックス/g, "X"], [/エイチ/g, "H"], [/ディー/g, "D"], [/ティー/g, "T"],
    [/ジェイ|ジェー/g, "J"], [/キュー/g, "Q"], [/アール/g, "R"], [/ゼット|ゼッド/g, "Z"],
    [/エー/g, "A"], [/ビー/g, "B"], [/シー/g, "C"], [/イー/g, "E"], [/エフ/g, "F"], [/ジー/g, "G"],
    [/アイ/g, "I"], [/ケー/g, "K"], [/エル/g, "L"], [/エム/g, "M"], [/エヌ/g, "N"], [/オー/g, "O"],
    [/ピー/g, "P"], [/エス/g, "S"], [/ユー/g, "U"], [/ブイ/g, "V"], [/ワイ/g, "Y"],
    [/ハイフン|ダッシュ|マイナス/g, "-"],
    [/ゼロ|零|〇/g, "0"],
    [/一/g, "1"], [/二/g, "2"], [/三/g, "3"], [/四/g, "4"], [/五/g, "5"],
    [/六/g, "6"], [/七/g, "7"], [/八/g, "8"], [/九/g, "9"],
    [/\b(?:dash|hyphen|minus)\b/gi, "-"], [/\bzero\b/gi, "0"], [/\bone\b/gi, "1"], [/\btwo\b/gi, "2"], [/\bthree\b/gi, "3"],
    [/\bfour\b/gi, "4"], [/\bfive\b/gi, "5"], [/\bsix\b/gi, "6"], [/\bseven\b/gi, "7"],
    [/\beight\b/gi, "8"], [/\bnine\b/gi, "9"],
  ];

  function convert(s) {
    if (mode === "off") return s;
    let t = toHalf(s);
    if (mode === "code") {
      for (const [re, to] of RULES) t = t.replace(re, to);
      // コードの文字どうしの間の空白を詰める（例: "A B 1 2" → "AB12"）
      t = t.replace(/(?<=[A-Za-z0-9-])[ \u3000]+(?=[A-Za-z0-9-])/g, "");
    }
    return t;
  }

  // 入力欄（サイドバー外で表示中の contenteditable / textarea）
  function findComposer() {
    const all = document.querySelectorAll('div[contenteditable="true"], textarea');
    return Array.from(all).find((el) => !el.closest("nav, aside") && el.offsetParent !== null) || null;
  }

  // ---- contenteditable ----
  function getCaret(root) {
    const sel = getSelection();
    if (!sel.rangeCount || !root.contains(sel.anchorNode)) return { off: 0, atEnd: true };
    const r = document.createRange();
    r.selectNodeContents(root);
    r.setEnd(sel.anchorNode, sel.anchorOffset);
    const off = r.toString().length;
    return { off, atEnd: off >= root.textContent.length };
  }
  function setCaret(root, c) {
    const sel = getSelection();
    const r = document.createRange();
    if (c.atEnd) {
      r.selectNodeContents(root);
      r.collapse(false);
    } else {
      let left = c.off, placed = false;
      const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      let n;
      while ((n = w.nextNode())) {
        if (left <= n.data.length) { r.setStart(n, left); r.collapse(true); placed = true; break; }
        left -= n.data.length;
      }
      if (!placed) { r.selectNodeContents(root); r.collapse(false); }
    }
    sel.removeAllRanges();
    sel.addRange(r);
  }
  function fixEditable(root) {
    const targets = [];
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = w.nextNode())) {
      const t = convert(n.data);
      if (t !== n.data) targets.push([n, t]);
    }
    if (!targets.length) return;
    const caret = getCaret(root);
    root.focus();
    for (const [node, t] of targets) {
      const r = document.createRange();
      r.selectNodeContents(node);
      const sel = getSelection();
      sel.removeAllRanges();
      sel.addRange(r);
      document.execCommand("insertText", false, t); // エディタの履歴・内部状態を壊さない
    }
    setCaret(root, caret);
  }

  // ---- textarea ----
  function fixField(el) {
    const s = el.value, t = convert(s);
    if (t === s) return;
    const pos = el.selectionStart, atEnd = pos >= s.length;
    const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value").set;
    setter.call(el, t);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    const p = atEnd ? t.length : Math.min(pos, t.length);
    el.setSelectionRange(p, p);
  }

  // 日本語IMEで変換中は触らない
  addEventListener("compositionstart", () => (composing = true), true);
  addEventListener("compositionend", () => (composing = false), true);

  // 音声入力の挿入方法に依らず拾えるよう、短い間隔で確認する
  setInterval(() => {
    if (mode === "off" || composing) return;
    const el = findComposer();
    if (!el) return;
    el.tagName === "TEXTAREA" ? fixField(el) : fixEditable(el);
  }, 300);

  // ---- モード（拡張機能のショートカットで切り替え）----
  function toast(msg) {
    let box = document.getElementById("__cvh_toast");
    if (!box) {
      box = document.createElement("div");
      box.id = "__cvh_toast";
      box.style.cssText =
        "position:fixed;right:16px;bottom:16px;z-index:2147483647;padding:8px 14px;border-radius:8px;" +
        "font:600 13px system-ui,sans-serif;color:#fff;background:#14202b;box-shadow:0 2px 10px rgba(0,0,0,.3);";
      document.documentElement.appendChild(box);
    }
    box.textContent = msg;
    box.style.display = "block";
    clearTimeout(box._t);
    box._t = setTimeout(() => (box.style.display = "none"), 1800);
  }

  chrome.storage.local.get("mode").then(({ mode: m }) => { if (LABELS[m]) mode = m; });
  chrome.storage.onChanged.addListener((ch) => {
    if (ch.mode && LABELS[ch.mode.newValue]) {
      mode = ch.mode.newValue;
      toast(LABELS[mode]);
    }
  });
})();
