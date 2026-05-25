class ModularRetinaSimulator {
    constructor(canvasId) {
        this.canvas = document.getElementById(canvasId);
        this.ctx = this.canvas.getContext('2d');
        this.cascade = new CascadePipeline();
        this.cascade.createDefaultPipeline();
        this.lightIntensity = 0;
        this.wavelength = 507;
        this.responseHistory = [];
        this.maxHistoryLength = 300;
        this.score = 0;
        this.targetState = null;
        this.particles = [];
        this.neurotransmitters = [];
        this.showConfigPanel = false;
        this.animationId = null;
        this.init();
    }

    init() {
        this.setupEventListeners();
        this.generateTarget();
        this.animate();
    }

    setupEventListeners() {
        const intensitySlider = document.getElementById('intensitySlider');
        const wavelengthSlider = document.getElementById('wavelengthSlider');
        if (intensitySlider) {
            intensitySlider.addEventListener('input', (e) => {
                this.lightIntensity = parseInt(e.target.value);
                if (document.getElementById('intensityValue')) {
                    document.getElementById('intensityValue').textContent = this.lightIntensity;
                }
            });
        }
        if (wavelengthSlider) {
            wavelengthSlider.addEventListener('input', (e) => {
                this.wavelength = parseInt(e.target.value);
                if (document.getElementById('wavelengthValue')) {
                    document.getElementById('wavelengthValue').textContent = this.wavelength;
                }
                this.updateWavelengthPreview();
            });
        }
        const submitBtn = document.getElementById('submitBtn');
        const resetBtn = document.getElementById('resetBtn');
        if (submitBtn) submitBtn.addEventListener('click', () => this.submitResponse());
        if (resetBtn) resetBtn.addEventListener('click', () => this.reset());
        const configToggle = document.getElementById('configToggle');
        if (configToggle) configToggle.addEventListener('click', () => this.toggleConfigPanel());
        this.updateWavelengthPreview();
    }

    wavelengthToRGB(wavelength) {
        let r, g, b;
        if (wavelength >= 380 && wavelength < 440) {
            r = -(wavelength - 440) / (440 - 380); g = 0; b = 1;
        } else if (wavelength >= 440 && wavelength < 490) {
            r = 0; g = (wavelength - 440) / (490 - 440); b = 1;
        } else if (wavelength >= 490 && wavelength < 510) {
            r = 0; g = 1; b = -(wavelength - 510) / (510 - 490);
        } else if (wavelength >= 510 && wavelength < 580) {
            r = (wavelength - 510) / (580 - 510); g = 1; b = 0;
        } else if (wavelength >= 580 && wavelength < 645) {
            r = 1; g = -(wavelength - 645) / (645 - 580); b = 0;
        } else { r = 1; g = 0; b = 0; }
        let factor = wavelength >= 380 && wavelength < 420 ? 0.3 + 0.7 * (wavelength - 380) / 40 :
                     wavelength >= 420 && wavelength < 645 ? 1 :
                     0.3 + 0.7 * (750 - wavelength) / 105;
        r = Math.round(255 * r * factor);
        g = Math.round(255 * g * factor);
        b = Math.round(255 * b * factor);
        return { r, g, b };
    }

    getWavelengthName(wavelength) {
        if (wavelength < 450) return '紫光';
        if (wavelength < 495) return '蓝光';
        if (wavelength < 570) return '绿光';
        if (wavelength < 590) return '黄光';
        if (wavelength < 620) return '橙光';
        return '红光';
    }

    updateWavelengthPreview() {
        const rgb = this.wavelengthToRGB(this.wavelength);
        const colorPreview = document.getElementById('colorPreview');
        if (colorPreview) colorPreview.style.backgroundColor = `rgb(${rgb.r}, ${rgb.g}, ${rgb.b})`;
        const colorName = document.getElementById('colorName');
        if (colorName) colorName.textContent = this.getWavelengthName(this.wavelength);
    }

    updateSimulation() {
        this.cascade.setLight(this.lightIntensity, this.wavelength);
        const state = this.cascade.update(16);
        this.responseHistory.push(state);
        if (this.responseHistory.length > this.maxHistoryLength) this.responseHistory.shift();
        this.updateParticles();
        this.updateNeurotransmitters();
        return state;
    }

    updateParticles() {
        const particleCount = Math.floor(this.lightIntensity / 8);
        while (this.particles.length < particleCount) {
            this.particles.push({
                x: Math.random() * this.canvas.width, y: 0,
                speed: 2 + Math.random() * 4, size: 2 + Math.random() * 3
            });
        }
        while (this.particles.length > particleCount) this.particles.pop();
        this.particles.forEach(p => {
            p.y += p.speed;
            if (p.y > this.canvas.height) { p.y = 0; p.x = Math.random() * this.canvas.width; }
        });
    }

    updateNeurotransmitters() {
        const state = this.cascade.getState();
        const ntLevel = state.neurotransmitter || 0;
        const ntCount = Math.floor(ntLevel / 8);
        while (this.neurotransmitters.length < ntCount) {
            this.neurotransmitters.push({
                x: 400 + (Math.random() - 0.5) * 60, y: 350 + Math.random() * 20,
                vx: (Math.random() - 0.5) * 1.5, vy: 1 + Math.random() * 0.8,
                size: 3 + Math.random() * 2, alpha: 1
            });
        }
        this.neurotransmitters = this.neurotransmitters.filter(nt => {
            nt.x += nt.vx; nt.y += nt.vy; nt.alpha -= 0.008;
            return nt.alpha > 0 && nt.y < this.canvas.height;
        });
    }

    drawRetina() {
        const ctx = this.ctx;
        ctx.fillStyle = '#0a0a15'; ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
        ctx.strokeStyle = 'rgba(100, 150, 200, 0.08)'; ctx.lineWidth = 1;
        for (let i = 0; i < 10; i++) { ctx.beginPath(); ctx.moveTo(0, 50 + i * 50); ctx.lineTo(this.canvas.width, 50 + i * 50); ctx.stroke(); }
        const state = this.cascade.getState();
        this.drawLayerLabel('色素上皮层', 60); this.drawRodOuterSegment(400, 80, 100, state.rhodopsinActivation || 0);
        this.drawLayerLabel('外核层', 200); this.drawCellBody(400, 220, 25, 'rgba(100, 200, 150, 0.7)', state.membranePotential || -40);
        this.drawLayerLabel('外网层', 270); this.drawSynapse(400, 280, state.channelClosure || 0);
        this.drawLayerLabel('内核层', 320); this.drawCellBody(400, 340, 20, 'rgba(150, 200, 255, 0.6)', state.membranePotential || -40);
        this.drawLayerLabel('神经节细胞层', 400); this.drawCellBody(400, 420, 22, 'rgba(255, 200, 100, 0.6)', state.membranePotential || -40);
        this.drawMembranePotentialGraph(50, 450, 200, 40); this.drawPhaseLegend(270, 455);
    }

    drawLayerLabel(text, y) {
        const ctx = this.ctx; ctx.fillStyle = 'rgba(100, 200, 255, 0.5)'; ctx.font = '12px Arial'; ctx.fillText(text, 20, y);
    }

    drawRodOuterSegment(x, y, height, activation) {
        const ctx = this.ctx; const width = 35;
        const gradient = ctx.createLinearGradient(x - width/2, y, x + width/2, y);
        gradient.addColorStop(0, 'rgba(120, 80, 180, 0.8)'); gradient.addColorStop(0.5, 'rgba(180, 100, 220, 0.9)'); gradient.addColorStop(1, 'rgba(120, 80, 180, 0.8)');
        ctx.fillStyle = gradient; ctx.beginPath(); ctx.roundRect(x - width/2, y, width, height, 5); ctx.fill();
        ctx.strokeStyle = 'rgba(200, 150, 255, 0.4)'; ctx.lineWidth = 1;
        for (let i = 0; i < 10; i++) { ctx.beginPath(); ctx.moveTo(x - width/2 + 5, y + 8 + i * 9); ctx.lineTo(x + width/2 - 5, y + 8 + i * 9); ctx.stroke(); }
        if (activation > 5) {
            ctx.shadowColor = `rgba(255, 80, 80, ${activation / 100})`; ctx.shadowBlur = 15 * (activation / 100);
            ctx.fillStyle = `rgba(255, 80, 80, ${activation / 200})`; ctx.beginPath(); ctx.roundRect(x - width/2, y, width, height, 5); ctx.fill(); ctx.shadowBlur = 0;
        }
    }

    drawCellBody(x, y, radius, color, membranePotential) {
        const ctx = this.ctx;
        ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(50, 100, 150, 0.9)'; ctx.beginPath(); ctx.arc(x, y, radius * 0.5, 0, Math.PI * 2); ctx.fill();
        const potentialColor = membranePotential < -55 ? 'rgba(100, 100, 255, 0.8)' : 'rgba(255, 100, 100, 0.8)';
        ctx.strokeStyle = potentialColor; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, radius + 2, 0, Math.PI * 2); ctx.stroke();
    }

    drawSynapse(x, y, channelClosure) {
        const ctx = this.ctx;
        ctx.strokeStyle = 'rgba(100, 200, 150, 0.7)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x, y - 25); ctx.lineTo(x, y + 25); ctx.stroke();
        ctx.fillStyle = 'rgba(255, 180, 100, 0.6)'; ctx.beginPath(); ctx.arc(x - 10, y, 6, 0, Math.PI * 2); ctx.arc(x + 10, y, 6, 0, Math.PI * 2); ctx.fill();
        const closure = channelClosure / 100;
        ctx.fillStyle = closure > 0.5 ? 'rgba(255, 100, 100, 0.8)' : 'rgba(100, 255, 100, 0.8)';
        ctx.fillRect(x - 18, y - 2, 36 * (1 - closure), 4);
    }

    drawMembranePotentialGraph(x, y, width, height) {
        const ctx = this.ctx;
        ctx.fillStyle = 'rgba(0, 0, 0, 0.5)'; ctx.fillRect(x, y, width, height);
        ctx.strokeStyle = 'rgba(100, 100, 100, 0.5)'; ctx.lineWidth = 1; ctx.setLineDash([5, 5]);
        ctx.beginPath(); ctx.moveTo(x, y + height/2); ctx.lineTo(x + width, y + height/2); ctx.stroke(); ctx.setLineDash([]);
        if (this.responseHistory.length > 1) {
            const displayData = this.responseHistory.slice(-50); const step = width / Math.max(displayData.length - 1, 1);
            const phases = ['baseline', 'stimulus', 'recovery']; const phaseColors = {
                'baseline': 'rgba(150, 255, 150, 0.9)', 'stimulus': 'rgba(100, 200, 255, 0.9)', 'recovery': 'rgba(255, 150, 100, 0.9)'
            };
            phases.forEach(phase => {
                ctx.strokeStyle = phaseColors[phase]; ctx.lineWidth = 2; ctx.beginPath(); let started = false;
                displayData.forEach((point, i) => {
                    const pointPhase = point.lightIntensity > 0 ? 'stimulus' : (point.time > 1000 ? 'recovery' : 'baseline');
                    if (pointPhase === phase) {
                        const normalizedV = (point.membranePotential + 70) / 30; const graphY = y + height - (normalizedV * height); const graphX = x + i * step;
                        if (!started) { ctx.moveTo(graphX, graphY); started = true; } else { ctx.lineTo(graphX, graphY); }
                    }
                }); if (started) ctx.stroke();
            });
            const lastPoint = displayData[displayData.length - 1];
            const normalizedCurrent = (lastPoint.membranePotential + 70) / 30;
            const currentY = y + height - (normalizedCurrent * height);
            const currentPhase = lastPoint.lightIntensity > 0 ? 'stimulus' : 'recovery';
            ctx.fillStyle = currentPhase === 'stimulus' ? '#64d4ff' : '#ff9664';
            ctx.beginPath(); ctx.arc(x + width, currentY, 4, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#64d4ff'; ctx.font = '10px Arial'; ctx.fillText(`${lastPoint.membranePotential.toFixed(1)} mV`, x + width + 5, currentY + 3);
            ctx.font = '9px Arial'; ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fillText('-70mV', x - 25, y + 5); ctx.fillText('-40mV', x - 25, y + height/2 + 3);
        }
    }

    drawPhaseLegend(x, y) {
        const ctx = this.ctx;
        const items = [{ label: '基线', color: '#96ff96' }, { label: '光刺激', color: '#64d4ff' }, { label: '恢复期', color: '#ff9664' }];
        ctx.font = '10px Arial'; items.forEach((item, i) => { ctx.fillStyle = item.color; ctx.fillRect(x, y + i * 12, 12, 3); ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fillText(item.label, x + 18, y + i * 12 + 4); });
    }

    drawLightParticles() {
        const ctx = this.ctx; const rgb = this.wavelengthToRGB(this.wavelength);
        this.particles.forEach(p => { ctx.fillStyle = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.85)`; ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill(); });
        if (this.lightIntensity > 0) {
            const gradient = ctx.createLinearGradient(400, 0, 400, 100);
            gradient.addColorStop(0, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${this.lightIntensity / 150})`);
            gradient.addColorStop(1, 'rgba(0, 0, 0, 0)'); ctx.fillStyle = gradient; ctx.fillRect(300, 0, 200, 100);
        }
    }

    drawNeurotransmitters() {
        const ctx = this.ctx;
        this.neurotransmitters.forEach(nt => { ctx.fillStyle = `rgba(255, 200, 100, ${nt.alpha})`; ctx.beginPath(); ctx.arc(nt.x, nt.y, nt.size, 0, Math.PI * 2); ctx.fill(); });
    }

    updateUI() {
        const state = this.cascade.getState();
        if (document.getElementById('rhodopsinValue')) document.getElementById('rhodopsinValue').textContent = `${(state.rhodopsinActivation || 0).toFixed(0)}%`;
        if (document.getElementById('rhodopsinBar')) document.getElementById('rhodopsinBar').style.width = `${state.rhodopsinActivation || 0}%`;
        if (state.modules && state.modules['G蛋白活化']) {
            const gProtein = state.modules['G蛋白活化'].output || 0;
            if (document.getElementById('gproteinValue')) document.getElementById('gproteinValue').textContent = `${(gProtein / 5).toFixed(0)}%`;
            if (document.getElementById('gproteinBar')) document.getElementById('gproteinBar').style.width = `${Math.min(100, gProtein / 5)}%`;
        }
        if (state.modules && state.modules['cGMP水解']) {
            const cgmp = state.modules['cGMP水解'].output || 100;
            if (document.getElementById('cgmpValue')) document.getElementById('cgmpValue').textContent = `${cgmp.toFixed(0)}%`;
            if (document.getElementById('cgmpBar')) document.getElementById('cgmpBar').style.width = `${cgmp}%`;
        }
        if (document.getElementById('channelValue')) document.getElementById('channelValue').textContent = `${(state.channelClosure || 0).toFixed(0)}%`;
        if (document.getElementById('channelBar')) document.getElementById('channelBar').style.width = `${state.channelClosure || 0}%`;
        if (document.getElementById('membraneValue')) document.getElementById('membraneValue').textContent = `${(state.membranePotential || -40).toFixed(1)} mV`;
        const ntValue = document.getElementById('neurotransmitterValue'); if (ntValue) {
            const nt = state.neurotransmitter || 0;
            ntValue.textContent = nt > 70 ? '高' : nt > 40 ? '中' : '低';
        }
        if (document.getElementById('currentScore')) document.getElementById('currentScore').textContent = this.score;
    }

    generateTarget() {
        const targets = [
            { name: '强光响应', intensity: [70, 100], wavelength: [450, 550] },
            { name: '弱光响应', intensity: [10, 30], wavelength: [450, 550] },
            { name: '蓝光响应', intensity: [40, 60], wavelength: [400, 480] },
            { name: '红光响应', intensity: [40, 60], wavelength: [600, 700] },
            { name: '完全暗适应', intensity: [0, 5], wavelength: [380, 750] }
        ];
        this.targetState = targets[Math.floor(Math.random() * targets.length)];
        const targetStateEl = document.getElementById('targetState');
        if (targetStateEl) targetStateEl.textContent = this.targetState.name;
    }

    submitResponse() {
        const target = this.targetState; let correct = true;
        if (this.lightIntensity < target.intensity[0] || this.lightIntensity > target.intensity[1]) correct = false;
        if (this.wavelength < target.wavelength[0] || this.wavelength > target.wavelength[1]) correct = false;
        const state = this.cascade.getState();
        const expectedActivation = this.lightIntensity * this.cascade.getModule('视紫红质光激活').getSensitivity(this.wavelength);
        if (Math.abs((state.rhodopsinActivation || 0) - expectedActivation) > 25) correct = false;
        if (correct) { this.score += 100; this.showFeedback('正确！+100分', 'success'); }
        else { this.score = Math.max(0, this.score - 20); this.showFeedback('不正确，请重试', 'error'); }
        this.saveRecord(); this.generateTarget();
    }

    showFeedback(message, type) {
        const existing = document.querySelector('.feedback-message'); if (existing) existing.remove();
        const feedback = document.createElement('div');
        feedback.className = 'feedback-message'; feedback.textContent = message;
        feedback.style.cssText = `
            position: fixed; top: 20px; left: 50%; transform: translateX(-50%);
            padding: 15px 30px; border-radius: 8px; font-weight: bold; z-index: 1000;
            background: ${type === 'success' ? 'rgba(100, 255, 150, 0.9)' : 'rgba(255, 100, 100, 0.9)'};
            color: #000; box-shadow: 0 4px 15px rgba(0,0,0,0.3);
        `; document.body.appendChild(feedback);
        setTimeout(() => feedback.remove(), 2000);
    }

    async saveRecord() {
        try {
            const state = this.cascade.getState();
            const timeseries = this.responseHistory.slice(-100);
            await fetch('/api/record', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    lightIntensity: this.lightIntensity, wavelength: this.wavelength,
                    membranePotential: state.membranePotential, neurotransmitter: state.neurotransmitter,
                    rhodopsinActivation: state.rhodopsinActivation, channelClosure: state.channelClosure,
                    score: this.score, timestamp: new Date().toISOString(), timeseries,
                    moduleConfigs: this.cascade.getAllConfigs()
                })
            });
        } catch (e) { console.log('无法保存记录:', e); }
    }

    reset() {
        this.cascade.reset(); this.responseHistory = []; this.particles = []; this.neurotransmitters = [];
        this.lightIntensity = 0; this.wavelength = 507;
    }

    toggleConfigPanel() {
        this.showConfigPanel = !this.showConfigPanel;
        const panel = document.getElementById('configPanel');
        if (panel) panel.style.display = this.showConfigPanel ? 'block' : 'none';
        if (this.showConfigPanel) this.renderConfigPanel();
    }

    renderConfigPanel() {
        const panel = document.getElementById('configPanel'); if (!panel) return;
        let html = '<h3>⚙️ 级联模块参数配置</h3>';
        const modules = this.cascade.modules;
        modules.forEach((module, idx) => {
            const config = module.getConfig(); html += `
                <div class="config-module">
                    <h4>${module.name}</h4>
                    <div class="config-params">
                        <label>反应速率 (rate):</label>
                        <input type="range" min="0.01" max="0.2" step="0.01" value="${config.rate}"
                               onchange="simulator.cascade.setModuleConfig('${module.name}', {rate: parseFloat(this.value)})">
                        <span>${config.rate.toFixed(2)}</span>
                        
                        <label>增益系数 (gain):</label>
                        <input type="range" min="0.1" max="10" step="0.1" value="${config.gain}"
                               onchange="simulator.cascade.setModuleConfig('${module.name}', {gain: parseFloat(this.value)})">
                        <span>${config.gain.toFixed(1)}</span>
                        
                        <label>基线值 (baseline):</label>
                        <input type="range" min="0" max="100" step="1" value="${config.baseline}"
                               onchange="simulator.cascade.setModuleConfig('${module.name}', {baseline: parseFloat(this.value)})">
                        <span>${config.baseline.toFixed(0)}</span>
                    </div>
                </div>
            `;
        });
        html += `
            <button onclick="simulator.cascade.reset();" style="margin-top: 10px; width: 100%;">重置所有模块</button>
            <button onclick="simulator.saveModuleConfig();" style="margin-top: 5px; width: 100%; background: #6bcb77;">保存配置</button>
        `; panel.innerHTML = html;
    }

    saveModuleConfig() { this.showFeedback('配置已更新！', 'success'); }

    animate() {
        this.updateSimulation(); this.drawRetina(); this.drawLightParticles(); this.drawNeurotransmitters(); this.updateUI();
        this.animationId = requestAnimationFrame(() => this.animate());
    }

    destroy() { if (this.animationId) cancelAnimationFrame(this.animationId); }
}

let simulator;

window.addEventListener('DOMContentLoaded', () => { simulator = new ModularRetinaSimulator('retinaCanvas'); });
