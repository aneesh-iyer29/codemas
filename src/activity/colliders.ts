/**
 * Collider tags (FEATURES.md §2.10): what a collider is, keyed by its Rapier handle, so stand spots, ground checks and
 * features can tell the terrain from a sled ramp or a pond. Tags in use: 'ground' (the terrain trimesh), 'rideable',
 * 'water', 'ice', and features' own. Untagged colliders are ordinary solid things.
 */
const tags = new Map<number, string>()

/** Tags a collider by its Rapier handle (`collider.handle`); an empty tag removes it. */
export function tagCollider(handle: number, tag: string): void {
  if (tag) tags.set(handle, tag)
  else tags.delete(handle)
}

/** A collider's tag, or undefined for an untagged one. */
export function colliderTag(handle: number): string | undefined {
  return tags.get(handle)
}
