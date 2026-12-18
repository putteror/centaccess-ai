/**
 * Vision AI Microservice - Markdown Documentation Controller
 */

window.loadDoc = async function(docName) {
  window.appState.currentDocName = docName;

  ['api', 'mqtt'].forEach(name => {
    const btn = document.getElementById(`docBtn-${name}`);
    if (btn) {
      if (name === docName) {
        btn.className = "px-4 py-2 text-xs font-semibold rounded-xl bg-indigo-600 text-white shadow-sm transition";
      } else {
        btn.className = "px-4 py-2 text-xs font-semibold rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition";
      }
    }
  });

  const container = document.getElementById("docsContent");
  if (!container) return;

  container.innerHTML = `
    <div class="flex flex-col items-center justify-center p-16 text-slate-400 gap-3">
      <svg class="animate-spin h-6 w-6 text-indigo-600" fill="none" viewBox="0 0 24 24">
        <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
        <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"></path>
      </svg>
      <span class="text-xs">กำลังโหลดเอกสาร ${docName.toUpperCase()}...</span>
    </div>
  `;

  try {
    const res = await fetch(getApiUrl(`/api/v1/docs/${docName}`));
    if (!res.ok) throw new Error("HTTP " + res.status);
    const mdText = await res.text();
    window.appState.currentRawMarkdown = mdText;

    if (window.marked && typeof window.marked.parse === 'function') {
      container.innerHTML = window.marked.parse(mdText);
    } else {
      container.innerHTML = `<pre class="text-xs text-slate-800 whitespace-pre-wrap font-mono">${mdText}</pre>`;
    }
  } catch (err) {
    container.innerHTML = `
      <div class="p-6 bg-rose-50 border border-rose-200 rounded-2xl text-rose-700 text-xs space-y-2">
        <p class="font-bold">❌ ไม่สามารถโหลดไฟล์เอกสาร ${docName}.md ได้ (${err.message})</p>
        <p class="text-slate-500">ตรวจสอบว่าเซิร์ฟเวอร์เปิดอยู่ และเข้าถึง URL <code>${getApiUrl('/api/v1/docs/' + docName)}</code> ได้</p>
      </div>
    `;
  }
};

window.copyCurrentMarkdown = function() {
  if (!window.appState.currentRawMarkdown) {
    alert("ยังไม่มีเนื้อหา Markdown ให้คัดลอกครับ");
    return;
  }
  navigator.clipboard.writeText(window.appState.currentRawMarkdown).then(() => {
    alert("คัดลอกเนื้อหา Markdown ต้นฉบับไปยัง Clipboard แล้วครับ!");
  }).catch(err => {
    alert("เกิดข้อผิดพลาดในการคัดลอก: " + err.message);
  });
};

