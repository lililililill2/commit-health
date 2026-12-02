import {
  DirectionalLight,
  HemisphereLight,
  Mesh,
  PerspectiveCamera,
  Scene,
  WebGLRenderer,
  type SkinnedMesh,
} from 'three';

import { buildHeadGeometry, createAvatar, type AvatarAssets } from './avatar-builder';
import { AVATAR_OPTIONS, DEFAULT_AVATAR, type Avatar } from './avatar-options';

export type AvatarThumbnails = Partial<
  Record<'hair' | 'eye' | 'mouth' | 'nose' | 'beard' | 'body', string[]>
>;

/** Renders small part previews once with an offscreen renderer (data URLs). */
export function renderAvatarThumbnails(assets: AvatarAssets): AvatarThumbnails {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setSize(112, 112);
  const scene = new Scene();
  scene.add(new HemisphereLight(0xffffff, 0xb9b3cc, 1.1));
  const light = new DirectionalLight(0xffffff, 0.8);
  light.position.set(1, 2, 2);
  scene.add(light);
  const camera = new PerspectiveCamera(26, 1, 0.05, 10);
  const bare: Partial<Avatar> = {
    hair: 'none',
    eye: 'round-m',
    mouth: 'male-a',
    nose: 'none',
    beard: 'none',
    skin: '2',
    hcol: '0',
  };

  const shotHead = (avatar: Partial<Avatar>, closeUp: boolean) => {
    const mesh = new Mesh(buildHeadGeometry(assets, avatar), assets.material);
    scene.add(mesh);
    if (closeUp) {
      camera.position.set(0.12, 0.47, 0.62);
      camera.lookAt(0, 0.46, 0.1);
    } else {
      camera.position.set(0.3, 0.62, 1.1);
      camera.lookAt(0, 0.52, 0);
    }
    renderer.render(scene, camera);
    scene.remove(mesh);
    mesh.geometry.dispose();
    return renderer.domElement.toDataURL();
  };

  const thumbnails: AvatarThumbnails = {};
  try {
    for (const part of ['hair', 'beard'] as const)
      thumbnails[part] = AVATAR_OPTIONS[part].map((value) =>
        shotHead({ ...bare, [part]: value }, false),
      );
    for (const part of ['eye', 'mouth', 'nose'] as const)
      thumbnails[part] = AVATAR_OPTIONS[part].map((value) =>
        shotHead({ ...bare, [part]: value }, true),
      );
    thumbnails.body = AVATAR_OPTIONS.body.map((body) => {
      const character = createAvatar(assets, { ...DEFAULT_AVATAR, body, top: '0', bot: '0' });
      character.update(0);
      character.object.traverse((object) => {
        if ((object as SkinnedMesh).isSkinnedMesh && object.name !== 'body-mesh')
          object.visible = false;
      });
      scene.add(character.object);
      camera.position.set(0.3, 0.3, 1.15);
      camera.lookAt(0, 0.19, 0);
      renderer.render(scene, camera);
      const url = renderer.domElement.toDataURL();
      character.dispose();
      return url;
    });
  } finally {
    renderer.dispose();
    renderer.forceContextLoss();
  }
  return thumbnails;
}
