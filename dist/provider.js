import { bufferToBlobPart } from "openclaw/plugin-sdk/blob-runtime";
import {
  assertOkOrThrowHttpError,
  postTranscriptionRequest,
  readProviderJsonObjectResponse,
  requireTranscriptionText,
  resolveAudioTranscriptionUploadFileName,
  resolveProviderHttpRequestConfig
} from "openclaw/plugin-sdk/provider-http";
import {
  asOptionalRecord,
  normalizeOptionalString
} from "openclaw/plugin-sdk/string-coerce-runtime";
const DEFAULT_FISH_AUDIO_STT_BASE_URL = "https://api.fish.audio";
const DEFAULT_FISH_AUDIO_STT_MODEL = "transcribe-2-pro";
function normalizeFishLanguage(value) {
  const primary = normalizeOptionalString(value)?.split(/[-_]/u)[0]?.toLowerCase();
  return primary && /^[a-z]{2}$/u.test(primary) ? primary : void 0;
}
const SPEAKER_MARKER = /<\|speaker:(\d+)\|>\s*/gu;
function normalizeFishTranscript(text) {
  const speakers = new Set([...text.matchAll(SPEAKER_MARKER)].map((match) => match[1]));
  return speakers.size > 1 ? text : text.replace(SPEAKER_MARKER, "").trim();
}
async function transcribeFishAudio(params) {
  const fetchFn = params.fetchFn ?? fetch;
  const model = normalizeOptionalString(params.model) ?? DEFAULT_FISH_AUDIO_STT_MODEL;
  const { baseUrl, allowPrivateNetwork, headers, dispatcherPolicy } = resolveProviderHttpRequestConfig({
    baseUrl: params.baseUrl,
    defaultBaseUrl: DEFAULT_FISH_AUDIO_STT_BASE_URL,
    headers: params.headers,
    request: params.request,
    // Fish selects the ASR model with a header; a missing or misspelled value is
    // silently served and billed as the legacy model instead of failing.
    defaultHeaders: { Authorization: `Bearer ${params.apiKey}`, model },
    provider: "fish-audio",
    api: "fish-audio-asr",
    capability: "audio",
    transport: "media-understanding"
  });
  const form = new FormData();
  form.append(
    "audio",
    new Blob([bufferToBlobPart(params.buffer)], {
      type: params.mime ?? "application/octet-stream"
    }),
    resolveAudioTranscriptionUploadFileName(params.fileName, params.mime)
  );
  const language = normalizeFishLanguage(params.language);
  if (language) {
    form.append("language", language);
  }
  for (const [key, value] of Object.entries(params.query ?? {})) {
    if (value !== void 0 && !["audio", "model", "language"].includes(key)) {
      for (const item of Array.isArray(value) ? value : [value]) {
        form.append(key, String(item));
      }
    }
  }
  const { response, release } = await postTranscriptionRequest({
    url: `${baseUrl}/v1/asr`,
    headers,
    body: form,
    timeoutMs: params.timeoutMs,
    ...params.signal ? { signal: params.signal } : {},
    fetchFn,
    allowPrivateNetwork,
    dispatcherPolicy,
    auditContext: "fish-audio asr"
  });
  try {
    await assertOkOrThrowHttpError(response, "Fish Audio transcription failed", {
      requestHeaders: headers
    });
    const payload = await readProviderJsonObjectResponse(
      response,
      "Fish Audio transcription failed",
      {
        requestHeaders: headers
      }
    );
    return {
      text: normalizeFishTranscript(
        requireTranscriptionText(payload.text, "Fish Audio transcription response missing text")
      ),
      model
    };
  } finally {
    await release();
  }
}
function readSpeechApiKey(config) {
  const tts = asOptionalRecord(asOptionalRecord(config)?.tts);
  const fish = asOptionalRecord(asOptionalRecord(tts?.providers)?.["fish-audio"]);
  const apiKey = fish?.apiKey;
  return typeof apiKey === "string" ? normalizeOptionalString(apiKey) : void 0;
}
function buildFishAudioMediaUnderstandingProvider() {
  return {
    id: "fish-audio",
    capabilities: ["audio"],
    defaultModels: { audio: DEFAULT_FISH_AUDIO_STT_MODEL },
    // No autoPriority: the speech key, FISH_API_KEY and auth profiles never make
    // automatic selection send recordings to Fish. Like Deepgram, a
    // models.providers.fish-audio entry with a key does join the configured-provider
    // step of automatic audio selection (docs/nodes/audio.md).
    resolveAuth: ({ config }) => {
      const apiKey = readSpeechApiKey(config);
      return apiKey ? { kind: "api-key", apiKey, source: "tts.providers.fish-audio.apiKey" } : null;
    },
    transcribeAudio: transcribeFishAudio
  };
}
export {
  buildFishAudioMediaUnderstandingProvider
};
