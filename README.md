# Aniwaffle TTS for SillyTavern

Choose an Aniwaffle voice for each character, listen to a line in your own words, and switch between Flash, Mono and Stereo without copying voice IDs. SillyTavern loads the Waffle voices available to your workspace, including your clones.

## Install

Use SillyTavern **1.20.0 or newer**, or the **staging** branch with [keyed provider requests](https://docs.sillytavern.app/for-contributors/provider-integrations/#build-a-tts-provider-extension). On 1.19.1 release and earlier, use the [OpenAI Compatible setup](https://aniwaffle.com/docs/sillytavern).

For a local installation, extract the release ZIP into `public/scripts/extensions/third-party/` under your SillyTavern directory. Check that `SillyTavern-Aniwaffle-TTS/manifest.json` sits directly under that folder. Reload SillyTavern. You need no server plugin or build step.

## Give a character a voice

1. Open **Extensions → TTS**. Check **Enabled** and select **Aniwaffle**.
2. [Create an Aniwaffle API key](https://aniwaffle.com/app/keys). Click **API Key** in the TTS panel and save it in SillyTavern's key manager.
3. Choose a **Model**. The extension selects **Flash** on first use when available. Try **Mono** for fuller expression or **Stereo** for spatial audio.
4. Edit **Voice preview**, then open **Available voices** and click the play icon next to a voice. Previews use the selected model and [consume credits or limited trials](https://aniwaffle.com/docs/api-reference#billing).
5. Set **[Default Voice]** above the model selector and pick individual character voices as needed. For automatic playback of new replies, check **Auto Generation**.

Use **Reload** after adding a voice in Studio. The suffix beside each name distinguishes voices with the same name. After renaming or removing a voice, check its character assignments.

## Try it

Uncheck **Skip &lt;tagged&gt; blocks**. If **Only narrate "quotes"** is enabled, put the tagged text inside double quotes. Send this in the chat input.

```text
/speak <happy>おかえり！</happy> ずっと待ってたよ。
```

With **Stereo** selected and headphones on, try a near voice on the left followed by a distant voice on the right.

```text
/speak <left:near>こっち。</left:near> <right:far>ここだよ。</right:far>
```

See the [Aniwaffle guide](https://aniwaffle.com/docs/sillytavern#stereo) for more examples. Check your workspace's [model and tag limits](https://aniwaffle.com/docs/api-reference) if a sample fails.

## Data and troubleshooting

SillyTavern stores the key on its server for `aniwaffle.com`. This extension uses its key manager and never reads the key. It requests models and voices from Aniwaffle. Previewing or narrating sends the text, selected model and voice ID to Aniwaffle for synthesis. The preview field is temporary.

If the voice map is empty, check **Enabled**, make sure your key is active, then click **Reload**. A 401 means the key needs attention. For a 402 or 403, check credits, plan access, text length and model trials. The extension does not retry speech requests automatically.

## Development

Run `node --test` with Node.js 22.15+ or 24. The tests use fixtures and require no key. To try local changes, put this repository in the third-party directory described above.

Adapted from the [SillyTavern TTS provider example](https://github.com/SillyTavern/Extension-TTSProviderExample). Distributed under the [GNU AGPL v3](LICENSE).
