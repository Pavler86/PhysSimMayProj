const DEFAULT_CHARGE = 1;
const PIXELS_PER_CM = 20;

class Particle {
    constructor(x, y, charge) {
        this.x = x;
        this.y = y;
        this.charge = charge;
    }

    static RADIUS = 12;

    draw(ctx) {
        ctx.beginPath();
        ctx.arc(this.x, this.y, Particle.RADIUS, 0, Math.PI * 2);
        ctx.fillStyle = this.charge >= 0 ? 'red' : 'blue';
        ctx.fill();
        ctx.strokeStyle = 'black';
        ctx.stroke();

        ctx.fillStyle = 'black';
        ctx.font = '12px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`${this.charge} µC`, this.x, this.y - Particle.RADIUS - 6);
    }
}

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

const PARTICLE1_START = { x: 200, y: 200 };
const PARTICLE2_START = { x: 400, y: 200 };

const particle1 = new Particle(PARTICLE1_START.x, PARTICLE1_START.y, DEFAULT_CHARGE);
const particle2 = new Particle(PARTICLE2_START.x, PARTICLE2_START.y, DEFAULT_CHARGE);
const particles = [particle1, particle2];

let draggedParticle = null;

function getMousePos(event) {
    const rect = canvas.getBoundingClientRect();
    return {
        x: event.clientX - rect.left,
        y: event.clientY - rect.top,
    };
}

canvas.addEventListener('mousedown', (event) => {
    const { x, y } = getMousePos(event);
    for (const p of particles) {
        const dx = x - p.x;
        const dy = y - p.y;
        if (dx * dx + dy * dy <= Particle.RADIUS * Particle.RADIUS) {
            draggedParticle = p;
            break;
        }
    }
});

window.addEventListener('mousemove', (event) => {
    if (!draggedParticle) return;
    const { x, y } = getMousePos(event);
    const r = Particle.RADIUS;
    draggedParticle.x = Math.max(r, Math.min(canvas.width - r, x));
    draggedParticle.y = Math.max(r, Math.min(canvas.height - r, y));
    draw();
});

window.addEventListener('mouseup', () => {
    draggedParticle = null;
});

const q1 = document.getElementById('q1');
const q2 = document.getElementById('q2');
const q1Display = document.getElementById('q1-value');
const q2Display = document.getElementById('q2-value');
const q1Reset = document.getElementById('q1-reset');
const q2Reset = document.getElementById('q2-reset');
const positionReset = document.getElementById('position-reset');
const forceDisplay = document.getElementById('force-value');
const distanceDisplay = document.getElementById('distance-value');
const distanceXDisplay = document.getElementById('distance-x');
const distanceYDisplay = document.getElementById('distance-y');
const showArrowsCheckbox = document.getElementById('show-arrows');
const showFieldLinesCheckbox = document.getElementById('show-field-lines');

showArrowsCheckbox.addEventListener('change', draw);
showFieldLinesCheckbox.addEventListener('change',draw);

function getDistanceX() {
    return (particle2.x - particle1.x) / PIXELS_PER_CM;
}

function getDistanceY() {
    return (particle2.y - particle1.y) / PIXELS_PER_CM;
}

function getDistance() {
    const dx = getDistanceX();
    const dy = getDistanceY();
    return Math.sqrt(dx * dx + dy * dy);
}

function getForce() {
    const distance = getDistance();
    return ((8.99e9) * particle1.charge *(1e-6)* particle2.charge*(1e-6)*(10e4)) / (distance * distance);
}

function drawGrid() {
    ctx.strokeStyle = '#ddd';
    ctx.lineWidth = 1;
    for (let x = 0; x <= canvas.width; x += PIXELS_PER_CM) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, canvas.height);
        ctx.stroke();
    }
    for (let y = 0; y <= canvas.height; y += PIXELS_PER_CM) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(canvas.width, y);
        ctx.stroke();
    }

    ctx.fillStyle = '#666';
    ctx.font = '10px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (let x = 0; x <= canvas.width; x += PIXELS_PER_CM) {
        ctx.fillText(x / PIXELS_PER_CM, x, 2);
    }
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    for (let y = PIXELS_PER_CM; y <= canvas.height; y += PIXELS_PER_CM) {
        ctx.fillText(y / PIXELS_PER_CM, 2, y);
    }
}

function drawArrow(x, y, ux, uy, length) {
    const startX = x + ux * Particle.RADIUS;
    const startY = y + uy * Particle.RADIUS;
    const endX = startX + ux * length;
    const endY = startY + uy * length;

    ctx.strokeStyle = 'black';
    ctx.fillStyle = 'black';
    ctx.lineWidth = 2;

    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.lineTo(endX, endY);
    ctx.stroke();

    const headLength = 10;
    const angle = Math.atan2(uy, ux);
    ctx.beginPath();
    ctx.moveTo(endX, endY);
    ctx.lineTo(endX - headLength * Math.cos(angle - Math.PI / 6), endY - headLength * Math.sin(angle - Math.PI / 6));
    ctx.lineTo(endX - headLength * Math.cos(angle + Math.PI / 6), endY - headLength * Math.sin(angle + Math.PI / 6));
    ctx.closePath();
    ctx.fill();

    ctx.lineWidth = 1;
}

const FIELD_LINES_PER_UC = 2;
const MIN_FIELD_LINES = 14;
const FIELD_LINE_STEP = 1.5;
const FIELD_LINE_MAX_STEPS = 1500;
const FIELD_LINE_ARROW_SPACING = 55;

function fieldAt(x, y) {
    let ex = 0;
    let ey = 0;
    for (const p of particles) {
        if (p.charge === 0) continue;
        const dx = x - p.x;
        const dy = y - p.y;
        const r2 = dx * dx + dy * dy;
        if (r2 < 0.01) continue;
        const factor = p.charge / (r2 * Math.sqrt(r2));
        ex += factor * dx;
        ey += factor * dy;
    }
    return { ex, ey };
}

function traceFieldLine(startX, startY, sourceParticle, traceDirection) {
    const points = [{ x: startX, y: startY }];
    let x = startX;
    let y = startY;
    for (let i = 0; i < FIELD_LINE_MAX_STEPS; i++) {
        const f1 = fieldAt(x, y);
        const mag1 = Math.sqrt(f1.ex * f1.ex + f1.ey * f1.ey);
        if (mag1 < 1e-9) break;
        const halfStep = FIELD_LINE_STEP * 0.5;
        const midX = x + traceDirection * (f1.ex / mag1) * halfStep;
        const midY = y + traceDirection * (f1.ey / mag1) * halfStep;
        const f2 = fieldAt(midX, midY);
        const mag2 = Math.sqrt(f2.ex * f2.ex + f2.ey * f2.ey);
        if (mag2 < 1e-9) break;
        x += traceDirection * (f2.ex / mag2) * FIELD_LINE_STEP;
        y += traceDirection * (f2.ey / mag2) * FIELD_LINE_STEP;

        if (x < -20 || x > canvas.width + 20 || y < -20 || y > canvas.height + 20) {
            points.push({ x, y });
            break;
        }

        let terminated = false;
        for (const p of particles) {
            if (p === sourceParticle) continue;
            const dx = x - p.x;
            const dy = y - p.y;
            if (dx * dx + dy * dy < Particle.RADIUS * Particle.RADIUS) {
                const r = Math.sqrt(dx * dx + dy * dy) || 1;
                points.push({
                    x: p.x + (dx / r) * Particle.RADIUS,
                    y: p.y + (dy / r) * Particle.RADIUS,
                });
                terminated = true;
                break;
            }
        }
        if (terminated) break;

        points.push({ x, y });
    }
    return points;
}

function drawFieldLineArrows(points, arrowDirection) {
    let distanceSinceArrow = FIELD_LINE_ARROW_SPACING * 0.6;
    for (let i = 1; i < points.length; i++) {
        const dx = points[i].x - points[i - 1].x;
        const dy = points[i].y - points[i - 1].y;
        const segLen = Math.sqrt(dx * dx + dy * dy);
        if (segLen === 0) continue;
        distanceSinceArrow += segLen;
        if (distanceSinceArrow < FIELD_LINE_ARROW_SPACING) continue;

        const ux = (dx / segLen) * arrowDirection;
        const uy = (dy / segLen) * arrowDirection;
        const tipX = points[i].x + ux * 3;
        const tipY = points[i].y + uy * 3;
        const headLen = 7;
        const angle = Math.atan2(uy, ux);

        ctx.beginPath();
        ctx.moveTo(tipX, tipY);
        ctx.lineTo(
            tipX - headLen * Math.cos(angle - Math.PI / 6),
            tipY - headLen * Math.sin(angle - Math.PI / 6),
        );
        ctx.lineTo(
            tipX - headLen * Math.cos(angle + Math.PI / 6),
            tipY - headLen * Math.sin(angle + Math.PI / 6),
        );
        ctx.closePath();
        ctx.fill();

        distanceSinceArrow = 0;
    }
}

function drawFieldLines() {
    const hasPositive = particles.some((p) => p.charge > 0);
    const hasNegative = particles.some((p) => p.charge < 0);
    if (!hasPositive && !hasNegative) return;

    ctx.strokeStyle = '#5a5a5a';
    ctx.fillStyle = '#5a5a5a';
    ctx.lineWidth = 1.2;

    for (const p of particles) {
        if (p.charge === 0) continue;

        const numLines = Math.max(
            MIN_FIELD_LINES,
            Math.round(Math.abs(p.charge) * FIELD_LINES_PER_UC),
        );
        const traceDirection = p.charge > 0 ? 1 : -1;
        const angleOffset = Math.PI / numLines;

        for (let i = 0; i < numLines; i++) {
            const angle = (i / numLines) * Math.PI * 2 + angleOffset;
            const startX = p.x + Math.cos(angle) * Particle.RADIUS;
            const startY = p.y + Math.sin(angle) * Particle.RADIUS;

            const points = traceFieldLine(startX, startY, p, traceDirection);
            if (points.length < 2) continue;

            ctx.beginPath();
            ctx.moveTo(points[0].x, points[0].y);
            for (let j = 1; j < points.length; j++) {
                ctx.lineTo(points[j].x, points[j].y);
            }
            ctx.stroke();

            drawFieldLineArrows(points, traceDirection);
        }
    }
}

function drawForceArrows() {
    const dx = particle2.x - particle1.x;
    const dy = particle2.y - particle1.y;
    const pixelDist = Math.sqrt(dx * dx + dy * dy);
    if (pixelDist === 0) return;

    const force = getForce();
    if (force === 0) return;

    const ux = dx / pixelDist;
    const uy = dy / pixelDist;

    const magnitude = Math.abs(force);
    const arrowLength = Math.min(150, 15 + Math.sqrt(magnitude) * 8);

    const isRepulsive = force > 0;
    const p1Sign = isRepulsive ? -1 : 1;
    const p2Sign = isRepulsive ? 1 : -1;

    drawArrow(particle1.x, particle1.y, ux * p1Sign, uy * p1Sign, arrowLength);
    drawArrow(particle2.x, particle2.y, ux * p2Sign, uy * p2Sign, arrowLength);
}

function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawGrid();
    particle1.draw(ctx);
    particle2.draw(ctx);
    if (showArrowsCheckbox.checked) {
        drawForceArrows();
    }
    if (showFieldLinesCheckbox.checked){
        drawFieldLines();
    }
    forceDisplay.textContent = getForce().toFixed(1);
    distanceDisplay.textContent = getDistance().toFixed(2) + " cm";
    distanceXDisplay.textContent = Math.abs(getDistanceX()).toFixed(2);
    distanceYDisplay.textContent = Math.abs(getDistanceY()).toFixed(2);
}

function setCharge1(value) {
    particle1.charge = Number(value);
    q1Display.textContent = value;
    draw();
}

function setCharge2(value) {
    particle2.charge = Number(value);
    q2Display.textContent = value;
    draw();
}

q1.addEventListener('input', () => setCharge1(q1.value));
q2.addEventListener('input', () => setCharge2(q2.value));

q1Reset.addEventListener('click', () => {
    q1.value = DEFAULT_CHARGE;
    setCharge1(DEFAULT_CHARGE);
});

q2Reset.addEventListener('click', () => {
    q2.value = DEFAULT_CHARGE;
    setCharge2(DEFAULT_CHARGE);
});

function resetPositions() {
    particle1.x = PARTICLE1_START.x;
    particle1.y = PARTICLE1_START.y;
    particle2.x = PARTICLE2_START.x;
    particle2.y = PARTICLE2_START.y;
    draw();
}

positionReset.addEventListener('click', resetPositions);

draw();
