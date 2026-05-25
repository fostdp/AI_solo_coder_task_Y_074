class CascadeModule {
    constructor(name, config = {}) {
        this.name = name;
        this.config = {
            rate: 0.05,
            tau: 1000,
            gain: 1.0,
            baseline: 0,
            saturation: 100,
            noise: 0,
            ...config
        };
        this.state = this.config.baseline;
        this.input = 0;
        this.output = 0;
        this.history = [];
        this.maxHistory = 100;
    }

    setInput(value) {
        this.input = value;
    }

    getOutput() {
        return this.output;
    }

    getState() {
        return this.state;
    }

    setState(value) {
        this.state = Math.max(0, Math.min(this.config.saturation, value));
    }

    update(dt = 16) {
        const rate = this.config.rate * (dt / 16);
        const target = this.calculateTarget();
        this.state += (target - this.state) * rate;
        this.state = Math.max(0, Math.min(this.config.saturation, this.state));
        if (this.config.noise > 0) {
            this.state += (Math.random() - 0.5) * this.config.noise;
        }
        this.output = this.state * this.config.gain;
        this.history.push(this.output);
        if (this.history.length > this.maxHistory) {
            this.history.shift();
        }
        return this.output;
    }

    calculateTarget() {
        return this.input;
    }

    reset() {
        this.state = this.config.baseline;
        this.input = 0;
        this.output = 0;
        this.history = [];
    }

    setConfig(newConfig) {
        this.config = { ...this.config, ...newConfig };
    }

    getConfig() {
        return { ...this.config };
    }
}

class PhotoisomerizationModule extends CascadeModule {
    constructor(config = {}) {
        super('视紫红质光激活', {
            rate: 0.08,
            gain: 1.0,
            baseline: 0,
            saturation: 100,
            visualFunction: 'scotopic',
            ...config
        });
    }

    getSensitivity(wavelength) {
        if (typeof VisualFunctions !== 'undefined') {
            return VisualFunctions[this.config.visualFunction](wavelength);
        }
        const curve = { scotopic: { peak: 507, sigma: 45 }, photopic: { peak: 555, sigma: 50 } };
        const c = curve[this.config.visualFunction];
        const x = (wavelength - c.peak) / c.sigma;
        return Math.exp(-0.5 * x * x);
    }

    setInput(lightIntensity, wavelength = 507) {
        const sensitivity = this.getSensitivity(wavelength);
        this.input = lightIntensity * sensitivity;
    }

    calculateTarget() {
        return Math.min(this.input, this.config.saturation);
    }

    setVisualFunction(type) {
        this.config.visualFunction = type;
    }
}

class GProteinModule extends CascadeModule {
    constructor(config = {}) {
        super('G蛋白活化', {
            rate: 0.06,
            gain: 5.0,
            baseline: 0,
            saturation: 500,
            deactivationRate: 0.02,
            ...config
        });
        this.activeGProtein = 0;
    }

    update(dt = 16) {
        const rate = this.config.rate * (dt / 16);
        const deactRate = this.config.deactivationRate * (dt / 16);
        const activation = this.input * rate * this.config.gain;
        const deactivation = this.activeGProtein * deactRate;
        this.activeGProtein += activation - deactivation;
        this.activeGProtein = Math.max(0, Math.min(this.config.saturation, this.activeGProtein));
        this.state = this.activeGProtein;
        this.output = this.activeGProtein;
        this.history.push(this.output);
        if (this.history.length > this.maxHistory) {
            this.history.shift();
        }
        return this.output;
    }

    reset() {
        super.reset();
        this.activeGProtein = 0;
    }
}

class PDEModule extends CascadeModule {
    constructor(config = {}) {
        super('PDE激活', {
            rate: 0.07,
            gain: 2.0,
            baseline: 0,
            saturation: 1000,
            turnoverRate: 0.03,
            ...config
        });
        this.activePDE = 0;
    }

    update(dt = 16) {
        const rate = this.config.rate * (dt / 16);
        const turnover = this.config.turnoverRate * (dt / 16);
        const activation = this.input * rate;
        const inactivation = this.activePDE * turnover;
        this.activePDE += activation - inactivation;
        this.activePDE = Math.max(0, Math.min(this.config.saturation, this.activePDE));
        this.state = this.activePDE;
        this.output = this.activePDE * this.config.gain;
        this.history.push(this.output);
        if (this.history.length > this.maxHistory) {
            this.history.shift();
        }
        return this.output;
    }

    reset() {
        super.reset();
        this.activePDE = 0;
    }
}

class cGMPModule extends CascadeModule {
    constructor(config = {}) {
        super('cGMP水解', {
            rate: 0.04,
            gain: 1.0,
            baseline: 100,
            saturation: 100,
            synthesisRate: 0.02,
            hydrolysisGain: 0.1,
            ...config
        });
        this.cGMP = this.config.baseline;
    }

    update(dt = 16) {
        const rate = this.config.rate * (dt / 16);
        const synthesisRate = this.config.synthesisRate * (dt / 16);
        const hydrolysis = this.input * this.config.hydrolysisGain * rate;
        const synthesis = (this.config.baseline - this.cGMP) * synthesisRate;
        this.cGMP += synthesis - hydrolysis;
        this.cGMP = Math.max(0, Math.min(this.config.saturation, this.cGMP));
        this.state = this.cGMP;
        this.output = this.cGMP;
        this.history.push(this.output);
        if (this.history.length > this.maxHistory) {
            this.history.shift();
        }
        return this.output;
    }

    reset() {
        this.cGMP = this.config.baseline;
        super.reset();
    }
}

class ChannelModule extends CascadeModule {
    constructor(config = {}) {
        super('CNG离子通道', {
            rate: 0.05,
            gain: 1.0,
            baseline: 100,
            saturation: 100,
            cGMPHalf: 50,
            hillCoeff: 2,
            ...config
        });
        this.openProbability = 100;
    }

    calculateTarget() {
        const cGMP = this.input;
        const cGMPHalf = this.config.cGMPHalf;
        const hill = this.config.hillCoeff;
        const ratio = cGMP / cGMPHalf;
        const openProb = 100 * (Math.pow(ratio, hill) / (1 + Math.pow(ratio, hill)));
        return openProb;
    }

    update(dt = 16) {
        super.update(dt);
        this.openProbability = this.output;
        return 100 - this.output;
    }

    getClosure() {
        return 100 - this.openProbability;
    }

    reset() {
        this.openProbability = 100;
        super.reset();
    }
}

class MembranePotentialModule extends CascadeModule {
    constructor(config = {}) {
        super('膜电位', {
            rate: 0.03,
            gain: 1.0,
            baseline: -40,
            darkPotential: -40,
            lightPotential: -70,
            capacitance: 1,
            leakConductance: 0.1,
            cngConductance: 0.5,
            reversalPotential: 0,
            ...config
        });
        this.Vm = this.config.baseline;
        this.IonicCurrent = 0;
    }

    update(dt = 16) {
        const channelClosure = this.input;
        const openFraction = (100 - channelClosure) / 100;
        const Icng = this.config.cngConductance * openFraction * (this.Vm - this.config.reversalPotential);
        const Ileak = this.config.leakConductance * (this.Vm - this.config.darkPotential);
        this.IonicCurrent = -(Icng + Ileak);
        const dV = this.IonicCurrent / this.config.capacitance * (dt / 1000);
        this.Vm += dV;
        const rate = this.config.rate * (dt / 16);
        const target = this.config.darkPotential + openFraction * (this.config.lightPotential - this.config.darkPotential);
        this.Vm += (target - this.Vm) * rate * 0.5;
        this.Vm = Math.max(this.config.lightPotential - 5, Math.min(this.config.darkPotential + 5, this.Vm));
        this.state = this.Vm;
        this.output = this.Vm;
        this.history.push(this.output);
        if (this.history.length > this.maxHistory) {
            this.history.shift();
        }
        return this.output;
    }

    getCurrent() {
        return this.IonicCurrent;
    }

    reset() {
        this.Vm = this.config.baseline;
        this.IonicCurrent = 0;
        super.reset();
    }
}

class NeurotransmitterModule extends CascadeModule {
    constructor(config = {}) {
        super('神经递质释放', {
            rate: 0.04,
            gain: 1.0,
            baseline: 100,
            saturation: 100,
            threshold: -50,
            releaseGain: 2,
            ...config
        });
        this.releaseRate = 100;
    }

    update(dt = 16) {
        const Vm = this.input;
        const rate = this.config.rate * (dt / 16);
        const normalizedV = Math.max(0, Math.min(1, (Vm - this.config.lightPotential) / (-30)));
        const targetRelease = normalizedV * 100;
        this.releaseRate += (targetRelease - this.releaseRate) * rate;
        this.releaseRate = Math.max(0, Math.min(100, this.releaseRate));
        this.state = this.releaseRate;
        this.output = this.releaseRate;
        this.history.push(this.output);
        if (this.history.length > this.maxHistory) {
            this.history.shift();
        }
        return this.output;
    }

    reset() {
        this.releaseRate = 100;
        super.reset();
    }
}

class CascadePipeline {
    constructor() {
        this.modules = [];
        this.lightIntensity = 0;
        this.wavelength = 507;
        this.time = 0;
        this.recording = [];
        this.isRecording = false;
    }

    addModule(module) {
        this.modules.push(module);
        return this;
    }

    createDefaultPipeline() {
        this.modules = [
            new PhotoisomerizationModule(),
            new GProteinModule(),
            new PDEModule(),
            new cGMPModule(),
            new ChannelModule(),
            new MembranePotentialModule(),
            new NeurotransmitterModule()
        ];
        return this;
    }

    setLight(intensity, wavelength = 507) {
        this.lightIntensity = intensity;
        this.wavelength = wavelength;
    }

    update(dt = 16) {
        this.time += dt;
        if (this.modules.length === 0) return null;
        const firstModule = this.modules[0];
        if (firstModule instanceof PhotoisomerizationModule) {
            firstModule.setInput(this.lightIntensity, this.wavelength);
        } else {
            firstModule.setInput(this.lightIntensity);
        }
        for (let i = 0; i < this.modules.length; i++) {
            const module = this.modules[i];
            if (i > 0) {
                module.setInput(this.modules[i - 1].getOutput());
            }
            module.update(dt);
        }
        if (this.isRecording) {
            this.recordState();
        }
        return this.getState();
    }

    getModule(name) {
        return this.modules.find(m => m.name === name);
    }

    getModuleNames() {
        return this.modules.map(m => m.name);
    }

    getState() {
        const state = {
            time: this.time,
            lightIntensity: this.lightIntensity,
            wavelength: this.wavelength,
            modules: {}
        };
        this.modules.forEach(m => {
            state.modules[m.name] = {
                state: m.getState(),
                output: m.getOutput()
            };
        });
        const mpModule = this.getModule('膜电位');
        const ntModule = this.getModule('神经递质释放');
        const chModule = this.getModule('CNG离子通道');
        const rhModule = this.getModule('视紫红质光激活');
        if (mpModule) state.membranePotential = mpModule.getOutput();
        if (ntModule) state.neurotransmitter = ntModule.getOutput();
        if (chModule) state.channelClosure = chModule.getClosure();
        if (rhModule) state.rhodopsinActivation = rhModule.getOutput();
        return state;
    }

    recordState() {
        this.recording.push(this.getState());
    }

    startRecording() {
        this.isRecording = true;
        this.recording = [];
    }

    stopRecording() {
        this.isRecording = false;
        return this.recording;
    }

    getRecording() {
        return this.recording;
    }

    reset() {
        this.modules.forEach(m => m.reset());
        this.time = 0;
        this.recording = [];
    }

    setModuleConfig(moduleName, config) {
        const module = this.getModule(moduleName);
        if (module) {
            module.setConfig(config);
            return true;
        }
        return false;
    }

    getModuleConfig(moduleName) {
        const module = this.getModule(moduleName);
        return module ? module.getConfig() : null;
    }

    getAllConfigs() {
        const configs = {};
        this.modules.forEach(m => {
            configs[m.name] = m.getConfig();
        });
        return configs;
    }
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        CascadeModule,
        PhotoisomerizationModule,
        GProteinModule,
        PDEModule,
        cGMPModule,
        ChannelModule,
        MembranePotentialModule,
        NeurotransmitterModule,
        CascadePipeline
    };
}
