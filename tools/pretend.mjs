// A pretended graphics card for three's WebGPU renderer in Node: nothing is drawn and nothing is checked, but every program three writes is kept as text. Import it before three.
//   programs [{ label, code }]   canvas() what the renderer draws into
export const programs = [];
const limits = { maxTextureDimension1D: 16384, maxTextureDimension2D: 16384, maxTextureDimension3D: 2048, maxTextureArrayLayers: 2048, maxSampledTexturesPerShaderStage: 48, maxSamplersPerShaderStage: 16, maxStorageBuffersPerShaderStage: 10, maxUniformBufferBindingSize: 65536, maxStorageBufferBindingSize: 1 << 30, maxBufferSize: 1 << 30, maxVertexAttributes: 30, maxColorAttachments: 8, maxColorAttachmentBytesPerSample: 128, maxComputeInvocationsPerWorkgroup: 1024, maxComputeWorkgroupSizeX: 1024, maxComputeWorkgroupSizeY: 1024, maxComputeWorkgroupSizeZ: 64, maxComputeWorkgroupsPerDimension: 65535, minUniformBufferOffsetAlignment: 256, minStorageBufferOffsetAlignment: 256 };
const features = new Set(['float32-filterable', 'texture-compression-astc', 'texture-compression-bc', 'timestamp-query', 'depth32float-stencil8', 'rg11b10ufloat-renderable', 'float32-blendable']);
// an object that takes every call and answers with another of its kind
const any = name => new Proxy(function () {}, {
  get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : k === 'label' ? name : k === 'size' ? 0 : t[k] ?? (t[k] = any(`${name}.${String(k)}`))),
  set: (t, k, v) => { t[k] = v; return true; }, apply: () => any(`${name}()`), construct: () => any(name)
});
const own = {
  limits, features, lost: new Promise(() => {}), pushErrorScope() {}, popErrorScope: async () => null, destroy() {}, addEventListener() {}, createRenderPipelineAsync: async () => any('pipeline'), createComputePipelineAsync: async () => any('pipeline'),
  createShaderModule: ({ label, code }) => { programs.push({ label, code }); return any('module'); }, queue: new Proxy({ onSubmittedWorkDone: async () => {} }, { get: (t, k) => t[k] ?? any(`queue.${String(k)}`) }),
  // (what three asks of them later is taken when they are made: it empties a buffer's description afterwards)
  createTexture: ({ format, usage }) => Object.assign(any('texture'), { format, usage }),
  createBuffer: ({ size, usage }) => ({ size, usage, getMappedRange: (at = 0, n = size - at) => new ArrayBuffer(n), unmap() {}, destroy() {}, mapAsync: async () => {} })
};
const device = new Proxy(own, { get: (t, k) => (k === 'then' ? undefined : t[k] ?? any(`device.${String(k)}`)), set: (t, k, v) => { t[k] = v; return true; } });
const adapter = { limits, features, info: {}, requestDevice: async () => device };
export const canvas = () => ({ width: 1600, height: 900, style: {}, addEventListener() {}, removeEventListener() {}, setAttribute() {}, getContext: () => ({ configure() {}, unconfigure() {}, getCurrentTexture: () => any('canvas') }), getRootNode: () => ({}), ownerDocument: {} });
const bits = { GPUShaderStage: ['VERTEX', 'FRAGMENT', 'COMPUTE'], GPUBufferUsage: ['MAP_READ', 'MAP_WRITE', 'COPY_SRC', 'COPY_DST', 'INDEX', 'VERTEX', 'UNIFORM', 'STORAGE', 'INDIRECT', 'QUERY_RESOLVE'], GPUTextureUsage: ['COPY_SRC', 'COPY_DST', 'TEXTURE_BINDING', 'STORAGE_BINDING', 'RENDER_ATTACHMENT'], GPUMapMode: ['READ', 'WRITE'], GPUColorWrite: ['RED', 'GREEN', 'BLUE', 'ALPHA'] };
for (const [name, list] of Object.entries(bits)) globalThis[name] = { ...Object.fromEntries(list.map((x, i) => [x, 1 << i])), ALL: 15 };
Object.defineProperty(globalThis, 'navigator', { value: { gpu: { requestAdapter: async () => adapter, getPreferredCanvasFormat: () => 'bgra8unorm' }, userAgent: 'node' }, configurable: true });
Object.assign(globalThis, { self: globalThis, window: globalThis, requestAnimationFrame: f => setTimeout(() => f(performance.now()), 0), cancelAnimationFrame: clearTimeout, devicePixelRatio: 1, innerWidth: 1600, innerHeight: 900, addEventListener() {}, document: { createElementNS: canvas, createElement: canvas, body: { prepend() {} }, addEventListener() {} } });
for (const name of ['GPURenderBundleEncoder', 'GPURenderPassEncoder', 'GPUExternalTexture', 'GPUTexture', 'VideoFrame', 'HTMLImageElement', 'HTMLVideoElement', 'HTMLCanvasElement', 'OffscreenCanvas', 'ImageBitmap']) globalThis[name] ??= class {};
