/**
 * Example TTS provider extension for SillyTavern.
 *
 * It adds a provider to the TTS extension's provider list for a speech API that is NOT OpenAI-compatible.
 * The extension talks to the API through SillyTavern's keyed provider requests: the user saves a key for the
 * host of the API, the SillyTavern server adds it to every request, and the extension never sees it.
 *
 * To make your own: fork this repository and edit the blocks marked CUSTOMIZE.
 * ElevenLabs is used here because its API is well documented and has its own shape. It is an example, not a
 * recommendation, and SillyTavern already has a built-in ElevenLabs provider.
 *
 * If your API is OpenAI-compatible (POST /v1/audio/speech), you do not need an extension at all:
 * the built-in "OpenAI Compatible" TTS provider covers it.
 */

/* global SillyTavern, toastr */

import { getPreviewString, registerTtsProvider, saveTtsProviderSettings, unregisterTtsProvider } from '../../tts/index.js';

// ===== CUSTOMIZE 1: identity ================================================
// The name users see in the TTS provider list. Do not change it after release:
// the settings and the voice assignments of your users are saved under this name.
const PROVIDER_NAME = 'ElevenLabs (example extension)';
// Prefix for the ids of the HTML elements below, so they do not collide with another provider.
const ID = 'tts_example';

// ===== CUSTOMIZE 2: the API ================================================
// The root of the API. The key the user saves belongs to the host of this address
// and is never sent anywhere else, so keep every request on this host.
const API_ROOT = 'https://api.elevenlabs.io';

// How the key is sent:
//   { mode: 'bearer' }                                          Authorization: Bearer <key>
//   { mode: 'header', name: 'xi-api-key' }                       xi-api-key: <key>
//   { mode: 'header', name: 'Authorization', prefix: 'Token ' }  Authorization: Token <key>
/** @type {import('../../../provider-requests.js').ProviderRequestAuth} */
const AUTH = { mode: 'header', name: 'xi-api-key' };

// ===== CUSTOMIZE 3: your settings ==========================================
// Saved with the user's TTS settings. Never put a key in here.
const DEFAULT_SETTINGS = {
    model: 'eleven_multilingual_v2',
    stability: 0.5,
    // The TTS extension keeps the voice assignments of the characters in here.
    voiceMap: {},
};

const MODELS = [
    { id: 'eleven_multilingual_v2', name: 'Multilingual v2' },
    { id: 'eleven_turbo_v2_5', name: 'Turbo v2.5' },
    { id: 'eleven_flash_v2_5', name: 'Flash v2.5' },
];

/**
 * Sends a request to the API. The SillyTavern server adds the user's key.
 * @param {string} path Route of the API, e.g. "/v1/voices"
 * @param {object} [options] Request options
 * @param {'GET'|'POST'} [options.method] HTTP method
 * @param {object} [options.body] JSON body
 * @param {Record<string, string>} [options.headers] Additional headers
 * @returns {Promise<Response>} Answer of the API
 */
async function callApi(path, { method = 'POST', body, headers } = {}) {
    const { providerRequests } = SillyTavern.getContext();
    const response = await providerRequests.send({ url: API_ROOT + path, method, body, headers, auth: AUTH });

    if (!response.ok) {
        // CUSTOMIZE: read the error message the way your API reports it.
        const text = await response.text();
        throw new Error(`${PROVIDER_NAME}: HTTP ${response.status} ${text.slice(0, 300)}`);
    }

    return response;
}

class ExampleTtsProvider {
    /** Saved settings of this provider. The TTS extension persists this object. */
    settings = structuredClone(DEFAULT_SETTINGS);
    /** @type {{name: string, voice_id: string, preview_url?: string, lang?: string}[]} */
    voices = [];
    /** Put between the quoted parts of a message when only quotes are narrated. */
    separator = ' ... ';
    audioElement = document.createElement('audio');

    /** HTML of the provider's settings. The TTS extension shows it below the provider list. */
    get settingsHtml() {
        return `
        <div class="flex-container flexFlowColumn">
            <div id="${ID}_key"></div>
            <label for="${ID}_model">Model</label>
            <select id="${ID}_model" class="text_pole">
                ${MODELS.map(model => `<option value="${model.id}">${model.name}</option>`).join('')}
            </select>
            <label for="${ID}_stability">Stability: <span id="${ID}_stability_value"></span></label>
            <input id="${ID}_stability" type="range" min="0" max="1" step="0.05" />
        </div>`;
    }

    /**
     * Called after settingsHtml is in the page. Fill the inputs and listen to them.
     * @param {object} settings Saved settings, empty on first use
     */
    async loadSettings(settings) {
        this.settings = { ...structuredClone(DEFAULT_SETTINGS), ...settings };

        // The key button opens SillyTavern's key manager for the host of the API.
        const { providerRequests } = SillyTavern.getContext();
        $(`#${ID}_key`).append(providerRequests.createKeyButton(API_ROOT, { label: 'API Key' }));

        $(`#${ID}_model`).val(this.settings.model).on('change', () => this.onSettingsChange());
        $(`#${ID}_stability`).val(this.settings.stability).on('input', () => this.onSettingsChange());
        $(`#${ID}_stability_value`).text(this.settings.stability);

        try {
            await this.checkReady();
        } catch {
            // Not ready yet, e.g. no key. The TTS extension shows the reason when it asks again.
        }
    }

    onSettingsChange() {
        this.settings.model = String($(`#${ID}_model`).val());
        this.settings.stability = Number($(`#${ID}_stability`).val());
        $(`#${ID}_stability_value`).text(this.settings.stability);
        saveTtsProviderSettings();
    }

    /** Throw to tell the TTS extension that the provider cannot be used yet. The message is shown to the user. */
    async checkReady() {
        const { providerRequests } = SillyTavern.getContext();
        if (!providerRequests.hasKey(API_ROOT)) {
            throw new Error('Set an API key first.');
        }
        await this.fetchTtsVoiceObjects();
    }

    /** Called when the user clicks Reload in the TTS settings. */
    async onRefreshClick() {
        this.voices = [];
        await this.checkReady();
    }

    // ===== CUSTOMIZE 4: voices ==============================================
    /**
     * Returns the voices the user can assign to characters.
     * @returns {Promise<{name: string, voice_id: string, preview_url?: string, lang?: string}[]>} Voices
     */
    async fetchTtsVoiceObjects() {
        const response = await callApi('/v1/voices', { method: 'GET' });
        const data = await response.json();

        this.voices = data.voices.map(voice => ({
            name: voice.name,
            voice_id: voice.voice_id,
            // Optional: an audio file the user can listen to. Without it, previewTtsVoice() below is used.
            preview_url: voice.preview_url,
            lang: voice.labels?.language,
        }));

        return this.voices;
    }

    /**
     * Finds a voice by the name the user assigned to a character.
     * @param {string} voiceName Name of the voice
     * @returns {Promise<{name: string, voice_id: string}>} Voice
     */
    async getVoice(voiceName) {
        if (this.voices.length === 0) {
            await this.fetchTtsVoiceObjects();
        }
        const voice = this.voices.find(item => item.name === voiceName);
        if (!voice) {
            throw new Error(`TTS voice "${voiceName}" not found.`);
        }
        return voice;
    }

    // ===== CUSTOMIZE 5: speech ==============================================
    /**
     * Turns a text into speech.
     * @param {string} text Text to speak
     * @param {string} voiceId voice_id of the voice
     * @returns {Promise<Response>} Answer with the audio as its body (mp3, wav or webm)
     */
    async generateTts(text, voiceId) {
        return await callApi(`/v1/text-to-speech/${encodeURIComponent(voiceId)}`, {
            headers: { Accept: 'audio/mpeg' },
            body: {
                text,
                model_id: this.settings.model,
                voice_settings: { stability: this.settings.stability },
            },
        });
    }

    /**
     * Optional: plays a sample for a voice that has no preview_url.
     * @param {string} voiceId voice_id of the voice
     */
    async previewTtsVoice(voiceId) {
        this.audioElement.pause();
        const voice = this.voices.find(item => item.voice_id === voiceId);
        const response = await this.generateTts(getPreviewString(voice?.lang ?? 'en-US'), voiceId);
        const url = URL.createObjectURL(await response.blob());
        this.audioElement.src = url;
        this.audioElement.onended = () => URL.revokeObjectURL(url);
        await this.audioElement.play();
    }

    /** Optional: called when the user switches to another provider. */
    dispose() {
        this.audioElement.pause();
    }
}

// ===== Registration ==========================================================
let registered = false;

export function onActivate() {
    if (registered) return;
    try {
        registerTtsProvider(PROVIDER_NAME, ExampleTtsProvider);
        registered = true;
    } catch (error) {
        console.error(error);
        toastr.error(`${PROVIDER_NAME} could not be added to the TTS providers. SillyTavern 1.20.0 or newer is needed.`);
    }
}

export function onDisable() {
    if (!registered) return;
    unregisterTtsProvider(PROVIDER_NAME);
    registered = false;
}
