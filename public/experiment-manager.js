class ExperimentManager {
    constructor(simulator) {
        this.simulator = simulator;
        this.sessionId = null;
        this.isRecording = false;
        this.recordingBuffer = [];
        this.currentProtocol = null;
        this.protocolStartTime = null;
        this.stimulusActive = false;
        this.stimulusStartTime = null;
        this.preTriggerSamples = [];
        this.postTriggerSamples = [];
        this.preTriggerDuration = 500;
        this.stimulusDuration = 2000;
        this.postTriggerDuration = 3000;
        this.autoSaveEnabled = true;
        this.callbacks = {};
    }

    on(event, callback) {
        if (!this.callbacks[event]) this.callbacks[event] = [];
        this.callbacks[event].push(callback);
    }

    trigger(event, data) {
        if (this.callbacks[event]) this.callbacks[event].forEach(cb => cb(data));
    }

    async startSession() {
        try {
            const res = await fetch('/api/experiment/start', { method: 'POST' });
            const data = await res.json();
            this.sessionId = data.sessionId;
            this.trigger('sessionStarted', { sessionId: this.sessionId });
            return data.sessionId;
        } catch (e) {
            console.error('启动会话失败:', e);
            return null;
        }
    }

    startManualRecording() {
        this.isRecording = true;
        this.recordingBuffer = [];
        this.preTriggerSamples = [];
        this.trigger('recordingStarted');
    }

    recordSample(state) {
        if (!this.isRecording) return;
        const now = Date.now();
        const sample = {
            timestamp: now,
            lightIntensity: state.lightIntensity,
            wavelength: state.wavelength,
            rhodopsinActivation: state.rhodopsinActivation,
            channelClosure: state.channelClosure,
            membranePotential: state.membranePotential,
            neurotransmitter: state.neurotransmitter
        };
        if (!this.stimulusActive) {
            this.preTriggerSamples.push(sample);
            const cutoff = now - this.preTriggerDuration;
            this.preTriggerSamples = this.preTriggerSamples.filter(s => s.timestamp > cutoff);
        } else {
            this.recordingBuffer.push(sample);
            const elapsed = now - this.stimulusStartTime;
            if (elapsed > this.stimulusDuration + this.postTriggerDuration) this.stopRecordingAndSave();
        }
    }

    triggerStimulus(intensity, wavelength, duration = null) {
        if (!this.isRecording) this.startManualRecording();
        this.simulator.lightIntensity = intensity;
        this.simulator.wavelength = wavelength;
        this.stimulusActive = true;
        this.stimulusStartTime = Date.now();
        this.currentProtocol = { intensity, wavelength, duration: duration || this.stimulusDuration };
        this.trigger('stimulusTriggered', this.currentProtocol);
        if (duration) setTimeout(() => {
            this.simulator.lightIntensity = 0;
            this.stimulusActive = false;
        }, duration);
    }

    stopRecordingAndSave() {
        this.isRecording = false;
        this.simulator.lightIntensity = 0;
        this.stimulusActive = false;
        const fullRecording = this.assembleFullRecording();
        const analysis = this.analyzeRecording(fullRecording);
        if (this.autoSaveEnabled && this.sessionId) {
            this.saveRecord(fullRecording, analysis);
        }
        this.trigger('recordingComplete', { recording: fullRecording, analysis });
        return { recording: fullRecording, analysis };
    }

    assembleFullRecording() {
        const now = Date.now();
        const baselineStart = this.stimulusStartTime ? this.stimulusStartTime - this.preTriggerDuration : now;
        const stimulusEnd = this.stimulusStartTime ? this.stimulusStartTime + this.stimulusDuration : now;
        const recoveryEnd = stimulusEnd + this.postTriggerDuration;
        const allSamples = [...this.preTriggerSamples, ...this.recordingBuffer];
        const phases = { baseline: [], stimulus: [], recovery: [] };
        allSamples.forEach(sample => {
            const t = sample.timestamp;
            sample.elapsed = t - baselineStart;
            if (t < this.stimulusStartTime) { sample.phase = 'baseline'; phases.baseline.push(sample); }
            else if (t <= stimulusEnd) { sample.phase = 'stimulus'; phases.stimulus.push(sample); }
            else if (t <= recoveryEnd) { sample.phase = 'recovery'; phases.recovery.push(sample); }
        });
        return {
            metadata: {
                baselineStart, stimulusStart: this.stimulusStartTime, stimulusEnd, recoveryEnd,
                preTriggerDuration: this.preTriggerDuration, stimulusDuration: this.stimulusDuration,
                postTriggerDuration: this.postTriggerDuration, sampleCount: allSamples.length,
                protocol: this.currentProtocol
            },
            phases, timeseries: allSamples
        };
    }

    analyzeRecording(recording) {
        const getStats = (arr, key) => {
            if (!arr || !arr.length) return null;
            const values = arr.map(x => x[key]).filter(v => v != null);
            if (!values.length) return null;
            return {
                min: Math.min(...values), max: Math.max(...values),
                mean: values.reduce((a, b) => a + b, 0) / values.length,
                first: values[0], last: values[values.length - 1]
            };
        };
        const baselineVm = getStats(recording.phases.baseline, 'membranePotential');
        const stimulusVm = getStats(recording.phases.stimulus, 'membranePotential');
        const recoveryVm = getStats(recording.phases.recovery, 'membranePotential');
        let tau = null;
        if (recording.phases.recovery && recording.phases.recovery.length > 10) {
            const vm = recording.phases.recovery.map(r => r.membranePotential);
            const v0 = vm[0], vInf = vm[vm.length - 1];
            const target = v0 + (vInf - v0) * (1 - 1 / Math.E);
            for (let i = 0; i < vm.length; i++) {
                if (vm[i] >= target) { tau = recording.phases.recovery[i].elapsed - recording.phases.recovery[0].elapsed; break; }
            }
        }
        return {
            baseline: { membranePotential: baselineVm },
            stimulus: {
                membranePotential: stimulusVm,
                peakAmplitude: baselineVm && stimulusVm ? stimulusVm.last - baselineVm.last : null
            },
            recovery: { membranePotential: recoveryVm, timeConstantTau: tau }
        };
    }

    async saveRecord(recording, analysis) {
        if (!this.sessionId) return null;
        try {
            const state = this.simulator.cascade.getState();
            const res = await fetch('/api/experiment/record', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    sessionId: this.sessionId,
                    stimulusProtocol: recording.metadata.protocol,
                    moduleConfigs: this.simulator.cascade.getAllConfigs(),
                    timeseries: recording.timeseries, analysis,
                    lightIntensity: recording.metadata.protocol?.intensity,
                    wavelength: recording.metadata.protocol?.wavelength,
                    finalMembranePotential: state.membranePotential,
                    score: this.simulator.score
                })
            });
            const data = await res.json();
            this.trigger('recordSaved', data);
            return data.recordId;
        } catch (e) { console.error('保存记录失败:', e); return null; }
    }

    async runProtocol(protocol) {
        const { name, intensity, wavelength, duration, repetitions, isi } = protocol;
        if (!this.sessionId) await this.startSession();
        for (let i = 0; i < repetitions; i++) {
            this.trigger('protocolProgress', { current: i + 1, total: repetitions });
            this.startManualRecording();
            await this.delay(this.preTriggerDuration);
            this.triggerStimulus(intensity, wavelength, duration);
            await this.delay(duration + this.postTriggerDuration + isi);
        }
        this.trigger('protocolComplete', { protocol });
    }

    delay(ms) { return new Promise(resolve => setTimeout(resolve, ms)); }

    stop() {
        this.isRecording = false;
        this.stimulusActive = false;
        this.simulator.lightIntensity = 0;
    }

    getPresetProtocols() {
        return [
            { id: 'flash_weak', name: '弱闪光刺激', intensity: 25, wavelength: 507, duration: 2000, repetitions: 3, isi: 1000 },
            { id: 'flash_strong', name: '强闪光刺激', intensity: 80, wavelength: 507, duration: 2000, repetitions: 3, isi: 1000 },
            { id: 'spectrum_scan', name: '光谱扫描', intensity: 50, wavelength: 507, duration: 1500, repetitions: 1, isi: 500,
              wavelengths: [420, 450, 480, 507, 550, 600] },
            { id: 'intensity_series', name: '强度梯度', wavelength: 507, duration: 1500, repetitions: 2, isi: 1000,
              intensities: [10, 25, 50, 75, 100] }
        ];
    }

    async exportRecord(recordId) {
        window.open(`/api/export/${recordId}`, '_blank');
    }

    async getAllRecords() {
        try {
            const res = await fetch('/api/experiments');
            const data = await res.json();
            return data.records;
        } catch (e) { return []; }
    }

    setRecordingParams(params) {
        if (params.preTriggerDuration != null) this.preTriggerDuration = params.preTriggerDuration;
        if (params.stimulusDuration != null) this.stimulusDuration = params.stimulusDuration;
        if (params.postTriggerDuration != null) this.postTriggerDuration = params.postTriggerDuration;
    }
}

if (typeof module !== 'undefined' && module.exports) module.exports = ExperimentManager;
