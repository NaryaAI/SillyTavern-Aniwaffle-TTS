import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chooseModel, loadCatalog, synthesize } from '../api.js';

const mono = { name: 'Mono', id: 'waffle:0.1-preview', channels: 1 };
const flash = { name: 'Flash', id: 'waffle:0.1-flash-preview', channels: 1 };
const stereo = { name: 'Stereo', id: 'waffle:0.1-stereo-preview', channels: 2 };
const models = [mono, flash, stereo];
const voice = { id: 'builtin_voice_062', name: 'Nagi' };

function catalog(voices, modelList = models) {
    return { send: async req => {
        assert.equal(req.method, 'GET');
        assert.deepEqual(req.auth, { mode: 'bearer' });
        assert.equal(req.body, undefined);
        if (req.url === 'https://aniwaffle.com/v1/models') return Response.json({ models: modelList });
        assert.equal(req.url, 'https://aniwaffle.com/v1/voices');
        return Response.json({ voices });
    } };
}

test('use a saved model, then Flash, then another available mono model', () => {
    assert.equal(chooseModel(models, stereo.id), stereo);
    assert.equal(chooseModel(models), flash);
    assert.equal(chooseModel([stereo, mono], 'retired'), mono);
    assert.equal(chooseModel([stereo]), stereo);
});

test('keep the two-channel model when the list names it by its other ID', () => {
    const asmr = { name: 'Waffle ASMR 1.0', id: 'waffle:1.0-asmr', channels: 2 };
    assert.equal(chooseModel([mono, flash, asmr], stereo.id), asmr);
    assert.equal(chooseModel([mono, flash, stereo], asmr.id), stereo);
    assert.equal(chooseModel([mono, flash], stereo.id), flash);
});

test('discover voices by name, keep duplicate names distinct, reject unsafe preview IDs', async () => {
    const result = await loadCatalog(catalog([
        voice, voice, { id: 'my_clone', name: 'Nagi' },
        { id: 'ja', name: '<b>しずく</b> &amp; 恋' }, { id: "x')", name: 'Broken' },
    ]));
    assert.deepEqual(result.models, models);
    assert.deepEqual(result.voices.map(v => v.voice_id), [voice.id, 'my_clone', 'ja']);
    assert.match(result.voices[0].name, /^Nagi/);
    assert.notEqual(result.voices[0].name, result.voices[1].name);
    assert.doesNotMatch(result.voices[2].name, /[<>&]/);
    assert.match(result.voices[2].name, /しずく/);
});

test('do not synthesize with an empty catalog or a non-Waffle model', async () => {
    await assert.rejects(loadCatalog(catalog([])), /No Aniwaffle voices/);
    await assert.rejects(loadCatalog(catalog([voice], [{ id: 'tts-1', name: 'Other' }])), /No Waffle models/);
});

test('forward the selected model and voice, inline tags and playback response untouched', async () => {
    const text = '<left:near><happy>おかえり！</happy></left:near> [laughing] <right:far>ここだよ。</right:far>';
    const { signal } = new AbortController();
    const response = new Response('RIFF', { headers: { 'Content-Type': 'audio/wav' } });
    const requests = { send: async request => {
        assert.deepEqual(request, {
            url: 'https://aniwaffle.com/v1/audio/speech', method: 'POST',
            auth: { mode: 'bearer' }, signal,
            body: { model: stereo.id, voice: voice.id, input: text, response_format: 'wav' },
        });
        return response;
    } };
    assert.equal(await synthesize(requests, signal, stereo.id, voice.id, text), response);
    assert.equal(response.bodyUsed, false);
});

for (const status of [401, 402, 403, 429, 500]) {
    test(`HTTP ${status} has a safe error with no billable retry`, async () => {
        let calls = 0;
        const requests = { send: async () => {
            calls++;
            return Response.json({ detail: '<b>private</b>' }, { status });
        } };
        await assert.rejects(synthesize(requests, undefined, mono.id, voice.id, 'Hello'), error => {
            assert.match(error.message, new RegExp('HTTP ' + status));
            assert.doesNotMatch(error.message, /private/);
            return true;
        });
        assert.equal(calls, 1);
    });
}

test('a success status with JSON cannot enter the playback queue', async () => {
    await assert.rejects(synthesize({ send: async () => Response.json({}) }, undefined, flash.id, voice.id, 'Hi'), /audio/);
});

test('exclude mixed-workspace routes that cannot take a Waffle model', async () => {
    const pcm = ['pcm_24000', 'pcm_44100', 'pcm_48000'];
    const { voices } = await loadCatalog(catalog([
        { ...voice, output_formats: [...pcm, 'aac_44100_128'] },
        { id: 'eleven', name: 'Nagi · Eleven', output_formats: ['opus_48000_64', 'pcm_44100', 'pcm_24000', 'pcm_16000'] },
        { id: 'fish', name: 'Nagi · Fish', output_formats: ['pcm_16000', 'pcm_44100', 'opus_48000_64'] },
        { id: 'clone', name: 'Nagi', output_formats: pcm },
    ], [{ ...mono, output_formats: [...pcm, 'aac_44100_128'] }, { ...stereo, output_formats: pcm }]));
    assert.deepEqual(voices.map(item => item.voice_id), [voice.id, 'clone']);
});
