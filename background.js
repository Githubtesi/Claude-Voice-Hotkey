// 対象タブのURLパターン（上から順に優先）
const TAB_PATTERNS = ["https://claude.ai/code*", "https://claude.ai/*"];

async function findTarget() {
  for (const pattern of TAB_PATTERNS) {
    const tabs = await chrome.tabs.query({ url: pattern });
    if (tabs.length === 0) continue;
    // 現在アクティブなものがあればそれを優先、なければ最近使ったもの
    tabs.sort((a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0));
    return tabs[0];
  }
  return null;
}

// ページ内で実行される関数（シリアライズされるので外部変数は使えない）
function clickMic() {
  const LABEL_RE = /voice|dictat|microphone|speech|\bmic\b|音声|マイク|ディクテ/i;
  const EXCLUDE_RE = /more|option|menu|pin|その他|オプション|メニュー|ピン/i;

  const isUsable = (b) =>
    !b.disabled &&
    !b.closest("nav, aside, header") && // サイドバーなどは対象外
    b.getAttribute("aria-haspopup") !== "menu" && // 3点リーダー等のメニューボタンは除外
    b.offsetParent !== null; // 非表示は除外

  const labelOf = (b) =>
    [b.getAttribute("aria-label"), b.getAttribute("title"), b.getAttribute("data-testid")]
      .filter(Boolean)
      .join(" ");


  // 本物のチャット入力欄を選ぶ：表示中で、画面内の一番下にあるもの（ProseMirror を優先）
  function pickComposer() {
    const vis = Array.from(
      document.querySelectorAll('div[contenteditable="true"], textarea')
    ).filter((el) => !el.closest("nav, aside") && el.offsetParent !== null);
    const pm = vis.filter((el) => el.classList.contains("ProseMirror"));
    const pool = pm.length ? pm : vis;
    const inView = pool.filter((el) => el.getBoundingClientRect().bottom <= innerHeight + 2);
    const list = inView.length ? inView : pool;
    return list.sort((a, b) => b.getBoundingClientRect().bottom - a.getBoundingClientRect().bottom)[0] || null;
  }

  const input = pickComposer();

  if (!input) return { ok: false, labels: [], reason: "入力欄が見つかりません" };
  input.focus();

  // 入力欄から親をたどり、近くにあるマイクボタンだけを探す（最大8階層）
  let el = input;
  let lastButtons = [];
  for (let depth = 0; el && depth < 8; depth++, el = el.parentElement) {
    const buttons = Array.from(el.querySelectorAll("button, [role='button']")).filter(isUsable);
    lastButtons = buttons;
    const hit = buttons.find((b) => {
      const t = labelOf(b);
      return LABEL_RE.test(t) && !EXCLUDE_RE.test(t);
    });
    if (hit) {
      hit.click();
      return { ok: true, label: labelOf(hit) };
    }
  }
  return { ok: false, labels: lastButtons.map(labelOf).filter(Boolean) };
}

async function runOnTab(tabId) {
  // ボタンがまだ描画されていない場合に備えて数回リトライ
  for (let i = 0; i < 5; i++) {
    const [res] = await chrome.scripting.executeScript({
      target: { tabId },
      func: clickMic,
    });
    if (res?.result?.ok) return res.result;
    if (i === 4) return res?.result;
    await new Promise((r) => setTimeout(r, 300));
  }
}

chrome.commands.onCommand.addListener(async (command) => {
  if (command !== "activate-voice") return;

  const tab = await findTarget();
  if (!tab) {
    console.warn("[Claude Voice] 対象タブが見つかりません。claude.ai/code を開いてください。");
    return;
  }

  await chrome.windows.update(tab.windowId, { focused: true });
  await chrome.tabs.update(tab.id, { active: true });
  await new Promise((r) => setTimeout(r, 150)); // タブ切替の描画待ち

  const result = await runOnTab(tab.id);
  if (result?.ok) {
    console.log("[Claude Voice] クリックしました:", result.label);
  } else {
    console.warn(
      "[Claude Voice] マイクボタンが見つかりません。LABEL_RE を調整してください。ページ上のラベル一覧:",
      result?.labels
    );
  }
});

// ---- コードモード（code / off）----
const MODES = ["code", "off"];
const BADGE = { code: "コ", off: "" };

async function getMode() {
  const { mode } = await chrome.storage.local.get("mode");
  return MODES.includes(mode) ? mode : "off"; // 以前の "width" などは通常入力に戻す
}
async function showBadge(mode) {
  await chrome.action.setBadgeText({ text: BADGE[mode] });
  await chrome.action.setBadgeBackgroundColor({ color: "#b45309" });
}

chrome.commands.onCommand.addListener(async (command) => {
  if (command !== "cycle-width-mode") return;
  const cur = await getMode();
  const next = MODES[(MODES.indexOf(cur) + 1) % MODES.length];
  await chrome.storage.local.set({ mode: next });
  await showBadge(next);
});

chrome.runtime.onInstalled.addListener(async () => showBadge(await getMode()));
chrome.runtime.onStartup.addListener(async () => showBadge(await getMode()));
