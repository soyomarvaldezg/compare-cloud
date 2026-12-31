/** Set the size of a drawing buffer. Returns whether it changed, since assigning it clears the canvas. */
function resizeBuffer(canvas, width, height) {
    if (canvas.width === width && canvas.height === height) {
        return false;
    }
    canvas.width = width;
    canvas.height = height;
    return true;
}
export { resizeBuffer };
