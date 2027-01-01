import * as THREE from 'three';
import { createNightSky } from './nightSky';
import type { World } from './world';

const PHASE_SECONDS = 10 * 60; // how long the day lasts, and how long the night lasts
const FADE_SECONDS = 4;
const SKY_DISTANCE = 400;
// The moons have a fixed place in the sky, at the top left of the first view: x and y from -1 to 1, size = part of the screen's height.
const BIG_MOON = { x: -0.69, y: 0.63, size: 0.26 };
const SMALL_MOON = { x: -0.39, y: 0.73, size: 0.13 };

const colors = (day: string, night: string) => [new THREE.Color(day), new THREE.Color(night)] as const;

/** A round glowing picture for the sun or the moon. */
function disc(paint: (context: CanvasRenderingContext2D) => void): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  paint(canvas.getContext('2d')!);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false }));
  sprite.scale.setScalar(70);
  return sprite;
}

function circle(context: CanvasRenderingContext2D, x: number, y: number, radius: number, fill: string | CanvasGradient) {
  context.fillStyle = fill;
  context.beginPath();
  context.arc(x, y, radius, 0, Math.PI * 2);
  context.fill();
}

function glow(context: CanvasRenderingContext2D, color: string, outer = 128, strength = 0.7) {
  const gradient = context.createRadialGradient(128, 128, 50, 128, 128, outer);
  gradient.addColorStop(0, `rgba(${color}, ${strength})`);
  gradient.addColorStop(1, `rgba(${color}, 0)`);
  circle(context, 128, 128, 128, gradient);
}

// Where the eight moons are in the picture, from new moon through full moon and back.
const MOON_X = [120, 278.5, 435.5, 593.5, 750, 909.5, 1066.5, 1224];
const MOON_Y = 379;
const MOON_RADIUS = 66;

/** The big white moon, and a small blue one beside it that always shows the same phase. */
function createMoons() {
  const big = disc(() => {});
  const small = disc(() => {});
  const picture = new Image();
  let phase = 0;

  const paint = (moon: THREE.Sprite, glowColor: string, tint?: string) => {
    const texture = moon.material.map as THREE.CanvasTexture;
    const context = (texture.image as HTMLCanvasElement).getContext('2d')!;
    context.clearRect(0, 0, 256, 256);
    glow(context, glowColor, 82, 0.6);
    context.save();
    context.beginPath();
    context.arc(128, 128, 60, 0, Math.PI * 2);
    context.clip();
    context.drawImage(
      picture,
      MOON_X[phase]! - MOON_RADIUS, MOON_Y - MOON_RADIUS, MOON_RADIUS * 2, MOON_RADIUS * 2,
      68, 68, 120, 120,
    );
    if (tint) {
      context.globalCompositeOperation = 'multiply';
      circle(context, 128, 128, 60, tint);
    }
    context.restore();
    texture.needsUpdate = true;
  };
  const paintBoth = () => {
    if (!picture.complete) return;
    paint(big, '200, 215, 255');
    paint(small, '40, 200, 255', '#5cd6ff');
  };
  picture.onload = paintBoth;
  picture.src = `${import.meta.env.BASE_URL}assets/moon_phases.webp`;

  /** Night 0 is the new moon; every night moves one phase on. */
  const setNight = (night: number) => {
    if (night % MOON_X.length === phase) return;
    phase = night % MOON_X.length;
    paintBoth();
  };

  /** Puts the moons at their place in the sky, which has slid by `slid` on the screen. */
  const place = (camera: THREE.PerspectiveCamera, opacity: number, slid: THREE.Vector2) => {
    const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * SKY_DISTANCE;
    for (const [moon, spot] of [[big, BIG_MOON], [small, SMALL_MOON]] as const) {
      moon.material.opacity = opacity;
      moon.position
        .set((spot.x + slid.x) * half * camera.aspect, (spot.y + slid.y) * half, -SKY_DISTANCE)
        .applyQuaternion(camera.quaternion)
        .add(camera.position);
      // The canvas is 256 wide and the moon inside it 120. Narrow screens get smaller moons.
      moon.scale.setScalar(spot.size * half * 2 * (256 / 120) * Math.min(1, camera.aspect / (16 / 9)));
    }
  };
  return { big, small, setNight, place };
}

/** Day with a sun, then night with two moons and a starry sky, taking turns. */
export function createDayNight(world: World) {
  const sky = colors('#87b5e5', '#0b1030');
  const floor = colors('#5a9e5a', '#1f4030');
  const light = colors('#ffffff', '#9db4ff');

  const sun = disc((context) => {
    glow(context, '255, 220, 90');
    circle(context, 128, 128, 60, '#ffe45c');
  });
  const moons = createMoons();
  const updateNightSky = createNightSky(world.scene);
  world.scene.add(moons.big, moons.small);
  const heavens = new THREE.Group(); // moves with the camera, so it always looks far away
  heavens.add(sun);
  world.scene.add(heavens);

  const direction = new THREE.Vector3(-0.25, 0.22, -1).normalize();
  sun.position.copy(direction).multiplyScalar(SKY_DISTANCE);

  let start = Date.now();
  const background = world.scene.background as THREE.Color;

  const update = (camera: THREE.PerspectiveCamera) => {
    const seconds = (Date.now() - start) / 1000;
    const isNight = Math.floor(seconds / PHASE_SECONDS) % 2 === 1;
    // Fade from the previous phase at the start of each one (not at the start of the game).
    const faded = seconds < PHASE_SECONDS ? 1 : Math.min(1, (seconds % PHASE_SECONDS) / FADE_SECONDS);
    const night = isNight ? faded : 1 - faded;

    background.lerpColors(...sky, night);
    world.floor.color.lerpColors(...floor, night);
    world.sunLight.color.lerpColors(...light, night);
    world.sunLight.intensity = THREE.MathUtils.lerp(2.8, 1.5, night);
    world.ambient.intensity = THREE.MathUtils.lerp(1.2, 0.9, night);

    sun.material.opacity = 1 - night;
    moons.place(camera, night, updateNightSky(camera, night));
    // A day and a night together are two phases; the moon changes once per night.
    moons.setNight(Math.floor(seconds / (PHASE_SECONDS * 2)));
    heavens.position.copy(camera.position);
    return { isNight, secondsLeft: PHASE_SECONDS - (seconds % PHASE_SECONDS) };
  };

  return Object.assign(update, {
    seconds: (): number => (Date.now() - start) / 1000,
    /** Sets the clock to a friend's. */
    sync(seconds: number): void {
      start = Date.now() - seconds * 1000;
    },
  });
}
