'use strict';

// ── DOM ──────────────────────────────────────────────────────────
const recordBtn       = document.getElementById('recordBtn');
const recordIcon      = document.getElementById('recordIcon');
const stopBtn         = document.getElementById('stopBtn');
const playBtn         = document.getElementById('playBtn');
const timerText       = document.getElementById('timerText');
const timerLabel      = document.getElementById('timerLabel');
const micStatus       = document.getElementById('micStatus');
const statusLabel     = micStatus.querySelector('.status-label');
const volumeBar       = document.getElementById('volumeBar');
const volumeValue     = document.getElementById('volumeValue');
const recordingsList  = document.getElementById('recordingsList');
const recordingsCount = document.getElementById('recordingsCount');
const emptyState      = document.getElementById('emptyState');
const canvas          = document.getElementById('visualizerCanvas');
const recorderSection = document.querySelector('.recorder-section');
const toast           = document.getElementById('toast');
const toastMessage    = document.getElementById('toastMessage');
const formatModal     = document.getElementById('formatModal');
const saveMp3Btn      = document.getElementById('saveMp3Btn');
const saveWavBtn      = document.getElementById('saveWavBtn');
const formatCancelBtn = document.getElementById('formatCancelBtn');

// ── State machine ─────────────────────────────────────────────────
// States: 'idle' | 'recording' | 'stopped'
let appState = 'idle';

let mediaRecorder  = null;
let audioChunks    = [];
let stream         = null;
let audioCtx       = null;
let analyser       = null;
let dataArray      = null;

// Timer
let timerStart = 0;
let timerElapsed = 0;
let timerRaf = null;

// Single render loop
let renderRaf = null;

// Recordings list
let recordings = [];
let recCounter = 1;
let currentAudio  = null;
let currentPlayEl = null;

// ── Canvas ────────────────────────────────────────────────────────
const ctx2d = canvas.getContext('2d');
let canvasW = 0, canvasH = 0;

function resizeCanvas() {
  const rect = canvas.getBoundingClientRect();
  const dpr  = window.devicePixelRatio || 1;
  canvasW = rect.width  || 480;
  canvasH = rect.height || 88;
  canvas.width  = Math.round(canvasW * dpr);
  canvas.height = Math.round(canvasH * dpr);
  ctx2d.setTransform(1, 0, 0, 1, 0, 0); // transform 리셋
  ctx2d.scale(dpr, dpr);
}
// DOM 완전 렌더 후 초기화 (width=0 버그 방지)
if (document.readyState === 'complete') {
  resizeCanvas();
} else {
  window.addEventListener('load', resizeCanvas);
}
window.addEventListener('resize', resizeCanvas);

// ── Single render loop ────────────────────────────────────────────
function renderFrame(ts) {
  if (appState === 'recording' && analyser && dataArray) {
    analyser.getByteFrequencyData(dataArray);
    drawBars(dataArray);
    updateVolume(dataArray);
  } else if (appState === 'idle') {
    drawIdle(ts);
    resetVolumeMeter();
  } else {
    // stopped: draw flat idle
    drawIdle(ts);
  }
  renderRaf = requestAnimationFrame(renderFrame);
}

function startRenderLoop() {
  if (renderRaf) cancelAnimationFrame(renderRaf);
  renderRaf = requestAnimationFrame(renderFrame);
}

// ── Visualizer drawings ───────────────────────────────────────────
function drawBars(data) {
  ctx2d.clearRect(0, 0, canvasW, canvasH);
  const barCount = 56;
  const totalW   = canvasW;
  const barW     = 2.5;
  const spacing  = (totalW - barCount * barW) / (barCount + 1);
  const step     = Math.floor(data.length / barCount);

  const grad = ctx2d.createLinearGradient(0, 0, totalW, 0);
  grad.addColorStop(0, '#7c3aed');
  grad.addColorStop(1, '#db2777');

  ctx2d.fillStyle = grad;
  for (let i = 0; i < barCount; i++) {
    const v    = (data[i * step] || 0) / 255;
    const barH = Math.max(3, v * (canvasH - 8));
    const x    = spacing + i * (barW + spacing);
    const y    = (canvasH - barH) / 2;
    ctx2d.globalAlpha = 0.25 + v * 0.75;
    ctx2d.beginPath();
    ctx2d.roundRect(x, y, barW, barH, 1.5);
    ctx2d.fill();
  }
  ctx2d.globalAlpha = 1;
}

function drawIdle(ts) {
  ctx2d.clearRect(0, 0, canvasW, canvasH);
  const barCount = 48;
  const barW     = 2;
  const spacing  = (canvasW - barCount * barW) / (barCount + 1);
  const t        = ts / 1200;

  ctx2d.fillStyle = '#7c3aed';
  for (let i = 0; i < barCount; i++) {
    const wave  = Math.sin(t + i * 0.38) * 0.5 + 0.5;
    const barH  = 3 + wave * 9;
    const x     = spacing + i * (barW + spacing);
    const y     = (canvasH - barH) / 2;
    ctx2d.globalAlpha = 0.12 + wave * 0.13;
    ctx2d.beginPath();
    ctx2d.roundRect(x, y, barW, barH, 1);
    ctx2d.fill();
  }
  ctx2d.globalAlpha = 1;
}

// ── Volume meter ──────────────────────────────────────────────────
function updateVolume(data) {
  let sum = 0;
  for (let i = 0; i < data.length; i++) sum += data[i];
  const avg     = sum / data.length;
  const percent = Math.min(100, (avg / 128) * 120);
  const db      = avg > 1 ? Math.round(20 * Math.log10(avg / 128)) : null;
  volumeBar.style.width   = percent + '%';
  volumeValue.textContent = db !== null ? `${db} dB` : '-∞ dB';
}

function resetVolumeMeter() {
  volumeBar.style.width   = '0%';
  volumeValue.textContent = '0 dB';
}

// ── Timer (rAF-based — no setInterval jitter) ─────────────────────
function timerTick() {
  const elapsed = timerElapsed + (performance.now() - timerStart);
  timerText.textContent = formatTime(elapsed);
  timerRaf = requestAnimationFrame(timerTick);
}

function startTimer() {
  timerStart = performance.now();
  if (timerRaf) cancelAnimationFrame(timerRaf);
  timerRaf = requestAnimationFrame(timerTick);
}

function pauseTimer() {
  timerElapsed += performance.now() - timerStart;
  if (timerRaf) { cancelAnimationFrame(timerRaf); timerRaf = null; }
}

function resetTimer() {
  if (timerRaf) { cancelAnimationFrame(timerRaf); timerRaf = null; }
  timerElapsed = 0;
  timerText.textContent = '00:00.00';
}

function snapTimer() {
  // freeze at current elapsed (after stop)
  const elapsed = timerElapsed;
  if (timerRaf) { cancelAnimationFrame(timerRaf); timerRaf = null; }
  timerText.textContent = formatTime(elapsed);
  return elapsed;
}

function formatTime(ms) {
  const totalCs = Math.floor(ms / 10);
  const cs  = totalCs % 100;
  const sec = Math.floor(totalCs / 100) % 60;
  const min = Math.floor(totalCs / 6000);
  return `${pad(min)}:${pad(sec)}.${pad(cs)}`;
}

function pad(n) { return String(n).padStart(2, '0'); }

// ── UI helpers ────────────────────────────────────────────────────
function setStatus(state, label) {
  micStatus.className = `mic-status ${state}`;
  statusLabel.textContent = label;
}

function setRecordingUI(on) {
  recordIcon.classList.toggle('recording', on);
  recorderSection.classList.toggle('active', on);
  timerText.classList.toggle('recording', on);
  stopBtn.disabled  = !on;
  playBtn.disabled  = recordings.length === 0;
  timerLabel.textContent = on ? '녹음 중' : (appState === 'stopped' ? '완료됨' : '녹음 준비');
}

// ── Microphone ────────────────────────────────────────────────────
async function getMic() {
  if (stream && stream.active) return stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        sampleRate: 44100,
        channelCount: { ideal: 1 }
      }
    });
    return stream;
  } catch (e) {
    console.error('[Recoding] 마이크 오류:', e.name, e.message);
    if (e.name === 'NotAllowedError') {
      showToast('마이크 권한이 거부됐습니다. 시스템 환경설정 > 개인 정보 및 보안 > 마이크에서 Recoding을 허용해주세요.');
    } else if (e.name === 'NotFoundError') {
      showToast('마이크를 찾을 수 없습니다. 마이크가 연결되어 있는지 확인해주세요.');
    } else {
      showToast(`마이크 접근 오류: ${e.message}`);
    }
    return null;
  }
}

function setupAnalyser(s) {
  if (audioCtx) { try { audioCtx.close(); } catch(_){} }
  audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  const src = audioCtx.createMediaStreamSource(s);
  analyser  = audioCtx.createAnalyser();
  analyser.fftSize = 256;
  analyser.smoothingTimeConstant = 0.75;
  src.connect(analyser);
  dataArray = new Uint8Array(analyser.frequencyBinCount);
}

function teardownAnalyser() {
  if (audioCtx) {
    try { audioCtx.close(); } catch(_) {}
    audioCtx = null;
  }
  analyser  = null;
  dataArray = null;
}

// ── Record button ─────────────────────────────────────────────────
recordBtn.addEventListener('click', async () => {
  if (appState === 'recording') {
    // Toggle: stop recording
    doStop();
  } else {
    // Start recording
    doStart();
  }
});

stopBtn.addEventListener('click', () => {
  if (appState === 'recording') doStop();
});

async function doStart() {
  const s = await getMic();
  if (!s) return;

  audioChunks = [];
  setupAnalyser(s);

  const mimeType = pickMime();
  try {
    mediaRecorder = new MediaRecorder(s, mimeType ? { mimeType } : {});
  } catch (e) {
    mediaRecorder = new MediaRecorder(s);
  }

  mediaRecorder.addEventListener('dataavailable', e => {
    if (e.data && e.data.size > 0) audioChunks.push(e.data);
  });

  mediaRecorder.addEventListener('stop', onStop);

  mediaRecorder.addEventListener('error', err => {
    console.error('MediaRecorder error:', err);
    showToast('녹음 중 오류가 발생했습니다.');
    forceReset();
  });

  // Collect data every 250ms for reliability
  mediaRecorder.start(250);
  appState = 'recording';

  // Reset timer for new recording
  timerElapsed = 0;
  startTimer();
  setRecordingUI(true);
  setStatus('recording', '녹음 중');
}

function doStop() {
  if (appState !== 'recording') return;
  if (!mediaRecorder || mediaRecorder.state === 'inactive') {
    forceReset();
    return;
  }
  // Request final chunk then stop
  try {
    mediaRecorder.requestData();
  } catch (_) {}
  setTimeout(() => {
    try {
      if (mediaRecorder && mediaRecorder.state !== 'inactive') {
        mediaRecorder.stop();
      }
    } catch (e) {
      console.error('Stop error:', e);
      forceReset();
    }
  }, 80); // small delay so requestData can flush
}

function onStop() {
  const duration = snapTimer();
  appState = 'stopped';

  const mime = pickMime();
  const blob = new Blob(audioChunks, { type: mime || 'audio/webm' });
  const url  = URL.createObjectURL(blob);
  const name = `녹음 ${recCounter++}`;
  const rec  = { id: Date.now(), name, blob, url, duration, date: new Date(), mime };
  recordings.unshift(rec);

  teardownAnalyser();
  setRecordingUI(false);
  setStatus('ready', '준비됨');
  timerLabel.textContent = '완료됨';

  renderRecording(rec);
  updateCount();
  showToast(`"${name}" 저장 완료!`);
}

function forceReset() {
  appState = 'stopped';
  teardownAnalyser();
  snapTimer();
  setRecordingUI(false);
  setStatus('ready', '준비됨');
}

// ── Play last (main play button) ──────────────────────────────────
playBtn.addEventListener('click', () => {
  if (recordings.length === 0) return;
  const btn = document.querySelector(`[data-play-id="${recordings[0].id}"]`);
  if (btn) btn.click();
});

// ── Playback ──────────────────────────────────────────────────────
function playRec(rec, btn) {
  if (currentAudio) {
    currentAudio.pause();
    currentAudio.currentTime = 0;
    if (currentPlayEl) {
      currentPlayEl.classList.remove('playing');
      currentPlayEl.innerHTML = svgPlay();
    }
    if (String(currentAudio._recId) === String(rec.id)) {
      currentAudio = null; currentPlayEl = null;
      return;
    }
  }

  const audio   = new Audio(rec.url);
  audio._recId  = rec.id;
  currentAudio  = audio;
  currentPlayEl = btn;
  btn.classList.add('playing');
  btn.innerHTML = svgPause();

  audio.play().catch(() => showToast('재생 중 오류가 발생했습니다.'));

  const done = () => {
    btn.classList.remove('playing');
    btn.innerHTML = svgPlay();
    if (currentAudio === audio) { currentAudio = null; currentPlayEl = null; }
  };
  audio.addEventListener('ended', done);
  audio.addEventListener('error', done);
}

// ── Render recording item ─────────────────────────────────────────
function renderRecording(rec) {
  if (emptyState.parentNode === recordingsList) emptyState.remove();

  const item = document.createElement('div');
  item.className  = 'recording-item';
  item.dataset.id = rec.id;

  item.innerHTML = `
    <div class="recording-thumb">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 10c0 3.866 3.134 7 7 7s7-3.134 7-7"/><line x1="12" y1="17" x2="12" y2="21"/></svg>
    </div>
    <div class="recording-info">
      <div class="recording-name">${esc(rec.name)}</div>
      <div class="recording-meta">
        <span>${formatTime(rec.duration)}</span>
        <span class="recording-meta-dot"></span>
        <span>${relativeDate(rec.date)}</span>
      </div>
    </div>
    <div class="recording-actions">
      <button class="action-btn" data-play-id="${rec.id}" title="재생/일시정지">${svgPlay()}</button>
      <button class="action-btn" data-dl-id="${rec.id}" title="다운로드">${svgDown()}</button>
      <button class="action-btn delete" data-del-id="${rec.id}" title="삭제">${svgDel()}</button>
    </div>`;

  recordingsList.insertBefore(item, recordingsList.firstChild);

  item.querySelector('[data-play-id]').addEventListener('click', e => playRec(rec, e.currentTarget));
  item.querySelector('[data-dl-id]').addEventListener('click', () => openFormatModal(rec));
  item.querySelector('[data-del-id]').addEventListener('click', () => deleteRec(rec.id, item));
}

function updateCount() {
  recordingsCount.textContent = `${recordings.length}개`;
  playBtn.disabled = recordings.length === 0;
}

// ── Format Save Modal ──────────────────────────────────────────────
let pendingDownloadRec = null;

function openFormatModal(rec) {
  pendingDownloadRec = rec;
  formatModal.classList.add('visible');
}

function closeFormatModal() {
  formatModal.classList.remove('visible');
  pendingDownloadRec = null;
}

formatCancelBtn.addEventListener('click', closeFormatModal);
formatModal.addEventListener('click', (e) => {
  if (e.target === formatModal) closeFormatModal();
});

saveMp3Btn.addEventListener('click', async () => {
  if (!pendingDownloadRec) return;
  const rec = pendingDownloadRec;
  closeFormatModal();
  showToast('"완료되면 자동으로 다운로드됩니다…');
  try {
    const mp3Blob = await convertToMp3(rec.blob);
    triggerDownload(mp3Blob, `${rec.name}.mp3`);
    showToast(`"${rec.name}.mp3" 다운로드 완료!`);
  } catch (e) {
    console.error('MP3 변환 오류:', e);
    showToast('MP3 변환 중 오류가 발생했습니다.');
  }
});

saveWavBtn.addEventListener('click', async () => {
  if (!pendingDownloadRec) return;
  const rec = pendingDownloadRec;
  closeFormatModal();
  showToast('"완료되면 자동으로 다운로드됩니다…');
  try {
    const wavBlob = await convertToWav(rec.blob);
    triggerDownload(wavBlob, `${rec.name}.wav`);
    showToast(`"${rec.name}.wav" 다운로드 완료!`);
  } catch (e) {
    console.error('WAV 변환 오류:', e);
    showToast('WAV 변환 중 오류가 발생했습니다.');
  }
});

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

// ── WAV 변환 (순수 JS) ────────────────────────────────────────────
async function convertToWav(blob) {
  const arrayBuffer = await blob.arrayBuffer();
  const tmpCtx = new (window.AudioContext || window.webkitAudioContext)();
  const audioBuffer = await tmpCtx.decodeAudioData(arrayBuffer);
  tmpCtx.close();

  const numChannels = audioBuffer.numberOfChannels;
  const sampleRate  = audioBuffer.sampleRate;
  const length      = audioBuffer.length;
  const bitDepth    = 16;
  const bytesPerSample = bitDepth / 8;
  const blockAlign  = numChannels * bytesPerSample;
  const dataLength  = length * numChannels * bytesPerSample;
  const bufLen      = 44 + dataLength;

  const ab   = new ArrayBuffer(bufLen);
  const view = new DataView(ab);

  function writeStr(off, str) {
    for (let i = 0; i < str.length; i++) view.setUint8(off + i, str.charCodeAt(i));
  }

  writeStr(0,  'RIFF');
  view.setUint32(4,  bufLen - 8, true);
  writeStr(8,  'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);           // chunk size
  view.setUint16(20, 1, true);            // PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitDepth, true);
  writeStr(36, 'data');
  view.setUint32(40, dataLength, true);

  let offset = 44;
  for (let i = 0; i < length; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const s = audioBuffer.getChannelData(ch)[i];
      const sample = Math.max(-1, Math.min(1, s));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7FFF, true);
      offset += 2;
    }
  }

  return new Blob([ab], { type: 'audio/wav' });
}

// ── MP3 변환 (lamejs) ───────────────────────────────────────────
async function convertToMp3(blob) {
  if (typeof lamejs === 'undefined') throw new Error('lamejs가 로드되지 않았습니다.');

  const arrayBuffer = await blob.arrayBuffer();
  const tmpCtx = new (window.AudioContext || window.webkitAudioContext)();
  const audioBuffer = await tmpCtx.decodeAudioData(arrayBuffer);
  tmpCtx.close();

  const sampleRate = audioBuffer.sampleRate;
  const numChannels = audioBuffer.numberOfChannels;
  const bitrate = 128;

  // Mono or Stereo
  const mp3enc = new lamejs.Mp3Encoder(numChannels > 1 ? 2 : 1, sampleRate, bitrate);
  const blockSize = 1152;
  const mp3Data = [];

  const left  = audioBuffer.getChannelData(0);
  const right = numChannels > 1 ? audioBuffer.getChannelData(1) : null;

  const toInt16 = (f) => {
    const s = Math.max(-1, Math.min(1, f));
    return s < 0 ? s * 0x8000 : s * 0x7FFF;
  };

  for (let i = 0; i < left.length; i += blockSize) {
    const chunk = left.subarray(i, i + blockSize);
    const lBuf  = new Int16Array(chunk.length);
    for (let j = 0; j < chunk.length; j++) lBuf[j] = toInt16(chunk[j]);

    let mp3buf;
    if (right) {
      const rChunk = right.subarray(i, i + blockSize);
      const rBuf   = new Int16Array(rChunk.length);
      for (let j = 0; j < rChunk.length; j++) rBuf[j] = toInt16(rChunk[j]);
      mp3buf = mp3enc.encodeBuffer(lBuf, rBuf);
    } else {
      mp3buf = mp3enc.encodeBuffer(lBuf);
    }
    if (mp3buf.length > 0) mp3Data.push(mp3buf);
  }

  const flushed = mp3enc.flush();
  if (flushed.length > 0) mp3Data.push(flushed);

  return new Blob(mp3Data, { type: 'audio/mpeg' });
}

// ── Delete ────────────────────────────────────────────────────────
function deleteRec(id, item) {
  if (currentAudio && String(currentAudio._recId) === String(id)) {
    currentAudio.pause();
    currentAudio = null; currentPlayEl = null;
  }
  const idx = recordings.findIndex(r => r.id === id);
  if (idx !== -1) { URL.revokeObjectURL(recordings[idx].url); recordings.splice(idx, 1); }
  item.style.cssText = 'opacity:0;transform:translateX(16px);transition:all 0.25s ease';
  setTimeout(() => {
    item.remove();
    updateCount();
    if (recordings.length === 0) {
      recordingsList.appendChild(emptyState);
      resetTimer();
      timerLabel.textContent = '녹음 준비';
      appState = 'idle';
    }
  }, 260);
}

// ── Helpers ───────────────────────────────────────────────────────
function pickMime() {
  const types = ['audio/webm;codecs=opus','audio/webm','audio/ogg;codecs=opus','audio/mp4'];
  return types.find(t => { try { return MediaRecorder.isTypeSupported(t); } catch(_){ return false; } }) || '';
}

function relativeDate(d) {
  const diff  = Date.now() - d;
  const mins  = Math.floor(diff / 60000);
  if (mins < 1)   return '방금 전';
  if (mins < 60)  return `${mins}분 전`;
  const hrs = Math.floor(diff / 3600000);
  if (hrs  < 24)  return `${hrs}시간 전`;
  return d.toLocaleDateString('ko-KR', { month: 'short', day: 'numeric' });
}

function esc(s) {
  const d = document.createElement('div');
  d.appendChild(document.createTextNode(s));
  return d.innerHTML;
}

// ── SVG icons ─────────────────────────────────────────────────────
const svgPlay = () => `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>`;
const svgPause = () => `<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>`;
const svgDown = () => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>`;
const svgDel = () => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 011-1h4a1 1 0 011 1v2"/></svg>`;

// ── Toast ─────────────────────────────────────────────────────────
let toastTimer = null;
function showToast(msg) {
  toastMessage.textContent = msg;
  toast.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('visible'), 2800);
}

// ── Init ──────────────────────────────────────────────────────────
setStatus('ready', '준비됨');
startRenderLoop();
