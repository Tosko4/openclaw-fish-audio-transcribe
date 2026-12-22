import assert from "node:assert/strict";
import { test } from "node:test";
import { buildFishAudioMediaUnderstandingProvider } from "../dist/provider.js";
import plugin from "../dist/index.js";

const provider = buildFishAudioMediaUnderstandingProvider();

function captureFetch(body, status = 200) {
  const calls = [];
  const fetchFn = async (url, init) => {
    calls.push({ url: String(url), init });
    return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  };
  return { fetchFn, last: () => calls.at(-1), calls };
}
const header = (init, name) => new Headers(init?.headers).get(name);

test("posts to /v1/asr with transcribe-2-pro by header, keeps emotion cues, drops single speaker marker", async () => {
  const { fetchFn, last } = captureFetch({ text: "<|speaker:0|> [sighing] wat een dag", duration: 2.1 });
  const result = await provider.transcribeAudio({
    buffer: Buffer.from("audio"), fileName: "voice.ogg", mime: "audio/ogg",
    apiKey: "fish-key", timeoutMs: 1000, language: "nl-NL", fetchFn,
  });
  assert.deepEqual(result, { text: "[sighing] wat een dag", model: "transcribe-2-pro" });
  const { url, init } = last();
  assert.equal(url, "https://api.fish.audio/v1/asr");
  assert.equal(header(init, "authorization"), "Bearer fish-key");
  assert.equal(header(init, "model"), "transcribe-2-pro");
  assert.ok(init.body instanceof FormData);
  assert.ok(init.body.get("audio") instanceof Blob);
  assert.equal(init.body.get("file"), null);
  assert.equal(init.body.get("model"), null);
  assert.equal(init.body.get("language"), "nl");
});

test("keeps a configured model (transcribe-1-pro) and passes provider options as form fields", async () => {
  const { fetchFn, last } = captureFetch({ text: "ok" });
  const result = await provider.transcribeAudio({
    buffer: Buffer.from("audio"), fileName: "voice.mp3", apiKey: "fish-key", timeoutMs: 1000,
    model: "transcribe-1-pro", language: "Dutch",
    query: { tag_audio_events: false, keyterms: ["OpenClaw", "Fish Audio"], model: "ignored" },
    fetchFn,
  });
  assert.equal(result.model, "transcribe-1-pro");
  const { init } = last();
  assert.equal(header(init, "model"), "transcribe-1-pro");
  assert.equal(init.body.get("tag_audio_events"), "false");
  assert.deepEqual(init.body.getAll("keyterms"), ["OpenClaw", "Fish Audio"]);
  assert.equal(init.body.get("model"), null);
  assert.equal(init.body.get("language"), null);
});

test("keeps speaker markers when there are several speakers", async () => {
  const text = "<|speaker:0|> Hoi. <|speaker:1|> Hallo.";
  const { fetchFn } = captureFetch({ text });
  const result = await provider.transcribeAudio({ buffer: Buffer.from("a"), fileName: "m.ogg", apiKey: "k", timeoutMs: 1000, fetchFn });
  assert.equal(result.text, text);
});

test("rejects a response without text and surfaces HTTP errors", async () => {
  await assert.rejects(
    provider.transcribeAudio({ buffer: Buffer.from("a"), fileName: "v.ogg", apiKey: "k", timeoutMs: 1000, fetchFn: captureFetch({ duration: 1 }).fetchFn }),
    /missing text/,
  );
  await assert.rejects(
    provider.transcribeAudio({ buffer: Buffer.from("a"), fileName: "v.ogg", apiKey: "k", timeoutMs: 1000, fetchFn: captureFetch({ message: "bad key" }, 401).fetchFn }),
    /Fish Audio transcription failed/,
  );
});

test("reuses the Fish Audio speech key and is never auto-selected", () => {
  assert.deepEqual(
    provider.resolveAuth({ provider: "fish-audio", config: { tts: { providers: { "fish-audio": { apiKey: " tts-key " } } } } }),
    { kind: "api-key", apiKey: "tts-key", source: "tts.providers.fish-audio.apiKey" },
  );
  assert.equal(provider.resolveAuth({ provider: "fish-audio", config: {} }), null);
  assert.equal(provider.autoPriority, undefined);
  assert.equal(provider.id, "fish-audio");
});

test("plugin entry registers exactly one media-understanding provider", () => {
  const registered = [];
  const api = new Proxy({}, { get: (_, k) => (k === "registerMediaUnderstandingProvider" ? (p) => registered.push(p.id) : () => { throw new Error(`unexpected ${String(k)}`); }) });
  assert.equal(plugin.id, "fish-audio-transcribe");
  plugin.register(api);
  assert.deepEqual(registered, ["fish-audio"]);
});
