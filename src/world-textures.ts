import type { Texture, WebGLRenderer } from 'three';

// Register only maps already needed by the opening scene. Reuse the exact
// texture objects so Three retains their formats, sampler state and mipmaps.
const maps = new Set<Texture>();
const pending = new Set<Texture>();
export function stageTexture(texture: Texture) {
  if (maps.has(texture)) return;
  maps.add(texture);
  pending.add(texture);
  texture.addEventListener('dispose', () => {
    maps.delete(texture);
    pending.delete(texture);
  });
}
export function restoreTextures() {
  for (const texture of maps) pending.add(texture);
}

// Called only under the opaque cover. If play starts early, the usual
// material binding will finish outstanding work as each map is needed.
export function prepareTexture(renderer: Pick<WebGLRenderer, 'initTexture'>) {
  for (const texture of pending) {
    if (!texture.version || !texture.image?.width || !texture.image.height) continue;
    pending.delete(texture);
    renderer.initTexture(texture);
    break;
  }
}
