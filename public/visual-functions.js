const VisualFunctions = (function() {
    const CIE1951Scotopic = [
        [380, 0.00006], [390, 0.00022], [400, 0.00093], [410, 0.00348], [420, 0.0116],
        [430, 0.0359], [440, 0.0963], [450, 0.208], [460, 0.377], [470, 0.587],
        [480, 0.793], [490, 0.929], [500, 0.982], [507, 1.000], [510, 0.997],
        [520, 0.935], [530, 0.811], [540, 0.650], [550, 0.481], [560, 0.329],
        [570, 0.208], [580, 0.121], [590, 0.0655], [600, 0.0332], [610, 0.0159],
        [620, 0.00737], [630, 0.00334], [640, 0.00150], [650, 0.00067],
        [700, 0.00001], [750, 0.000001]
    ];

    const CIE1924Photopic = [
        [380, 0.00004], [390, 0.00012], [400, 0.00040], [410, 0.00121], [420, 0.00400],
        [430, 0.0116], [440, 0.0230], [450, 0.0380], [460, 0.0600], [470, 0.0910],
        [480, 0.139], [490, 0.208], [500, 0.323], [510, 0.503], [520, 0.710],
        [530, 0.862], [540, 0.954], [550, 0.995], [555, 1.000], [560, 0.995],
        [570, 0.952], [580, 0.870], [590, 0.757], [600, 0.631], [610, 0.503],
        [620, 0.381], [630, 0.265], [640, 0.175], [650, 0.107], [660, 0.061],
        [670, 0.032], [680, 0.017], [690, 0.0082], [700, 0.0041], [750, 0.0001]
    ];

    function interpolate(curve, wavelength) {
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

    return {
        scotopic: function(wavelength) { return interpolate(CIE1951Scotopic, wavelength); },
        photopic: function(wavelength) { return interpolate(CIE1924Photopic, wavelength); },
        getScotopicCurve: function() { return CIE1951Scotopic; },
        getPhotopicCurve: function() { return CIE1924Photopic; },
        getPeakWavelength: function(type) { return type === 'scotopic' ? 507 : 555; },
        getName: function(type) { return type === 'scotopic' ? 'CIE 1951暗视觉' : 'CIE 1924明视觉'; }
    };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = VisualFunctions;
