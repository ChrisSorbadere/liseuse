// Worker de synthèse vocale (Piper via ONNX Runtime Web).
import { TtsSession } from '@mintplex-labs/piper-tts-web';

let session = null;
let currentVoice = null;

async function init(voiceId) {
  if (session && currentVoice === voiceId) return;
  TtsSession._instance = null; // la lib garde un singleton : on force un nouveau modèle
  const base = new URL('../vendor/', self.location.href).href;
  session = await TtsSession.create({
    voiceId,
    wasmPaths: {
      onnxWasm: base,
      piperData: base + 'piper_phonemize.data',
      piperWasm: base + 'piper_phonemize.wasm',
    },
    progress: (p) => {
      if (p.url && p.url.startsWith('tts://')) return;
      postMessage({ type: 'progress', loaded: p.loaded, total: p.total });
    },
  });
  currentVoice = voiceId;
}

self.onmessage = async (e) => {
  const m = e.data;
  try {
    if (m.type === 'init') {
      const t0 = performance.now();
      await init(m.voiceId);
      postMessage({ type: 'ready', voiceId: m.voiceId, ms: performance.now() - t0 });
    } else if (m.type === 'speak') {
      await init(m.voiceId);
      const t0 = performance.now();
      const blob = await session.predict(m.text);
      const ms = performance.now() - t0;
      const head = new DataView(await blob.slice(0, 44).arrayBuffer());
      const rate = head.getUint32(24, true);
      const duration = (blob.size - 44) / 2 / rate; // WAV 16 bits mono
      postMessage({ type: 'audio', id: m.id, blob, ms, duration });
    }
  } catch (err) {
    postMessage({ type: 'error', id: m.id, message: String(err && err.message || err) });
  }
};
