const { getAudioBase64 } = require("google-tts-api");

const MAX_CHUNK = 190;

// Разбиваем текст на куски <= 190 символов (лимит Google TTS), по предложениям/словам.
function chunkText(text) {
  const words = text.split(/\s+/);
  const chunks = [];
  let cur = "";
  for (const w of words) {
    if ((cur + " " + w).trim().length > MAX_CHUNK) {
      if (cur) chunks.push(cur.trim());
      cur = w;
    } else {
      cur = (cur + " " + w).trim();
    }
  }
  if (cur) chunks.push(cur.trim());
  return chunks.filter(Boolean);
}

async function synthesize(text, lang = "ru") {
  const chunks = chunkText(text);
  const buffers = [];
  for (const chunk of chunks) {
    const b64 = await getAudioBase64(chunk, { lang, slow: false, timeout: 15000 });
    buffers.push(Buffer.from(b64, "base64"));
  }
  return Buffer.concat(buffers); // mp3
}

module.exports = { synthesize, chunkText };
