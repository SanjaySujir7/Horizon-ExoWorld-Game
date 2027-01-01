import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { Color3 } from '@babylonjs/core/Maths/math.color'
import { Vector3 } from '@babylonjs/core/Maths/math.vector'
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

// Soft mysterious purple alien clouds: pale lavender tops with deep plum undersides.
const CLOUD_LIGHT_COLOR = new Color3(0.82, 0.72, 0.88)
const CLOUD_SHADOW_COLOR = new Color3(0.36, 0.24, 0.46)

// Interstellar Gargantua black hole and the ringed alien gas giant sit
// directly opposite each other across the sky.
const BLACK_HOLE_DIRECTION = new Vector3(-0.18, 0.25, 0.95).normalize()
const BLACK_HOLE_HALF_SIZE = Math.tan((20 * Math.PI) / 180)
const PLANET_DIRECTION = new Vector3(0.18, 0.25, -0.95).normalize()
const PLANET_HALF_SIZE = Math.tan((6.5 * Math.PI) / 180)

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

vec3 screenBlend(vec3 base, vec3 light) {
    return 1.0 - (1.0 - clamp(base, 0.0, 1.0)) * (1.0 - clamp(light, 0.0, 1.0));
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
    float horizonBand = exp(-pow((height - 0.08) / 0.20, 2.0));
    float wideOrange = pow(holeAlign, 1.6) * (0.28 + 0.72 * horizonBand);
    sky = screenBlend(sky, vec3(0.95, 0.46, 0.16) * wideOrange * 0.44);
    sky = mix(sky, vec3(0.86, 0.44, 0.22), horizonBand * pow(holeAlign, 2.2) * 0.36);
    sky = mix(sky, vec3(0.32, 0.50, 0.68), horizonBand * pow(planetAlign, 2.0) * 0.20);

    if (dir.y < 0.0) {
        sky = mix(horizonColor, horizonColor * 0.78, clamp(-dir.y * 2.0, 0.0, 1.0));
    }

    // No stars: the blazing accretion disk washes out faint starlight in the atmosphere.

    // Subtle alien aurora-like mist ribbon drifting across the upper sky.
    if (dir.y > 0.08) {
        vec2 aUv = vec2(atan(dir.x, dir.z) / TAU + 0.5, dir.y);
        float wave = texture2D(cloudTexture, vec2(aUv.x * 2.0 + skyTime * 0.002, aUv.y * 1.4)).r;
        float veil = exp(-pow((aUv.y - 0.42 - (wave - 0.5) * 0.16) / 0.10, 2.0)) * smoothstep(0.32, 0.72, wave);
        sky += mix(vec3(0.24, 0.44, 0.62), vec3(0.50, 0.26, 0.64), aUv.x) * veil * 0.12;
    }

    // Keep the clean sky color handy for aerial perspective blending.
    vec3 atmoSky = sky;
    float horizonExtinction = smoothstep(-0.02, 0.18, dir.y);

    // Pre-baked Schwarzschild black hole: single texture lookup per frame
    // (RGB = glowing filmic plasma, A = event-horizon occlusion mask).
    float holeFacing = dot(dir, blackHoleDirection);
    if (holeFacing > 0.0) {
        vec2 p = vec2(dot(dir, blackHoleRight), dot(dir, blackHoleUp)) / holeFacing / blackHoleHalfSize;
        // Outer orange atmospheric bloom sits outside the texture patch box so it
        // fades smoothly to zero with no rectangular clipping edge.
        float glow = exp(-dot(p * vec2(0.88, 1.25), p * vec2(0.88, 1.25)) * 2.4) * 0.28 * horizonExtinction;
        sky = screenBlend(sky, vec3(1.0, 0.52, 0.18) * glow);

        vec2 aspect = vec2(1.0, 0.75);
        if (abs(p.x) < 1.0 && abs(p.y) < aspect.y) {
            vec2 uv = vec2(p.x * 0.5 + 0.5, (p.y / aspect.y) * 0.5 + 0.5);
            vec4 bh = texture2D(blackHoleTexture, uv);
            // Event horizon shadow lifted gently by purple-orange atmospheric haze.
            vec3 coreColor = mix(vec3(0.015, 0.012, 0.025), atmoSky, 0.14);
            sky = mix(sky, coreColor, bh.a * horizonExtinction * 0.96);
            // Screen-blend the glowing relativistic plasma into the sky.
            sky = screenBlend(sky, bh.rgb * horizonExtinction * 1.12);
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
            float cassini = 1.0 - 0.88 * exp(-pow((ringR - 0.86) / 0.018, 2.0));
            float encke = 1.0 - 0.48 * exp(-pow((ringR - 1.01) / 0.008, 2.0));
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

/** Builds the mysterious purple alien sky with ray-marched Gargantua black hole and opposite ringed planet. */
export function startAlienSky(noa: Engine): void {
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

    const blackHoleRight = Vector3.Cross(Vector3.Up(), BLACK_HOLE_DIRECTION).normalize()
    const blackHoleUp = Vector3.Cross(BLACK_HOLE_DIRECTION, blackHoleRight).normalize()
    const planetRight = Vector3.Cross(Vector3.Up(), PLANET_DIRECTION).normalize()
    const planetUp = Vector3.Cross(PLANET_DIRECTION, planetRight).normalize()

    const cloudTexture = createCloudTexture(scene)
    const blackHoleTexture = createBlackHoleTexture(scene)

    material.setTexture('cloudTexture', cloudTexture)
    material.setTexture('blackHoleTexture', blackHoleTexture)
    material.setColor3('topColor', new Color3(...SKY_TOP_COLOR))
    material.setColor3('midColor', new Color3(...SKY_MID_COLOR))
    material.setColor3('horizonColor', new Color3(...SKY_HORIZON_COLOR))
    material.setColor3('cloudLightColor', CLOUD_LIGHT_COLOR)
    material.setColor3('cloudShadowColor', CLOUD_SHADOW_COLOR)
    material.setFloat('skyTime', 0)
    material.setVector3('blackHoleDirection', BLACK_HOLE_DIRECTION)
    material.setVector3('blackHoleRight', blackHoleRight)
    material.setVector3('blackHoleUp', blackHoleUp)
    material.setFloat('blackHoleHalfSize', BLACK_HOLE_HALF_SIZE)
    material.setVector3('planetDirection', PLANET_DIRECTION)
    material.setVector3('planetRight', planetRight)
    material.setVector3('planetUp', planetUp)
    material.setFloat('planetHalfSize', PLANET_HALF_SIZE)

    const sky = CreateSphere('alien-sky', {
        diameter: SKY_RADIUS * 2,
        segments: 32,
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
}
