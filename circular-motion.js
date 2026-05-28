const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

const fieldSlider = document.getElementById('magnetic-field');
const fieldOutput = document.getElementById('magnetic-field-value');
const chargeSlider = document.getElementById('charge');
const chargeOutput = document.getElementById('charge-value');
const velocitySlider = document.getElementById('velocity');
const velocityOutput = document.getElementById('velocity-value');
const positionResetBtn = document.getElementById('position-reset');
const startStopBtn = document.getElementById('start-stop');
const fieldResetBtn = document.getElementById('magnetic-field-reset');
const chargeResetBtn = document.getElementById('charge-reset');
const velocityResetBtn = document.getElementById('velocity-reset');

const DEFAULT_FIELD = 1;
const DEFAULT_CHARGE = 1;
const DEFAULT_VELOCITY = 0;

// Magnetic field region: right 4/5 of canvas
const fieldX = canvas.width * (1 / 5);
const fieldY = 0;
const fieldWidth = canvas.width * (4 / 5);
const fieldHeight = canvas.height;

const symbolSpacing = 50;
const fieldColor = '#3d348b';

const PARTICLE_RADIUS = 12;
const HOME_X = fieldX / 2;
const HOME_Y = canvas.height / 2;
const NEG_COLOR = '#0d2c6e';
const POS_COLOR = '#f95738';
const NEUTRAL_COLOR = '#888';
const PX_PER_CM = 10;
const FORCE_SCALE = 0.5;

let magneticField = parseFloat(fieldSlider.value);
let velocity = parseFloat(velocitySlider.value);
let motion = { x: velocity, y: 0 };
let particle = { x: HOME_X, y: HOME_Y, charge: parseFloat(chargeSlider.value) };
let dragging = false;
let dragOffset = { x: 0, y: 0 };
let lastFrameTime = 0;
let running = false;

function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawFieldRegion();
    drawDragHint();
    drawParticle();
    drawVelocityArrow();
    drawForceArrow();
}

function drawArrow(ux, uy, length, color) {
    const gap = 4;
    const head = 7;

    const startX = particle.x + ux * (PARTICLE_RADIUS + gap);
    const startY = particle.y + uy * (PARTICLE_RADIUS + gap);
    const tipX = startX + ux * length;
    const tipY = startY + uy * length;

    const baseX = tipX - ux * head;
    const baseY = tipY - uy * head;
    const perpX = -uy;
    const perpY = ux;

    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 2.5;

    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.lineTo(tipX, tipY);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(tipX, tipY);
    ctx.lineTo(baseX + perpX * head, baseY + perpY * head);
    ctx.lineTo(baseX - perpX * head, baseY - perpY * head);
    ctx.closePath();
    ctx.fill();
}

function drawVelocityArrow() {
    const speed = Math.hypot(motion.x, motion.y);
    if (speed === 0) return;

    drawArrow(motion.x / speed, motion.y / speed, speed * 4, '#2a9d8f');
}

function drawForceArrow() {
    const speed = Math.hypot(motion.x, motion.y);
    if (speed === 0) return;

    const qB = particle.charge * magneticField;
    if (qB === 0) return;

    const sign = Math.sign(qB);
    const ux = sign * (-motion.y) / speed;
    const uy = sign * motion.x / speed;
    const length = Math.abs(qB) * speed * 0.045;

    drawArrow(ux, uy, length, '#fb8500');
}

function canDragNow() {
    return !running && particle.x === HOME_X;
}

function drawDragHint() {
    if (!canDragNow()) return;

    const hintColor = '#00a8e8';

    ctx.strokeStyle = hintColor;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(HOME_X, 0);
    ctx.lineTo(HOME_X, canvas.height);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.strokeStyle = hintColor;
    ctx.fillStyle = hintColor;
    ctx.lineWidth = 2;

    const gap = 5;
    const shaft = 14;
    const head = 6;

    const upBase = particle.y - PARTICLE_RADIUS - gap;
    const upTip = upBase - shaft;
    ctx.beginPath();
    ctx.moveTo(particle.x, upBase);
    ctx.lineTo(particle.x, upTip);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(particle.x, upTip);
    ctx.lineTo(particle.x - head, upTip + head);
    ctx.lineTo(particle.x + head, upTip + head);
    ctx.closePath();
    ctx.fill();

    const downBase = particle.y + PARTICLE_RADIUS + gap;
    const downTip = downBase + shaft;
    ctx.beginPath();
    ctx.moveTo(particle.x, downBase);
    ctx.lineTo(particle.x, downTip);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(particle.x, downTip);
    ctx.lineTo(particle.x - head, downTip - head);
    ctx.lineTo(particle.x + head, downTip - head);
    ctx.closePath();
    ctx.fill();
}

function drawFieldRegion() {
    ctx.strokeStyle = fieldColor;
    ctx.lineWidth = 2;
    ctx.strokeRect(fieldX, fieldY, fieldWidth, fieldHeight);

    if (magneticField === 0) return;

    const magnitude = Math.abs(magneticField);
    const symbolSize = 4 + (magnitude / 20) * 8;

    ctx.strokeStyle = fieldColor;
    ctx.fillStyle = fieldColor;
    ctx.lineWidth = 2;

    const cols = Math.floor(fieldWidth / symbolSpacing);
    const rows = Math.floor(fieldHeight / symbolSpacing);
    const xOffset = (fieldWidth - (cols - 1) * symbolSpacing) / 2;
    const yOffset = (fieldHeight - (rows - 1) * symbolSpacing) / 2;

    for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
            const cx = fieldX + xOffset + col * symbolSpacing;
            const cy = fieldY + yOffset + row * symbolSpacing;

            if (magneticField > 0) {
                ctx.beginPath();
                ctx.arc(cx, cy, symbolSize / 2, 0, Math.PI * 2);
                ctx.fill();
            } else {
                const half = symbolSize / 2;
                ctx.beginPath();
                ctx.moveTo(cx - half, cy - half);
                ctx.lineTo(cx + half, cy + half);
                ctx.moveTo(cx + half, cy - half);
                ctx.lineTo(cx - half, cy + half);
                ctx.stroke();
            }
        }
    }
}

function drawParticle() {
    const q = particle.charge;
    let color;
    if (q > 0) color = POS_COLOR;
    else if (q < 0) color = NEG_COLOR;
    else color = NEUTRAL_COLOR;

    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(particle.x, particle.y, PARTICLE_RADIUS, 0, Math.PI * 2);
    ctx.fill();

    if (q === 0) return;

    ctx.strokeStyle = 'white';
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    const arm = PARTICLE_RADIUS * 0.55;

    ctx.beginPath();
    ctx.moveTo(particle.x - arm, particle.y);
    ctx.lineTo(particle.x + arm, particle.y);
    if (q > 0) {
        ctx.moveTo(particle.x, particle.y - arm);
        ctx.lineTo(particle.x, particle.y + arm);
    }
    ctx.stroke();
    ctx.lineCap = 'butt';
}

function getMousePos(e) {
    const rect = canvas.getBoundingClientRect();
    return {
        x: (e.clientX - rect.left) * (canvas.width / rect.width),
        y: (e.clientY - rect.top) * (canvas.height / rect.height)
    };
}

function isOverParticle(x, y) {
    return Math.hypot(x - particle.x, y - particle.y) <= PARTICLE_RADIUS;
}

canvas.addEventListener('mousedown', (e) => {
    if (!canDragNow()) return;
    const { x, y } = getMousePos(e);
    if (isOverParticle(x, y)) {
        dragging = true;
        dragOffset.y = particle.y - y;
    }
});

canvas.addEventListener('mousemove', (e) => {
    const { x, y } = getMousePos(e);
    if (dragging && canDragNow()) {
        particle.y = Math.max(PARTICLE_RADIUS, Math.min(canvas.height - PARTICLE_RADIUS, y + dragOffset.y));
    } else {
        dragging = false;
        canvas.style.cursor = canDragNow() && isOverParticle(x, y) ? 'grab' : 'default';
    }
});

window.addEventListener('mouseup', () => {
    dragging = false;
});

fieldSlider.addEventListener('input', () => {
    magneticField = parseFloat(fieldSlider.value);
    fieldOutput.textContent = magneticField;
    draw();
});

chargeSlider.addEventListener('input', () => {
    particle.charge = parseFloat(chargeSlider.value);
    chargeOutput.textContent = particle.charge;
});

velocitySlider.addEventListener('input', () => {
    velocity = parseFloat(velocitySlider.value);
    velocityOutput.textContent = velocity;
    if (!running) {
        motion.x = velocity;
        motion.y = 0;
    }
});

positionResetBtn.addEventListener('click', () => {
    particle.x = HOME_X;
    particle.y = HOME_Y;
    motion.x = velocity;
    motion.y = 0;
});

startStopBtn.addEventListener('click', () => {
    if (!running) {
        motion.x = velocity;
        motion.y = 0;
    }
    running = !running;
    startStopBtn.textContent = running ? 'Stop simulation' : 'Start simulation';
});

fieldResetBtn.addEventListener('click', () => {
    magneticField = DEFAULT_FIELD;
    fieldSlider.value = String(DEFAULT_FIELD);
    fieldOutput.textContent = String(DEFAULT_FIELD);
});

chargeResetBtn.addEventListener('click', () => {
    particle.charge = DEFAULT_CHARGE;
    chargeSlider.value = String(DEFAULT_CHARGE);
    chargeOutput.textContent = String(DEFAULT_CHARGE);
});

velocityResetBtn.addEventListener('click', () => {
    velocity = DEFAULT_VELOCITY;
    velocitySlider.value = String(DEFAULT_VELOCITY);
    velocityOutput.textContent = String(DEFAULT_VELOCITY);
    if (!running) {
        motion.x = velocity;
        motion.y = 0;
    }
});

function animate(time) {
    if (!lastFrameTime) lastFrameTime = time;
    const dt = Math.min(0.05, (time - lastFrameTime) / 1000);
    lastFrameTime = time;

    if (running && !dragging) {
        const inField = particle.x >= fieldX && particle.x <= fieldX + fieldWidth;
        if (inField) {
            const ax = -particle.charge * motion.y * magneticField;
            const ay = particle.charge * motion.x * magneticField;
            motion.x += ax * FORCE_SCALE * dt;
            motion.y += ay * FORCE_SCALE * dt;
        }
        particle.x += motion.x * PX_PER_CM * dt;
        particle.y += motion.y * PX_PER_CM * dt;
    }

    draw();
    requestAnimationFrame(animate);
}

requestAnimationFrame(animate);
