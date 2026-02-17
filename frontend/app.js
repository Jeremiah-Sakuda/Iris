/**
 * Iris — senior-facing companion view.
 * Sprint 1: getUserMedia (camera + mic) and UI state.
 * Sprint 2: WebSocket to /ws/session, audio capture/playback.
 */
(function () {
  const pulseEl = document.getElementById('pulse');
  const statusEl = document.getElementById('status');
  const btnStart = document.getElementById('btn-start');
  const btnStop = document.getElementById('btn-stop');

  let stream = null;
  let mediaReady = false;

  function setState(state) {
    pulseEl.className = 'pulse ' + state;
    pulseEl.setAttribute('aria-live', 'polite');
    const labels = {
      listening: 'Iris is listening',
      speaking: 'Iris is speaking',
      thinking: 'Iris is thinking',
      idle: 'Tap Start to begin'
    };
    statusEl.textContent = labels[state] || state;
  }

  async function requestMedia() {
    if (stream) return stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          sampleRate: 16000
        },
        video: {
          width: { ideal: 640 },
          height: { ideal: 480 },
          facingMode: 'environment'
        }
      });
      mediaReady = true;
      return stream;
    } catch (err) {
      statusEl.textContent = 'Could not access camera or microphone. Please allow permissions.';
      console.error('getUserMedia error:', err);
      return null;
    }
  }

  function releaseMedia() {
    if (stream) {
      stream.getTracks().forEach(function (t) { t.stop(); });
      stream = null;
    }
    mediaReady = false;
  }

  btnStart.addEventListener('click', async function () {
    btnStart.disabled = true;
    statusEl.textContent = 'Connecting…';
    const s = await requestMedia();
    if (!s) {
      btnStart.disabled = false;
      return;
    }
    setState('listening');
    btnStop.disabled = false;
    // Sprint 2: open WebSocket to /ws/session and stream audio/video
  });

  btnStop.addEventListener('click', function () {
    btnStop.disabled = true;
    btnStart.disabled = false;
    releaseMedia();
    setState('idle');
    statusEl.textContent = 'Tap Start to begin';
    // Sprint 2: send session_end and close WebSocket
  });

  setState('idle');
})();
