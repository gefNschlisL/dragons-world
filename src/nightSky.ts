import * as THREE from 'three';

// Where the two moons are painted in the sky picture; we cover them with stars from elsewhere.
const PAINTED_MOONS = [
  { x: 205, y: 138, radius: 135, fromX: 665, fromY: 145 },
  { x: 409, y: 101, radius: 90, fromX: 610, fromY: 250 },
];

/** Copies a soft round piece of the picture from one place to another. */
function cover(context: CanvasRenderingContext2D, picture: HTMLImageElement, moon: (typeof PAINTED_MOONS)[number]) {
  const { x, y, radius, fromX, fromY } = moon;
  const patch = document.createElement('canvas');
  patch.width = patch.height = radius * 2;
  const paint = patch.getContext('2d')!;
  paint.drawImage(picture, fromX - radius, fromY - radius, radius * 2, radius * 2, 0, 0, radius * 2, radius * 2);
  const mask = paint.createRadialGradient(radius, radius, radius * 0.75, radius, radius, radius);
  mask.addColorStop(0, 'rgba(0, 0, 0, 1)');
  mask.addColorStop(1, 'rgba(0, 0, 0, 0)');
  paint.globalCompositeOperation = 'destination-in';
  paint.fillStyle = mask;
  paint.fillRect(0, 0, radius * 2, radius * 2);
  context.drawImage(patch, x - radius, y - radius);
}

/** The starry sky behind everything. It slides when the camera turns; returns how far it slid. */
export function createNightSky(scene: THREE.Scene) {
  const canvas = document.createElement('canvas');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.MirroredRepeatWrapping;
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;

  const material = new THREE.ShaderMaterial({
    uniforms: {
      map: { value: texture },
      opacity: { value: 0 },
      offset: { value: new THREE.Vector2() },
      scale: { value: new THREE.Vector2(1, 1) },
    },
    vertexShader: `
      uniform vec2 offset;
      uniform vec2 scale;
      varying vec2 place;
      void main() {
        place = (uv - 0.5) * scale + 0.5 + offset;
        gl_Position = vec4(position.xy, 1.0, 1.0); // as far as possible: behind everything
      }`,
    fragmentShader: `
      uniform sampler2D map;
      uniform float opacity;
      varying vec2 place;
      void main() {
        gl_FragColor = vec4(texture2D(map, place).rgb, opacity);
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
  });
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  sky.frustumCulled = false;
  sky.renderOrder = -1; // before the other see-through things (the water and the moons)
  scene.add(sky);

  const picture = new Image();
  picture.onload = () => {
    canvas.width = picture.width;
    canvas.height = picture.height;
    const context = canvas.getContext('2d')!;
    context.drawImage(picture, 0, 0);
    PAINTED_MOONS.forEach((moon) => cover(context, picture, moon));
    texture.needsUpdate = true;
  };
  picture.src = `${import.meta.env.BASE_URL}assets/night_sky.webp`;

  const view = new THREE.Vector3();
  const slid = new THREE.Vector2(); // in screen units, -1 to 1

  return (camera: THREE.PerspectiveCamera, night: number): THREE.Vector2 => {
    sky.visible = night > 0 && canvas.width > 1;
    material.uniforms.opacity!.value = night;
    camera.getWorldDirection(view);
    // The default view (looking 45 degrees down) shows the picture exactly as it is.
    material.uniforms.offset!.value.set(
      Math.atan2(view.x, -view.z) / (Math.PI / 2),
      (Math.asin(view.y) + Math.PI / 4) / (Math.PI / 2),
    );
    // Fill the screen without stretching the picture.
    const ratio = camera.aspect / (16 / 9);
    material.uniforms.scale!.value.set(Math.min(1, ratio), Math.min(1, 1 / ratio));
    const { offset, scale } = material.uniforms;
    return slid.copy(offset!.value).divide(scale!.value).multiplyScalar(-2);
  };
}
