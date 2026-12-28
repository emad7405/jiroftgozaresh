Self-hosted Persian TTS assets (Piper fa_IR gyro/amir, onnxruntime-web 1.27, piper-wasm, lamejs) live in Cloudflare KV under tts:<file>#<part> with index ttsidx:<file>, served by the Worker at /tts/.
piper.js is @mintplex-labs/piper-tts-web 1.0.5 with HF_BASE -> /tts/m and onnxruntime import -> ./ort.wasm.min.mjs.
