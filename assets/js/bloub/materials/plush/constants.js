/** Attribute widths in floats for aRoot, aGuide and aTraits in shaders/fiber.glsl.ts. */
const ATTRIBUTES = [2, 4, 4];
/** Float components per strand in the interleaved buffer. */
const STRIDE = ATTRIBUTES.reduce((sum, width) => sum + width, 0);
/** Side length of the RGBA8 interaction field in texels. */
const RESOLUTION = 52;
/** Half extent of the coat in disk radii. Matches BORDER in shaders/common.glsl.ts. */
const COAT_EXTENT = 1.34;
/** Half width in reference radii, synchronized with FIELD_EXTENT in shaders/common.glsl.ts. */
const EXTENT = 1.6;
/** Lateral displacement in radii. Matches COMB_RANGE in shaders/common.glsl.ts. */
const COMB_RANGE = 0.23;
/** Normal displacement in radii. Matches DENT_RANGE in shaders/common.glsl.ts. */
const DENT_RANGE = 1.36;
/** RGBA8 maximum, neutral displacement and signed span in bytes. Supply BYTE_MAX, FIELD_ZERO and FIELD_SPAN in shaders/common.glsl.ts. */
const BYTE_MAX = 255;
const FIELD_ZERO = 128;
const FIELD_SPAN = BYTE_MAX - FIELD_ZERO;
export { BYTE_MAX, FIELD_ZERO, FIELD_SPAN, COMB_RANGE, DENT_RANGE, EXTENT, ATTRIBUTES, COAT_EXTENT, RESOLUTION, STRIDE, };
