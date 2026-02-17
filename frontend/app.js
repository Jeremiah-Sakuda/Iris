/**
 * Iris — senior-facing companion view.
 * Sprint 2: WebSocket to /ws/session, PCM 16kHz capture, video frames (VIDF), audio playback, UI states.
 */
(function () {
  const pulseEl = document.getElementById('pulse');
  const statusEl = document.getElementById('status');
  const btnStart = document.getElementById('btn-start');
  const btnStop = document.getElementById('btn-stop');

  const VIDF_HEADER = new Uint8Array([0x56, 0x49, 0x44, 0x46]); // "VIDF"
  const CAPTURE_RATE = 16000;
  const PLAYBACK_RATE = 24000; // Gemini output
  const AUDIO_CHUNK_MS = 100;
  const VIDEO_FPS = 1;
  const WS_RECONNECT_MAX = 3;
  const WS_BACKOFF_MS = [1000, 2000, 4000];

  let stream = null;
  let audioContextIn = null;
  let audioContextOut = null;
  let processor = null;
  let source = null;
  let ws = null;
  let videoCanvas = null;
  let videoCtx = null;
  let videoInterval = null;
  let playbackQueue = [];
  let playbackScheduled = 0;
  let reconnectAttempt = 0;
  let sessionActive = false;

  function setState(state) {
    pulseEl.className = 'pulse ' + state;
    pulseEl.setAttribute('aria-live', 'polite');
    const labels = {
      listening: 'Iris is listening',
      speaking: 'Iris is speaking',
      thinking: 'Iris is thinking',
      connecting: 'Connecting…',
      reconnecting: 'Reconnecting…',
      idle: 'Tap Start to begin',
      error: 'Something went wrong'
    };
    statusEl.textContent = labels[state] || state;
  }

  function floatTo16BitPCM(float32Array) {
    const buffer = new ArrayBuffer(float32Array.length * 2);
    const view = new DataView(buffer);
    for (let i = 0; i < float32Array.length; i++) {
      const s = Math.max(-1, Math.min(1, float32Array[i]));
      view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    }
    return new Uint8Array(buffer);
  }

  function startAudioCapture(stream, onChunk) {
    const ctx = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: CAPTURE_RATE });
    audioContextIn = ctx;
    const input = ctx.createMediaStreamSource(stream);
    source = input;
    const bufferSize = 1600; // ~100ms at 16kHz (design doc)
    const processor = ctx.createScriptProcessor(bufferSize, 1, 1);
    processor.onaudioprocess = function (e) {
      if (!sessionActive || !ws || ws.readyState !== WebSocket.OPEN) return;
      const inputData = e.inputBuffer.getChannelData(0);
      const pcm = floatTo16BitPCM(inputData);
      ws.send(pcm.buffer);
    };
    input.connect(processor);
    processor.connect(ctx.destination);
    this.processor = processor;
  }

  function stopAudioCapture() {
    if (processor && source) {
      try {
        source.disconnect();
        processor.disconnect();
      } catch (e) {}
      processor = null;
      source = null;
    }
    if (audioContextIn) {
      audioContextIn.close().catch(function () {});
      audioContextIn = null;
    }
  }

  function startVideoCapture(mediaStream) {
    const video = document.createElement('video');
    video.srcObject = mediaStream;
    video.muted = true;
    video.playsInline = true;
    video.play().catch(function () {});
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 480;
    videoCanvas = canvas;
    videoCtx = canvas.getContext('2d');
    videoInterval = setInterval(function () {
      if (!sessionActive || !ws || ws.readyState !== WebSocket.OPEN) return;
      if (video.readyState < 2) return;
      videoCtx.drawImage(video, 0, 0, 640, 480);
      canvas.toBlob(function (blob) {
        if (!blob || !sessionActive || !ws || ws.readyState !== WebSocket.OPEN) return;
        const reader = new FileReader();
        reader.onload = function () {
          const jpeg = new Uint8Array(reader.result);
          const payload = new Uint8Array(VIDF_HEADER.length + jpeg.length);
          payload.set(VIDF_HEADER, 0);
          payload.set(jpeg, VIDF_HEADER.length);
          ws.send(payload.buffer);
        };
        reader.readAsArrayBuffer(blob);
      }, 'image/jpeg', 0.8);
    }, 1000 / VIDEO_FPS);
  }

  function stopVideoCapture() {
    if (videoInterval) {
      clearInterval(videoInterval);
      videoInterval = null;
    }
    videoCanvas = null;
    videoCtx = null;
  }

  function schedulePlayback(chunk) {
    if (!audioContextOut) return;
    const numSamples = chunk.length / 2;
    const buffer = audioContextOut.createBuffer(1, numSamples, PLAYBACK_RATE);
    const channel = buffer.getChannelData(0);
    const view = new DataView(chunk.buffer, chunk.byteOffset, chunk.byteLength);
    for (let i = 0; i < numSamples; i++) {
      channel[i] = view.getInt16(i * 2, true) / 32768;
    }
    const startTime = Math.max(audioContextOut.currentTime, playbackScheduled);
    const source = audioContextOut.createBufferSource();
    source.buffer = buffer;
    source.connect(audioContextOut.destination);
    source.start(startTime);
    playbackScheduled = startTime + buffer.duration;
  }

  function openWebSocket(mediaStream) {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = protocol + '//' + window.location.host + '/ws/session';
    const socket = new WebSocket(url);
    ws = socket;

    socket.onopen = function () {
      reconnectAttempt = 0;
      socket.send(JSON.stringify({ type: 'session_start', user_id: 'default', token: '' }));
      startAudioCapture(mediaStream);
      if (mediaStream.getVideoTracks().length) startVideoCapture(mediaStream);
      setState('listening');
    };

    socket.onmessage = function (event) {
      if (typeof event.data === 'string') {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === 'state' && msg.state) setState(msg.state);
          if (msg.type === 'error') {
            setState('error');
            statusEl.textContent = msg.message || 'Something went wrong';
          }
        } catch (e) {}
        return;
      }
      if (event.data instanceof ArrayBuffer) {
        if (!audioContextOut) {
          audioContextOut = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: PLAYBACK_RATE });
        }
        schedulePlayback(new Uint8Array(event.data));
      } else if (event.data instanceof Blob) {
        event.data.arrayBuffer().then(function (buf) {
          if (!audioContextOut) {
            audioContextOut = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: PLAYBACK_RATE });
          }
          schedulePlayback(new Uint8Array(buf));
        });
      }
    };

    socket.onclose = function () {
      if (sessionActive && reconnectAttempt < WS_RECONNECT_MAX) {
        setState('reconnecting');
        const delay = WS_BACKOFF_MS[reconnectAttempt] || 4000;
        reconnectAttempt++;
        setTimeout(function () {
          openWebSocket(mediaStream);
        }, delay);
      } else {
        stopAudioCapture();
        stopVideoCapture();
        ws = null;
        if (sessionActive) {
          setState('idle');
          statusEl.textContent = 'Tap Start to begin';
          btnStart.disabled = false;
          btnStop.disabled = true;
        }
      }
    };

    socket.onerror = function () {};
  }

  async function requestMedia() {
    if (stream) return stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          sampleRate: { ideal: CAPTURE_RATE }
        },
        video: {
          width: { ideal: 640 },
          height: { ideal: 480 },
          facingMode: 'environment'
        }
      });
      return stream;
    } catch (err) {
      statusEl.textContent = 'Could not access camera or microphone. Please allow permissions.';
      console.error('getUserMedia error:', err);
      return null;
    }
  }

  function releaseMedia() {
    sessionActive = false;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'session_end' }));
      ws.close();
    }
    ws = null;
    stopAudioCapture();
    stopVideoCapture();
    if (stream) {
      stream.getTracks().forEach(function (t) { t.stop(); });
      stream = null;
    }
    if (audioContextOut) {
      audioContextOut.close().catch(function () {});
      audioContextOut = null;
    }
    playbackQueue = [];
    playbackScheduled = 0;
    reconnectAttempt = WS_RECONNECT_MAX;
  }

  btnStart.addEventListener('click', async function () {
    btnStart.disabled = true;
    setState('connecting');
    const mediaStream = await requestMedia();
    if (!mediaStream) {
      btnStart.disabled = false;
      return;
    }
    sessionActive = true;
    btnStop.disabled = false;
    openWebSocket(mediaStream);
  });

  btnStop.addEventListener('click', function () {
    btnStop.disabled = true;
    btnStart.disabled = false;
    releaseMedia();
    setState('idle');
    statusEl.textContent = 'Tap Start to begin';
  });

  setState('idle');
})();
