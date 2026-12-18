/**
 * Vision AI Microservice - Core Application Controller
 * Handles Navigation (Hub vs Modules), Left Sidebar, Health checks, and Modals.
 */

window.appState = {
  currentView: "hub",         // "hub" | "face"
  currentFaceSubtab: "quality", // "quality" | "compare" | "docs"
  qualityImg: "",
  verifyImg1: "",
  verifyImg2: "",
  activeWebcamTarget: null,
  webcamStream: null,
  currentDocName: "api",
  currentRawMarkdown: "",
};

// --- API Base URL management ---
function getApiUrl(path) {
  const input = document.getElementById("apiBaseUrl") || document.getElementById("apiBaseUrlSidebar");
  const base = input && input.value ? input.value.replace(/\/+$/, "") : window.location.origin;
  return `${base}${path}`;
}

// Sync API inputs if changed
function syncApiInputs(val) {
  const i1 = document.getElementById("apiBaseUrl");
  const i2 = document.getElementById("apiBaseUrlSidebar");
  if (i1) i1.value = val;
  if (i2) i2.value = val;
}

// --- Health check poller ---
async function checkHealth() {
  const badges = [
    document.getElementById("healthBadgeHub"),
    document.getElementById("healthBadgeSidebar"),
  ];

  try {
    const res = await fetch(getApiUrl("/health"), { method: "GET" });
    if (res.ok) {
      const data = await res.json();
      const ready = data.pipelines && data.pipelines.face && data.pipelines.face.ready;
      badges.forEach(b => {
        if (!b) return;
        b.className = "flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 shadow-sm";
        b.innerHTML = `<span class="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span><span>Online (${ready ? 'Models Ready' : 'Standby'})</span>`;
      });
    } else {
      throw new Error(`HTTP ${res.status}`);
    }
  } catch (err) {
    badges.forEach(b => {
      if (!b) return;
      b.className = "flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200 shadow-sm";
      b.innerHTML = `<span class="w-2 h-2 rounded-full bg-rose-500"></span><span>Offline</span>`;
    });
  }
}

// --- View & Navigation Management ---
window.openHub = function() {
  window.location.hash = "#/";
  showView("hub");
};

window.openModule = function(moduleId, subtab = "quality") {
  window.location.hash = `#/${moduleId}/${subtab}`;
  showView(moduleId, subtab);
};

window.switchFaceSubTab = function(subtab) {
  window.location.hash = `#/face/${subtab}`;
  renderFaceSubtab(subtab);
};

function handleHashRouting() {
  const hash = window.location.hash.replace(/^#\/?/, "");
  const parts = hash.split("/").filter(Boolean);

  if (parts.length === 0 || parts[0] === "hub") {
    showView("hub");
  } else if (parts[0] === "face") {
    const subtab = parts[1] || "quality";
    showView("face", subtab);
  } else {
    showView("hub");
  }
}

function showView(view, subtab = "quality") {
  window.appState.currentView = view;
  window.appState.currentFaceSubtab = subtab;

  const viewHub = document.getElementById("view-hub");
  const viewFace = document.getElementById("view-module-face");

  if (view === "hub") {
    if (viewHub) {
      viewHub.classList.remove("hidden");
      viewHub.style.display = "block";
    }
    if (viewFace) {
      viewFace.classList.add("hidden");
      viewFace.style.display = "none";
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  } else if (view === "face") {
    if (viewHub) {
      viewHub.classList.add("hidden");
      viewHub.style.display = "none";
    }
    if (viewFace) {
      viewFace.classList.remove("hidden");
      viewFace.style.display = "flex";
    }
    renderFaceSubtab(subtab);
  }
}

function renderFaceSubtab(subtab) {
  const subtabs = ["quality", "compare"];
  const breadcrumbEl = document.getElementById("faceBreadcrumbCurrent");

  const titles = {
    quality: "ตรวจสอบและครอปใบหน้า (Quality Gate & Crop)",
    compare: "เปรียบเทียบใบหน้า 1:1 (Face Compare)",
  };

  if (breadcrumbEl && titles[subtab]) {
    breadcrumbEl.innerText = titles[subtab];
  }

  subtabs.forEach(t => {
    const pane = document.getElementById(`face-subtab-${t}`);
    const navBtn = document.getElementById(`nav-face-${t}`);

    if (pane) {
      if (t === subtab) {
        pane.classList.remove("hidden");
        pane.style.display = "";
      } else {
        pane.classList.add("hidden");
        pane.style.display = "none";
      }
    }
    if (navBtn) {
      if (t === subtab) {
        navBtn.className = "w-full flex items-center gap-3 px-3.5 py-3 rounded-r-xl text-xs font-semibold bg-indigo-50/90 text-indigo-700 border-l-4 border-indigo-600 shadow-2xs transition text-left";
      } else {
        navBtn.className = "w-full flex items-center gap-3 px-3.5 py-3 rounded-xl text-xs font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100/80 transition text-left";
      }
    }
  });
}

// In-app Documentation Loader
async function loadInAppDoc(docName) {
  window.appState.currentDocName = docName;
  const container = document.getElementById("inAppDocContent");
  const btnApi = document.getElementById("docTabBtnApi");
  const btnMqtt = document.getElementById("docTabBtnMqtt");

  if (btnApi && btnMqtt) {
    if (docName === "api") {
      btnApi.className = "px-4 py-2 text-xs font-bold rounded-lg bg-indigo-600 text-white shadow-sm transition";
      btnMqtt.className = "px-4 py-2 text-xs font-semibold rounded-lg bg-slate-100 text-slate-600 hover:bg-slate-200 transition";
    } else {
      btnMqtt.className = "px-4 py-2 text-xs font-bold rounded-lg bg-indigo-600 text-white shadow-sm transition";
      btnApi.className = "px-4 py-2 text-xs font-semibold rounded-lg bg-slate-100 text-slate-600 hover:bg-slate-200 transition";
    }
  }

  if (!container) return;
  container.innerHTML = `
    <div class="py-12 text-center text-slate-400">
      <svg class="animate-spin h-6 w-6 mx-auto mb-2 text-indigo-500" fill="none" viewBox="0 0 24 24">
        <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
        <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"></path>
      </svg>
      <span>กำลังโหลดเอกสาร ${docName.toUpperCase()}...</span>
    </div>
  `;

  try {
    const res = await fetch(getApiUrl(`/api/v1/docs/${docName}`));
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const md = await res.text();
    if (typeof marked !== "undefined") {
      container.innerHTML = marked.parse(md);
    } else {
      container.innerText = md;
    }
  } catch (err) {
    container.innerHTML = `
      <div class="p-4 rounded-xl bg-rose-50 text-rose-700 text-sm">
        ไม่สามารถโหลดเอกสารได้: ${err.message}
      </div>
    `;
  }
}

// --- Image and File Loaders ---
function handleFileSelect(e, stateKey, previewBoxId, previewImgId, promptId, callback) {
  const file = e.target.files && e.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = (event) => {
    const base64 = event.target.result;
    window.appState[stateKey] = base64;
    setPreview(base64, previewBoxId, previewImgId, promptId);
    if (typeof callback === "function") callback(base64);
  };
  reader.readAsDataURL(file);
}

function handleUrlInput(inputId, stateKey, previewBoxId, previewImgId, promptId, callback) {
  const el = document.getElementById(inputId);
  if (!el) return;
  const url = el.value.trim();
  if (!url) return;

  window.appState[stateKey] = url;
  setPreview(url, previewBoxId, previewImgId, promptId);
  if (typeof callback === "function") callback(url);
}

function setPreview(src, previewBoxId, previewImgId, promptId) {
  const box = document.getElementById(previewBoxId);
  const img = document.getElementById(previewImgId);
  const prompt = document.getElementById(promptId);

  if (box) box.classList.remove("hidden");
  if (img) img.src = src;
  if (prompt) prompt.classList.add("hidden");
}

// --- Webcam Modal Controls ---
async function openWebcamModal(targetStateKey) {
  window.appState.activeWebcamTarget = targetStateKey;
  const modal = document.getElementById("webcamModal");
  const video = document.getElementById("webcamVideo");
  if (!modal || !video) return;

  modal.classList.remove("hidden");

  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: 1280 }, height: { ideal: 720 } }
    });
    window.appState.webcamStream = stream;
    video.srcObject = stream;
  } catch (err) {
    alert("Camera access denied or unavailable: " + err.message);
    closeWebcamModal();
  }
}

function closeWebcamModal() {
  const modal = document.getElementById("webcamModal");
  if (modal) modal.classList.add("hidden");

  if (window.appState.webcamStream) {
    window.appState.webcamStream.getTracks().forEach(track => track.stop());
    window.appState.webcamStream = null;
  }
}

function snapWebcam() {
  const video = document.getElementById("webcamVideo");
  if (!video) return;

  const canvas = document.createElement("canvas");
  canvas.width = video.videoWidth || 640;
  canvas.height = video.videoHeight || 480;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(video, 0, 0);
  const base64 = canvas.toDataURL("image/jpeg", 0.95);

  const target = window.appState.activeWebcamTarget;
  window.appState[target] = base64;

  if (target === "qualityImg") {
    setPreview(base64, "preview-box-quality", "preview-img-quality", "prompt-quality");
    if (typeof window.drawOriginalOnCanvas === "function") {
      window.drawOriginalOnCanvas(base64);
    }
  } else if (target === "verifyImg1") {
    setPreview(base64, "preview-box-v1", "preview-img-v1", "prompt-v1");
  } else if (target === "verifyImg2") {
    setPreview(base64, "preview-box-v2", "preview-img-v2", "prompt-v2");
  }

  closeWebcamModal();
}

// --- Initialize on DOM ready ---
document.addEventListener("DOMContentLoaded", () => {
  // Sync API inputs
  const origin = window.location.protocol.startsWith("http") ? window.location.origin : "http://localhost:8000";
  syncApiInputs(origin);

  // Setup input listeners
  const i1 = document.getElementById("apiBaseUrl");
  const i2 = document.getElementById("apiBaseUrlSidebar");
  if (i1) i1.addEventListener("input", (e) => syncApiInputs(e.target.value));
  if (i2) i2.addEventListener("input", (e) => syncApiInputs(e.target.value));

  // Initialize routing
  window.addEventListener("hashchange", handleHashRouting);
  handleHashRouting();

  // Health poll
  checkHealth();
  setInterval(checkHealth, 6000);
});
