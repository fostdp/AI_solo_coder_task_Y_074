const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = 3000;
const DATA_DIR = path.join(__dirname, 'data');

if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

const RECORDS_FILE = path.join(DATA_DIR, 'experiment_records.json');
const SESSIONS_FILE = path.join(DATA_DIR, 'sessions.json');

function loadJSON(filePath, defaultVal = []) {
    try {
        if (fs.existsSync(filePath)) return JSON.parse(fs.readFileSync(filePath, 'utf8'));
    } catch (e) { console.error('加载文件失败:', e); }
    return defaultVal;
}

function saveJSON(filePath, data) {
    try { fs.writeFileSync(filePath, JSON.stringify(data, null, 2)); }
    catch (e) { console.error('保存文件失败:', e); }
}

let experimentRecords = loadJSON(RECORDS_FILE, []);
let sessions = loadJSON(SESSIONS_FILE, {});

const MIME_TYPES = {
    '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript',
    '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg'
};

class TimeWindowRecorder {
    constructor(options = {}) {
        this.preTriggerDuration = options.preTriggerDuration || 500;
        this.stimulusDuration = options.stimulusDuration || 2000;
        this.postTriggerDuration = options.postTriggerDuration || 3000;
        this.samplingRate = options.samplingRate || 60;
        this.buffer = [];
        this.isRecording = false;
        this.hasTriggered = false;
        this.startTime = null;
        this.stimulusStartTime = null;
    }

    start() {
        this.buffer = [];
        this.isRecording = true;
        this.hasTriggered = false;
        this.startTime = Date.now();
        this.stimulusStartTime = null;
    }

    addSample(data) {
        if (!this.isRecording) return;
        const timestamp = Date.now();
        const elapsed = timestamp - this.startTime;
        this.buffer.push({ timestamp, elapsed, ...data });
        if (data.lightIntensity > 0 && !this.hasTriggered) {
            this.hasTriggered = true;
            this.stimulusStartTime = timestamp;
        }
    }

    shouldStop() {
        if (!this.hasTriggered || !this.stimulusStartTime) return false;
        return Date.now() - this.stimulusStartTime > this.stimulusDuration + this.postTriggerDuration;
    }

    getFullRecording() {
        const stimulusStart = this.stimulusStartTime || this.startTime;
        const baselineStart = stimulusStart - this.preTriggerDuration;
        const recoveryEnd = stimulusStart + this.stimulusDuration + this.postTriggerDuration;
        const phases = { baseline: [], stimulus: [], recovery: [], full: [] };
        this.buffer.forEach(sample => {
            const t = sample.timestamp;
            sample.phase = 'unknown';
            if (t < stimulusStart) { sample.phase = 'baseline'; phases.baseline.push(sample); }
            else if (t <= stimulusStart + this.stimulusDuration) { sample.phase = 'stimulus'; phases.stimulus.push(sample); }
            else if (t <= recoveryEnd) { sample.phase = 'recovery'; phases.recovery.push(sample); }
            phases.full.push(sample);
        });
        const analysis = this.analyzePhases(phases);
        return {
            metadata: {
                preTriggerDuration: this.preTriggerDuration,
                stimulusDuration: this.stimulusDuration,
                postTriggerDuration: this.postTriggerDuration,
                totalDuration: this.preTriggerDuration + this.stimulusDuration + this.postTriggerDuration,
                samplingRate: this.samplingRate,
                sampleCount: this.buffer.length,
                stimulusStartTime: this.stimulusStartTime,
                recordingStartTime: this.startTime
            },
            phases, analysis
        };
    }

    analyzePhases(phases) {
        const getStats = (arr, key) => {
            if (!arr.length) return null;
            const values = arr.map(x => x[key]).filter(v => v != null);
            if (!values.length) return null;
            return {
                min: Math.min(...values), max: Math.max(...values),
                mean: values.reduce((a, b) => a + b, 0) / values.length,
                last: values[values.length - 1], first: values[0]
            };
        };
        return {
            baseline: { membranePotential: getStats(phases.baseline, 'membranePotential'), rhodopsin: getStats(phases.baseline, 'rhodopsinActivation') },
            stimulus: { membranePotential: getStats(phases.stimulus, 'membranePotential'), peakAmplitude: getStats(phases.stimulus, 'membranePotential')?.max - getStats(phases.baseline, 'membranePotential')?.min },
            recovery: { membranePotential: getStats(phases.recovery, 'membranePotential'), tau: this.estimateTimeConstant(phases.recovery) }
        };
    }

    estimateTimeConstant(recoveryPhase) {
        if (recoveryPhase.length < 10) return null;
        const vm = recoveryPhase.map(r => r.membranePotential);
        const v0 = vm[0], vInf = vm[vm.length - 1];
        const target = v0 + (vInf - v0) * (1 - 1 / Math.E);
        for (let i = 0; i < vm.length; i++) {
            if (vm[i] >= target) return recoveryPhase[i].elapsed - recoveryPhase[0].elapsed;
        }
        return null;
    }

    stop() { this.isRecording = false; return this.getFullRecording(); }
}

const visualFunctions = {
    scotopic: { name: 'CIE 1951暗视觉 (视杆细胞)', peakWavelength: 507, data: [] },
    photopic: { name: 'CIE 1924明视觉 (视锥细胞)', peakWavelength: 555, data: [] }
};

(function initVisualFunctions() {
    const scotopic = [
        [380, 0.00006], [390, 0.00022], [400, 0.00093], [410, 0.00348], [420, 0.0116],
        [430, 0.0359], [440, 0.0963], [450, 0.208], [460, 0.377], [470, 0.587],
        [480, 0.793], [490, 0.929], [500, 0.982], [507, 1.000], [510, 0.997],
        [520, 0.935], [530, 0.811], [540, 0.650], [550, 0.481], [560, 0.329],
        [570, 0.208], [580, 0.121], [590, 0.0655], [600, 0.0332], [610, 0.0159],
        [620, 0.00737], [630, 0.00334], [640, 0.00150], [650, 0.00067],
        [700, 0.00001], [750, 0.000001]
    ];
    const photopic = [
        [380, 0.00004], [390, 0.00012], [400, 0.00040], [410, 0.00121], [420, 0.00400],
        [430, 0.0116], [440, 0.0230], [450, 0.0380], [460, 0.0600], [470, 0.0910],
        [480, 0.139], [490, 0.208], [500, 0.323], [510, 0.503], [520, 0.710],
        [530, 0.862], [540, 0.954], [550, 0.995], [555, 1.000], [560, 0.995],
        [570, 0.952], [580, 0.870], [590, 0.757], [600, 0.631], [610, 0.503],
        [620, 0.381], [630, 0.265], [640, 0.175], [650, 0.107], [660, 0.061],
        [670, 0.032], [680, 0.017], [690, 0.0082], [700, 0.0041], [750, 0.0001]
    ];
    visualFunctions.scotopic.data = scotopic;
    visualFunctions.photopic.data = photopic;
})();

function getSensitivity(wavelength, type = 'scotopic') {
    const curve = visualFunctions[type].data;
    if (wavelength <= curve[0][0]) return curve[0][1];
    if (wavelength >= curve[curve.length - 1][0]) return curve[curve.length - 1][1];
    for (let i = 0; i < curve.length - 1; i++) {
        if (wavelength >= curve[i][0] && wavelength <= curve[i + 1][0]) {
            const t = (wavelength - curve[i][0]) / (curve[i + 1][0] - curve[i][0]);
            return curve[i][1] + t * (curve[i + 1][1] - curve[i][1]);
        }
    }
    return 0;
}

const server = http.createServer((req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    if (req.method === 'OPTIONS') { res.writeHead(200); res.end(); return; }

    if (req.method === 'GET' && req.url === '/api/visual-functions') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, functions: visualFunctions }));
        return;
    }

    if (req.method === 'GET' && req.url.startsWith('/api/sensitivity')) {
        const url = new URL(req.url, `http://${req.headers.host}`);
        const wavelength = parseFloat(url.searchParams.get('wl') || 507);
        const type = url.searchParams.get('type') || 'scotopic';
        const sensitivity = getSensitivity(wavelength, type);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, wavelength, type, sensitivity }));
        return;
    }

    if (req.method === 'POST' && req.url === '/api/experiment/start') {
        const sessionId = 'sess_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
        sessions[sessionId] = { id: sessionId, startTime: new Date().toISOString(), status: 'recording', records: [], metadata: {} };
        saveJSON(SESSIONS_FILE, sessions);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, sessionId }));
        return;
    }

    if (req.method === 'POST' && req.url.startsWith('/api/experiment/record')) {
        let body = '';
        req.on('data', chunk => body += chunk);
        req.on('end', () => {
            try {
                const data = JSON.parse(body);
                const recordId = 'rec_' + Date.now();
                const record = {
                    id: recordId, sessionId: data.sessionId, timestamp: new Date().toISOString(),
                    stimulusProtocol: data.stimulusProtocol || {},
                    moduleConfigs: data.moduleConfigs || {},
                    timeseries: data.timeseries || [],
                    analysis: data.analysis || {},
                    metadata: {
                        lightIntensity: data.lightIntensity, wavelength: data.wavelength,
                        finalMembranePotential: data.finalMembranePotential, score: data.score || 0
                    }
                };
                experimentRecords.push(record);
                if (data.sessionId && sessions[data.sessionId]) { sessions[data.sessionId].records.push(recordId); saveJSON(SESSIONS_FILE, sessions); }
                saveJSON(RECORDS_FILE, experimentRecords);
                res.writeHead(200, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ success: true, recordId }));
            } catch (e) { res.writeHead(400); res.end(JSON.stringify({ success: false, error: e.message })); }
        });
        return;
    }

    if (req.method === 'GET' && req.url === '/api/experiments') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, count: experimentRecords.length, records: experimentRecords }));
        return;
    }

    if (req.method === 'GET' && req.url.startsWith('/api/experiment/')) {
        const id = req.url.split('/').pop();
        const record = experimentRecords.find(r => r.id === id);
        if (record) { res.writeHead(200); res.end(JSON.stringify({ success: true, record })); }
        else { res.writeHead(404); res.end(JSON.stringify({ success: false, error: 'Not found' })); }
        return;
    }

    if (req.method === 'GET' && req.url === '/api/sessions') {
        res.writeHead(200); res.end(JSON.stringify({ success: true, count: Object.keys(sessions).length, sessions }));
        return;
    }

    if (req.method === 'DELETE' && req.url === '/api/experiments') {
        experimentRecords = []; sessions = {};
        saveJSON(RECORDS_FILE, experimentRecords); saveJSON(SESSIONS_FILE, sessions);
        res.writeHead(200); res.end(JSON.stringify({ success: true, message: 'All cleared' }));
        return;
    }

    if (req.method === 'GET' && req.url.startsWith('/api/export/')) {
        const id = req.url.split('/').pop();
        const record = experimentRecords.find(r => r.id === id);
        if (!record) { res.writeHead(404); res.end(JSON.stringify({ success: false })); return; }
        let csv = 'time_ms,phase,lightIntensity,wavelength,rhodopsin,channelClosure,membranePotential,neurotransmitter\n';
        record.timeseries.forEach(pt => {
            csv += `${pt.elapsed || pt.time || ''},${pt.phase || ''},${pt.lightIntensity || ''},${pt.wavelength || ''},${pt.rhodopsinActivation || ''},${pt.channelClosure || ''},${(pt.membranePotential || '').toFixed(2)},${pt.neurotransmitter || ''}\n`;
        });
        res.setHeader('Content-Type', 'text/csv');
        res.setHeader('Content-Disposition', `attachment; filename="experiment_${id}.csv"`);
        res.end(csv);
        return;
    }

    let filePath = '.' + req.url;
    if (filePath === './' || filePath === '.') filePath = './public/index.html';
    if (!filePath.includes('.')) filePath += '.html';
    filePath = path.join(__dirname, 'public', filePath.replace('/public/', ''));

    const ext = path.extname(filePath);
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    fs.readFile(filePath, (err, content) => {
        if (err) {
            if (err.code === 'ENOENT') {
                res.writeHead(404); res.end('Not Found');
            } else { res.writeHead(500); res.end('Server Error'); }
        } else { res.writeHead(200, { 'Content-Type': contentType }); res.end(content); }
    });
});

server.listen(PORT, () => {
    console.log(`🚀 工程化视网膜模拟器服务器运行在 http://localhost:${PORT}`);
    console.log(`📁 数据存储目录: ${DATA_DIR}`);
    console.log(`🧬 已加载 CIE 标准视觉函数`);
    console.log(`   • CIE 1951暗视觉 (视杆细胞, 峰值507nm)`);
    console.log(`   • CIE 1924明视觉 (视锥细胞, 峰值555nm)`);
});
