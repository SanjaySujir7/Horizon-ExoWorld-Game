import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture'
import { Texture } from '@babylonjs/core/Materials/Textures/texture'
import type { Scene } from '@babylonjs/core/scene'

const TEX_WIDTH = 512
const TEX_HEIGHT = 384
const BAKE_STEPS = 240

const VERT = `#version 300 es
void main() {
    vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
    gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`

// Renders the Schwarzschild black hole once at startup into RGBA:
// RGB = HDR filmic-mapped accretion plasma, A = opacity (event horizon + plasma).
const SCENE = `#version 300 es
precision highp float;
out vec4 outColor;
uniform vec2 uRes;

const float R_IN = 2.2, R_OUT = 12.0;

float hash(vec3 p) {
    p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3));
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float noise(vec3 p) {
    vec3 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
        mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x),
            mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
        mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
            mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
        f.z
    );
}
float fbm(vec3 p) {
    float v = 0.0, a = 0.5;
    for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; }
    return v;
}
float streaks(float r, float ang) {
    float a = ang - 3.2 / pow(r, 1.5);
    vec2 c = vec2(cos(a), sin(a));
    float broad = fbm(vec3(c * 1.6, r * 1.7));
    float fine = fbm(vec3(c * 3.0, r * 7.0 + broad * 2.0));
    return broad * 0.55 + fine * 0.65;
}
vec4 disk(vec3 p, vec3 rayDir) {
    float r = length(p.xz);
    if (r < R_IN || r > R_OUT) return vec4(0.0);
    float ang = atan(p.z, p.x);
    float n = mix(streaks(r, ang), streaks(r, ang + 2.4), 0.35);
    n = pow(clamp((n - 0.28) * 1.9, 0.0, 1.0), 1.6);

    float x = (r - R_IN) / (R_OUT - R_IN);
    float edge = smoothstep(0.0, 0.06, x) * (1.0 - smoothstep(0.45, 1.0, x));
    float heat = pow(R_IN / r, 1.7);

    vec3 col = mix(vec3(0.75, 0.24, 0.04), vec3(1.0, 0.62, 0.27), smoothstep(0.08, 0.40, heat));
    col = mix(col, vec3(1.0, 0.93, 0.82), smoothstep(0.35, 0.95, heat));

    vec3 vel = normalize(vec3(-p.z, 0.0, p.x));
    float beta = sqrt(0.5 / max(r - 1.0, 0.5));
    float g = sqrt(1.0 - beta * beta) / (1.0 - beta * dot(vel, -rayDir));
    float beam = mix(1.0, pow(g, 3.0), 0.38);

    float intensity = (0.25 + 1.8 * n) * (0.35 + 5.0 * heat) * beam * 0.58;
    float alpha = clamp(edge * (0.25 + 1.1 * n), 0.0, 1.0);
    return vec4(col * intensity, alpha);
}
vec3 filmic(vec3 c) {
    c = max(c, vec3(0.0));
    return clamp((c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14), 0.0, 1.0);
}

void main() {
    vec2 uv = (gl_FragCoord.xy * 2.0 - uRes) / uRes.y;
    float roll = 0.14;
    float cr = cos(roll), sr = sin(roll);
    uv = vec2(uv.x * cr + uv.y * sr, -uv.x * sr + uv.y * cr);

    vec3 pos = vec3(0.0, 2.2, 23.0);
    vec3 fwd = normalize(-pos);
    vec3 right = normalize(cross(fwd, vec3(0.0, 1.0, 0.0)));
    vec3 up = cross(right, fwd);
    vec3 vel = normalize(fwd + (uv.x * right + uv.y * up) * 0.52);

    vec3 hv = cross(pos, vel);
    float h2 = dot(hv, hv);
    float far = 32.0;

    vec3 col = vec3(0.0);
    float trans = 1.0;
    bool hitHorizon = false;

    for (int i = 0; i < ${BAKE_STEPS}; i++) {
        float r2 = dot(pos, pos);
        float invR = inversesqrt(max(r2, 1e-4));
        float r = r2 * invR;
        if (r < 1.0) { hitHorizon = true; break; }
        if (r > far && dot(pos, vel) > 0.0) break;

        float dt = clamp((r - 0.9) * 0.09 * (320.0 / float(${BAKE_STEPS})), 0.018, 2.0);
        float invR2 = invR * invR;
        float invR5 = invR2 * invR2 * invR;
        vel += -1.5 * h2 * pos * invR5 * dt;
        vec3 next = pos + vel * dt;

        if (pos.y * next.y < 0.0) {
            vec3 hit = mix(pos, next, pos.y / (pos.y - next.y));
            vec4 d = disk(hit, normalize(vel));
            col += trans * d.rgb * d.a;
            trans *= 1.0 - d.a;
            if (trans < 0.01) break;
        }
        pos = next;
    }

    vec3 mapped = filmic(col * 1.05);
    float edgeFade = (1.0 - smoothstep(1.05, 1.32, abs(uv.x))) * (1.0 - smoothstep(0.75, 0.98, abs(uv.y)));
    // Store horizon opacity in alpha so the sky shader keeps RGB strictly for glowing plasma.
    float horizonAlpha = hitHorizon ? trans : 0.0;
    outColor = vec4(mapped * edgeFade, horizonAlpha * edgeFade);
}`

/**
 * Bakes the Schwarzschild black hole once at world start into a static RGBA
 * texture (RGB = glowing plasma, A = event-horizon occlusion mask) so the sky
 * shader pays only a single texture lookup per frame.
 */
export function createBlackHoleTexture(scene: Scene): RawTexture {
    const pixels = new Uint8Array(TEX_WIDTH * TEX_HEIGHT * 4)
    const canvas = document.createElement('canvas')
    canvas.width = TEX_WIDTH
    canvas.height = TEX_HEIGHT
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: true, preserveDrawingBuffer: true })

    if (gl) {
        const program = gl.createProgram()!
        const shaders: WebGLShader[] = []
        for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, SCENE]] as const) {
            const shader = gl.createShader(type)!
            gl.shaderSource(shader, src)
            gl.compileShader(shader)
            if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
                console.warn('Black hole bake shader failed:', gl.getShaderInfoLog(shader))
                gl.deleteShader(shader)
                break
            }
            gl.attachShader(program, shader)
            shaders.push(shader)
        }
        gl.linkProgram(program)
        if (shaders.length === 2 && gl.getProgramParameter(program, gl.LINK_STATUS)) {
            const vao = gl.createVertexArray()
            gl.viewport(0, 0, TEX_WIDTH, TEX_HEIGHT)
            gl.useProgram(program)
            gl.uniform2f(gl.getUniformLocation(program, 'uRes'), TEX_WIDTH, TEX_HEIGHT)
            gl.bindVertexArray(vao)
            gl.drawArrays(gl.TRIANGLES, 0, 3)
            gl.readPixels(0, 0, TEX_WIDTH, TEX_HEIGHT, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
            gl.deleteVertexArray(vao)
        }
        for (const shader of shaders) gl.deleteShader(shader)
        gl.deleteProgram(program)
        gl.getExtension('WEBGL_lose_context')?.loseContext()
    } else {
        console.warn('WebGL2 unavailable: skipping baked black hole texture')
    }

    const texture = RawTexture.CreateRGBATexture(
        pixels, TEX_WIDTH, TEX_HEIGHT, scene,
        true, false, Texture.TRILINEAR_SAMPLINGMODE,
    )
    texture.name = 'baked-black-hole'
    texture.wrapU = Texture.CLAMP_ADDRESSMODE
    texture.wrapV = Texture.CLAMP_ADDRESSMODE
    return texture
}
