const {
  joinVoiceChannel,
  createAudioPlayer,
  createAudioResource,
  getVoiceConnection,
  NoSubscriberBehavior,
  AudioPlayerStatus,
  StreamType,
  entersState,
  VoiceConnectionStatus,
} = require("@discordjs/voice");
const { spawn } = require("child_process");
const { Readable } = require("stream");
const path = require("path");
const { synthesize } = require("./tts");
const { parseMessage, STYLES } = require("./effects");

const SFX_DIR = path.join(__dirname, "..", "sfx");

// Очередь на одно соединение (на гильдию)
const queues = new Map();

function getConnection(guild, channelId, adapterCreator) {
  const existing = joinVoiceChannel({
    channelId,
    guildId: guild.id,
    adapterCreator,
    selfDeaf: false,
  });
  if (!existing.listenerCount("error")) {
    existing.on("error", (e) => console.error("Ошибка голосового соединения:", e.message));
  }
  return existing;
}

function enqueue(guildId, task) {
  const q = queues.get(guildId) || [];
  q.push(task);
  queues.set(guildId, q);
  if (q.length === 1) runQueue(guildId);
}

async function runQueue(guildId) {
  const q = queues.get(guildId);
  if (!q || !q.length) return;
  const { connection, items, style, player } = q[0];
  for (const item of items) {
    try {
      await playItem(player, item, style);
    } catch (e) {
      console.error("Ошибка воспроизведения:", e.message);
    }
  }
  q.shift();
  if (q.length) runQueue(guildId);
  else {
    queues.delete(guildId);
    try {
      connection.destroy();
    } catch {}
  }
}

function playItem(player, item, style) {
  return new Promise((resolve, reject) => {
    let source;
    if (item.type === "effect") {
      source = createAudioResource(path.join(SFX_DIR, `${item.name}.wav`));
    } else {
      // TTS + обработка стиля через ffmpeg
      synthesize(item.text)
        .then((mp3) => {
          const filter = STYLES[style] || STYLES.funny;
          const ff = spawn("ffmpeg", [
            "-i", "pipe:0",
            "-af", filter,
            "-f", "s16le",
            "-ar", "48000",
            "-ac", "2",
            "-loglevel", "error",
            "pipe:1",
          ]);
          const bufs = [];
          ff.stdout.on("data", (d) => bufs.push(d));
          ff.stderr.on("data", (d) => process.stderr.write(d));
          ff.on("error", reject);
          ff.on("close", (code) => {
            if (code !== 0) return reject(new Error(`ffmpeg код ${code}`));
            const pcm = Buffer.concat(bufs);
            const res = createAudioResource(Readable.from([pcm]), { inputType: StreamType.Raw });
            player.play(res);
            player.once(AudioPlayerStatus.Idle, resolve);
          });
          ff.stdin.end(mp3);
        })
        .catch(reject);
      return;
    }
    player.play(source);
    player.once(AudioPlayerStatus.Idle, resolve);
  });
}

async function speak({ guild, channelId, adapterCreator, text, style }) {
  const connection = getConnection(guild, channelId, adapterCreator);
  try {
    await entersState(connection, VoiceConnectionStatus.Ready, 15000);
  } catch {
    console.error("Голосовое соединение не установилось за 15 секунд");
    try { connection.destroy(); } catch {}
    queues.delete(guild.id);
    throw new Error("VOICE_NOT_READY");
  }
  const player = createAudioPlayer({ behaviors: { noSubscriber: NoSubscriberBehavior.Play } });
  player.on("error", (e) => console.error("Ошибка проигрывателя:", e.message));
  connection.subscribe(player);

  const items = parseMessage(text);
  if (!items.length) return;

  enqueue(guild.id, { connection, items, style, player });
}

function leave(guildId) {
  const q = queues.get(guildId);
  if (q) {
    q.forEach((t) => {
      try { t.connection.destroy(); } catch {}
    });
    queues.delete(guildId);
  }
  const conn = getVoiceConnection(guildId);
  if (conn) conn.destroy();
}

module.exports = { speak, leave };
