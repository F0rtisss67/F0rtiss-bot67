// Ключевые слова -> файл эффекта в sfx/
const EFFECTS = {
  fart: "fart",
  пердеж: "fart",
  перд: "fart",
  пук: "fart",
  airhorn: "airhorn",
  горн: "airhorn",
  mlg: "airhorn",
  drumroll: "drumroll",
  drum: "drumroll",
  барабан: "drumroll",
  барабаны: "drumroll",
  барабанная: "drumroll",
  дробь: "drumroll",
  boing: "boing",
  пружина: "boing",
  boom: "explosion",
  взрыв: "explosion",
  explosion: "explosion",
  бум: "explosion",
  trombone: "sad_trombone",
  грусть: "sad_trombone",
  фейл: "sad_trombone",
  вах: "sad_trombone",
  laugh: "laugh",
  хохот: "laugh",
  кек: "laugh",
  лол: "laugh",
  lol: "laugh",
};

// Стили обработки голоса через ffmpeg-фильтры
const STYLES = {
  funny: "asetrate=44100*1.38,aresample=44100,atempo=1.0,highpass=f=80",
  deep: "asetrate=44100*0.72,aresample=44100,atempo=1.08,lowpass=f=4000",
  robot: "asetrate=44100*1.0,aresample=44100,vibrato=f=9:d=0.85,atempo=1.0",
  normal: "anull",
};

function findEffect(word) {
  const w = word.toLowerCase().replace(/[^a-zа-яё]/gi, "");
  return EFFECTS[w] || null;
}

// Разбивает сообщение на сегменты: {type:'speech', text} | {type:'effect', name}
function parseMessage(text) {
  const tokens = text.split(/\s+/).filter(Boolean);
  const segments = [];
  let speech = [];
  for (const tok of tokens) {
    const fx = findEffect(tok);
    if (fx) {
      if (speech.length) {
        segments.push({ type: "speech", text: speech.join(" ") });
        speech = [];
      }
      segments.push({ type: "effect", name: fx });
    } else {
      speech.push(tok);
    }
  }
  if (speech.length) segments.push({ type: "speech", text: speech.join(" ") });
  return segments;
}

module.exports = { parseMessage, findEffect, STYLES };
