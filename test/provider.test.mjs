import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { registerHooks } from 'node:module';

// Resolve only the host's module, keeping the extension and its relative imports intact.
const hooks = registerHooks({
    resolve(specifier, context, nextResolve) {
        if (specifier === '../../tts/index.js') {
            const source = 'export const { initVoiceMap, registerTtsProvider, unregisterTtsProvider } = globalThis.host;';
            return { shortCircuit: true, url: 'data:text/javascript,' + encodeURIComponent(source) };
        }
        return nextResolve(specifier, context);
    },
});

const registered = new Map();
let refreshes = 0;
let pendingMap;
globalThis.host = {
    initVoiceMap() { refreshes++; return pendingMap; },
    registerTtsProvider(name, provider) {
        assert.ok(!registered.has(name));
        registered.set(name, provider);
    },
    unregisterTtsProvider(name) { registered.delete(name); },
};
const extension = await import('../index.js');
hooks.deregister();

class Control extends EventTarget {
    checked = true;
    prepend() {}
    replaceChildren(...children) { this.children = children; }
}

async function setup(t) {
    const elements = {};
    globalThis.document = { getElementById: id => elements[id] ??= new Control() };
    globalThis.Option = class { constructor(text, value) { Object.assign(this, { text, value }); } };
    const events = new EventEmitter();
    const calls = [];
    const requests = {
        hasKey: () => true,
        getKeyName: () => 'host:aniwaffle.com',
        createKeyButton: () => ({}),
        async send(request) {
            calls.push(request);
            if (request.url.endsWith('/models')) return Response.json({ models: [{ id: 'waffle:flash', name: 'Flash' }] });
            if (request.url.endsWith('/voices')) return Response.json({ voices: [{ id: 'v1', name: 'Yuki' }] });
            return new Response('RIFF', { headers: { 'content-type': 'audio/wav' } });
        },
    };
    const context = {
        providerRequests: requests, eventSource: events, saveSettingsDebounced() {},
        eventTypes: { SECRET_WRITTEN: 'write', SECRET_DELETED: 'delete', SECRET_ROTATED: 'rotate' },
    };
    globalThis.SillyTavern = { getContext: () => context };
    extension.onActivate();
    extension.onActivate();
    const Provider = registered.get('Aniwaffle');
    const provider = new Provider();
    t.after(() => {
        provider.dispose();
        extension.onDisable();
        extension.onDisable();
        assert.equal(registered.size, 0);
        assert.equal(events.eventNames().length, 0);
    });
    const settings = { voiceMap: {} };
    await provider.loadSettings(settings);
    return { provider, settings, elements, calls, requests, events };
}

test('provider shares a catalog across chat changes and preserves live character assignments', async t => {
    const { provider, settings, calls } = await setup(t);
    const [, voices] = await Promise.all([provider.checkReady(), provider.fetchTtsVoiceObjects()]);
    settings.voiceMap.Alice = voices[0].name;
    const selected = await provider.getVoice(settings.voiceMap.Alice);
    assert.equal(calls.length, 2);
    assert.equal(provider.settings, settings);
    await provider.generateTts('Hello!', selected.voice_id, 'Alice');
    assert.equal(calls[2].body.voice, 'v1');
    assert.equal(calls[2].body.model, 'waffle:flash');
    await provider.onRefreshClick();
    assert.equal(calls.length, 5);
    assert.equal((await provider.getVoice(settings.voiceMap.Alice)).voice_id, 'v1');
});

test('key removal invalidates the catalog and blocks old voice assignments', async t => {
    const { provider, requests, calls, events, elements } = await setup(t);
    await provider.checkReady();
    events.emit('write', 'other');
    assert.equal(calls.length, 2);
    requests.hasKey = () => false;
    events.emit('delete', requests.getKeyName());
    assert.ok(elements.aniwaffle_model.disabled);
    await assert.rejects(provider.generateTts('Hello', 'v1'), /key/);
    assert.equal(calls.length, 2);
});

test('a slow response for the previous key never replaces the new catalog', async t => {
    const { provider, requests, events } = await setup(t);
    const original = requests.send;
    const deferred = Promise.withResolvers();
    requests.send = req => req.url.endsWith('/voices') ? deferred.promise : original(req);
    const pending = provider.checkReady();
    requests.send = original;
    events.emit('rotate', requests.getKeyName());
    await provider.checkReady();
    deferred.resolve(Response.json({ voices: [{ id: 'v2', name: 'Other' }] }));
    await assert.rejects(pending, { name: 'AbortError' });
    assert.equal((await provider.fetchTtsVoiceObjects())[0].voice_id, 'v1');
    await assert.rejects(provider.generateTts('Hello', 'v2'), /unavailable/);
});

test('enabling after provider setup rebuilds the voice map and disposal unbinds events', async t => {
    const { provider, elements } = await setup(t);
    const before = refreshes;
    elements.tts_enabled.dispatchEvent(new Event('change'));
    assert.equal(refreshes, before + 1);
    provider.dispose();
    elements.tts_enabled.dispatchEvent(new Event('change'));
    assert.equal(refreshes, before + 1);
});

test('a cancelled preview cannot play over a newer one and disposal releases audio', async t => {
    const { provider, requests, elements } = await setup(t);
    await provider.checkReady();
    elements.aniwaffle_sample.value = 'おかえり！';
    const first = Promise.withResolvers();
    const playing = [];
    globalThis.Audio = class {
        constructor(url) { this.url = url; }
        play() { playing.push(this); }
        pause() { this.paused = true; }
    };
    let previous;
    const current = requests.send;
    requests.send = request => {
        if (previous) return current(request);
        previous = request;
        return first.promise;
    };
    const slow = provider.previewTtsVoice('v1');
    await new Promise(resolve => setImmediate(resolve));
    await provider.previewTtsVoice('v1');
    assert.ok(previous.signal.aborted);
    first.resolve(new Response('RIFF', { headers: { 'content-type': 'audio/wav' } }));
    await slow;
    assert.equal(playing.length, 1);
    provider.dispose();
    assert.ok(playing[0].paused);
    await assert.rejects(fetch(playing[0].url));
});

test('Reload only lets ST persist assignments after its voice map has been rebuilt', async t => {
    const { provider, elements, settings } = await setup(t);
    settings.voiceMap.Alice = 'Yuki · [v1]';
    elements.tts_enabled.checked = false;
    await assert.rejects(provider.onRefreshClick(), /Enable TTS/);
    elements.tts_enabled.checked = true;
    const map = Promise.withResolvers();
    pendingMap = map.promise;
    t.after(() => { pendingMap = undefined; });
    let saved = false;
    const done = provider.onRefreshClick().then(() => { saved = true; });
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(saved, false);
    map.resolve();
    await done;
    assert.equal(saved, true);
    assert.equal(settings.voiceMap.Alice, 'Yuki · [v1]');
});
