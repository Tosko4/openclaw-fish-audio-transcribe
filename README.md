# Fish Audio Transcribe for OpenClaw

Speech-to-text with [Fish Audio](https://fish.audio) (`transcribe-2-pro`, `transcribe-1-pro`) as an OpenClaw
media-understanding provider. Fish keeps emotion and vocal-event cues such as `[sighing]` or `[chuckle]` in the
transcript, which helps an agent read the tone of a voice note.

The provider is **never selected automatically**. It is used only when you list a `fish-audio` model in
`tools.media.models` (or `tools.media.audio.models`):

```json5
{
  tools: {
    media: {
      models: [
        { provider: "fish-audio", model: "transcribe-2-pro", capabilities: ["audio"] },
        { provider: "openai", model: "gpt-4o-transcribe", capabilities: ["audio"] } // fallback
      ],
      audio: { enabled: true, language: "nl" }
    }
  }
}
```

**API key:** reuses `tts.providers.fish-audio.apiKey` (plain or SecretRef) from the Fish Audio speech plugin, or a
`models.providers.fish-audio` key / auth profile.

**Model:** Fish selects the ASR model with a `model` header; a misspelled value is silently served and billed as the
legacy `transcribe-1` model, so spell it exactly. Language is sent as an ISO 639-1 code (`nl-NL` becomes `nl`).
A single `<|speaker:0|>` marker is removed; markers stay when there are several speakers. Provider options in
`query` (for example `tag_audio_events: false` or a `keyterms` list) are sent as form fields.

Origin: openclaw/openclaw#210250 and #210252; maintainers asked for this as a separately maintained plugin.
