import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { Color3 } from '@babylonjs/core/Maths/math.color'
import { Vector2, Vector3 } from '@babylonjs/core/Maths/math.vector'
import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder'
import type { Engine } from 'noa-engine'
import {
    SKY_HORIZON_COLOR,
    SKY_MID_COLOR,
    SKY_TOP_COLOR,
} from '../../classicLook'
import { createCloudTexture } from './cloudTexture'
import { createBlackHoleTexture } from './blackHoleTexture'

// Large enough to sit behind the farthest fogged terrain without clipping.
const SKY_RADIUS = 500

const WORLD_UP = Vector3.Up()

// Interstellar Gargantua black hole and ringed alien gas giant angular sizes.
const BLACK_HOLE_HALF_SIZE = Math.tan((20 * Math.PI) / 180)
const PLANET_HALF_SIZE = Math.tan((6.5 * Math.PI) / 180)
const CLOUD_LIGHT_COLOR = new Color3(0.82, 0.72, 0.88)
const CLOUD_SHADOW_COLOR = new Color3(0.36, 0.24, 0.46)

// Planetary arc axis tilted ~35° off vertical (like Minecraft's East->West
// sky path without passing directly through zenith so celestial bodies never invert).
const SKY_ORBIT_TILT_X = -0.58
const SKY_ORBIT_TILT_Y = 0.81
// Ringed planet leads the black hole by ~115° along the arc so both bodies
// sit widely separated across the sky (not cramped together or dead opposite).
const PLANET_PHASE_OFFSET = 0.32

const vertexSource = `
precision highp float;
attribute vec3 position;
uniform mat4 worldViewProjection;
varying vec3 vDirection;
void main() {
    vDirection = position;
    gl_Position = worldViewProjection * vec4(position, 1.0);
}
`

const fragmentSource = `
precision highp float;
varying vec3 vDirection;
uniform vec3 topColor;
uniform vec3 midColor;
uniform vec3 horizonColor;
uniform vec3 cloudLightColor;
uniform vec3 cloudShadowColor;
uniform float skyTime;
uniform float dayFactor;
uniform float duskFactor;
uniform vec2 skySpinCS;
uniform sampler2D cloudTexture;
uniform sampler2D blackHoleTexture;
uniform vec3 blackHoleDirection;
uniform vec3 blackHoleRight;
uniform vec3 blackHoleUp;
uniform float blackHoleHalfSize;
uniform vec3 planetDirection;
uniform vec3 planetRight;
uniform vec3 planetUp;
uniform float planetHalfSize;

const float TAU = 6.2831853;
const vec3 SPIN_AXIS = vec3(0.813055, 0.582187, 0.0);
const vec3 GAL_NORMAL = vec3(0.420568, 0.720974, -0.550744);
const vec3 G1_CENTER = vec3(-0.462411, 0.482516, 0.743878);
const vec3 G1_RIGHT = vec3(0.849285, 0.0, 0.527934);
const vec3 G1_UP = vec3(0.254736, 0.875887, -0.409793);
const vec3 G2_CENTER = vec3(0.539757, 0.419811, -0.729672);
const vec3 G2_RIGHT = vec3(-0.803947, 0.0, -0.594701);
const vec3 G2_UP = vec3(-0.249662, 0.907611, 0.337506);

vec3 rotatePrecomputed(vec3 v, vec3 k, float c, float s) {
    return v * c + cross(k, v) * s + k * dot(k, v) * (1.0 - c);
}

vec3 screenBlend(vec3 base, vec3 light) {
    return 1.0 - (1.0 - clamp(base, 0.0, 1.0)) * (1.0 - clamp(light, 0.0, 1.0));
}

float hash31(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.zyx + 31.32);
    return fract((p.x + p.y) * p.z);
}

vec3 hash33(vec3 p) {
    p = fract(p * vec3(0.1031, 0.1030, 0.0973));
    p += dot(p, p.yxz + 33.33);
    return fract((p.xxy + p.yxx) * p.zyx);
}

// Pure round pinpoint stars inside 3D direction cells.
// Both core and halo are strictly clamped to 0 well inside the cell boundary
// so no cube/diamond/triangle facet edges can ever appear.
vec3 starLayer(vec3 dir, float scale, float threshold, float size, float twinkleSpeed, float t) {
    vec3 p = dir * scale;
    vec3 cell = floor(p);
    vec3 f = fract(p) - 0.5;
    vec3 rnd = hash33(cell);
    if (rnd.x < threshold) return vec3(0.0);
    // Keep center within [-0.18, +0.18] so radius <= 0.32 never touches a cell face.
    vec3 offset = (rnd - 0.5) * 0.36;
    float d = length(f - offset);
    float outerR = min(0.30, size * 2.2);
    if (d >= outerR) return vec3(0.0);
    float falloff = 1.0 - d / outerR;
    float core = pow(max(0.0, 1.0 - d / size), 3.0);
    float halo = falloff * falloff * falloff * 0.28;
    float twinkle = 0.72 + 0.28 * sin(t * twinkleSpeed + rnd.y * 62.83);
    // Realistic star tint: ice-blue, crisp white, warm pale gold, soft cyan.
    vec3 tint = mix(vec3(0.72, 0.84, 1.0), vec3(1.0, 0.90, 0.72), rnd.z);
    tint = mix(tint, vec3(0.96, 0.97, 1.0), 0.52);
    float brightness = smoothstep(threshold, 1.0, rnd.x);
    return tint * (core * 1.15 + halo) * twinkle * (0.35 + 0.95 * brightness);
}

// Soft tilted grand-design 2-arm spiral galaxy (Andromeda-style).
vec3 spiralGalaxy(vec3 dir, vec3 center, vec3 right, vec3 up, float radius, float tilt, float spin, vec3 coreCol, vec3 armCol) {
    float facing = dot(dir, center);
    // Tight bounding cone (~19°) skips galaxy math on >95% of sky pixels.
    if (facing <= 0.94) return vec3(0.0);
    vec2 p = vec2(dot(dir, right), dot(dir, up)) / facing / radius;
    float ct = cos(spin);
    float st = sin(spin);
    p = vec2(p.x * ct - p.y * st, p.x * st + p.y * ct);
    p.y /= tilt;
    float r = length(p);
    if (r > 1.8) return vec3(0.0);
    float ang = atan(p.y, p.x);
    float arms = 0.5 + 0.5 * cos(ang * 2.0 - log(r + 0.08) * 5.8);
    float armMask = pow(arms, 2.2) * smoothstep(0.06, 0.35, r) * exp(-r * 2.1);
    float core = exp(-r * r * 18.0);
    float disk = exp(-r * 3.4) * 0.32;
    return coreCol * core * 1.15 + armCol * (armMask * 0.72 + disk);
}

// Edge-on dusty lenticular/barred galaxy (Sombrero-style) with a dark equatorial dust lane.
vec3 edgeGalaxy(vec3 dir, vec3 center, vec3 right, vec3 up, float radius, float roll, vec3 bulgeCol, vec3 diskCol) {
    float facing = dot(dir, center);
    // Tight bounding cone (~19°) skips galaxy math on >95% of sky pixels.
    if (facing <= 0.94) return vec3(0.0);
    vec2 p = vec2(dot(dir, right), dot(dir, up)) / facing / radius;
    float cr = cos(roll);
    float sr = sin(roll);
    p = vec2(p.x * cr - p.y * sr, p.x * sr + p.y * cr);
    float ax = abs(p.x);
    float ay = abs(p.y);
    if (ax > 2.2 || ay > 1.1) return vec3(0.0);
    float disk = exp(-ax * 1.45) * exp(-(ay * ay) / (0.09 * 0.09));
    float bulge = exp(-((p.x * p.x) / 0.14 + (p.y * p.y) / 0.09));
    float halo = exp(-length(p * vec2(0.8, 1.5)) * 2.4) * 0.28;
    // Sharp dark dust lane cutting across the glowing edge-on disk.
    float dustLane = exp(-(ay * ay) / (0.022 * 0.022)) * exp(-ax * 1.2) * 0.78;
    vec3 col = bulgeCol * (bulge * 1.15 + halo) + diskCol * disk * 0.85;
    return col * (1.0 - dustLane);
}

void main() {
    vec3 dir = normalize(vDirection);
    float height = clamp(dir.y, 0.0, 1.0);

    // Mysterious purple alien sky gradient: dusky violet-mauve horizon rising
    // into rich alien purple and deep cosmic indigo-violet zenith.
    vec3 sky = mix(horizonColor, midColor, smoothstep(0.0, 0.34, height));
    sky = mix(sky, topColor, smoothstep(0.24, 0.88, height));

    // Directional atmospheric scatter: warm fiery orange light radiating and
    // reflecting across the sky on the black hole side, cool violet-teal aura
    // toward the opposite ringed planet.
    float holeAlign = max(0.0, dot(dir, blackHoleDirection));
    float planetAlign = max(0.0, dot(dir, planetDirection));
    float hBand = (height - 0.08) / 0.20;
    float horizonBand = exp(-(hBand * hBand));
    float orangeBoost = mix(0.68, 1.0, dayFactor) + duskFactor * 0.45;
    float wideOrange = pow(holeAlign, 1.6) * (0.28 + 0.72 * horizonBand);
    sky = screenBlend(sky, vec3(0.95, 0.46, 0.16) * wideOrange * 0.44 * orangeBoost);
    sky = mix(sky, vec3(0.86, 0.44, 0.22), horizonBand * pow(holeAlign, 2.2) * (0.24 + 0.14 * dayFactor + 0.22 * duskFactor));
    sky = mix(sky, vec3(0.32, 0.50, 0.68), horizonBand * (planetAlign * planetAlign) * (0.12 + 0.08 * dayFactor));

    if (dir.y < 0.0) {
        sky = mix(horizonColor, horizonColor * 0.78, clamp(-dir.y * 2.0, 0.0, 1.0));
    }

    // Deep-space night sky: galaxies and stars only appear as true night sets in
    // (completely invisible during dawn and daytime).
    float nightFactor = smoothstep(0.48, 0.94, 1.0 - dayFactor);
    if (nightFactor > 0.01 && dir.y > 0.01) {
        // Rotate the deep-space vault using CPU-precomputed cos/sin anchored at midnight.
        vec3 sdir = rotatePrecomputed(dir, SPIN_AXIS, skySpinCS.x, skySpinCS.y);

        float horizonVis = smoothstep(0.01, 0.20, dir.y);
        float holeClear = smoothstep(0.12, 0.48, 1.0 - holeAlign);
        float skyVis = horizonVis * nightFactor * mix(0.28, 1.0, holeClear);

        // Sweeping tilted galactic plane across the sky.
        // Integer U multipliers (2.0 / 4.0) prevent any vertical seam across atan() wrap.
        float galDist = dot(sdir, GAL_NORMAL);
        float galBand = exp(-(galDist * galDist) / (0.21 * 0.21));
        vec2 gUv = vec2(atan(sdir.x, sdir.z) / TAU + 0.5, asin(clamp(sdir.y, -1.0, 1.0)) / 3.14159 + 0.5);
        float gNoise1 = texture2D(cloudTexture, vec2(gUv.x * 2.0 + 0.13, gUv.y * 2.0 + 0.27)).r;
        float gNoise2 = texture2D(cloudTexture, vec2(gUv.x * 4.0 + 0.61, gUv.y * 4.0 + 0.19)).g;
        float dustLane = smoothstep(0.32, 0.68, gNoise2) * exp(-(galDist * galDist) / (0.075 * 0.075));
        float neb = galBand * smoothstep(0.20, 0.80, gNoise1 * 0.68 + gNoise2 * 0.32);
        vec3 galColor = mix(vec3(0.18, 0.30, 0.62), vec3(0.56, 0.24, 0.66), gNoise1);
        galColor = mix(galColor, vec3(0.92, 0.72, 0.58), smoothstep(0.55, 0.88, gNoise2) * 0.55);
        sky += galColor * neb * (1.0 - dustLane * 0.62) * 0.62 * skyVis;

        // Two distinct galaxies positioned visibly above the horizon at night:
        // a blue-gold Andromeda-style spiral and an edge-on dusty Sombrero galaxy.
        vec3 g1 = spiralGalaxy(
            sdir, G1_CENTER, G1_RIGHT, G1_UP,
            0.068, 0.44, 0.65,
            vec3(1.0, 0.86, 0.66),
            vec3(0.40, 0.64, 1.0)
        );
        vec3 g2 = edgeGalaxy(
            sdir, G2_CENTER, G2_RIGHT, G2_UP,
            0.058, -0.34,
            vec3(1.0, 0.82, 0.74),
            vec3(0.46, 0.84, 0.88)
        );
        sky = screenBlend(sky, (g1 * 0.92 + g2 * 0.95) * skyVis);

        // Dense 3-layer crisp pinpoint starfield (extra sparkling dust inside the galaxy band).
        vec3 stars = vec3(0.0);
        stars += starLayer(sdir, 185.0, mix(0.84, 0.66, galBand), 0.095, 1.6, skyTime) * (0.55 + 0.45 * galBand);
        stars += starLayer(sdir, 96.0, mix(0.91, 0.80, galBand), 0.088, 2.2, skyTime) * 0.95;
        stars += starLayer(sdir, 46.0, 0.955, 0.082, 2.8, skyTime) * 1.45;
        sky += stars * skyVis;
    }

    // Subtle alien aurora-like mist ribbon (skip pixels outside the visible band).
    if (dir.y > 0.14 && dir.y < 0.72) {
        vec2 aUv = vec2(atan(dir.x, dir.z) / TAU + 0.5, dir.y);
        float wave = texture2D(cloudTexture, vec2(aUv.x * 2.0 + skyTime * 0.002, aUv.y * 1.4)).r;
        float aDist = (aUv.y - 0.42 - (wave - 0.5) * 0.16) / 0.10;
        float veil = exp(-(aDist * aDist)) * smoothstep(0.32, 0.72, wave);
        float auroraStrength = mix(0.30, 0.12, dayFactor);
        sky += mix(vec3(0.24, 0.44, 0.62), vec3(0.50, 0.26, 0.64), aUv.x) * veil * auroraStrength;
    }

    // Keep the clean sky color handy for aerial perspective blending.
    vec3 atmoSky = sky;
    float horizonExtinction = smoothstep(-0.02, 0.18, dir.y);

    // Pre-baked Schwarzschild black hole: single texture lookup per frame
    // (RGB = glowing filmic plasma, A = event-horizon occlusion mask).
    float holeFacing = dot(dir, blackHoleDirection);
    if (holeFacing > 0.25) {
        vec2 p = vec2(dot(dir, blackHoleRight), dot(dir, blackHoleUp)) / holeFacing / blackHoleHalfSize;
        // Soft wide orange atmospheric scatter sitting behind miles of haze.
        float glow = exp(-dot(p * vec2(0.84, 1.18), p * vec2(0.84, 1.18)) * 1.8) * 0.32 * horizonExtinction;
        sky = screenBlend(sky, vec3(1.0, 0.56, 0.24) * glow);

        vec2 aspect = vec2(1.0, 0.75);
        if (abs(p.x) < 1.0 && abs(p.y) < aspect.y) {
            vec2 uv = vec2(p.x * 0.5 + 0.5, (p.y / aspect.y) * 0.5 + 0.5);
            vec4 bh = texture2D(blackHoleTexture, uv);
            // Smooth edge feather + aerial perspective haze so the black hole
            // reads as a vast distant object behind the planet's atmosphere.
            float edgeFeather = smoothstep(1.0, 0.72, max(abs(p.x), abs(p.y / aspect.y)));
            float atmoHaze = mix(0.28, 0.56, dayFactor) + (1.0 - horizonExtinction) * 0.25;
            float holeMask = bh.a * horizonExtinction * edgeFeather * mix(0.84, 0.62, dayFactor);
            vec3 coreColor = mix(vec3(0.02, 0.015, 0.032), atmoSky, clamp(atmoHaze, 0.0, 0.78));
            sky = mix(sky, coreColor, holeMask);
            // Brighter glowing relativistic plasma while keeping the distant haze tint.
            vec3 plasma = mix(bh.rgb, atmoSky * 0.65 + bh.rgb * 0.65, clamp(atmoHaze * 0.38, 0.0, 0.36));
            sky = screenBlend(sky, plasma * horizonExtinction * edgeFeather * 1.65);
        }
    }

    // Procedural ringed alien gas giant opposite the black hole, blended
    // into the purple atmosphere like a distant daytime moon.
    float planetFacing = dot(dir, planetDirection);
    if (planetFacing > 0.0) {
        vec2 p = vec2(dot(dir, planetRight), dot(dir, planetUp)) / planetFacing / planetHalfSize;
        if (abs(p.x) < 1.38 && abs(p.y) < 0.90) {
            float pt = -0.30;
            float pct = cos(pt);
            float pst = sin(pt);
            vec2 pq = vec2(p.x * pct + p.y * pst, -p.x * pst + p.y * pct);
            float pr = length(pq);
            float bodyR = 0.36;

            // Delicate continuous dust ring sheet with fine irregular ringlets
            // and a single subtle Cassini division (no chunky uniform hoops).
            float ringR = length(vec2(pq.x, pq.y / 0.23));
            float ringEnv = smoothstep(0.49, 0.54, ringR) * (1.0 - smoothstep(1.06, 1.24, ringR));
            float innerFade = mix(0.42, 1.0, smoothstep(0.49, 0.64, ringR));
            float cDist = (ringR - 0.86) / 0.018;
            float eDist = (ringR - 1.01) / 0.008;
            float cassini = 1.0 - 0.88 * exp(-(cDist * cDist));
            float encke = 1.0 - 0.48 * exp(-(eDist * eDist));
            float rNoise1 = texture2D(cloudTexture, vec2(ringR * 2.4, 0.17)).r;
            float rNoise2 = texture2D(cloudTexture, vec2(ringR * 5.6 + 0.31, 0.53)).g;
            float fineRings = 0.58 + 0.42 * (rNoise1 * 0.65 + rNoise2 * 0.35);
            vec3 ringAlbedo = mix(vec3(0.84, 0.76, 0.72), vec3(0.66, 0.68, 0.78), smoothstep(0.55, 1.15, ringR))
                * (0.85 + 0.30 * rNoise2);
            float backRing = smoothstep(-0.012, 0.012, pq.y);
            // Soft shadow cast by the planet onto the back side of the rings.
            float ringShadow = 1.0 - backRing * (1.0 - smoothstep(bodyR * 0.82, bodyR * 1.18, pq.x + 0.08))
                * smoothstep(-bodyR, bodyR * 0.3, pq.x) * 0.72;
            vec3 ringLit = mix(atmoSky, ringAlbedo * ringShadow, 0.68);
            float ringAlpha = ringEnv * innerFade * cassini * encke * fineRings * 0.62 * horizonExtinction;

            // Back half of the rings sits behind the planet sphere.
            sky = mix(sky, ringLit, ringAlpha * backRing);

            // Softly banded gas giant sphere using spherical cloud noise (no hard stripes).
            if (pr < bodyR) {
                float nz = sqrt(max(0.0, bodyR * bodyR - pr * pr));
                vec3 normal = normalize(vec3(pq.x, pq.y, nz));
                vec3 lightDir = normalize(vec3(-0.78, 0.24, 0.58));
                float ndl = max(0.0, dot(normal, lightDir));
                float lit = smoothstep(-0.06, 0.82, ndl);

                // Spherical latitude + subtle swirling clouds.
                float lat = asin(clamp(normal.y, -1.0, 1.0)) / 3.14159 + 0.5;
                float lon = atan(normal.x, normal.z) / TAU + 0.5;
                float turb = texture2D(cloudTexture, vec2(lon * 1.5 + skyTime * 0.001, lat * 2.2)).r;
                float broad = texture2D(cloudTexture, vec2(0.27, lat * 1.8 + turb * 0.14)).r;
                float detail = texture2D(cloudTexture, vec2(lon * 2.2 + 0.19, lat * 4.5 + turb * 0.22)).g;
                float band = broad * 0.65 + detail * 0.35;

                // Subtle, natural alien gas giant palette (muted slate-teal, pale dust-cream, soft mauve).
                vec3 colDark = vec3(0.32, 0.42, 0.56);
                vec3 colMid = vec3(0.54, 0.60, 0.70);
                vec3 colLight = vec3(0.80, 0.75, 0.78);
                vec3 albedo = mix(colDark, colMid, smoothstep(0.24, 0.56, band));
                albedo = mix(albedo, colLight, smoothstep(0.52, 0.84, band));
                // Subtle polar darkening like Saturn/Jupiter.
                float polar = smoothstep(0.28, 0.48, abs(lat - 0.5));
                albedo = mix(albedo, vec3(0.30, 0.38, 0.50), polar * 0.45);

                // Gentle sunlit curve glow without a cartoon bubble outline.
                float fresnel = pow(1.0 - normal.z, 3.0);
                vec3 litCol = albedo * (0.62 + 0.50 * lit) + vec3(0.92, 0.68, 0.52) * fresnel * lit * 0.24;
                // Dark side melts straight into atmoSky (daytime-moon aerial perspective).
                vec3 planetCol = mix(atmoSky, litCol, mix(0.08, 0.88, lit));
                float edge = (1.0 - smoothstep(bodyR - 0.014, bodyR, pr)) * horizonExtinction;
                sky = mix(sky, planetCol, edge);
            }

            // Front half of the rings sweeps delicately across the planet's lower face.
            sky = mix(sky, ringLit, ringAlpha * (1.0 - backRing));
        }
    }

    // Delicate high-altitude alien clouds drifting IN FRONT of both celestial
    // bodies, catching a warm orange reflection on the black hole side.
    float cloudFade = smoothstep(0.04, 0.28, dir.y);
    if (cloudFade > 0.0) {
        vec2 wind = vec2(0.0024, 0.0009) * skyTime;
        vec2 cloudCoord = dir.xz / (dir.y + 0.20) * vec2(0.24, 0.34) + wind;
        vec4 c1 = texture2D(cloudTexture, cloudCoord);
        vec4 c2 = texture2D(cloudTexture, cloudCoord * 2.1 + vec2(0.37, 0.19) + wind * 0.5);
        float shape = c1.r * 0.68 + c2.g * 0.32;
        float cloud = smoothstep(0.49, 0.72, shape) * cloudFade;
        if (cloud > 0.002) {
            float shade = smoothstep(0.50, 0.76, shape);
            vec3 cloudColor = mix(cloudShadowColor, cloudLightColor, shade);
            float cloudReflect = pow(holeAlign, 2.2) * (0.45 + 0.55 * shade);
            cloudColor = mix(cloudColor, vec3(1.0, 0.62, 0.30), cloudReflect * 0.55);
            sky = mix(sky, cloudColor, cloud * 0.24);
        }
    }

    gl_FragColor = vec4(clamp(sky, 0.0, 1.0), 1.0);
}
`

export interface SkyCycleTarget {
    setCycleState(
        horizon: readonly [number, number, number],
        mid: readonly [number, number, number],
        top: readonly [number, number, number],
        cloudLight: readonly [number, number, number],
        cloudShadow: readonly [number, number, number],
        dayFactor: number,
        duskFactor: number,
        timeOfDay: number,
    ): void
}

/** Builds the mysterious purple alien sky with ray-marched Gargantua black hole and opposite ringed planet. */
export function startAlienSky(noa: Engine): SkyCycleTarget {
    const scene = noa.rendering.getScene()
    const material = new ShaderMaterial('alien-sky-material', scene, { vertexSource, fragmentSource }, {
        attributes: ['position'],
        uniforms: [
            'worldViewProjection',
            'topColor',
            'midColor',
            'horizonColor',
            'cloudLightColor',
            'cloudShadowColor',
            'skyTime',
            'dayFactor',
            'duskFactor',
            'skySpinCS',
            'blackHoleDirection',
            'blackHoleRight',
            'blackHoleUp',
            'blackHoleHalfSize',
            'planetDirection',
            'planetRight',
            'planetUp',
            'planetHalfSize',
        ],
        samplers: ['cloudTexture', 'blackHoleTexture'],
        needAlphaBlending: false,
        needAlphaTesting: false,
    })
    material.disableDepthWrite = true

    const rotBhDir = new Vector3(0, 0, 1)
    const rotBhRight = new Vector3(1, 0, 0)
    const rotBhUp = new Vector3(0, 1, 0)
    const rotPlDir = new Vector3(0, 0, -1)
    const rotPlRight = new Vector3(-1, 0, 0)
    const rotPlUp = new Vector3(0, 1, 0)

    const spinCS = new Vector2(0, 1)
    const updateOrbits = (timeOfDay: number) => {
        const bhAngle = timeOfDay * Math.PI * 2
        const bhS = Math.sin(bhAngle)
        const bhC = Math.cos(bhAngle)
        // Smooth Minecraft-style arc for black hole:
        //   0.00 (Dawn):  rises at horizon
        //   0.08 (Spawn): low-mid in front of you
        //   0.25 (Day):   high overhead (~54°)
        //   0.50 (Dusk):  sets at opposite horizon
        rotBhDir.set(SKY_ORBIT_TILT_X * bhS, SKY_ORBIT_TILT_Y * bhS, bhC).normalize()

        // Ringed planet leads ahead along the same arc so it sits high near the
        // middle of the sky when the black hole rises in the morning.
        const plAngle = (timeOfDay + PLANET_PHASE_OFFSET) * Math.PI * 2
        const plS = Math.sin(plAngle)
        const plC = Math.cos(plAngle)
        rotPlDir.set(SKY_ORBIT_TILT_X * plS, SKY_ORBIT_TILT_Y * plS, plC).normalize()

        // Derive right/up from WORLD_UP every update: since neither body crosses
        // exact zenith (0, ±1, 0), both ALWAYS stay upright and never invert.
        Vector3.CrossToRef(WORLD_UP, rotBhDir, rotBhRight).normalize()
        Vector3.CrossToRef(rotBhDir, rotBhRight, rotBhUp).normalize()
        Vector3.CrossToRef(WORLD_UP, rotPlDir, rotPlRight).normalize()
        Vector3.CrossToRef(rotPlDir, rotPlRight, rotPlUp).normalize()

        spinCS.set(Math.cos(bhAngle - 4.712389), Math.sin(bhAngle - 4.712389))
        material.setVector2('skySpinCS', spinCS)
        material.setVector3('blackHoleDirection', rotBhDir)
        material.setVector3('blackHoleRight', rotBhRight)
        material.setVector3('blackHoleUp', rotBhUp)
        material.setVector3('planetDirection', rotPlDir)
        material.setVector3('planetRight', rotPlRight)
        material.setVector3('planetUp', rotPlUp)
    }

    const cloudTexture = createCloudTexture(scene)
    const blackHoleTexture = createBlackHoleTexture(scene)

    const horizonCol = new Color3(...SKY_HORIZON_COLOR)
    const midCol = new Color3(...SKY_MID_COLOR)
    const topCol = new Color3(...SKY_TOP_COLOR)
    const cloudLightCol = CLOUD_LIGHT_COLOR.clone()
    const cloudShadowCol = CLOUD_SHADOW_COLOR.clone()

    material.setTexture('cloudTexture', cloudTexture)
    material.setTexture('blackHoleTexture', blackHoleTexture)
    material.setColor3('topColor', topCol)
    material.setColor3('midColor', midCol)
    material.setColor3('horizonColor', horizonCol)
    material.setColor3('cloudLightColor', cloudLightCol)
    material.setColor3('cloudShadowColor', cloudShadowCol)
    material.setFloat('skyTime', 0)
    material.setFloat('dayFactor', 1)
    material.setFloat('duskFactor', 0)
    material.setFloat('blackHoleHalfSize', BLACK_HOLE_HALF_SIZE)
    material.setFloat('planetHalfSize', PLANET_HALF_SIZE)
    updateOrbits(0.08)

    const sky = CreateSphere('alien-sky', {
        diameter: SKY_RADIUS * 2,
        segments: 20,
        sideOrientation: Mesh.BACKSIDE,
    }, scene)
    sky.material = material
    sky.infiniteDistance = true
    sky.isPickable = false
    sky.alwaysSelectAsActiveMesh = true
    noa.rendering.addMeshToScene(sky, false)

    // With infiniteDistance=true Babylon strips camera translation from the view
    // matrix, so keeping sky.position at (0,0,0) right before every draw pins
    // the dome to the camera even after NOA's _rebaseOrigin shifts unparented meshes.
    let skyTime = 0
    const events = noa as unknown as { on(event: 'beforeRender', listener: (dt: number) => void): void }
    events.on('beforeRender', (dt: number) => {
        skyTime += Math.min(dt, 100) / 1000
        material.setFloat('skyTime', skyTime)
    })
    scene.onBeforeRenderObservable.add(() => {
        sky.position.set(0, 0, 0)
    })
    sky.position.set(0, 0, 0)

    return {
        setCycleState(horizon, mid, top, cloudLight, cloudShadow, dayFactor, duskFactor, timeOfDay) {
            horizonCol.set(horizon[0], horizon[1], horizon[2])
            midCol.set(mid[0], mid[1], mid[2])
            topCol.set(top[0], top[1], top[2])
            cloudLightCol.set(cloudLight[0], cloudLight[1], cloudLight[2])
            cloudShadowCol.set(cloudShadow[0], cloudShadow[1], cloudShadow[2])
            material.setColor3('horizonColor', horizonCol)
            material.setColor3('midColor', midCol)
            material.setColor3('topColor', topCol)
            material.setColor3('cloudLightColor', cloudLightCol)
            material.setColor3('cloudShadowColor', cloudShadowCol)
            material.setFloat('dayFactor', dayFactor)
            material.setFloat('duskFactor', duskFactor)
            updateOrbits(timeOfDay)
        },
    }
}
