class SurfaceInitError extends Error {
    constructor(cause) {
        super("Material initialization failed", { cause });
    }
}
export { SurfaceInitError };
