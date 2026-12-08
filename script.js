const TAG_DIGITS = Array.from({ length: 10 }, (_, i) => ({
  char: String.fromCodePoint(0xE0030 + i),
  label: `TAG:${i}`
}));

const TAG_LETTERS = Array.from({ length: 26 }, (_, i) => ({
  char: String.fromCodePoint(0xE0061 + i),
  label: `TAG:${String.fromCharCode(97 + i)}`
}));

const CHAR_MAP = {
  "3164": { char: "\u3164", name: "Hangul Filler (Letter)", code: "U+3164" },
  "115F": { char: "\u115F", name: "Hangul Choseong Filler (Letter)", code: "U+115F" },
  "1160": { char: "\u1160", name: "Hangul Jungseong Filler (Letter)", code: "U+1160" },
  "FFA0": { char: "\uFFA0", name: "Halfwidth Hangul Filler (Letter)", code: "U+FFA0" },
  "TAG_NUM": { dynamic: "digits", name: "Hidden Tag Digits (0-9)", code: "U+E0030-39" },
  "TAG_ALPHA": { dynamic: "letters", name: "Hidden Tag Letters (a-z)", code: "U+E0061-7A" },
  "200B": { char: "\u200B", name: "Zero Width Space", code: "U+200B" },
  "2800": { char: "\u2800", name: "Braille Pattern Blank", code: "U+2800" },
  "200C": { char: "\u200C", name: "Zero Width Non-Joiner", code: "U+200C" },
  "2060": { char: "\u2060", name: "Word Joiner", code: "U+2060" },
  "00AD": { char: "\u00AD", name: "Soft Hyphen", code: "U+00AD" }
};

const usernameInput = document.getElementById("usernameInput");
const clearBtn = document.getElementById("clearBtn");
const targetLength = document.getElementById("targetLength");
const lengthVal = document.getElementById("lengthVal");
const charSelect = document.getElementById("charSelect");
const placementGroup = document.getElementById("placementGroup");
const presets = document.getElementById("presets");
const forceEdgesToggle = document.getElementById("forceEdgesToggle");

const previewDisplay = document.getElementById("previewDisplay");
const xrayDisplay = document.getElementById("xrayDisplay");
const visibleCount = document.getElementById("visibleCount");
const hiddenCount = document.getElementById("hiddenCount");
const totalCount = document.getElementById("totalCount");

const copyBtn = document.getElementById("copyBtn");
const copyText = document.getElementById("copyText");
const copyCharOnlyBtn = document.getElementById("copyCharOnlyBtn");
const testAllBtn = document.getElementById("testAllBtn");
const variantsPanel = document.getElementById("variantsPanel");
const variantsList = document.getElementById("variantsList");
const closeVariantsBtn = document.getElementById("closeVariantsBtn");
const toast = document.getElementById("toast");

let currentPosition = "wrap";
let currentResult = "";
let toastTimer = null;

function getHiddenToken(charKey, index) {
  const info = CHAR_MAP[charKey];
  if (info.dynamic === "digits") {
    const pick = TAG_DIGITS[index % TAG_DIGITS.length];
    return { type: "hidden", val: pick.char, label: pick.label };
  }
  if (info.dynamic === "letters") {
    const pick = TAG_LETTERS[index % TAG_LETTERS.length];
    return { type: "hidden", val: pick.char, label: pick.label };
  }
  return { type: "hidden", val: info.char, label: info.code };
}

function makeHiddenList(charKey, count, startOffset = 0) {
  return Array.from({ length: count }, (_, i) => getHiddenToken(charKey, startOffset + i));
}

function buildUsername(base, minLen, charKey, position, forceEdges) {
  const chars = Array.from(base);
  let padNeeded = Math.max(0, minLen - chars.length);

  // If Force Start & End Wrapper is enabled, ensure at least 2 hidden chars (1 start, 1 end)
  if (forceEdges && chars.length > 0 && position === "wrap") {
    padNeeded = Math.max(padNeeded, 2);
  } else if (forceEdges && chars.length > 0 && (position === "before" || position === "after")) {
    padNeeded = Math.max(padNeeded, 1);
  }

  if (padNeeded === 0) {
    return {
      text: base,
      tokens: chars.map(c => ({ type: "visible", val: c })),
      hiddenAdded: 0
    };
  }

  let tokens = [];

  if (position === "wrap") {
    const leftCount = Math.max(1, Math.ceil(padNeeded / 2));
    const rightCount = Math.max(padNeeded - leftCount, forceEdges ? 1 : 0);
    tokens = [
      ...makeHiddenList(charKey, leftCount, 0),
      ...chars.map(c => ({ type: "visible", val: c })),
      ...makeHiddenList(charKey, rightCount, leftCount)
    ];
  } else if (position === "before") {
    tokens = [
      ...makeHiddenList(charKey, padNeeded, 0),
      ...chars.map(c => ({ type: "visible", val: c }))
    ];
  } else if (position === "after") {
    tokens = [
      ...chars.map(c => ({ type: "visible", val: c })),
      ...makeHiddenList(charKey, padNeeded, 0)
    ];
  } else if (position === "between") {
    if (chars.length <= 1) {
      tokens = [
        ...makeHiddenList(charKey, Math.ceil(padNeeded / 2), 0),
        ...chars.map(c => ({ type: "visible", val: c })),
        ...makeHiddenList(charKey, Math.floor(padNeeded / 2), Math.ceil(padNeeded / 2))
      ];
    } else {
      const gaps = chars.length - 1;
      const basePerGap = Math.floor(padNeeded / gaps);
      let remainder = padNeeded % gaps;
      let idxCounter = 0;
      chars.forEach((c, idx) => {
        tokens.push({ type: "visible", val: c });
        if (idx < gaps) {
          const count = basePerGap + (remainder > 0 ? 1 : 0);
          if (remainder > 0) remainder--;
          for (let i = 0; i < count; i++) {
            tokens.push(getHiddenToken(charKey, idxCounter++));
          }
        }
      });
    }
  }

  const hiddenAdded = tokens.filter(t => t.type === "hidden").length;
  return {
    text: tokens.map(t => t.val).join(""),
    tokens,
    hiddenAdded
  };
}

function updateUI() {
  const base = usernameInput.value;
  const minLen = parseInt(targetLength.value, 10);
  const charKey = charSelect.value;
  const forceEdges = forceEdgesToggle.checked;

  lengthVal.textContent = minLen;

  const { text, tokens, hiddenAdded } = buildUsername(base, minLen, charKey, currentPosition, forceEdges);
  currentResult = text;

  const visibleLen = Array.from(base).length;
  visibleCount.textContent = `Visible: ${visibleLen}`;
  hiddenCount.textContent = `Hidden: ${hiddenAdded}`;
  totalCount.textContent = `Total: ${visibleLen + hiddenAdded}`;

  previewDisplay.textContent = text || "Type a name above...";
  previewDisplay.style.color = text ? "var(--text)" : "var(--text-muted)";

  // Render X-Ray view
  xrayDisplay.innerHTML = "";
  if (tokens.length === 0) {
    const empty = document.createElement("span");
    empty.style.color = "var(--text-muted)";
    empty.textContent = "Nothing generated yet";
    xrayDisplay.appendChild(empty);
  } else {
    tokens.forEach(tok => {
      const span = document.createElement("span");
      if (tok.type === "visible") {
        span.className = "xray-char";
        span.textContent = tok.val === " " ? "SPACE" : tok.val;
      } else {
        span.className = "xray-hidden";
        span.textContent = tok.label;
      }
      xrayDisplay.appendChild(span);
    });
  }

  if (!variantsPanel.classList.contains("hidden")) {
    renderAllVariants();
  }
}

function renderAllVariants() {
  const base = usernameInput.value;
  const minLen = parseInt(targetLength.value, 10);
  const forceEdges = forceEdgesToggle.checked;
  variantsList.innerHTML = "";

  Object.entries(CHAR_MAP).forEach(([key, info]) => {
    const { text } = buildUsername(base, minLen, key, currentPosition, forceEdges);
    const row = document.createElement("div");
    row.className = "variant-row";
    row.innerHTML = `
      <div class="variant-meta">
        <span class="variant-name">${info.name}</span>
        <span class="variant-code">${info.code} &bull; Total Length: ${Array.from(text).length}</span>
      </div>
      <span class="variant-copy-tag">Copy</span>
    `;
    row.addEventListener("click", () => {
      copyToClipboard(text, `Copied ${info.name} variant!`);
    });
    variantsList.appendChild(row);
  });
}

async function copyToClipboard(text, message = "Copied to clipboard!") {
  if (!text) {
    showToast("Nothing to copy!");
    return;
  }
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    document.body.removeChild(ta);
  }
  showToast(message);
}

function showToast(msg) {
  toast.textContent = msg;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 1800);
}

// Event Listeners
usernameInput.addEventListener("input", updateUI);
targetLength.addEventListener("input", updateUI);
forceEdgesToggle.addEventListener("change", updateUI);

charSelect.addEventListener("change", () => {
  document.querySelectorAll(".preset-btn").forEach(b => b.classList.remove("active"));
  updateUI();
});

clearBtn.addEventListener("click", () => {
  usernameInput.value = "";
  usernameInput.focus();
  updateUI();
});

placementGroup.addEventListener("click", e => {
  const btn = e.target.closest(".seg-btn");
  if (!btn) return;
  placementGroup.querySelectorAll(".seg-btn").forEach(b => b.classList.remove("active"));
  btn.classList.add("active");
  currentPosition = btn.dataset.pos;
  updateUI();
});

presets.addEventListener("click", e => {
  const btn = e.target.closest(".preset-btn");
  if (!btn) return;
  presets.querySelectorAll(".preset-btn").forEach(b => b.classList.remove("active"));
  btn.classList.add("active");

  charSelect.value = btn.dataset.char;
  targetLength.value = btn.dataset.len;
  currentPosition = btn.dataset.pos;

  placementGroup.querySelectorAll(".seg-btn").forEach(b => {
    b.classList.toggle("active", b.dataset.pos === currentPosition);
  });

  updateUI();
});

copyBtn.addEventListener("click", () => {
  copyToClipboard(currentResult, "Username copied!");
  copyBtn.classList.add("copied");
  copyText.textContent = "Copied!";
  setTimeout(() => {
    copyBtn.classList.remove("copied");
    copyText.textContent = "Copy";
  }, 1500);
});

copyCharOnlyBtn.addEventListener("click", () => {
  const tok = getHiddenToken(charSelect.value, 0);
  copyToClipboard(tok.val, `Copied ${tok.label} character!`);
});

testAllBtn.addEventListener("click", () => {
  variantsPanel.classList.toggle("hidden");
  if (!variantsPanel.classList.contains("hidden")) {
    renderAllVariants();
  }
});

closeVariantsBtn.addEventListener("click", () => {
  variantsPanel.classList.add("hidden");
});

// Initial render
updateUI();
