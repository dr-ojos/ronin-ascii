import * as THREE from 'three';

// Only record geometry made for one fighter. Costume clones, bows, and the
// main body use the same buffers as the other actors and must outlive a run.
export function actorResources() {
  const owned = new Set<{ dispose(): void }>();
  return {
    add(resource: { dispose(): void }) { owned.add(resource); },
    equipment(group: THREE.Object3D, shared?: THREE.BufferGeometry) {
      group.traverse(o => {
        if (o instanceof THREE.Mesh && !(o instanceof THREE.InstancedMesh) && o.geometry !== shared) owned.add(o.geometry);
      });
    },
    release() {
      for (const resource of owned) resource.dispose();
      owned.clear();
    }
  };
}
