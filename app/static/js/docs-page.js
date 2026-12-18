/**
 * Vision AI Microservice - Dedicated Documentation Page Controller
 * Handles document fetching, markdown parsing, sidebar navigation, and anchor links.
 */

const DOC_STATE = {
  currentDoc: 'face',
  rawContent: {},
};

function getApiUrl(path) {
  return `${window.location.origin}${path}`;
}

async function fetchDoc(docName) {
  if (DOC_STATE.rawContent[docName]) {
    return DOC_STATE.rawContent[docName];
  }
  const res = await fetch(getApiUrl(`/api/v1/docs/${docName}`));
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const text = await res.text();
  DOC_STATE.rawContent[docName] = text;
  return text;
}

async function renderDoc(docName, targetAnchor = null) {
  DOC_STATE.currentDoc = docName;
  const contentArea = document.getElementById("docBody");
  if (!contentArea) return;

  contentArea.innerHTML = `
    <div class="flex flex-col items-center justify-center p-20 text-slate-400 gap-3">
      <svg class="animate-spin h-7 w-7 text-indigo-600" fill="none" viewBox="0 0 24 24">
        <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
        <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"></path>
      </svg>
      <span class="text-xs font-medium">กำลังโหลดเอกสาร ${docName.toUpperCase()}...</span>
    </div>
  `;

  try {
    const markdown = await fetchDoc(docName);
    
    if (window.marked && typeof window.marked.parse === 'function') {
      contentArea.innerHTML = window.marked.parse(markdown);
    } else {
      contentArea.innerHTML = `<pre class="text-xs text-slate-800 whitespace-pre-wrap font-mono">${markdown}</pre>`;
    }

    if (targetAnchor) {
      setTimeout(() => {
        scrollToAnchorOrKeyword(targetAnchor);
      }, 80);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }

  } catch (err) {
    contentArea.innerHTML = `
      <div class="p-8 bg-rose-50 border border-rose-200 rounded-2xl text-rose-700 text-xs space-y-2">
        <p class="font-bold text-sm">❌ ไม่สามารถโหลดไฟล์เอกสาร ${docName}.md ได้</p>
        <p class="text-slate-600">${err.message}</p>
      </div>
    `;
  }
}

async function selectDocMenu(docName, anchorTarget = null, clickedElement = null) {
  // Update sidebar active states
  document.querySelectorAll(".sidebar-item").forEach(item => {
    item.classList.remove("bg-indigo-50", "text-indigo-700", "font-bold");
    item.classList.add("text-slate-600", "hover:bg-slate-100");
  });

  if (clickedElement) {
    clickedElement.classList.add("bg-indigo-50", "text-indigo-700", "font-bold");
    clickedElement.classList.remove("text-slate-600", "hover:bg-slate-100");
  }

  // Update badge at top
  const titleBadge = document.getElementById("docCurrentTitle");
  if (titleBadge) {
    const titles = {
      face: 'Face AI Suite Reference (REST & MQTT)',
      overview: 'System Architecture & Data Contracts',
      ocr: 'OCR & Document AI Reference',
      api: 'HTTP REST API Reference (Legacy)',
      mqtt: 'MQTT v5 Transport Reference (Legacy)',
    };
    titleBadge.innerText = titles[docName] || `${docName.toUpperCase()} Documentation`;
  }

  // If already viewing this document, scroll directly without reload
  const contentArea = document.getElementById("docBody");
  if (DOC_STATE.currentDoc === docName && contentArea && contentArea.children.length > 1) {
    if (anchorTarget) {
      scrollToAnchorOrKeyword(anchorTarget);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    return;
  }

  // Otherwise render document then scroll
  await renderDoc(docName, anchorTarget);
}

function scrollToAnchorOrKeyword(target) {
  if (!target) {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }

  const contentArea = document.getElementById("docBody");
  if (!contentArea) return;

  // 1. Direct Element ID match
  const elById = document.getElementById(target);
  if (elById) {
    elById.scrollIntoView({ behavior: 'smooth', block: 'start' });
    highlightTarget(elById.nextElementSibling || elById);
    return;
  }

  // 2. Headings match
  const headings = contentArea.querySelectorAll("h1, h2, h3, h4");
  const cleanTarget = target.toLowerCase().replace(/^[/#]/, "");
  for (const h of headings) {
    if (h.innerText.toLowerCase().includes(cleanTarget)) {
      h.scrollIntoView({ behavior: 'smooth', block: 'start' });
      highlightTarget(h);
      return;
    }
  }

  // 3. Fallback text content match
  for (const el of contentArea.querySelectorAll("p, table, div, pre")) {
    if (el.innerText.toLowerCase().includes(cleanTarget)) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      highlightTarget(el);
      return;
    }
  }
}

function highlightTarget(el) {
  if (!el) return;
  el.classList.add("bg-indigo-50", "ring-2", "ring-indigo-400", "rounded-xl", "transition-all", "duration-300");
  setTimeout(() => {
    el.classList.remove("bg-indigo-50", "ring-2", "ring-indigo-400");
  }, 1800);
}

function copyCurrentDoc() {
  const content = DOC_STATE.rawContent[DOC_STATE.currentDoc];
  if (!content) {
    alert("ยังไม่มีเนื้อหาให้คัดลอกครับ");
    return;
  }
  navigator.clipboard.writeText(content).then(() => {
    alert(`คัดลอกเนื้อหา Markdown ของ ${DOC_STATE.currentDoc.toUpperCase()} ไปยัง Clipboard แล้วครับ!`);
  }).catch(err => {
    alert("ไม่สามารถคัดลอกได้: " + err.message);
  });
}

function filterSidebar(query) {
  const q = query.toLowerCase().trim();
  document.querySelectorAll(".sidebar-item").forEach(item => {
    const text = item.innerText.toLowerCase();
    item.style.display = text.includes(q) ? 'flex' : 'none';
  });
}

document.addEventListener("DOMContentLoaded", () => {
  const hash = window.location.hash.replace("#", "").toLowerCase();
  if (hash === 'mqtt') {
    const firstMqttItem = document.querySelector('[data-doc="mqtt"]');
    selectDocMenu('mqtt', null, firstMqttItem);
  } else {
    const firstApiItem = document.querySelector('[data-doc="api"]');
    selectDocMenu('api', null, firstApiItem);
  }
});
