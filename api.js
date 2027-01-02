// The host is also the identity SillyTavern uses to look up the server-side key.
export const API = 'https://aniwaffle.com/v1';

const errors = {
    400: 'Check the voice, text and inline tags.',
    401: 'Check your Aniwaffle API key, then reload.',
    402: 'Check your credit balance and text length.',
    403: 'Check workspace access or try Waffle Mono Flash.',
    422: 'Check the voice, text and inline tags.',
    429: 'Too many requests. Wait a moment and try again.',
};

async function request(providerRequests, path, signal, body) {
    const response = await providerRequests.send({
        url: API + path,
        method: body ? 'POST' : 'GET',
        auth: { mode: 'bearer' },
        body,
        signal,
    });
    if (!response.ok) {
        // The host may display errors as HTML. Never echo arbitrary upstream content.
        const message = errors[response.status] ?? 'Please try again later.';
        throw new Error(`Aniwaffle (HTTP ${response.status}). ${message}`);
    }
    return response;
}

function voiceOptions(voices, models) {
    // A mixed workspace can also list Fish and ElevenLabs routes. /voices
    // advertises the formats of the voice's default model, without a provider
    // field. Keep routes matching a Waffle model when both lists supply formats.
    const formats = models.map(model => model.output_formats).filter(list => Array.isArray(list) && list.length);
    const result = new Map();
    for (const voice of voices) {
        const { id, name } = voice ?? {};
        // The host interpolates the ID into an inline preview handler and the label
        // into both HTML and a plain-text option. Keep each safe in both contexts.
        if (typeof id !== 'string' || !/^[a-zA-Z0-9_.:-]+$/.test(id)) continue;
        if (formats.length && Array.isArray(voice.output_formats)
            && !formats.some(list => list.every(format => voice.output_formats.includes(format)))) continue;
        const title = String(name ?? '').replaceAll('<', '＜').replaceAll('>', '＞')
            .replaceAll('&', '＆').replace(/\s+/g, ' ').trim() || 'Voice';
        // SillyTavern persists the label, not the voice ID. Always disambiguate
        // clones, even when another voice of the same name is added later.
        const identifier = /^builtin_voice_[0-9]+$/.test(id) ? id.slice('builtin_voice_'.length) : '[' + id + ']';
        result.set(id, { name: `${title} · ${identifier}`, voice_id: id });
    }
    return [...result.values()];
}

export async function loadCatalog(providerRequests, signal) {
    const [modelData, voiceData] = await Promise.all(['/models', '/voices'].map(async path => {
        const response = await request(providerRequests, path, signal);
        return response.json();
    }));
    if (!Array.isArray(modelData?.models) || !Array.isArray(voiceData?.voices)) {
        throw new Error('Unexpected Aniwaffle catalog response. Try Reload.');
    }
    const models = modelData.models.filter(model =>
        typeof model?.id === 'string' && model.id.startsWith('waffle:') && typeof model.name === 'string');
    if (!models.length) throw new Error('No Waffle models are available. Try Reload.');
    const voices = voiceOptions(voiceData.voices, models);
    if (!voices.length) throw new Error('No Aniwaffle voices are available. Check the workspace and reload.');
    return { models, voices };
}

// The two-channel model has had two IDs. Keep it selected when the list names it by the other one.
const TWO_CHANNEL_IDS = ['waffle:0.1-stereo-preview', 'waffle:1.0-asmr'];

export function chooseModel(models, saved) {
    return models.find(model => model.id === saved)
        ?? (TWO_CHANNEL_IDS.includes(saved) ? models.find(model => TWO_CHANNEL_IDS.includes(model.id)) : undefined)
        ?? models.find(model => model.id.includes('-flash'))
        ?? models.find(model => model.channels === 1)
        ?? models[0];
}

export async function synthesize(providerRequests, signal, model, voice, input) {
    const response = await request(providerRequests, '/audio/speech', signal, {
        model, voice, input, response_format: 'wav',
    });
    if (!/^audio\//i.test(response.headers.get('content-type') ?? '')) {
        throw new Error('Aniwaffle did not return audio.');
    }
    return response;
}
