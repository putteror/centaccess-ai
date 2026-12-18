/**
 * Vision AI Microservice - 1:1 Face Verification Controller
 */

async function runVerify1to1() {
  if (!window.appState.verifyImg1 || !window.appState.verifyImg2) {
    alert("กรุณาเลือกรูปภาพให้ครบทั้ง Image 1 (ภาพอ้างอิง) และ Image 2 (ภาพเปรียบเทียบ) ครับ");
    return;
  }

  const btn = document.getElementById("btn-run-verify");
  const originalText = btn.innerHTML;
  btn.disabled = true;
  btn.innerHTML = `
    <svg class="animate-spin h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
      <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
      <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"></path>
    </svg>
    <span>กำลังเปรียบเทียบใบหน้า...</span>
  `;

  const threshold = parseFloat(document.getElementById("opt-threshold")?.value || "0.363");
  const checkQualityFirst = document.getElementById("opt-check-quality-first")?.checked || false;

  const payload = {
    task_id: "verify-" + Date.now(),
    module: "face",
    action: "verify_1to1",
    image_url_1: window.appState.verifyImg1,
    image_url_2: window.appState.verifyImg2,
    options: {
      check_quality_first: checkQualityFirst,
      threshold: threshold,
    }
  };

  try {
    const res = await fetch(getApiUrl("/api/v1/face/compare"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });

    const json = await res.json();
    document.getElementById("verifyJsonOut").innerText = JSON.stringify(json, null, 2);
    renderVerifyResult(json);
  } catch (err) {
    alert("เกิดข้อผิดพลาดในการเชื่อมต่อ API: " + err.message);
  } finally {
    btn.disabled = false;
    btn.innerHTML = originalText;
  }
}

function renderVerifyResult(resp) {
  const container = document.getElementById("verifyResultContainer");
  const badge = document.getElementById("verifyBadge");
  const scoreText = document.getElementById("verifyScore");
  const bar = document.getElementById("verifyProgressBar");
  const details = document.getElementById("verifyDetails");
  if (!container) return;

  container.classList.remove("hidden");

  if (resp.success && resp.data) {
    const d = resp.data;
    const simPercent = Math.min(100, Math.max(0, (d.similarity * 100))).toFixed(1);

    if (d.verified) {
      container.className = "mt-6 p-6 rounded-2xl border-2 border-emerald-200 bg-emerald-50/70 text-center space-y-3 shadow-sm";
      badge.className = "inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-bold tracking-wide bg-emerald-600 text-white shadow-sm";
      badge.innerHTML = `<span>✓ MATCH (บุคคลเดียวกัน)</span>`;
      scoreText.className = "text-3xl font-extrabold text-emerald-700";
      if (bar) {
        bar.className = "h-2.5 rounded-full bg-emerald-500 transition-all duration-500";
        bar.style.width = `${simPercent}%`;
      }
    } else {
      container.className = "mt-6 p-6 rounded-2xl border-2 border-rose-200 bg-rose-50/70 text-center space-y-3 shadow-sm";
      badge.className = "inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-bold tracking-wide bg-rose-600 text-white shadow-sm";
      badge.innerHTML = `<span>✗ MISMATCH (คนละบุคคลกัน)</span>`;
      scoreText.className = "text-3xl font-extrabold text-rose-700";
      if (bar) {
        bar.className = "h-2.5 rounded-full bg-rose-500 transition-all duration-500";
        bar.style.width = `${simPercent}%`;
      }
    }

    scoreText.innerText = `${simPercent}% (${d.similarity})`;
    details.innerText = `Cosine Similarity Threshold: ${d.threshold} | ผลลัพธ์: ${d.reason}`;
  } else {
    container.className = "mt-6 p-6 rounded-2xl border-2 border-amber-200 bg-amber-50 text-center space-y-2";
    badge.className = "inline-block px-4 py-1.5 rounded-full text-xs font-bold bg-amber-600 text-white";
    badge.innerText = "เกิดข้อผิดพลาดในการตรวจสอบ";
    scoreText.className = "text-xl font-bold text-amber-800";
    scoreText.innerText = resp.error || "ไม่สามารถเปรียบเทียบภาพได้";
    details.innerText = "ตรวจสอบว่าภาพทั้งสองมีใบหน้าที่สามารถตรวจจับได้";
  }
}

