# SillyTavern TTS provider extension example

A working example of a **TTS provider** extension for SillyTavern, made to be forked. It adds one provider to the TTS extension's provider list, for a speech API that is **not** OpenAI-compatible.

Requires SillyTavern 1.20.0 or newer. Until that release is out, use the `staging` branch.

## Why this exists

SillyTavern does not add every speech service as a built-in TTS provider. A service that offers an OpenAI-compatible speech route (`POST /v1/audio/speech`) needs no code at all: pick **OpenAI Compatible** in the TTS settings and enter its address, model and voices.

Every other service can be added by an extension like this one. Read more:

- [Integrating an External Provider](https://docs.sillytavern.app/for-contributors/provider-integrations/): which route fits which kind of service.
- [Writing Extensions](https://docs.sillytavern.app/for-contributors/writing-extensions/): how SillyTavern extensions work in general.

The example uses ElevenLabs because its API is well documented and has its own shape. It is an example, not a recommendation, and SillyTavern already has a built-in ElevenLabs provider.

## What the example does

After installing it, **Extensions > TTS > Select TTS Provider** lists "ElevenLabs (example extension)". Selecting it shows:

- an **API Key** button that opens SillyTavern's key manager for `api.elevenlabs.io`;
- a model choice and a stability slider, saved with the user's TTS settings.

It loads the account's voices for the voice map, speaks with the chosen voice, and plays a sample when the user previews a voice.

### How the key is handled

The extension never sees, stores or sends a key. It calls the API through `SillyTavern.getContext().providerRequests.send()`:

- The user saves the key in the key manager. It is stored on the SillyTavern server under the **host** of the API.
- The server adds the key to each request and only ever sends it to that host. A request that carries a key does not follow redirects.
- The extension chooses how the key is sent: as a bearer token, in a header it names (here `xi-api-key`), or in a header with a prefix such as `Token `.
- The provider's answer comes back as a normal `Response`, with the provider's own status code.

## Make it your own

1. Fork this repository and rename it.
2. For development, clone your fork into SillyTavern's `public/scripts/extensions/third-party/` folder. The imports and JSDoc types in `index.js` resolve from there.
3. In `manifest.json`, set `display_name`, `author` and `homePage`.
4. In `index.js`, edit the blocks marked `CUSTOMIZE`.
5. Replace this README: delete everything above the separator line below, and fill in the template underneath it.

| Block | What it holds |
| --- | --- |
| 1. Identity | `PROVIDER_NAME` (the name in the provider list; keep it stable, settings are saved under it) and the prefix for HTML ids. |
| 2. The API | `API_ROOT` (its host decides which saved key is used) and `AUTH` (how the key is sent). |
| 3. Your settings | Default settings and the choices shown in the settings form. Never put a key here. |
| 4. Voices | Loads the voices the user can assign to characters. |
| 5. Speech | Turns a text into audio (mp3, wav or webm). |

The provider class follows the TTS extension's provider interface: `settingsHtml`, `loadSettings()`, `checkReady()`, `onRefreshClick()`, `fetchTtsVoiceObjects()`, `getVoice()` and `generateTts()` are required; `previewTtsVoice()`, `processText()`, `separator` and `dispose()` are optional.

### Limits

- Only `GET` and `POST` requests with a JSON or text body. Uploads such as voice cloning samples are not covered.
- The key is sent in a header. Signed requests or a key in the URL cannot be described.
- Credential headers (`Authorization`, `Cookie`, `x-api-key`, the header named in `AUTH`) cannot be set by the extension.
- Speech that is streamed while it is generated is passed through, but the TTS extension plays it once it is complete.

---

# <Your provider> TTS for SillyTavern

Adds <Your provider> as a TTS provider to SillyTavern.

## Prerequisites

- SillyTavern 1.20.0 or newer.
- An account and an API key at <link>.

## Install

In SillyTavern, open **Extensions > Install extension** and enter this repository's address.

## Use

1. Open **Extensions > TTS** and pick **<Your provider>** under **Select TTS Provider**.
2. Click **API Key** and save your key.
3. Assign voices to your characters in the voice map.

## Support

This extension is maintained by <you>, not by the SillyTavern team. Report problems at <link>.
