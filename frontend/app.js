/**
 * Iris — senior-facing companion view.
 * Sprint 2: WebSocket to /ws/session, PCM 16kHz capture, video frames (VIDF), audio playback, UI states.
 */
(function () {
  var pulseEl = document.getElementById('pulse');
  var statusEl = document.getElementById('status');
  var btnStart = document.getElementById('btn-start');
  var btnStop = document.getElementById('btn-stop');

  var VIDF_HEADER = new Uint8Array([0x56, 0x49, 0x44, 0x46]); // "VIDF"
  var CAPTURE_RATE = 16000;
  var PLAYBACK_RATE = 24000; // Gemini output
  var VIDEO_FPS = 1;
  var WS_RECONNECT_MAX = 3;
  var WS_BACKOFF_MS = [1000, 2000, 4000];

  var stream = null;
  var audioContextIn = null;
  var audioContextOut = null;
  var workletNode = null;
  var sourceNode = null;
  var ws = null;
  var videoCanvas = null;
  var videoCtx = null;
  var videoInterval = null;
  var playbackScheduled = 0;
  var reconnectAttempt = 0;
  var sessionActive = false;

  function setState(state) {
    pulseEl.className = 'pulse ' + state;
    pulseEl.setAttribute('aria-live', 'polite');
    var labels = {
      listening: 'Iris is listening',
      speaking: 'Iris is speaking',
      thinking: 'Iris is thinking',
      connecting: 'Connecting\u2026',
      reconnecting: 'Reconnecting\u2026',
      idle: 'Tap Start to begin',
      error: 'Something went wrong'
    };
    statusEl.textContent = labels[state] || state;
  }

  async function startAudioCapture(mediaStream) {
    var ctx = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: CAPTURE_RATE });
    audioContextIn = ctx;

    await ctx.audioWorklet.addModule('/static/audio-processor.js');

    var input = ctx.createMediaStreamSource(mediaStream);
    sourceNode = input;

    var node = new AudioWorkletNode(ctx, 'pcm-capture-processor');
    workletNode = node;

    node.port.onmessage = function (e) {
      if (!sessionActive || !ws || ws.readyState !== WebSocket.OPEN) return;
      ws.send(e.data.buffer);
    };

    input.connect(node);
    node.connect(ctx.destination);
  }

  function stopAudioCapture() {
    if (sourceNode) {
      try { sourceNode.disconnect(); } catch (e) {}
      sourceNode = null;
    }
    if (workletNode) {
      try { workletNode.disconnect(); } catch (e) {}
      workletNode = null;
    }
    if (audioContextIn) {
      audioContextIn.close().catch(function () {});
      audioContextIn = null;
    }
  }

  function startVideoCapture(mediaStream) {
    var video = document.createElement('video');
    video.srcObject = mediaStream;
    video.muted = true;
    video.playsInline = true;
    video.play().catch(function () {});
    var canvas = document.createElement('canvas');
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
        var reader = new FileReader();
        reader.onload = function () {
          var jpeg = new Uint8Array(reader.result);
          var payload = new Uint8Array(VIDF_HEADER.length + jpeg.length);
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
    var numSamples = chunk.length / 2;
    var buffer = audioContextOut.createBuffer(1, numSamples, PLAYBACK_RATE);
    var channel = buffer.getChannelData(0);
    var view = new DataView(chunk.buffer, chunk.byteOffset, chunk.byteLength);
    for (var i = 0; i < numSamples; i++) {
      channel[i] = view.getInt16(i * 2, true) / 32768;
    }
    var startTime = Math.max(audioContextOut.currentTime, playbackScheduled);
    var src = audioContextOut.createBufferSource();
    src.buffer = buffer;
    src.connect(audioContextOut.destination);
    src.start(startTime);
    playbackScheduled = startTime + buffer.duration;
  }

  function openWebSocket(mediaStream) {
    var protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    var url = protocol + '//' + window.location.host + '/ws/session';
    var socket = new WebSocket(url);
    ws = socket;

    socket.onopen = function () {
      reconnectAttempt = 0;
      socket.send(JSON.stringify({ type: 'session_start', user_id: 'default', token: '' }));
      // Stop any prior audio/video before restarting (handles reconnect case)
      stopAudioCapture();
      stopVideoCapture();
      startAudioCapture(mediaStream);
      if (mediaStream.getVideoTracks().length) startVideoCapture(mediaStream);
      setState('listening');
    };

    socket.onmessage = function (event) {
      if (typeof event.data === 'string') {
        try {
          var msg = JSON.parse(event.data);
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
        var delay = WS_BACKOFF_MS[reconnectAttempt] || 4000;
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
    playbackScheduled = 0;
    reconnectAttempt = WS_RECONNECT_MAX;
  }

  btnStart.addEventListener('click', async function () {
    btnStart.disabled = true;
    setState('connecting');
    var mediaStream = await requestMedia();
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
