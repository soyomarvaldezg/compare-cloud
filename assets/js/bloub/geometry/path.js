/** Decimal places retained in normalized coordinates and radii. */
const SAMPLE_DECIMALS = 12;
/** Read a single closed SVG contour using the catalog's absolute M, C, L and Z commands. */
function pathControls(path) {
    const tokens = path
        .replace(/([MCLZ])/g, " $1 ")
        .trim()
        .split(/[\s,]+/);
    if (tokens[0] !== "M" || tokens.at(-1) !== "Z") {
        throw new Error("Expected a closed SVG path");
    }
    let index = 1;
    function point() {
        const x = Number(tokens[index++]);
        const y = Number(tokens[index++]);
        if (!Number.isFinite(x) || !Number.isFinite(y)) {
            throw new Error("Expected an SVG coordinate pair");
        }
        return { x, y };
    }
    const start = point();
    const controls = [start];
    // Coincident handles let straight sides use the same sampler as curved segments.
    function lineTo(end) {
        controls.push(controls.at(-1), end, end);
    }
    while (index < tokens.length - 1) {
        const command = tokens[index++];
        if (command === "C") {
            controls.push(point(), point(), point());
        }
        else if (command === "L") {
            lineTo(point());
        }
        else {
            throw new Error(`Unsupported SVG path command: ${command}`);
        }
    }
    const end = controls.at(-1);
    if (end.x !== start.x || end.y !== start.y) {
        lineTo(start);
    }
    return controls;
}
/** Match the design export, including its conversion of negative zero to zero. */
function roundSample(value) {
    const rounded = Number(value.toFixed(SAMPLE_DECIMALS));
    return rounded === 0 ? 0 : rounded;
}
export { pathControls, roundSample };
