import { DirectionalLight, HemisphereLight, PerspectiveCamera, Scene, WebGLRenderer } from 'three';

import { createAvatar, loadAvatarAssets } from './avatar-builder';
import type { Avatar } from './avatar-options';

const SIZE = 160;

/** One offscreen renderer for every face, so a long friend list costs one WebGL context. */
let studio: { renderer: WebGLRenderer; scene: Scene; camera: PerspectiveCamera } | null = null;
const faces = new Map<string, Promise<string>>();
let queue: Promise<unknown> = Promise.resolve();

function getStudio() {
  if (studio) return studio;
  const renderer = new WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(SIZE, SIZE);
  const scene = new Scene();
  scene.add(new HemisphereLight(0xffffff, 0xb9b3cc, 1.1));
  const light = new DirectionalLight(0xffffff, 0.9);
  light.position.set(1.2, 2.4, 1.8);
  scene.add(light);
  const camera = new PerspectiveCamera(26, 1, 0.05, 20);
  camera.position.set(0.12, 0.58, 1.25);
  camera.lookAt(0, 0.5, 0);
  studio = { renderer, scene, camera };
  return studio;
}

/** A head-and-shoulders picture of the character as a data URL, cached per look. */
export function avatarFace(avatar: Avatar): Promise<string> {
  const key = JSON.stringify(avatar);
  const cached = faces.get(key);
  if (cached) return cached;
  // Renders one at a time on the shared renderer.
  const job = queue.then(async () => {
    const assets = await loadAvatarAssets();
    const { renderer, scene, camera } = getStudio();
    const character = createAvatar(assets, avatar);
    try {
      character.update(0);
      character.object.rotation.y = 0.35;
      scene.add(character.object);
      renderer.render(scene, camera);
      return renderer.domElement.toDataURL();
    } finally {
      scene.remove(character.object);
      character.dispose();
    }
  });
  queue = job.catch(() => undefined);
  // A failed render may succeed later (for example after a lost context).
  job.catch(() => faces.delete(key));
  faces.set(key, job);
  return job;
}
