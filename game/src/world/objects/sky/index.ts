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

// Large enough to sit behind the farthest fogged terrain without clipping.
const SKY_RADIUS = 500

// Bright white clouds with a pale blue underside, like a classic block game sky.
const CLOUD_LIGHT_COLOR = new Color3(1, 0.99, 0.98)
const CLOUD_SHADOW_COLOR = new Color3(0.78, 0.85, 0.98)

// Procedural black hole, upper-left of the default view. The visible disk is
// roughly 20° wide, slightly larger than before, and kept low enough to stay
// inside the default camera frame.
const BLACK_HOLE_DIRECTION = new Vector3(-0.401, 0.21, 0.892).normalize()
const BLACK_HOLE_HALF_SIZE = Math.tan((10 * Math.PI) / 180)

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
uniform vec3 blackHoleDirection;
uniform vec3 blackHoleRight;
uniform vec3 blackHoleUp;
uniform float blackHoleHalfSize;

const float TAU = 6.2831853;

void main() {
    vec3 dir = normalize(vDirection);
    float height = clamp(dir.y, 0.0, 1.0);

    // Simple three-tone blue gradient: pale horizon, bright mid-sky, deep zenith.
    vec3 sky = mix(horizonColor, midColor, smoothstep(0.0, 0.30, height));
    sky = mix(sky, topColor, smoothstep(0.20, 0.85, height));
    if (dir.y < 0.0) {
        sky = mix(horizonColor, horizonColor * 0.8, clamp(-dir.y * 2.0, 0.0, 1.0));
    }

    // Procedural black hole drawn analytically: dark event horizon, swirling
    // accretion disk, lensed arc and photon ring. Glows use screen blending
    // and the shadow picks up a trace of sky colour so it sits in the air
    // instead of looking pasted on. Clouds are drawn after it so they can
    // drift in front.
    float holeFacing = dot(dir, blackHoleDirection);
    if (holeFacing > 0.0) {
        vec2 plane = vec2(dot(dir, blackHoleRight), dot(dir, blackHoleUp)) / holeFacing;
        vec2 p = plane / blackHoleHalfSize;
        if (abs(p.x) < 1.02 && abs(p.y) < 0.72) {
            float guard = (1.0 - smoothstep(0.84, 1.02, abs(p.x)))
                * (1.0 - smoothstep(0.58, 0.72, abs(p.y)));
            float ct = cos(0.24);
            float st = sin(0.24);
            vec2 q = vec2(p.x * ct + p.y * st, -p.x * st + p.y * ct);
            float r = length(p);

            // Soft warm haze bridging the object into the blue sky.
            float auraE = length(vec2(q.x / 1.05, q.y / 0.40));
            float auraOffset = auraE * 1.7;
            float aura = exp(-auraOffset * auraOffset) * 0.16 * guard;
            vec3 auraColor = mix(sky, vec3(1.0, 0.86, 0.78), 0.55);
            sky = clamp(sky + auraColor * aura, 0.0, 1.0);

            // Swirling plasma for the accretion disk.
            float e = length(vec2(q.x / 0.98, q.y / 0.29));
            float angle = atan(q.y, q.x + 0.0001) / TAU;
            float swirlU = angle + e * 0.20 - skyTime * 0.006;
            float swirlV = e * 0.95 + skyTime * 0.003;
            vec4 n1 = texture2D(cloudTexture, vec2(swirlU, swirlV));
            vec4 n2 = texture2D(cloudTexture, vec2(swirlU * 2.0 + 0.35, swirlV * 2.1 + 0.17));
            vec4 n3 = texture2D(cloudTexture, vec2(swirlU * 3.1 + 0.6, swirlV * 3.2 + 0.33));
            float plasma = n1.r * 0.58 + n2.g * 0.28 + n3.b * 0.14;
            float streak = smoothstep(0.34, 0.64, plasma);
            float fine = smoothstep(0.40, 0.70, n3.b * 0.5 + n2.g * 0.5);
            float band = smoothstep(0.24, 0.35, e) * (1.0 - smoothstep(0.60, 1.0, e));
            float peakOffset = (e - 0.46) / 0.22;
            float radial = 0.42 + 1.25 * exp(-peakOffset * peakOffset);
            float density = band * radial * (0.35 + 1.05 * streak) * (0.7 + 0.3 * fine) * 1.18;
            float inner = 1.0 - smoothstep(0.38, 0.94, e);
            vec3 diskColor = mix(vec3(0.48, 0.28, 0.72), vec3(1.0, 0.42, 0.44), inner);
            float hot = (1.0 - smoothstep(0.34, 0.70, e)) * (0.25 + 0.65 * streak);
            diskColor = mix(diskColor, vec3(1.0, 0.86, 0.66), clamp(hot, 0.0, 1.0));

            // Lensed light arcing over the top of the shadow.
            float topFactor = smoothstep(-0.10, 0.15, p.y);
            float lensRadius = 0.252 + 0.048 * topFactor;
            float lensWidth = 0.020 + 0.032 * topFactor;
            float lensAngle = atan(p.y, p.x + 0.0001) / TAU;
            vec4 ln = texture2D(cloudTexture, vec2(lensAngle + skyTime * 0.004 + 0.11, r * 1.6 + skyTime * 0.002));
            vec4 ln2 = texture2D(cloudTexture, vec2(lensAngle * 2.0 + skyTime * 0.008 + 0.3, r * 2.6 + skyTime * 0.004));
            float lensStreak = 0.45 + 0.55 * smoothstep(0.3, 0.68, ln.r * 0.65 + ln2.g * 0.35);
            float lensOffset = (r - lensRadius) / lensWidth;
            float lens = exp(-lensOffset * lensOffset) * (0.12 + 0.88 * topFactor) * lensStreak;
            vec3 lensColor = mix(vec3(0.95, 0.46, 0.52), vec3(1.0, 0.84, 0.68), topFactor);

            float shadow = 1.0 - smoothstep(0.195, 0.225, r);
            float ringOffset = (r - 0.231) / 0.0075;
            float ring = exp(-ringOffset * ringOffset);
            float glowOffset = (r - 0.25) / 0.05;
            float ringGlow = exp(-glowOffset * glowOffset) * 0.16;
            float front = 1.0 - smoothstep(-0.055, 0.025, q.y);

            // Far side of the disk and lensed arc sit behind the shadow.
            vec3 backLayer = diskColor * clamp(density * (1.0 - front) * guard * 0.92, 0.0, 0.95);
            vec3 lensLayer = lensColor * clamp(lens * guard * 0.9, 0.0, 0.95);
            sky = 1.0 - (1.0 - clamp(sky, 0.0, 1.0)) * (1.0 - backLayer) * (1.0 - lensLayer);

            // Event horizon: near-black with a hint of sky and horizon haze.
            vec3 shadowColor = sky * 0.08 + horizonColor * 0.035;
            sky = mix(sky, shadowColor, shadow);

            // Thin photon ring and its soft glow.
            float ringMix = clamp((ring * 0.88 + ringGlow) * guard, 0.0, 0.95);
            vec3 ringColor = vec3(1.0, 0.9, 0.78);
            sky = 1.0 - (1.0 - clamp(sky, 0.0, 1.0)) * (1.0 - ringColor * ringMix);

            // Near side of the disk crosses in front of the lower shadow.
            float frontWeight = clamp(density * front * guard, 0.0, 0.96);
            vec3 frontColor = clamp(diskColor * 1.08 + vec3(0.08 * streak), 0.0, 1.0);
            sky = mix(sky, frontColor, frontWeight);
        }
    }

    // Smooth drifting cloud layer projected onto an imaginary plane overhead.
    // Soft thresholds keep the edges fluffy, and opacity lets the blue show
    // through slightly instead of painting flat white slabs.
    float cloudFade = smoothstep(0.02, 0.18, dir.y);
    if (cloudFade > 0.0) {
        vec2 cloudCoord = dir.xz / (dir.y + 0.18) * 0.42;
        vec2 wind = vec2(0.004, 0.0016) * skyTime;
        vec4 shapeSample = texture2D(cloudTexture, cloudCoord + wind);
        vec4 detailSample = texture2D(cloudTexture, cloudCoord * 2.3 + wind * 1.5 + vec2(0.37, 0.19));
        float field = shapeSample.r * 0.72 + detailSample.g * 0.28 + (detailSample.b - 0.5) * 0.06;
        float cloud = smoothstep(0.47, 0.63, field) * cloudFade;
        if (cloud > 0.002) {
            float shade = smoothstep(0.48, 0.75, field);
            vec3 cloudColor = mix(cloudShadowColor, cloudLightColor, shade);
            sky = mix(sky, cloudColor, cloud * 0.85);
        }
    }

    gl_FragColor = vec4(clamp(sky, 0.0, 1.0), 1.0);
}
`

/** Adds a Minecraft-style blue sky with smooth clouds and a procedural black hole. */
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
        ],
        samplers: ['cloudTexture'],
        needAlphaBlending: false,
        needAlphaTesting: false,
    })
    material.disableDepthWrite = true

    const blackHoleRight = Vector3.Cross(Vector3.Up(), BLACK_HOLE_DIRECTION).normalize()
    const blackHoleUp = Vector3.Cross(BLACK_HOLE_DIRECTION, blackHoleRight).normalize()
    const cloudTexture = createCloudTexture(scene)

    material.setTexture('cloudTexture', cloudTexture)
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

    const sky = CreateSphere('alien-sky', {
        diameter: SKY_RADIUS * 2,
        segments: 8,
        sideOrientation: Mesh.BACKSIDE,
    }, scene)
    sky.material = material
    sky.infiniteDistance = true
    sky.isPickable = false
    sky.alwaysSelectAsActiveMesh = true
    noa.rendering.addMeshToScene(sky, false)

    // NOA rebases the world origin while walking and shifts every unparented
    // mesh, including this dome. With infiniteDistance a non-zero position
    // drifts the dome away from the camera until the camera ends up outside the
    // sphere (a curved sky "wall"). Re-pin it to the camera every frame.
    const events = noa as unknown as { on(event: 'beforeRender', listener: (dt: number) => void): void }
    let skyTime = 0
    events.on('beforeRender', (dt: number) => {
        sky.position.set(0, 0, 0)
        material.setFloat('skyTime', skyTime)
        skyTime += Math.min(dt, 100) / 1000
    })
    sky.position.set(0, 0, 0)
}
