const DEFAULT_BATTERY_VOLTAGE = 1;
const DEFAULT_RESISTANCE = 1;

const NUM_ELECTRONS = 12;
const ELECTRON_RADIUS = 7;
// flowSpeed (px/sec) = SPEED_K * batteryVoltage / resistance
const SPEED_K = 25;

const CAPACITOR_SPEED_K = 200;
const CAPACITOR_TAU_K = 2.0;
const CAPACITOR_NUM_ELECTRONS = 12;
const CAPACITANCE_VALUES = [0.01, 0.1, 1, 10, 100, 1000];
const DEFAULT_CAPACITANCE_INDEX = 2;

const NEON_MAX_THICK = 12;
const NEON_SAT_K = 2;

const state = { 
    resistorOnly: {
        switchOn: false,
        batteryVoltage: DEFAULT_BATTERY_VOLTAGE,
        resistance: DEFAULT_RESISTANCE,
        flowSpeed: SPEED_K * DEFAULT_BATTERY_VOLTAGE / DEFAULT_RESISTANCE
    },
    capacitor: {
        lastMode: null,
        chargeFraction: 0,
        batteryVoltage: 1,
        resistance: 1,
        capacitance: CAPACITANCE_VALUES[DEFAULT_CAPACITANCE_INDEX],
        steadyStateCharge: 1 / (1 * CAPACITANCE_VALUES[DEFAULT_CAPACITANCE_INDEX])
    }
};

let loopSegments = null;
let segmentLens = null;
let totalLoopLength = 0;
const electronS = [];
let lastFrameTime = 0;

let capLoopA = null;
let capLoopB = null;
let capSegLensA = null;
let capSegLensB = null;
let capTotalLenA = 0;
let capTotalLenB = 0;
const capElectronS = [];

const RESISTOR_LAYOUT = {
    left: 150,
    right: 450,
    top: 100,
    bottom: 300,
    battery: { w: 36, h: 110 },
    resistor: { w: 140, h: 34 },
    sw: {
        pivotX: 280,
        contactX: 340,
        y: 300,
        leverLength: 64,
        openAngleDeg: -40,
        hitPadX: 22,
        hitPadYUp: 60,
        hitPadYDown: 16
    }
};

const CAPACITOR_LAYOUT = {
    left: 130,
    mid: 300,
    right: 470,
    top: 80,
    bottom: 320,
    battery: { w: 36, h: 110 },
    resistor: { length: 130, thickness: 34 },
    sw: {
        pivotX: 300,
        pivotY: 110,
        aX: 250,
        aY: 80,
        bX: 350,
        bY: 80,
        state: 'middle'
    },
    capacitor: {
        centerX: 300,
        centerY: 200,
        plateGap: 14,
        plateLength: 80,
        plateThickness: 4
    }
};

init();

function init() {
    const customCanvas = document.getElementById('canvas-custom');
    if (customCanvas) {
        drawComingSoon(customCanvas);
    }

    buildCapacitorLoops();
    drawCapacitorOnly();
    wireCapacitorControls();

    const capCanvas = document.getElementById('canvas-capacitor');
    if (capCanvas) {
        capCanvas.addEventListener('click', handleCapacitorClick);
        capCanvas.addEventListener('mousemove', (e) => {
            const { x, y } = getMousePos(capCanvas, e);
            capCanvas.style.cursor = isOverSpdtSwitch(x, y) ? 'pointer' : 'default';
        });
    }

    const resCanvas = document.getElementById('canvas-resistor');
    if (resCanvas) {
        resCanvas.addEventListener('click', handleResistorClick);
        resCanvas.addEventListener('mousemove', (e) => {
            const { x, y } = getMousePos(resCanvas, e);
            resCanvas.style.cursor = isOverSwitch(x, y) ? 'pointer' : 'default';
        });
        wireResistorControls();
        buildLoop();
    }

    requestAnimationFrame(animate);
}

function buildLoop() {
    const L = RESISTOR_LAYOUT;
    const batYTop = (L.top + L.bottom) / 2 - L.battery.h / 2;
    const batYBot = batYTop + L.battery.h;
    const resX = (L.left + L.right) / 2 - L.resistor.w / 2;
    const resEndX = resX + L.resistor.w;

    // Path in the direction of conventional current: + terminal → around → − terminal,
    // then an invisible internal segment to close the loop for animation purposes.
    loopSegments = [
        { fromX: L.left,        fromY: batYTop,    toX: L.left,         toY: L.top,    visible: true },
        { fromX: L.left,        fromY: L.top,      toX: resX,           toY: L.top,    visible: true },
        { fromX: resX,          fromY: L.top,      toX: resEndX,        toY: L.top,    visible: true },
        { fromX: resEndX,       fromY: L.top,      toX: L.right,        toY: L.top,    visible: true },
        { fromX: L.right,       fromY: L.top,      toX: L.right,        toY: L.bottom, visible: true },
        { fromX: L.right,       fromY: L.bottom,   toX: L.sw.contactX,  toY: L.sw.y,   visible: true },
        { fromX: L.sw.contactX, fromY: L.sw.y,     toX: L.sw.pivotX,    toY: L.sw.y,   visible: true, inSwitchGap: true },
        { fromX: L.sw.pivotX,   fromY: L.sw.y,     toX: L.left,         toY: L.bottom, visible: true },
        { fromX: L.left,        fromY: L.bottom,   toX: L.left,         toY: batYBot,  visible: true },
        { fromX: L.left,        fromY: batYBot,    toX: L.left,         toY: batYTop,  visible: false }
    ];

    segmentLens = loopSegments.map((s) => Math.hypot(s.toX - s.fromX, s.toY - s.fromY));
    totalLoopLength = segmentLens.reduce((a, b) => a + b, 0);

    electronS.length = 0;
    for (let i = 0; i < NUM_ELECTRONS; i++) {
        electronS.push((i / NUM_ELECTRONS) * totalLoopLength);
    }
}

function getElectronPosition(s) {
    s = ((s % totalLoopLength) + totalLoopLength) % totalLoopLength;
    let acc = 0;
    for (let i = 0; i < loopSegments.length; i++) {
        if (s < acc + segmentLens[i]) {
            const t = segmentLens[i] === 0 ? 0 : (s - acc) / segmentLens[i];
            const seg = loopSegments[i];
            return {
                x: seg.fromX + (seg.toX - seg.fromX) * t,
                y: seg.fromY + (seg.toY - seg.fromY) * t,
                visible: seg.visible,
                inSwitchGap: !!seg.inSwitchGap
            };
        }
        acc += segmentLens[i];
    }
    const last = loopSegments[loopSegments.length - 1];
    return { x: last.toX, y: last.toY, visible: last.visible, inSwitchGap: !!last.inSwitchGap };
}

function computeFlowSpeed() {
    const { batteryVoltage, resistance } = state.resistorOnly;
    return SPEED_K * batteryVoltage / resistance;
}

function animate(time) {
    if (!lastFrameTime) lastFrameTime = time;
    const dt = Math.min(0.05, (time - lastFrameTime) / 1000);
    lastFrameTime = time;

    state.resistorOnly.flowSpeed = computeFlowSpeed();

    if (state.resistorOnly.switchOn) {
        const step = state.resistorOnly.flowSpeed * dt;
        for (let i = 0; i < electronS.length; i++) {
            electronS[i] = (electronS[i] + step) % totalLoopLength;
        }
    }

    drawResistorOnly();

    updateCapacitor(dt);
    drawCapacitorOnly();

    requestAnimationFrame(animate);
}

function wireResistorControls() {
    const voltageInput = document.getElementById('battery-voltage');
    const voltageOutput = document.getElementById('battery-voltage-value');
    const voltageReset = document.getElementById('battery-voltage-reset');
    const resistanceInput = document.getElementById('resistance');
    const resistanceOutput = document.getElementById('resistance-value');
    const resistanceReset = document.getElementById('resistance-reset');

    if (voltageInput && voltageOutput) {
        voltageInput.addEventListener('input', () => {
            state.resistorOnly.batteryVoltage = Number(voltageInput.value);
            voltageOutput.textContent = voltageInput.value;
            updateCurrentDisplay();
            drawResistorOnly();
        });
    }
    if (voltageReset && voltageInput && voltageOutput) {
        voltageReset.addEventListener('click', () => {
            voltageInput.value = DEFAULT_BATTERY_VOLTAGE;
            state.resistorOnly.batteryVoltage = DEFAULT_BATTERY_VOLTAGE;
            voltageOutput.textContent = String(DEFAULT_BATTERY_VOLTAGE);
            updateCurrentDisplay();
            drawResistorOnly();
        });
    }

    if (resistanceInput && resistanceOutput) {
        resistanceInput.addEventListener('input', () => {
            state.resistorOnly.resistance = Number(resistanceInput.value);
            resistanceOutput.textContent = resistanceInput.value;
            updateCurrentDisplay();
            drawResistorOnly();
        });
    }
    if (resistanceReset && resistanceInput && resistanceOutput) {
        resistanceReset.addEventListener('click', () => {
            resistanceInput.value = DEFAULT_RESISTANCE;
            state.resistorOnly.resistance = DEFAULT_RESISTANCE;
            resistanceOutput.textContent = String(DEFAULT_RESISTANCE);
            updateCurrentDisplay();
            drawResistorOnly();
        });
    }

    updateCurrentDisplay();
}

function updateCurrentDisplay() {
    const currentOutput = document.getElementById('current-value');
    if (!currentOutput) return;
    const { batteryVoltage, resistance, switchOn } = state.resistorOnly;
    const current = switchOn ? batteryVoltage / resistance : 0;
    currentOutput.textContent = current.toFixed(2);
}

function getMousePos(canvas, e) {
    const rect = canvas.getBoundingClientRect();
    return {
        x: (e.clientX - rect.left) * (canvas.width / rect.width),
        y: (e.clientY - rect.top) * (canvas.height / rect.height)
    };
}

function isOverSwitch(x, y) {
    const s = RESISTOR_LAYOUT.sw;
    return (
        x >= s.pivotX - s.hitPadX &&
        x <= s.contactX + s.hitPadX &&
        y >= s.y - s.hitPadYUp &&
        y <= s.y + s.hitPadYDown
    );
}

function handleResistorClick(e) {
    const { x, y } = getMousePos(e.currentTarget, e);
    if (isOverSwitch(x, y)) {
        state.resistorOnly.switchOn = !state.resistorOnly.switchOn;
        updateCurrentDisplay();
        drawResistorOnly();
    }
}

function drawResistorOnly() {
    const canvas = document.getElementById('canvas-resistor');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const L = RESISTOR_LAYOUT;
    const batX = L.left - L.battery.w / 2;
    const batCY = (L.top + L.bottom) / 2;
    const batYTop = batCY - L.battery.h / 2;
    const resX = (L.left + L.right) / 2 - L.resistor.w / 2;
    const resY = L.top - L.resistor.h / 2;

    // Wires (with gaps for resistor, battery, switch)
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 3;
    ctx.beginPath();
    // top wire, broken by resistor
    ctx.moveTo(L.left, L.top);
    ctx.lineTo(resX, L.top);
    ctx.moveTo(resX + L.resistor.w, L.top);
    ctx.lineTo(L.right, L.top);
    // right wire
    ctx.moveTo(L.right, L.top);
    ctx.lineTo(L.right, L.bottom);
    // bottom wire, broken by switch
    ctx.moveTo(L.right, L.bottom);
    ctx.lineTo(L.sw.contactX, L.sw.y);
    ctx.moveTo(L.sw.pivotX, L.sw.y);
    ctx.lineTo(L.left, L.bottom);
    // left wire, broken by battery
    ctx.moveTo(L.left, L.bottom);
    ctx.lineTo(L.left, batYTop + L.battery.h);
    ctx.moveTo(L.left, batYTop);
    ctx.lineTo(L.left, L.top);
    ctx.stroke();

    drawBattery(ctx, batX, batYTop, L.battery.w, L.battery.h);
    drawResistor(ctx, resX, resY, L.resistor.w, L.resistor.h);
    drawSwitch(ctx, state.resistorOnly.switchOn);
    drawElectrons(ctx);
}

function drawElectrons(ctx) {
    if (!loopSegments) return;
    const switchOn = state.resistorOnly.switchOn;
    for (const s of electronS) {
        const pos = getElectronPosition(s);
        if (!pos.visible) continue;
        if (pos.inSwitchGap && !switchOn) continue;
        drawElectron(ctx, pos.x, pos.y);
    }
}

function drawElectron(ctx, x, y) {
    ctx.fillStyle = '#0d2c6e';
    ctx.beginPath();
    ctx.arc(x, y, ELECTRON_RADIUS, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'white';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x - 3.5, y);
    ctx.lineTo(x + 3.5, y);
    ctx.stroke();
    ctx.lineCap = 'butt';
}

function drawBattery(ctx, x, y, w, h, flipped = false) {
    const orangeY = flipped ? y + h / 2 : y;
    const darkY = flipped ? y : y + h / 2;
    ctx.fillStyle = '#f7931e';
    ctx.fillRect(x, orangeY, w, h / 2);
    ctx.fillStyle = '#111';
    ctx.fillRect(x, darkY, w, h / 2);

    ctx.strokeStyle = '#111';
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, w, h);

    const plusY = flipped ? y + (3 * h) / 4 : y + h / 4;
    const minusY = flipped ? y + h / 4 : y + (3 * h) / 4;
    ctx.font = 'bold 16px Helvetica, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#111';
    ctx.fillText('+', x - 12, plusY);
    ctx.fillStyle = '#f7931e';
    ctx.fillText('−', x - 12, minusY);
}

function drawResistor(ctx, x, y, w, h) {
    const grad = ctx.createLinearGradient(0, y, 0, y + h);
    grad.addColorStop(0, '#a07a55');
    grad.addColorStop(0.5, '#e8cfa6');
    grad.addColorStop(1, '#7d5a3a');
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, w, h);

    const capW = 12;
    ctx.fillStyle = '#7d5a3a';
    ctx.fillRect(x, y, capW, h);
    ctx.fillRect(x + w - capW, y, capW, h);

    ctx.fillStyle = '#d62828';
    const stripeW = 8;
    const gap = 12;
    const totalW = 3 * stripeW + 2 * gap;
    const startX = x + w / 2 - totalW / 2;
    for (let i = 0; i < 3; i++) {
        ctx.fillRect(startX + i * (stripeW + gap), y, stripeW, h);
    }

    ctx.strokeStyle = '#111';
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, w, h);
}

function drawVerticalResistor(ctx, centerX, centerY, length, thickness) {
    ctx.save();
    ctx.translate(centerX, centerY);
    ctx.rotate(Math.PI / 2);
    drawResistor(ctx, -length / 2, -thickness / 2, length, thickness);
    ctx.restore();
}

function drawCapacitorOnly() {
    const canvas = document.getElementById('canvas-capacitor');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const L = CAPACITOR_LAYOUT;
    const sw = L.sw;
    const cap = L.capacitor;

    const wireMidY = (L.top + L.bottom) / 2;

    const batYTop = wireMidY - L.battery.h / 2;
    const batYBot = batYTop + L.battery.h;
    const batX = L.left - L.battery.w / 2;

    const resYTop = wireMidY - L.resistor.length / 2;
    const resYBot = resYTop + L.resistor.length;

    const topPlateY = cap.centerY - cap.plateGap / 2;
    const bottomPlateY = cap.centerY + cap.plateGap / 2;

    ctx.strokeStyle = '#111';
    ctx.lineWidth = 3;
    ctx.beginPath();
    // top rail, broken by SPDT switch: left segment ends at contact a, right segment starts at contact b
    ctx.moveTo(L.left, L.top);
    ctx.lineTo(sw.aX, sw.aY);
    ctx.moveTo(sw.bX, sw.bY);
    ctx.lineTo(L.right, L.top);
    // left vertical wire, broken by battery
    ctx.moveTo(L.left, L.top);
    ctx.lineTo(L.left, batYTop);
    ctx.moveTo(L.left, batYBot);
    ctx.lineTo(L.left, L.bottom);
    // right vertical wire, broken by resistor
    ctx.moveTo(L.right, L.top);
    ctx.lineTo(L.right, resYTop);
    ctx.moveTo(L.right, resYBot);
    ctx.lineTo(L.right, L.bottom);
    // middle vertical wire, broken by capacitor; top end is the switch pivot
    ctx.moveTo(sw.pivotX, sw.pivotY);
    ctx.lineTo(L.mid, topPlateY);
    ctx.moveTo(L.mid, bottomPlateY);
    ctx.lineTo(L.mid, L.bottom);
    // bottom rail
    ctx.moveTo(L.left, L.bottom);
    ctx.lineTo(L.right, L.bottom);
    ctx.stroke();

    // junction dot where middle wire meets bottom rail
    ctx.fillStyle = '#111';
    ctx.beginPath();
    ctx.arc(L.mid, L.bottom, 4, 0, Math.PI * 2);
    ctx.fill();

    drawBattery(ctx, batX, batYTop, L.battery.w, L.battery.h, true);
    drawVerticalResistor(ctx, L.right, wireMidY, L.resistor.length, L.resistor.thickness);
    drawCapacitor(ctx, cap);
    drawSpdtSwitch(ctx, sw);

    ctx.fillStyle = '#111';
    ctx.font = 'bold 20px Helvetica, Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('R', L.right + L.resistor.thickness / 2 + 12, wireMidY);
    ctx.fillText('C', cap.centerX + cap.plateLength / 2 + 12, cap.centerY);

    drawCapacitorElectrons(ctx);
}

function drawCapacitor(ctx, cap) {
    const topPlateY = cap.centerY - cap.plateGap / 2;
    const bottomPlateY = cap.centerY + cap.plateGap / 2;
    const plateLeft = cap.centerX - cap.plateLength / 2;
    const plateRight = cap.centerX + cap.plateLength / 2;

    const neonThick = getMaxNeonThickness() * state.capacitor.chargeFraction;
    if (neonThick > 0.1) {
        ctx.strokeStyle = '#00e5ff';
        ctx.lineWidth = cap.plateThickness + neonThick * 2;
        ctx.lineCap = 'butt';
        ctx.beginPath();
        ctx.moveTo(plateLeft, topPlateY);
        ctx.lineTo(plateRight, topPlateY);
        ctx.moveTo(plateLeft, bottomPlateY);
        ctx.lineTo(plateRight, bottomPlateY);
        ctx.stroke();
    }

    ctx.strokeStyle = '#111';
    ctx.lineWidth = cap.plateThickness;
    ctx.lineCap = 'butt';
    ctx.beginPath();
    ctx.moveTo(plateLeft, topPlateY);
    ctx.lineTo(plateRight, topPlateY);
    ctx.moveTo(plateLeft, bottomPlateY);
    ctx.lineTo(plateRight, bottomPlateY);
    ctx.stroke();
}

function drawSpdtSwitch(ctx, sw) {
    ctx.fillStyle = '#111';
    [
        { x: sw.pivotX, y: sw.pivotY },
        { x: sw.aX, y: sw.aY },
        { x: sw.bX, y: sw.bY }
    ].forEach((p) => {
        ctx.beginPath();
        ctx.arc(p.x, p.y, 5, 0, Math.PI * 2);
        ctx.fill();
    });

    ctx.font = 'bold 14px Helvetica, Arial, sans-serif';
    ctx.fillStyle = '#111';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText('a', sw.aX, sw.aY - 10);
    ctx.fillText('b', sw.bX, sw.bY - 10);

    let leverEnd;
    if (sw.state === 'a') {
        leverEnd = { x: sw.aX, y: sw.aY };
    } else if (sw.state === 'b') {
        leverEnd = { x: sw.bX, y: sw.bY };
    } else {
        const leverLen = Math.hypot(sw.aX - sw.pivotX, sw.aY - sw.pivotY);
        leverEnd = { x: sw.pivotX, y: sw.pivotY - leverLen };
    }
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(sw.pivotX, sw.pivotY);
    ctx.lineTo(leverEnd.x, leverEnd.y);
    ctx.stroke();

    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 4]);
    if (sw.state !== 'a') {
        ctx.beginPath();
        ctx.moveTo(sw.pivotX, sw.pivotY);
        ctx.lineTo(sw.aX, sw.aY);
        ctx.stroke();
    }
    if (sw.state !== 'b') {
        ctx.beginPath();
        ctx.moveTo(sw.pivotX, sw.pivotY);
        ctx.lineTo(sw.bX, sw.bY);
        ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.lineCap = 'butt';
}

function isOverSpdtSwitch(x, y) {
    const sw = CAPACITOR_LAYOUT.sw;
    const minX = Math.min(sw.pivotX, sw.aX, sw.bX) - 18;
    const maxX = Math.max(sw.pivotX, sw.aX, sw.bX) + 18;
    const minY = Math.min(sw.pivotY, sw.aY, sw.bY) - 18;
    const maxY = Math.max(sw.pivotY, sw.aY, sw.bY) + 18;
    return x >= minX && x <= maxX && y >= minY && y <= maxY;
}

function handleCapacitorClick(e) {
    const { x, y } = getMousePos(e.currentTarget, e);
    if (!isOverSpdtSwitch(x, y)) return;

    const cap = state.capacitor;
    const prevMode = CAPACITOR_LAYOUT.sw.state;
    let newMode;
    if (prevMode === 'middle') {
        newMode = cap.lastMode === 'a' ? 'b' : 'a';
    } else {
        newMode = 'middle';
    }
    cap.lastMode = prevMode;
    CAPACITOR_LAYOUT.sw.state = newMode;

    if (newMode === 'a') {
        cap.chargeFraction = 0;
        resetCapacitorElectrons('a');
    } else if (newMode === 'b') {
        resetCapacitorElectrons('b');
    }
}

function getCapacitorMaxSpeed() {
    return CAPACITOR_SPEED_K * state.capacitor.batteryVoltage / state.capacitor.resistance;
}

function getCapacitorTau() {
    return CAPACITOR_TAU_K * state.capacitor.resistance * state.capacitor.capacitance;
}

function wireCapacitorControls() {
    const voltageInput = document.getElementById('cap-voltage');
    const voltageOutput = document.getElementById('cap-voltage-value');
    const voltageReset = document.getElementById('cap-voltage-reset');
    const resistanceInput = document.getElementById('cap-resistance');
    const resistanceOutput = document.getElementById('cap-resistance-value');
    const resistanceReset = document.getElementById('cap-resistance-reset');
    const capacitanceInput = document.getElementById('cap-capacitance');
    const capacitanceOutput = document.getElementById('cap-capacitance-value');
    const capacitanceReset = document.getElementById('cap-capacitance-reset');

    if (voltageInput && voltageOutput) {
        voltageInput.addEventListener('input', () => {
            state.capacitor.batteryVoltage = Number(voltageInput.value);
            voltageOutput.textContent = voltageInput.value;
            updateSteadyStateCharge();
        });
    }
    if (voltageReset && voltageInput && voltageOutput) {
        voltageReset.addEventListener('click', () => {
            voltageInput.value = 1;
            state.capacitor.batteryVoltage = 1;
            voltageOutput.textContent = '1';
            updateSteadyStateCharge();
        });
    }

    if (resistanceInput && resistanceOutput) {
        resistanceInput.addEventListener('input', () => {
            state.capacitor.resistance = Number(resistanceInput.value);
            resistanceOutput.textContent = resistanceInput.value;
            updateSteadyStateCharge();
        });
    }
    if (resistanceReset && resistanceInput && resistanceOutput) {
        resistanceReset.addEventListener('click', () => {
            resistanceInput.value = 1;
            state.capacitor.resistance = 1;
            resistanceOutput.textContent = '1';
            updateSteadyStateCharge();
        });
    }

    if (capacitanceInput && capacitanceOutput) {
        capacitanceInput.addEventListener('input', () => {
            const idx = Number(capacitanceInput.value);
            const value = CAPACITANCE_VALUES[idx];
            state.capacitor.capacitance = value;
            capacitanceOutput.textContent = String(value);
            updateSteadyStateCharge();
        });
    }
    if (capacitanceReset && capacitanceInput && capacitanceOutput) {
        capacitanceReset.addEventListener('click', () => {
            capacitanceInput.value = String(DEFAULT_CAPACITANCE_INDEX);
            const value = CAPACITANCE_VALUES[DEFAULT_CAPACITANCE_INDEX];
            state.capacitor.capacitance = value;
            capacitanceOutput.textContent = String(value);
            updateSteadyStateCharge();
        });
    }
}

function updateSteadyStateCharge() {
    const { batteryVoltage, resistance, capacitance } = state.capacitor;
    state.capacitor.steadyStateCharge = batteryVoltage / (resistance * capacitance);
}

function getMaxNeonThickness() {
    return NEON_MAX_THICK * (1 - Math.exp(-state.capacitor.steadyStateCharge / NEON_SAT_K));
}

function buildCapacitorLoops() {
    const L = CAPACITOR_LAYOUT;
    const sw = L.sw;
    const cap = L.capacitor;
    const wireMidY = (L.top + L.bottom) / 2;
    const batYTop = wireMidY - L.battery.h / 2;
    const batYBot = batYTop + L.battery.h;
    const resYTop = wireMidY - L.resistor.length / 2;
    const resYBot = resYTop + L.resistor.length;
    const topPlateY = cap.centerY - cap.plateGap / 2;
    const bottomPlateY = cap.centerY + cap.plateGap / 2;

    // Loop A: + terminal → top rail → switch → top plate → (gap) → bottom plate → bottom rail → − terminal
    capLoopA = [
        { fromX: L.left, fromY: batYTop, toX: L.left, toY: L.top, visible: true },
        { fromX: L.left, fromY: L.top, toX: sw.aX, toY: sw.aY, visible: true },
        { fromX: sw.aX, fromY: sw.aY, toX: sw.pivotX, toY: sw.pivotY, visible: true },
        { fromX: sw.pivotX, fromY: sw.pivotY, toX: L.mid, toY: topPlateY, visible: true },
        { fromX: L.mid, fromY: topPlateY, toX: L.mid, toY: bottomPlateY, visible: false },
        { fromX: L.mid, fromY: bottomPlateY, toX: L.mid, toY: L.bottom, visible: true },
        { fromX: L.mid, fromY: L.bottom, toX: L.left, toY: L.bottom, visible: true },
        { fromX: L.left, fromY: L.bottom, toX: L.left, toY: batYBot, visible: true },
        { fromX: L.left, fromY: batYBot, toX: L.left, toY: batYTop, visible: false }
    ];
    capSegLensA = capLoopA.map((s) => Math.hypot(s.toX - s.fromX, s.toY - s.fromY));
    capTotalLenA = capSegLensA.reduce((a, b) => a + b, 0);

    // Loop B: top plate → switch → top rail → resistor → bottom rail → bottom plate → (gap)
    capLoopB = [
        { fromX: L.mid, fromY: topPlateY, toX: sw.pivotX, toY: sw.pivotY, visible: true },
        { fromX: sw.pivotX, fromY: sw.pivotY, toX: sw.bX, toY: sw.bY, visible: true },
        { fromX: sw.bX, fromY: sw.bY, toX: L.right, toY: L.top, visible: true },
        { fromX: L.right, fromY: L.top, toX: L.right, toY: resYTop, visible: true },
        { fromX: L.right, fromY: resYTop, toX: L.right, toY: resYBot, visible: true },
        { fromX: L.right, fromY: resYBot, toX: L.right, toY: L.bottom, visible: true },
        { fromX: L.right, fromY: L.bottom, toX: L.mid, toY: L.bottom, visible: true },
        { fromX: L.mid, fromY: L.bottom, toX: L.mid, toY: bottomPlateY, visible: true },
        { fromX: L.mid, fromY: bottomPlateY, toX: L.mid, toY: topPlateY, visible: false }
    ];
    capSegLensB = capLoopB.map((s) => Math.hypot(s.toX - s.fromX, s.toY - s.fromY));
    capTotalLenB = capSegLensB.reduce((a, b) => a + b, 0);
}

function resetCapacitorElectrons(mode) {
    capElectronS.length = 0;
    const totalLen = mode === 'a' ? capTotalLenA : capTotalLenB;
    for (let i = 0; i < CAPACITOR_NUM_ELECTRONS; i++) {
        capElectronS.push((i / CAPACITOR_NUM_ELECTRONS) * totalLen);
    }
}

function updateCapacitor(dt) {
    const cap = state.capacitor;
    const mode = CAPACITOR_LAYOUT.sw.state;
    if (mode !== 'a' && mode !== 'b') return;

    const tau = getCapacitorTau();
    const maxSpeed = getCapacitorMaxSpeed();
    let speed;

    if (mode === 'a') {
        cap.chargeFraction += (1 - cap.chargeFraction) * (1 - Math.exp(-dt / tau));
        speed = maxSpeed * (1 - cap.chargeFraction);
    } else {
        cap.chargeFraction *= Math.exp(-dt / tau);
        speed = maxSpeed * cap.chargeFraction;
    }

    const totalLen = mode === 'a' ? capTotalLenA : capTotalLenB;
    const step = speed * dt;
    for (let i = 0; i < capElectronS.length; i++) {
        capElectronS[i] = (capElectronS[i] + step) % totalLen;
    }
}

function drawCapacitorElectrons(ctx) {
    const mode = CAPACITOR_LAYOUT.sw.state;
    if (mode !== 'a' && mode !== 'b') return;

    const loop = mode === 'a' ? capLoopA : capLoopB;
    const segLens = mode === 'a' ? capSegLensA : capSegLensB;
    const totalLen = mode === 'a' ? capTotalLenA : capTotalLenB;
    if (!loop || totalLen === 0) return;

    for (const s of capElectronS) {
        const pos = getCapacitorElectronPosition(s, loop, segLens, totalLen);
        if (!pos.visible) continue;
        drawElectron(ctx, pos.x, pos.y);
    }
}

function getCapacitorElectronPosition(s, loop, segLens, totalLen) {
    s = ((s % totalLen) + totalLen) % totalLen;
    let acc = 0;
    for (let i = 0; i < loop.length; i++) {
        if (s < acc + segLens[i]) {
            const t = segLens[i] === 0 ? 0 : (s - acc) / segLens[i];
            const seg = loop[i];
            return {
                x: seg.fromX + (seg.toX - seg.fromX) * t,
                y: seg.fromY + (seg.toY - seg.fromY) * t,
                visible: seg.visible
            };
        }
        acc += segLens[i];
    }
    const last = loop[loop.length - 1];
    return { x: last.toX, y: last.toY, visible: last.visible };
}

function drawVoltageBracket(ctx, x, yTop, yBot, side, mainChar, subChar) {
    const bulge = side === 'left' ? -22 : 22;
    const ctrlX = x + bulge;
    const ctrlY = (yTop + yBot) / 2;

    ctx.strokeStyle = '#111';
    ctx.fillStyle = '#111';
    ctx.lineWidth = 2;

    ctx.beginPath();
    ctx.moveTo(x, yTop);
    ctx.quadraticCurveTo(ctrlX, ctrlY, x, yBot);
    ctx.stroke();

    drawArrowhead(ctx, x, yTop, Math.atan2(yTop - ctrlY, x - ctrlX), 9);
    drawArrowhead(ctx, x, yBot, Math.atan2(yBot - ctrlY, x - ctrlX), 9);

    // Label "V_x" sits outside the bracket, vertically centered.
    const labelLeftX = side === 'left' ? ctrlX - 32 : ctrlX + 12;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.font = 'bold 22px Helvetica, Arial, sans-serif';
    ctx.fillText(mainChar, labelLeftX, ctrlY);
    const mainW = ctx.measureText(mainChar).width;
    ctx.font = 'bold 14px Helvetica, Arial, sans-serif';
    ctx.fillText(subChar, labelLeftX + mainW + 1, ctrlY + 9);
}

function drawArrowhead(ctx, x, y, angle, size) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-size, -size * 0.45);
    ctx.lineTo(-size, size * 0.45);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
}

function drawComingSoon(canvas) {
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const cx = canvas.width / 2;
    const cy = canvas.height / 2;
    const signW = 360;
    const signH = 140;
    const signX = cx - signW / 2;
    const signY = cy - signH / 2;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-Math.PI / 24);
    ctx.translate(-cx, -cy);

    ctx.fillStyle = '#fde68a';
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 4;
    ctx.fillRect(signX, signY, signW, signH);
    ctx.strokeRect(signX, signY, signW, signH);

    ctx.fillStyle = '#111';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 40px Helvetica, Arial, sans-serif';
    ctx.fillText('Coming Soon', cx, cy - 12);
    ctx.font = '16px Helvetica, Arial, sans-serif';
    ctx.fillText('Build your own resistor circuit', cx, cy + 24);

    ctx.restore();
}

function drawSwitch(ctx, isOn) {
    const s = RESISTOR_LAYOUT.sw;

    // Contact terminals
    ctx.fillStyle = '#111';
    [s.pivotX, s.contactX].forEach((cx) => {
        ctx.beginPath();
        ctx.arc(cx, s.y, 5, 0, Math.PI * 2);
        ctx.fill();
    });

    // Lever
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(s.pivotX, s.y);
    if (isOn) {
        ctx.lineTo(s.contactX, s.y);
    } else {
        const angle = (s.openAngleDeg * Math.PI) / 180;
        const endX = s.pivotX + s.leverLength * Math.cos(angle);
        const endY = s.y + s.leverLength * Math.sin(angle);
        ctx.lineTo(endX, endY);
    }
    ctx.stroke();
    ctx.lineCap = 'butt';

    // Label
    ctx.fillStyle = '#111';
    ctx.font = '12px Helvetica, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(
        isOn ? 'switch: ON (click)' : 'switch: OFF (click)',
        (s.pivotX + s.contactX) / 2,
        s.y + 12
    );
}
