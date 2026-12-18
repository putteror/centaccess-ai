/**
 * Vision AI Microservice - Face Quality Gate & Cropping Controller
 */

const REASON_EXPLANATIONS = {
  OK: "ผ่านเกณฑ์มาตรฐานใบหน้าทั้งหมด",
  NO_FACE_DETECTED: "ไม่พบใบหน้าบุคคลในภาพ",
  MULTIPLE_FACES_DETECTED: "พบใบหน้ามากกว่า 1 คนในภาพ (ระบบต้องการ 1 คนเท่านั้น)",
  FACE_TOO_SMALL: "ขนาดใบหน้าเล็กเกินไป (ความละเอียดต่ำกว่าเกณฑ์มาตรฐาน)",
  TOO_FAR: "บุคคลอยู่ไกลเกินไป (สัดส่วนพื้นที่หน้าเล็กเกินไปสำหรับภาพติดบัตร)",
  TOO_CLOSE: "บุคคลอยู่ใกล้หน้ากล้องเกินไป (หน้ากินพื้นที่เกิน 85%)",
  FACE_CLIPPED_BORDER: "กรอบใบหน้าถูกตัดขาดขอบภาพ",
  FACE_NEAR_BORDER: "ใบหน้าอยู่ชิดขอบภาพเกินไป (น้อยกว่า 3%)",
  HEAD_TILTED_ROLL: "ศีรษะเอียงข้างเกินเกณฑ์มาตรฐาน (Roll > 15°)",
  NOT_FRONTAL_YAW: "ใบหน้าหันซ้ายหรือขวาเกินไป (ต้องหันหน้าตรงเข้าหากล้อง)",
  NOT_FRONTAL_PITCH: "มุมก้มหน้าหรือเงยหน้าเกินเกณฑ์มาตรฐาน",
  IMAGE_TOO_BLURRY: "ภาพเบลอ ความคมชัดต่ำกว่าเกณฑ์มาตรฐาน (Laplacian < 60)",
};

window.drawOriginalOnCanvas = function(src) {
  const canvas = document.getElementById("qualityCanvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const placeholder = document.getElementById("qualityCanvasPlaceholder");
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.onload = () => {
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0);
    if (placeholder) placeholder.classList.add("hidden");
  };
  img.src = src;
};

function drawFaceOverlay(bbox) {
  const canvas = document.getElementById("qualityCanvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const [fx, fy, fw, fh] = bbox;

  // Draw clean bounding box
  ctx.strokeStyle = "#10b981"; // Emerald green
  ctx.lineWidth = Math.max(2, Math.round(canvas.width / 320));
  ctx.strokeRect(fx, fy, fw, fh);

  // Background tag for label
  const fontSize = Math.max(12, Math.round(canvas.width / 45));
  ctx.font = `600 ${fontSize}px 'Plus Jakarta Sans', sans-serif`;
  const text = "Face Detected";
  const textWidth = ctx.measureText(text).width;
  const tagHeight = fontSize + 8;
  const tagY = Math.max(tagHeight, fy) - tagHeight;

  ctx.fillStyle = "#10b981";
  ctx.fillRect(fx, tagY, textWidth + 12, tagHeight);

  // Label text
  ctx.fillStyle = "#ffffff";
  ctx.fillText(text, fx + 6, tagY + fontSize);
}

async function runQualityCheck() {
  if (!window.appState.qualityImg) {
    alert("กรุณาอัปโหลดรูปภาพ, ถ่ายภาพจากกล้อง, หรือใส่ URL ก่อนกดตรวจสอบครับ");
    return;
  }

  const btn = document.getElementById("btn-run-quality");
  const originalText = btn.innerHTML;
  btn.disabled = true;
  btn.innerHTML = `
    <svg class="animate-spin h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
      <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
      <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"></path>
    </svg>
    <span>กำลังวิเคราะห์และประมวลผล...</span>
  `;

  const cropFaceChecked = document.getElementById("opt-crop-face")?.checked || false;
  const cropType = document.getElementById("opt-crop-type")?.value || "bbox";
  const cropMargin = parseFloat(document.getElementById("opt-crop-margin")?.value || "0.20");
  const minFaceSize = parseInt(document.getElementById("opt-min-face-size")?.value || "112", 10);
  const extractEmbedding = document.getElementById("opt-extract-embedding")?.checked || true;

  const payload = {
    task_id: "job-" + Date.now(),
    module: "face",
    action: "check_quality",
    image_url: window.appState.qualityImg,
    options: {
      extract_embedding: extractEmbedding,
      crop_face: cropFaceChecked,
      crop_type: cropType,
      crop_margin: cropMargin,
      min_face_size: minFaceSize,
      pitch_min: 0.50,
      pitch_max: 1.65,
    }
  };

  try {
    const res = await fetch(getApiUrl("/api/v1/face/verification"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });

    const json = await res.json();
    document.getElementById("qualityJsonOut").innerText = JSON.stringify(json, null, 2);
    renderQualityResult(json, cropFaceChecked);
  } catch (err) {
    alert("เกิดข้อผิดพลาดในการเชื่อมต่อ API: " + err.message);
  } finally {
    btn.disabled = false;
    btn.innerHTML = originalText;
  }
}

function renderQualityResult(resp, cropRequested) {
  const badge = document.getElementById("qualityResultBadge");
  const container = document.getElementById("qualityResultSummary");
  badge.classList.remove("hidden");
  if (container) container.classList.remove("hidden");

  const success = resp.success && resp.data && resp.data.passed;
  const rawReason = resp.data ? resp.data.reason : resp.error;
  const friendlyReason = REASON_EXPLANATIONS[rawReason] || rawReason || "-";

  if (success) {
    badge.className = "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-300";
    badge.innerHTML = `<span class="w-2 h-2 rounded-full bg-emerald-500"></span><span>ผ่านเกณฑ์มาตรฐาน (PASSED)</span>`;
  } else {
    badge.className = "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-rose-100 text-rose-800 border border-rose-300";
    badge.innerHTML = `<span class="w-2 h-2 rounded-full bg-rose-500"></span><span>ไม่ผ่านเกณฑ์ (${rawReason})</span>`;
  }

  // Reason description
  const reasonEl = document.getElementById("metric-reason");
  if (reasonEl) reasonEl.innerText = friendlyReason;

  // Metrics
  const m = (resp.data && resp.data.metrics) ? resp.data.metrics : {};
  document.getElementById("metric-blur").innerText = (m.blur_score !== undefined) ? `${m.blur_score} ${m.blur_score >= 60 ? '✓' : '✗'}` : "-";
  document.getElementById("metric-roll").innerText = (m.roll_deg !== undefined) ? `${m.roll_deg}° ${m.roll_deg <= 15 ? '✓' : '✗'}` : "-";
  document.getElementById("metric-area").innerText = (m.area_ratio !== undefined) ? `${(m.area_ratio * 100).toFixed(1)}%` : "-";

  const details = document.getElementById("qualityExtraDetails");
  if (resp.data && resp.data.metrics) {
    details.classList.remove("hidden");
    document.getElementById("metric-yaw").innerText = (m.yaw_ratio !== undefined) ? `${m.yaw_ratio} (ขั้นต่ำ 0.60)` : "-";
    document.getElementById("metric-pitch").innerText = (m.pitch_ratio !== undefined) ? `${m.pitch_ratio} (เกณฑ์ 0.50 - 1.65)` : "-";
    document.getElementById("metric-bbox").innerText = m.bbox ? `[x:${m.bbox[0]}, y:${m.bbox[1]}, w:${m.bbox[2]}, h:${m.bbox[3]}]` : "-";
    document.getElementById("metric-embedding").innerText = resp.data.embedding ? "เวกเตอร์ 128 มิติพร้อมใช้งาน (L2 Normalized)" : "ไม่ได้สกัด";

    if (m.bbox) {
      drawFaceOverlay(m.bbox);
    }
  } else {
    details.classList.add("hidden");
  }

  // Handle Cropped Face Result
  const cropContainer = document.getElementById("croppedFaceContainer");
  const cropImg = document.getElementById("imgCroppedFace");
  const cropDownload = document.getElementById("btnDownloadCrop");
  const cropPreviewBox = document.getElementById("cropPreviewBox");
  const cropFailedNotice = document.getElementById("cropFailedNotice");
  const cropFailReason = document.getElementById("cropFailReason");

  if (cropRequested) {
    cropContainer.classList.remove("hidden");
    if (resp.data && resp.data.cropped_face) {
      cropPreviewBox.classList.remove("hidden");
      cropFailedNotice.classList.add("hidden");
      cropImg.src = resp.data.cropped_face;
      cropDownload.href = resp.data.cropped_face;
      cropDownload.classList.remove("hidden");
    } else {
      cropPreviewBox.classList.add("hidden");
      cropDownload.classList.add("hidden");
      cropFailedNotice.classList.remove("hidden");
      cropFailReason.innerText = friendlyReason;
    }
  } else {
    cropContainer.classList.add("hidden");
  }
}

