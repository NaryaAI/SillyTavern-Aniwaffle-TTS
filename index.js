/* global SillyTavern, toastr */
import { initVoiceMap, registerTtsProvider, unregisterTtsProvider } from '../../tts/index.js';
import { API, chooseModel, loadCatalog, synthesize } from './api.js';

const NAME = 'Aniwaffle';

class AniwaffleTtsProvider {
    separator = ' ... ';
    lifetime = new AbortController();
    account = new AbortController();
    preview = null;
    catalog = null;

    get settingsHtml() {
        return `
        <div class="flex-container flexFlowColumn">
            <div class="flex-container alignItemsCenter" id="aniwaffle_key">
                <a href="https://aniwaffle.com/app/keys" target="_blank" rel="noopener noreferrer">Get an API key</a>
            </div>
            <label for="aniwaffle_model">Model</label>
            <select id="aniwaffle_model" class="text_pole" disabled></select>
            <small id="aniwaffle_status" role="status"></small>
            <label for="aniwaffle_sample">Voice preview</label>
            <input id="aniwaffle_sample" class="text_pole" type="text" maxlength="240"
                value="おかえり。待ってたよ！" autocomplete="off">
            <small>Play this line in Available voices. Each preview uses credits and may use a model trial.</small>
            <details>
                <summary>Emotion and position tags</summary>
                <p><code>&lt;happy&gt;おかえり！&lt;/happy&gt;</code></p>
                <p>Try this line with Waffle ASMR and headphones.</p>
                <p><code>&lt;left:near&gt;こっち。&lt;/left:near&gt; &lt;right:far&gt;ここだよ。&lt;/right:far&gt;</code></p>
                <small>Uncheck “Skip &lt;tagged&gt; blocks”. If you narrate only quotes, put the tags inside the quotes.
                <a href="https://aniwaffle.com/docs/sillytavern#stereo" target="_blank" rel="noopener noreferrer">Tag guide</a></small>
            </details>
        </div>`;
    }

    async loadSettings(settings) {
        // ST writes voice assignments directly to this object, including while a
        // different conversation is open. Keep the reference and never store keys.
        this.settings = settings;
        if (!settings.voiceMap || typeof settings.voiceMap !== 'object' || Array.isArray(settings.voiceMap)) {
            settings.voiceMap = {};
        }
        const { providerRequests, eventSource, eventTypes, saveSettingsDebounced } = SillyTavern.getContext();
        this.requests = providerRequests;
        this.model = document.getElementById('aniwaffle_model');
        this.status = document.getElementById('aniwaffle_status');
        this.sample = document.getElementById('aniwaffle_sample');
        this.enabled = document.getElementById('tts_enabled');
        const signal = this.lifetime.signal;
        document.getElementById('aniwaffle_key').prepend(providerRequests.createKeyButton(API));
        this.sample.addEventListener('keydown', event => {
            if (event.key === 'Enter') event.preventDefault();
        }, { signal });
        this.model.addEventListener('change', () => {
            this.stopPreview();
            this.settings.model = this.model.value;
            saveSettingsDebounced();
        }, { signal });
        this.enabled.addEventListener('change', () => {
            if (this.enabled.checked) initVoiceMap();
        }, { signal });

        const onKeyChange = key => {
            if (key !== providerRequests.getKeyName(API)) return;
            this.invalidate();
            return this.refreshMappings();
        };
        for (const type of [eventTypes.SECRET_WRITTEN, eventTypes.SECRET_DELETED, eventTypes.SECRET_ROTATED]) {
            eventSource.on(type, onKeyChange);
            signal.addEventListener('abort', () => eventSource.removeListener(type, onKeyChange));
        }

        this.resetControls();
        // ST calls initVoiceMap after loadSettings, but only checks readiness when enabled.
        if (!this.enabled.checked && providerRequests.hasKey(API)) {
            await this.checkReady().catch(() => {});
        }
    }

    resetControls() {
        this.model.disabled = true;
        this.model.replaceChildren();
        document.getElementById('tts_voicemap_block').replaceChildren();
        this.status.textContent = this.requests.hasKey(API) ? 'Loading voices and models…' : 'Add your Aniwaffle API key to load voices.';
    }

    async refreshMappings() {
        if (!this.requests.hasKey(API)) {
            await initVoiceMap();
            return;
        }
        const { signal } = this.account;
        try {
            await this.checkReady();
        } catch {
            // checkReady puts the error beside the API key, even with TTS disabled.
            return;
        }
        if (!signal.aborted) await initVoiceMap();
    }

    invalidate() {
        this.stopPreview();
        this.account.abort();
        this.account = new AbortController();
        this.catalog = null;
        this.resetControls();
    }

    async onRefreshClick() {
        // The host's Reload handler immediately writes the current dropdowns
        // into this provider's settings. Rebuild them first, or a previous
        // provider's assignments can overwrite ours. ST skips this when disabled.
        if (!this.enabled.checked) throw new Error('Enable TTS before reloading Aniwaffle voices.');
        this.invalidate();
        const { signal } = this.account;
        await this.checkReady();
        signal.throwIfAborted();
        await initVoiceMap();
        signal.throwIfAborted();
        if (!this.enabled.checked) throw new Error('Enable TTS before reloading Aniwaffle voices.');
    }

    async checkReady() {
        if (!this.requests.hasKey(API)) throw new Error('Set your Aniwaffle API key.');
        this.catalog ??= this.discover(this.account.signal);
        return this.catalog;
    }

    async discover(signal) {
        try {
            const { voices, models } = await loadCatalog(this.requests, signal);
            signal.throwIfAborted();
            this.model.replaceChildren(...models.map(item => new Option(item.name, item.id)));
            this.model.disabled = false;
            const selected = chooseModel(models, this.settings.model);
            this.model.value = selected.id;
            if (this.settings.model !== selected.id) {
                this.settings.model = selected.id;
                SillyTavern.getContext().saveSettingsDebounced();
            }
            this.status.textContent = `${voices.length} ${voices.length === 1 ? 'voice' : 'voices'} available.`;
            return voices;
        } catch (error) {
            if (!signal.aborted) {
                this.catalog = null;
                this.status.textContent = error.message;
            }
            throw error;
        }
    }

    async fetchTtsVoiceObjects() {
        return this.checkReady();
    }

    async getVoice(voiceName) {
        const voices = await this.checkReady();
        const voice = voices.find(item => item.name === voiceName);
        if (!voice) throw new Error('Voice unavailable. Assign an Aniwaffle voice in TTS settings.');
        return voice;
    }

    async generateTts(text, voiceId) {
        return this.speak(text, voiceId, this.account.signal);
    }

    async speak(text, voiceId, signal) {
        const voices = await this.checkReady();
        signal.throwIfAborted();
        if (!voices.some(voice => voice.voice_id === voiceId)) {
            throw new Error('This voice is unavailable. Reload the Aniwaffle voices.');
        }
        return synthesize(this.requests, signal, this.settings.model, voiceId, text);
    }

    async previewTtsVoice(voiceId) {
        // The host does not await this callback. Handle playback failures here.
        this.stopPreview();
        const controller = new AbortController();
        this.preview = controller;
        const { signal } = controller;
        try {
            const text = this.sample.value.trim() || this.sample.defaultValue;
            const response = await this.speak(text, voiceId, signal);
            const blob = await response.blob();
            signal.throwIfAborted();
            const url = URL.createObjectURL(blob);
            const audio = new Audio(url);
            signal.addEventListener('abort', () => {
                audio.onended = audio.onerror = null;
                audio.pause();
                URL.revokeObjectURL(url);
            });
            audio.onended = () => controller.abort();
            audio.onerror = () => {
                toastr.error('The browser could not play this sample.', 'Aniwaffle preview');
                controller.abort();
            };
            await audio.play();
        } catch (error) {
            if (!signal.aborted) toastr.error(error.message, 'Aniwaffle preview');
            controller.abort();
        }
    }

    stopPreview() {
        this.preview?.abort();
        this.preview = null;
    }

    dispose() {
        this.lifetime.abort();
        this.account.abort();
        this.stopPreview();
    }
}

let registered = false;

export function onActivate() {
    if (registered) return;
    if (!SillyTavern.getContext().providerRequests?.createKeyButton) {
        toastr.warning('Aniwaffle needs SillyTavern 1.20.0 or staging. On older versions use OpenAI Compatible.', NAME);
        return;
    }
    registerTtsProvider(NAME, AniwaffleTtsProvider);
    registered = true;
}

export function onDisable() {
    if (!registered) return;
    unregisterTtsProvider(NAME);
    registered = false;
}
