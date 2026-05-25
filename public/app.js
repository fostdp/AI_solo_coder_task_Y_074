class RetinaSimulator {
    constructor() {
        this.canvas = document.getElementById('retinaCanvas');
        this.ctx = this.canvas.getContext('2d');
        
        this.lightIntensity = 50;
        this.wavelength = 550;
        
        this.rhodopsinActivation = 0;
        this.channelClosure = 0;
        this.membranePotential = -40;
        this.neurotransmitterRelease = 100;
        
        this.score = 0;
        this.targetState = null;
        
        this.particles = [];
        this.neurotransmitters = [];
        
        this.responseHistory = [];
        this.maxHistoryLength = 300;
        this.lastLightIntensity = 50;
        this.lightOffTime = null;
        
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
        
        intensitySlider.addEventListener('input', (e) => {
            this.lightIntensity = parseInt(e.target.value);
            document.getElementById('intensityValue').textContent = this.lightIntensity;
        });
        
        wavelengthSlider.addEventListener('input', (e) => {
            this.wavelength = parseInt(e.target.value);
            document.getElementById('wavelengthValue').textContent = this.wavelength;
            this.updateWavelengthPreview();
        });
        
        document.getElementById('submitBtn').addEventListener('click', () => this.submitResponse());
        document.getElementById('resetBtn').addEventListener('click', () => this.reset());
        
        this.updateWavelengthPreview();
    }
    
    wavelengthToRGB(wavelength) {
        let r, g, b;
        
        if (wavelength >= 380 && wavelength < 440) {
            r = -(wavelength - 440) / (440 - 380);
            g = 0;
            b = 1;
        } else if (wavelength >= 440 && wavelength < 490) {
            r = 0;
            g = (wavelength - 440) / (490 - 440);
            b = 1;
        } else if (wavelength >= 490 && wavelength < 510) {
            r = 0;
            g = 1;
            b = -(wavelength - 510) / (510 - 490);
        } else if (wavelength >= 510 && wavelength < 580) {
            r = (wavelength - 510) / (580 - 510);
            g = 1;
            b = 0;
        } else if (wavelength >= 580 && wavelength < 645) {
            r = 1;
            g = -(wavelength - 645) / (645 - 580);
            b = 0;
        } else {
            r = 1;
            g = 0;
            b = 0;
        }
        
        let factor;
        if (wavelength >= 380 && wavelength < 420) {
            factor = 0.3 + 0.7 * (wavelength - 380) / (420 - 380);
        } else if (wavelength >= 420 && wavelength < 645) {
            factor = 1;
        } else {
            factor = 0.3 + 0.7 * (750 - wavelength) / (750 - 645);
        }
        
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
        colorPreview.style.backgroundColor = `rgb(${rgb.r}, ${rgb.g}, ${rgb.b})`;
        document.getElementById('colorName').textContent = this.getWavelengthName(this.wavelength);
    }
    
    calculateSensitivity(wavelength) {
        const rodSensitivityData = [
            {nm: 380, sens: 0.0002}, {nm: 390, sens: 0.001}, {nm: 400, sens: 0.005},
            {nm: 410, sens: 0.02}, {nm: 420, sens: 0.06}, {nm: 430, sens: 0.14},
            {nm: 440, sens: 0.28}, {nm: 450, sens: 0.45}, {nm: 460, sens: 0.63},
            {nm: 470, sens: 0.79}, {nm: 480, sens: 0.91}, {nm: 490, sens: 0.97},
            {nm: 500, sens: 1.00}, {nm: 507, sens: 1.00}, {nm: 510, sens: 0.99},
            {nm: 520, sens: 0.93}, {nm: 530, sens: 0.83}, {nm: 540, sens: 0.71},
            {nm: 550, sens: 0.56}, {nm: 560, sens: 0.41}, {nm: 570, sens: 0.28},
            {nm: 580, sens: 0.17}, {nm: 590, sens: 0.10}, {nm: 600, sens: 0.05},
            {nm: 610, sens: 0.025}, {nm: 620, sens: 0.01}, {nm: 630, sens: 0.005},
            {nm: 640, sens: 0.002}, {nm: 650, sens: 0.001}, {nm: 700, sens: 0.0001},
            {nm: 750, sens: 0.00001}
        ];
        
        if (wavelength <= 380) return rodSensitivityData[0].sens;
        if (wavelength >= 750) return rodSensitivityData[rodSensitivityData.length - 1].sens;
        
        for (let i = 0; i < rodSensitivityData.length - 1; i++) {
            const curr = rodSensitivityData[i];
            const next = rodSensitivityData[i + 1];
            if (wavelength >= curr.nm && wavelength <= next.nm) {
                const t = (wavelength - curr.nm) / (next.nm - curr.nm);
                return curr.sens + t * (next.sens - curr.sens);
            }
        }
        return 0;
    }
    
    updateSimulation() {
        const sensitivity = this.calculateSensitivity(this.wavelength);
        const effectiveLight = (this.lightIntensity / 100) * sensitivity;
        
        if (this.lastLightIntensity > 0 && this.lightIntensity === 0) {
            this.lightOffTime = Date.now();
        }
        this.lastLightIntensity = this.lightIntensity;
        
        if (this.lightIntensity === 0) {
            const darkRecoveryRate = 0.02;
            this.rhodopsinActivation *= (1 - darkRecoveryRate);
            this.channelClosure *= (1 - darkRecoveryRate * 1.5);
            
            if (this.rhodopsinActivation < 0.01) this.rhodopsinActivation = 0;
            if (this.channelClosure < 0.01) this.channelClosure = 0;
        } else {
            const activationRate = 0.05;
            this.rhodopsinActivation += (effectiveLight * 100 - this.rhodopsinActivation) * activationRate;
            this.rhodopsinActivation = Math.max(0, Math.min(100, this.rhodopsinActivation));
            
            const channelRate = 0.03;
            this.channelClosure += (this.rhodopsinActivation - this.channelClosure) * channelRate;
            this.channelClosure = Math.max(0, Math.min(100, this.channelClosure));
        }
        
        const targetPotential = -40 + (this.channelClosure / 100) * (-30);
        this.membranePotential += (targetPotential - this.membranePotential) * 0.05;
        
        const targetNeurotransmitter = 100 - this.channelClosure;
        this.neurotransmitterRelease += (targetNeurotransmitter - this.neurotransmitterRelease) * 0.05;
        
        this.responseHistory.push({
            time: Date.now(),
            lightIntensity: this.lightIntensity,
            wavelength: this.wavelength,
            rhodopsinActivation: this.rhodopsinActivation,
            channelClosure: this.channelClosure,
            membranePotential: this.membranePotential,
            neurotransmitter: this.neurotransmitterRelease,
            phase: this.lightIntensity > 0 ? 'stimulus' : (this.lightOffTime ? 'recovery' : 'baseline')
        });
        
        if (this.responseHistory.length > this.maxHistoryLength) {
            this.responseHistory.shift();
        }
        
        this.updateParticles();
        this.updateNeurotransmitters();
    }
    
    updateParticles() {
        const particleCount = Math.floor(this.lightIntensity / 10);
        while (this.particles.length < particleCount) {
            this.particles.push({
                x: Math.random() * this.canvas.width,
                y: 0,
                speed: 2 + Math.random() * 3,
                size: 2 + Math.random() * 2
            });
        }
        while (this.particles.length > particleCount) {
            this.particles.pop();
        }
        
        this.particles.forEach(p => {
            p.y += p.speed;
            if (p.y > this.canvas.height) {
                p.y = 0;
                p.x = Math.random() * this.canvas.width;
            }
        });
    }
    
    updateNeurotransmitters() {
        const ntCount = Math.floor(this.neurotransmitterRelease / 10);
        while (this.neurotransmitters.length < ntCount) {
            this.neurotransmitters.push({
                x: 400 + Math.random() * 50,
                y: 350 + Math.random() * 30,
                vx: (Math.random() - 0.5) * 2,
                vy: 1 + Math.random(),
                size: 3 + Math.random() * 2,
                alpha: 1
            });
        }
        
        this.neurotransmitters = this.neurotransmitters.filter(nt => {
            nt.x += nt.vx;
            nt.y += nt.vy;
            nt.alpha -= 0.01;
            return nt.alpha > 0 && nt.y < 500;
        });
    }
    
    drawRetina() {
        const ctx = this.ctx;
        
        ctx.fillStyle = '#0a0a15';
        ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
        
        ctx.strokeStyle = 'rgba(100, 150, 200, 0.1)';
        ctx.lineWidth = 1;
        for (let i = 0; i < 10; i++) {
            ctx.beginPath();
            ctx.moveTo(0, 50 + i * 50);
            ctx.lineTo(this.canvas.width, 50 + i * 50);
            ctx.stroke();
        }
        
        this.drawLayerLabel('色素上皮层', 60);
        this.drawRodOuterSegment(400, 80, 100);
        
        this.drawLayerLabel('外核层', 200);
        this.drawCellBody(400, 220, 25);
        
        this.drawLayerLabel('外网层', 270);
        this.drawSynapse(400, 280);
        
        this.drawLayerLabel('内核层', 320);
        this.drawCellBody(400, 340, 20, 'rgba(150, 200, 255, 0.6)');
        
        this.drawLayerLabel('神经节细胞层', 400);
        this.drawCellBody(400, 420, 22, 'rgba(255, 200, 100, 0.6)');
        
        this.drawMembranePotentialGraph(50, 450, 200, 40);
        this.drawPhaseLegend(270, 455);
    }
    
    drawLayerLabel(text, y) {
        const ctx = this.ctx;
        ctx.fillStyle = 'rgba(100, 200, 255, 0.5)';
        ctx.font = '12px Arial';
        ctx.fillText(text, 20, y);
    }
    
    drawRodOuterSegment(x, y, height) {
        const ctx = this.ctx;
        const width = 30;
        
        const gradient = ctx.createLinearGradient(x - width/2, y, x + width/2, y);
        gradient.addColorStop(0, 'rgba(100, 80, 150, 0.8)');
        gradient.addColorStop(0.5, 'rgba(150, 100, 200, 0.9)');
        gradient.addColorStop(1, 'rgba(100, 80, 150, 0.8)');
        
        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.roundRect(x - width/2, y, width, height, 5);
        ctx.fill();
        
        ctx.strokeStyle = 'rgba(200, 150, 255, 0.5)';
        ctx.lineWidth = 1;
        for (let i = 0; i < 8; i++) {
            ctx.beginPath();
            ctx.moveTo(x - width/2 + 5, y + 10 + i * 11);
            ctx.lineTo(x + width/2 - 5, y + 10 + i * 11);
            ctx.stroke();
        }
        
        const activationGlow = this.rhodopsinActivation / 100;
        if (activationGlow > 0.1) {
            ctx.shadowColor = `rgba(255, 100, 100, ${activationGlow})`;
            ctx.shadowBlur = 20 * activationGlow;
            ctx.fillStyle = `rgba(255, 100, 100, ${activationGlow * 0.3})`;
            ctx.beginPath();
            ctx.roundRect(x - width/2, y, width, height, 5);
            ctx.fill();
            ctx.shadowBlur = 0;
        }
    }
    
    drawCellBody(x, y, radius, color = 'rgba(100, 200, 150, 0.7)') {
        const ctx = this.ctx;
        
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.fill();
        
        ctx.fillStyle = 'rgba(50, 100, 150, 0.9)';
        ctx.beginPath();
        ctx.arc(x, y, radius * 0.5, 0, Math.PI * 2);
        ctx.fill();
        
        const potentialColor = this.membranePotential < -55 ? 'rgba(100, 100, 255, 0.8)' : 'rgba(255, 100, 100, 0.8)';
        ctx.strokeStyle = potentialColor;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(x, y, radius + 3, 0, Math.PI * 2);
        ctx.stroke();
    }
    
    drawSynapse(x, y) {
        const ctx = this.ctx;
        
        ctx.strokeStyle = 'rgba(100, 200, 150, 0.7)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(x, y - 20);
        ctx.lineTo(x, y + 20);
        ctx.stroke();
        
        ctx.fillStyle = 'rgba(255, 150, 100, 0.6)';
        ctx.beginPath();
        ctx.arc(x - 8, y, 5, 0, Math.PI * 2);
        ctx.arc(x + 8, y, 5, 0, Math.PI * 2);
        ctx.fill();
        
        const closure = this.channelClosure / 100;
        ctx.fillStyle = closure > 0.5 ? 'rgba(255, 100, 100, 0.8)' : 'rgba(100, 255, 100, 0.8)';
        ctx.fillRect(x - 15, y - 2, 30 * (1 - closure), 4);
    }
    
    drawMembranePotentialGraph(x, y, width, height) {
        const ctx = this.ctx;
        
        ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
        ctx.fillRect(x, y, width, height);
        
        ctx.strokeStyle = 'rgba(100, 100, 100, 0.5)';
        ctx.lineWidth = 1;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.moveTo(x, y + height/2);
        ctx.lineTo(x + width, y + height/2);
        ctx.stroke();
        ctx.setLineDash([]);
        
        if (this.responseHistory.length > 1) {
            ctx.lineWidth = 2;
            
            const displayData = this.responseHistory.slice(-50);
            const step = width / Math.max(displayData.length - 1, 1);
            
            const phases = ['baseline', 'stimulus', 'recovery'];
            const colors = {
                'baseline': 'rgba(150, 255, 150, 0.9)',
                'stimulus': 'rgba(100, 200, 255, 0.9)',
                'recovery': 'rgba(255, 150, 100, 0.9)'
            };
            
            phases.forEach(phase => {
                ctx.strokeStyle = colors[phase];
                ctx.beginPath();
                let started = false;
                
                displayData.forEach((point, i) => {
                    if (point.phase === phase) {
                        const normalizedPotential = (point.membranePotential + 70) / 40;
                        const graphY = y + height - (normalizedPotential * height);
                        const graphX = x + i * step;
                        
                        if (!started) {
                            ctx.moveTo(graphX, graphY);
                            started = true;
                        } else {
                            ctx.lineTo(graphX, graphY);
                        }
                    }
                });
                if (started) ctx.stroke();
            });
            
            const lastPoint = displayData[displayData.length - 1];
            const normalizedCurrent = (lastPoint.membranePotential + 70) / 40;
            const currentY = y + height - (normalizedCurrent * height);
            
            ctx.fillStyle = lastPoint.phase === 'recovery' ? '#ff9664' : '#64d4ff';
            ctx.beginPath();
            ctx.arc(x + width, currentY, 4, 0, Math.PI * 2);
            ctx.fill();
            
            ctx.fillStyle = '#64d4ff';
            ctx.font = '10px Arial';
            ctx.fillText(`${this.membranePotential.toFixed(1)} mV`, x + width + 5, currentY + 3);
            
            ctx.font = '9px Arial';
            ctx.fillStyle = 'rgba(255,255,255,0.5)';
            ctx.fillText('-70mV', x - 25, y + 5);
            ctx.fillText('-40mV', x - 25, y + height/2 + 3);
        } else {
            const normalizedPotential = (this.membranePotential + 70) / 40;
            const graphY = y + height - (normalizedPotential * height);
            
            ctx.strokeStyle = 'rgba(100, 200, 255, 0.8)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(x, y + height/2);
            ctx.lineTo(x + width, graphY);
            ctx.stroke();
        }
    }
    
    drawPhaseLegend(x, y) {
        const ctx = this.ctx;
        const items = [
            { label: '基线', color: '#96ff96' },
            { label: '刺激期', color: '#64d4ff' },
            { label: '恢复期', color: '#ff9664' }
        ];
        
        ctx.font = '10px Arial';
        items.forEach((item, i) => {
            ctx.fillStyle = item.color;
            ctx.fillRect(x, y + i * 12, 12, 3);
            ctx.fillStyle = 'rgba(255,255,255,0.7)';
            ctx.fillText(item.label, x + 18, y + i * 12 + 4);
        });
    }
    
    drawLightParticles() {
        const ctx = this.ctx;
        const rgb = this.wavelengthToRGB(this.wavelength);
        
        this.particles.forEach(p => {
            ctx.fillStyle = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.8)`;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
            ctx.fill();
        });
        
        if (this.lightIntensity > 0) {
            const gradient = ctx.createLinearGradient(400, 0, 400, 100);
            gradient.addColorStop(0, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${this.lightIntensity / 200})`);
            gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
            ctx.fillStyle = gradient;
            ctx.fillRect(300, 0, 200, 100);
        }
    }
    
    drawNeurotransmitters() {
        const ctx = this.ctx;
        
        this.neurotransmitters.forEach(nt => {
            ctx.fillStyle = `rgba(255, 200, 100, ${nt.alpha})`;
            ctx.beginPath();
            ctx.arc(nt.x, nt.y, nt.size, 0, Math.PI * 2);
            ctx.fill();
        });
    }
    
    updateUI() {
        document.getElementById('rhodopsinBar').style.width = `${this.rhodopsinActivation}%`;
        document.getElementById('rhodopsinValue').textContent = `${this.rhodopsinActivation.toFixed(0)}%`;
        
        document.getElementById('channelBar').style.width = `${this.channelClosure}%`;
        document.getElementById('channelValue').textContent = `${this.channelClosure.toFixed(0)}%`;
        
        document.getElementById('membraneValue').textContent = `${this.membranePotential.toFixed(1)} mV`;
        
        const ntLevel = this.neurotransmitterRelease > 70 ? '高' : this.neurotransmitterRelease > 40 ? '中' : '低';
        document.getElementById('neurotransmitterValue').textContent = ntLevel;
        
        document.getElementById('currentScore').textContent = this.score;
    }
    
    generateTarget() {
        const targets = [
            { name: '强光响应', intensity: [70, 100], wavelength: [450, 550] },
            { name: '弱光响应', intensity: [10, 30], wavelength: [450, 550] },
            { name: '蓝光响应', intensity: [40, 60], wavelength: [400, 480] },
            { name: '红光响应', intensity: [40, 60], wavelength: [600, 700] }
        ];
        
        this.targetState = targets[Math.floor(Math.random() * targets.length)];
        document.getElementById('targetState').textContent = this.targetState.name;
    }
    
    submitResponse() {
        const target = this.targetState;
        let correct = true;
        
        if (this.lightIntensity < target.intensity[0] || this.lightIntensity > target.intensity[1]) {
            correct = false;
        }
        if (this.wavelength < target.wavelength[0] || this.wavelength > target.wavelength[1]) {
            correct = false;
        }
        
        const activationThreshold = (this.lightIntensity / 100) * this.calculateSensitivity(this.wavelength) * 100;
        if (Math.abs(this.rhodopsinActivation - activationThreshold) > 30) {
            correct = false;
        }
        
        if (correct) {
            this.score += 100;
            alert('正确！+100分');
        } else {
            this.score = Math.max(0, this.score - 20);
            alert('不正确，请重试');
        }
        
        this.saveRecord();
        this.generateTarget();
    }
    
    async saveRecord() {
        try {
            const responseTimeseries = this.responseHistory.slice(-100);
            const recoveryData = responseTimeseries.filter(r => r.phase === 'recovery');
            const stimulusData = responseTimeseries.filter(r => r.phase === 'stimulus');
            const baselineData = responseTimeseries.filter(r => r.phase === 'baseline');
            
            await fetch('/api/record', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    lightIntensity: this.lightIntensity,
                    wavelength: this.wavelength,
                    membranePotential: this.membranePotential,
                    neurotransmitter: this.neurotransmitterRelease,
                    rhodopsinActivation: this.rhodopsinActivation,
                    channelClosure: this.channelClosure,
                    score: this.score,
                    timestamp: new Date().toISOString(),
                    timeseries: responseTimeseries,
                    recoveryData: recoveryData,
                    stimulusData: stimulusData,
                    baselineData: baselineData,
                    recoveryDuration: this.lightOffTime ? Date.now() - this.lightOffTime : 0,
                    peakHyperpolarization: Math.min(...responseTimeseries.map(r => r.membranePotential)),
                    restingPotential: -40
                })
            });
        } catch (e) {
            console.log('无法保存记录:', e);
        }
    }
    
    reset() {
        this.rhodopsinActivation = 0;
        this.channelClosure = 0;
        this.membranePotential = -40;
        this.neurotransmitterRelease = 100;
        this.particles = [];
        this.neurotransmitters = [];
        this.responseHistory = [];
        this.lightOffTime = null;
        this.lastLightIntensity = 0;
    }
    
    animate() {
        this.updateSimulation();
        this.drawRetina();
        this.drawLightParticles();
        this.drawNeurotransmitters();
        this.updateUI();
        
        requestAnimationFrame(() => this.animate());
    }
}

window.addEventListener('DOMContentLoaded', () => {
    new RetinaSimulator();
});
