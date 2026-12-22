import { definePluginEntry } from "openclaw/plugin-sdk/plugin-entry";
import { buildFishAudioMediaUnderstandingProvider } from "./provider.js";
var index_default = definePluginEntry({
  id: "fish-audio-transcribe",
  name: "Fish Audio Transcribe",
  description: "Fish Audio speech-to-text (transcribe-2-pro, transcribe-1-pro) for voice notes and audio",
  register(api) {
    api.registerMediaUnderstandingProvider(buildFishAudioMediaUnderstandingProvider());
  }
});
export {
  index_default as default
};
