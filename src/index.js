require("dotenv").config();
const {
  Client,
  GatewayIntentBits,
  Partials,
} = require("discord.js");

const VOICE_FAIL_TEXT =
  "Не получилось подключиться к голосу Discord: сеть, где я запущен, не пропускает голосовой трафик (UDP). Меня нужно запустить на компьютере или сервере с обычным интернетом.";

// Ищем, в каком голосовом канале находится пользователь (по всем серверам бота)
function findUserVoiceChannel(client, userId) {
  for (const guild of client.guilds.cache.values()) {
    const state = guild.voiceStates.cache.get(userId);
    if (state?.channel) return state.channel;
  }
  return null;
}
const { speak, leave } = require("./voice");
const { EFFECTS, STYLES } = require("./effects");

const token = process.env.DISCORD_TOKEN;
const PREFIX = process.env.PREFIX || "!";
let currentStyle = process.env.DEFAULT_STYLE || "funny";
if (!STYLES[currentStyle]) currentStyle = "funny";

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.DirectMessages,
  ],
  partials: [Partials.Channel],
});

client.once("ready", () => {
  console.log(`Бот запущен: ${client.user.tag}. Стиль голоса: ${currentStyle}`);
});

client.on("messageCreate", async (msg) => {
  if (msg.author.bot) return;
  const isDM = !msg.guild;
  const content = msg.content.replace(/<@!?\d+>/g, "").trim();
  if (!content) return;

  // В ЛС берём войс автора на любом сервере, где он есть и где сидит бот
  const voiceChannel = isDM
    ? findUserVoiceChannel(client, msg.author.id)
    : msg.member?.voice?.channel || null;

  // ---- Команды ----
  if (content.startsWith(PREFIX)) {
    const [cmd, ...args] = content.slice(PREFIX.length).split(/\s+/);
    const arg = args.join(" ");

    if (cmd === "join" || cmd === "say") {
      if (!voiceChannel) {
        return msg.reply(
          isDM
            ? "Зайди в голосовой канал на любом сервере со мной, потом напиши это 🙂"
            : "Зайди в голосовой канал, а потом напиши это 🙂"
        );
      }
      speak({
        guild: voiceChannel.guild,
        channelId: voiceChannel.id,
        adapterCreator: voiceChannel.guild.voiceAdapterCreator,
        text: cmd === "say" ? arg : "Я тут!",
        style: currentStyle,
      })
        .then(() => {
          if (cmd === "join") msg.reply(`Зашёл в **${voiceChannel.name}**. Пиши мне сюда — озвучу!`);
        })
        .catch(() => msg.reply(VOICE_FAIL_TEXT).catch(() => {}));
      return;
    }

    if (cmd === "leave") {
      if (isDM) {
        // выходим отовсюду, где бот сейчас в войсе
        let left = false;
        for (const guild of client.guilds.cache.values()) {
          const state = guild.voiceStates.cache.get(client.user.id);
          if (state?.channel) { leave(guild.id); left = true; }
        }
        return msg.reply(left ? "Вышел из голосовых каналов 👋" : "Я и так не в войсе.");
      }
      leave(msg.guild.id);
      return msg.reply("Вышел из голосового канала 👋");
    }

    if (cmd === "style") {
      if (STYLES[arg]) {
        currentStyle = arg;
        return msg.reply(`Стиль голоса: **${arg}**`);
      }
      return msg.reply(`Стили: ${Object.keys(STYLES).join(", ")}. Сейчас: **${currentStyle}**`);
    }

    if (cmd === "fx") {
      const list = Object.keys(EFFECTS)
        .map((w) => `\`${w}\``)
        .join(", ");
      return msg.reply(`Эффекты (впиши слово в сообщение): ${list}`);
    }

    if (cmd === "help") {
      return msg.reply(
        [
          isDM
            ? "Пиши мне в ЛС что угодно — я озвучу это в голосовом канале, где ты сейчас (на любом сервере со мной)."
            : "Просто пиши сообщение в чат (находясь в голосовом канале) — бот озвучит его.",
          `Команды: ${PREFIX}join, ${PREFIX}leave, ${PREFIX}style <стиль>, ${PREFIX}fx, ${PREFIX}say <текст>.`,
          `Стили: ${Object.keys(STYLES).join(", ")}. Сейчас: **${currentStyle}**.`,
          "Эффекты: напиши в тексте `fart`, `airhorn`, `drum`, `boom`, `boing`, `trombone`, `laugh` — бот вставит звук вместо слова.",
        ].join("\n")
      );
    }
    return;
  }

  // ---- Обычное сообщение: озвучка ----
  if (!voiceChannel) {
    if (isDM) msg.reply("Зайди в голосовой канал на сервере со мной — и я озвучу это там 🙂");
    return; // автора нет в войсе — молчим (в гильдии)
  }

  speak({
    guild: voiceChannel.guild,
    channelId: voiceChannel.id,
    adapterCreator: voiceChannel.guild.voiceAdapterCreator,
    text: content,
    style: currentStyle,
  }).catch(() => msg.reply(VOICE_FAIL_TEXT).catch(() => {}));
});

client.login(token).catch((e) => {
  console.error("Не удалось войти. Проверь DISCORD_TOKEN в .env:", e.message);
  process.exit(1);
});
